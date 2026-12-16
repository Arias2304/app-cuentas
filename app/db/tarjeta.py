"""Consultas y cambios de la tarjeta de crédito.

Los cambios lanzan LookupError si la compra o la cuota no existen.
"""
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import modelos as m
from app.db import repositorio as repo
from app.domain import tarjeta as dt
from app.domain.dinero import redondear_pesos

FILTROS = {
    "activas": "Por pagar", "pendiente": "Pendientes", "en-proceso": "En proceso",
    "pagado": "Pagadas", "todas": "Todas",
}


@dataclass(frozen=True)
class FilaCompra:
    id: int
    nombre: str
    valor_total: int
    cuotas: int
    fecha_compra: date
    cuota_mensual: Decimal
    primer_pago: date
    ultimo_pago: date
    pagadas: int
    pendientes: int
    deuda: Decimal
    estado: dt.Estado

    @property
    def clase_estado(self) -> str:
        return self.estado.lower().replace(" ", "-")


@dataclass(frozen=True)
class Listado:
    compras: list[FilaCompra]
    cupo: dt.Cupo
    cupo_utilizado: int
    deuda_total: Decimal
    vencidas: int


@dataclass(frozen=True)
class CuotaPlan:
    numero: int
    fecha: date
    valor: int | Decimal
    pagada: bool
    vencida: bool


@dataclass(frozen=True)
class Detalle:
    fila: FilaCompra
    notas: str
    tasa: Decimal
    intereses: Decimal
    saldo_capital: Decimal
    plan: list[CuotaPlan]


@dataclass(frozen=True)
class DatosCompra:
    nombre: str
    valor_total: int
    cuotas: int
    fecha_compra: date
    sin_interes: bool
    notas: str


def _compra(s: Session, compra_id: int) -> m.CompraTarjeta:
    fila = s.get(m.CompraTarjeta, compra_id)
    if fila is None:
        raise LookupError
    return fila


def _fila(c: m.CompraTarjeta, compra: dt.Compra, p: dt.Parametros) -> FilaCompra:
    return FilaCompra(
        c.id, c.nombre, c.valor_total, c.cuotas, c.fecha_compra, dt.cuota_mensual(compra, p),
        dt.primer_pago(compra, p), dt.ultimo_pago(compra, p), dt.cuotas_pagadas(compra),
        dt.cuotas_pendientes(compra), dt.deuda_pendiente(compra, p), dt.estado(compra))


def listar(s: Session, filtro: str, hoy: date) -> Listado:
    p = repo.cargar_parametros(s)
    orden = (m.CompraTarjeta.fecha_compra.desc(), m.CompraTarjeta.id.desc())
    pares = [(c, repo.compra_a_dominio(c)) for c in s.scalars(select(m.CompraTarjeta).order_by(*orden))]
    compras = [x for _, x in pares]
    filas = [_fila(c, x, p) for c, x in pares]
    if filtro == "activas":
        filas = [f for f in filas if f.estado != dt.Estado.PAGADO]
    elif filtro != "todas":
        filas = [f for f in filas if f.clase_estado == filtro]
    cupo = dt.cupo(compras, p)
    return Listado(filas, cupo, redondear_pesos(cupo.utilizado), dt.deuda_total(compras, p),
                   sum(len(dt.pagos_vencidos(x, p, hoy)) for x in compras))


def detalle(s: Session, compra_id: int, hoy: date) -> Detalle:
    c = _compra(s, compra_id)
    p = repo.cargar_parametros(s)
    compra = repo.compra_a_dominio(c)
    pagos = {x.numero_cuota: x for x in compra.pagos}
    plan = []
    for n in range(1, c.cuotas + 1):
        fecha, pago = dt.fecha_cuota(compra, n, p), pagos.get(n)
        plan.append(CuotaPlan(n, fecha, pago.valor_pagado if pago else dt.cuota_mensual(compra, p),
                              pago is not None, pago is None and fecha < hoy))
    return Detalle(_fila(c, compra, p), c.notas, dt.tasa_compra(compra, p),
                   dt.costo_intereses(compra, p), dt.saldo_capital(compra, p), plan)


def datos(s: Session, compra_id: int) -> DatosCompra:
    c = _compra(s, compra_id)
    return DatosCompra(c.nombre, c.valor_total, c.cuotas, c.fecha_compra, c.sin_interes, c.notas)


def crear(s: Session, d: DatosCompra) -> int:
    c = m.CompraTarjeta(**vars(d))
    s.add(c)
    s.commit()
    return c.id


def editar(s: Session, compra_id: int, d: DatosCompra) -> None:
    """Lanza ValueError si las cuotas nuevas no alcanzan para los pagos ya registrados."""
    c = _compra(s, compra_id)
    ultima = max((x.numero_cuota for x in c.pagos), default=0)
    if d.cuotas < ultima:
        raise ValueError(f"Ya está pagada la cuota {ultima}: no puedes dejar menos de {ultima} cuotas")
    for campo, valor in vars(d).items():
        setattr(c, campo, valor)
    s.commit()


def borrar(s: Session, compra_id: int) -> None:
    s.delete(_compra(s, compra_id))
    s.commit()


def _agregar_pago(c: m.CompraTarjeta, x: dt.Pago) -> None:
    c.pagos.append(m.PagoTarjeta(numero_cuota=x.numero_cuota, fecha_pago=x.fecha_pago,
                                 valor_pagado=x.valor_pagado))


def marcar_numero(s: Session, compra_id: int, numero: int, pagada: bool) -> None:
    """Registra o quita el pago de una cuota. Repetirlo no cambia nada."""
    c = _compra(s, compra_id)
    if not 1 <= numero <= c.cuotas:
        raise LookupError
    existente = next((x for x in c.pagos if x.numero_cuota == numero), None)
    if pagada and not existente:
        _agregar_pago(c, dt.pago_de_cuota(repo.compra_a_dominio(c), numero, repo.cargar_parametros(s)))
    elif not pagada and existente:
        c.pagos.remove(existente)
    s.commit()


def cambiar_valor_pagado(s: Session, compra_id: int, numero: int, valor: int) -> None:
    pago = next((x for x in _compra(s, compra_id).pagos if x.numero_cuota == numero), None)
    if pago is None:
        raise LookupError
    pago.valor_pagado = valor
    s.commit()


def pagar_automatico(s: Session, hoy: date) -> None:
    """Al llegar el día de pago registra solas las cuotas. Cada fecha se procesa una única vez,
    así que si el usuario quita un pago no se vuelve a poner."""
    conf = s.get_one(m.Configuracion, 1)
    hasta = conf.pagos_automaticos_hasta
    if hasta is not None and hasta >= hoy:
        return
    conf.pagos_automaticos_hasta = hoy
    try:
        pagar_vencidas(s, hoy, hasta or date.min)
    except IntegrityError:  # otra petición simultánea ya los registró
        s.rollback()


def pagar_vencidas(s: Session, hoy: date, despues_de: date = date.min) -> None:
    p = repo.cargar_parametros(s)
    for c in s.scalars(select(m.CompraTarjeta)):
        for x in dt.pagos_vencidos(repo.compra_a_dominio(c), p, hoy, despues_de):
            _agregar_pago(c, x)
    s.commit()
