"""Cambios de la configuración y las categorías."""
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import modelos as m

TIPOS = {"ingreso": "Ingreso", "gasto_fijo": "Gasto fijo"}


def cargar(s: Session) -> m.Configuracion:
    return s.get_one(m.Configuracion, 1)


def guardar(s: Session, tasa: Decimal, cuota_manejo: int, cupo: int, dia_corte: int, dia_pago: int) -> None:
    c = cargar(s)
    c.tasa_interes_mensual, c.cuota_manejo_mensual, c.cupo_total_tarjeta = tasa, cuota_manejo, cupo
    c.dia_corte_compras, c.dia_pago_tarjeta = dia_corte, dia_pago
    s.commit()


def categorias(s: Session) -> list[m.Categoria]:
    return list(s.scalars(select(m.Categoria).order_by(m.Categoria.tipo.desc(), m.Categoria.id)))


def guardar_categoria(s: Session, categoria_id: int | None, nombre: str, valor: int, activa: bool,
                      tipo: str | None = None) -> None:
    """Crea (sin id) o edita una categoría. ValueError si el nombre no sirve."""
    if not nombre:
        raise ValueError("Escribe el nombre de la categoría")
    igual = next((c for c in categorias(s) if c.nombre.lower() == nombre.lower() and c.id != categoria_id), None)
    if igual and categoria_id is None and not igual.activa and igual.tipo == tipo:
        categoria_id = igual.id  # se había eliminado: vuelve a usarse
    elif igual:
        raise ValueError(f"Ya existe una categoría «{nombre}»")
    if categoria_id is None:
        if tipo not in TIPOS:
            raise ValueError("Elige si es ingreso o gasto fijo")
        s.add(m.Categoria(nombre=nombre, tipo=tipo, valor_por_defecto=valor, activa=activa))
    else:
        c = s.get(m.Categoria, categoria_id)
        if c is None:
            raise LookupError
        c.nombre, c.valor_por_defecto, c.activa = nombre, valor, activa
    s.commit()


def eliminar_categoria(s: Session, categoria_id: int, anio: int, mes: int) -> None:
    """La quita desde ese mes en adelante. Los meses anteriores no cambian: si tienen
    valores, la categoría se conserva inactiva para no alterar sus totales."""
    c = s.get(m.Categoria, categoria_id)
    if c is None:
        raise LookupError
    filas = list(s.scalars(select(m.MovimientoMes).filter_by(categoria_id=categoria_id)))
    historia = any(x.valor and (x.mes.anio, x.mes.mes) < (anio, mes) for x in filas)
    for x in filas:
        if not historia or (x.mes.anio, x.mes.mes) >= (anio, mes):
            s.delete(x)
    for x in s.scalars(select(m.CambioValor).filter_by(categoria_id=categoria_id)):
        s.delete(x)
    s.flush()
    if historia:
        c.activa = False
    else:
        s.delete(c)
    s.commit()
