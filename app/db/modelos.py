"""Tablas de la base de datos. El dinero se guarda en pesos enteros."""
from datetime import date
from decimal import Decimal

from sqlalchemy import CheckConstraint, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from sqlalchemy.types import TypeDecorator


class DecimalTexto(TypeDecorator):
    """Decimal guardado como texto: SQLite lo convertiría a float."""
    impl = String
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return None if value is None else str(value)

    def process_result_value(self, value, dialect):
        return None if value is None else Decimal(value)


class Base(DeclarativeBase):
    pass


class Configuracion(Base):
    """Una sola fila (id = 1)."""
    __tablename__ = "configuracion"
    __table_args__ = (CheckConstraint("id = 1"),)
    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    tasa_interes_mensual: Mapped[Decimal] = mapped_column(DecimalTexto, default=Decimal("0.0212"))
    cuota_manejo_mensual: Mapped[int] = mapped_column(default=17250)
    cupo_total_tarjeta: Mapped[int] = mapped_column(default=2000000)
    dia_corte_compras: Mapped[int] = mapped_column(default=15)
    dia_pago_tarjeta: Mapped[int] = mapped_column(default=30)
    # hasta qué día ya se registraron solos los pagos de la tarjeta
    pagos_automaticos_hasta: Mapped[date | None]


class Categoria(Base):
    __tablename__ = "categorias"
    __table_args__ = (CheckConstraint("tipo IN ('ingreso', 'gasto_fijo')"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(unique=True)
    tipo: Mapped[str]
    valor_por_defecto: Mapped[int] = mapped_column(default=0)
    activa: Mapped[bool] = mapped_column(default=True)


class Mes(Base):
    __tablename__ = "meses"
    __table_args__ = (UniqueConstraint("anio", "mes"), CheckConstraint("mes BETWEEN 1 AND 12"))
    id: Mapped[int] = mapped_column(primary_key=True)
    anio: Mapped[int]
    mes: Mapped[int]
    fecha_pago_salario: Mapped[date | None]
    movimientos: Mapped[list["MovimientoMes"]] = relationship(
        back_populates="mes", cascade="all, delete-orphan")
    extras: Mapped[list["ExtraMes"]] = relationship(
        back_populates="mes", cascade="all, delete-orphan", order_by="ExtraMes.id")


class MovimientoMes(Base):
    __tablename__ = "movimientos_mes"
    __table_args__ = (UniqueConstraint("mes_id", "categoria_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    mes_id: Mapped[int] = mapped_column(ForeignKey("meses.id"))
    categoria_id: Mapped[int] = mapped_column(ForeignKey("categorias.id"))
    valor: Mapped[int]
    mes: Mapped[Mes] = relationship(back_populates="movimientos")
    categoria: Mapped[Categoria] = relationship()


class ExtraMes(Base):
    """Ingreso o gasto de un solo mes: no se repite en los siguientes."""
    __tablename__ = "extras_mes"
    __table_args__ = (CheckConstraint("tipo IN ('ingreso', 'gasto')"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    mes_id: Mapped[int] = mapped_column(ForeignKey("meses.id"))
    tipo: Mapped[str]
    nombre: Mapped[str]
    valor: Mapped[int]
    mes: Mapped[Mes] = relationship(back_populates="extras")


class CambioValor(Base):
    """Un ingreso fijo cambia de valor desde ese mes en adelante (p. ej. un aumento)."""
    __tablename__ = "cambios_valor"
    __table_args__ = (UniqueConstraint("categoria_id", "anio", "mes"), CheckConstraint("mes BETWEEN 1 AND 12"))
    id: Mapped[int] = mapped_column(primary_key=True)
    categoria_id: Mapped[int] = mapped_column(ForeignKey("categorias.id"))
    anio: Mapped[int]
    mes: Mapped[int]
    valor: Mapped[int]
    categoria: Mapped[Categoria] = relationship()


class CompraTarjeta(Base):
    __tablename__ = "compras_tarjeta"
    __table_args__ = (CheckConstraint("cuotas >= 1"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str]
    valor_total: Mapped[int]
    cuotas: Mapped[int]
    fecha_compra: Mapped[date]
    sin_interes: Mapped[bool] = mapped_column(default=False)
    notas: Mapped[str] = mapped_column(default="")
    pagos: Mapped[list["PagoTarjeta"]] = relationship(
        back_populates="compra", cascade="all, delete-orphan")


class PagoTarjeta(Base):
    __tablename__ = "pagos_tarjeta"
    __table_args__ = (UniqueConstraint("compra_id", "numero_cuota"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    compra_id: Mapped[int] = mapped_column(ForeignKey("compras_tarjeta.id"))
    numero_cuota: Mapped[int]
    fecha_pago: Mapped[date]
    valor_pagado: Mapped[int]
    compra: Mapped[CompraTarjeta] = relationship(back_populates="pagos")


class Ahorro(Base):
    __tablename__ = "ahorros"
    id: Mapped[int] = mapped_column(primary_key=True)
    objetivo: Mapped[str]
    valor_objetivo: Mapped[int]
    fecha_inicio: Mapped[date | None]
    cantidad_meses: Mapped[int | None]
    aportes: Mapped[list["AporteAhorro"]] = relationship(
        back_populates="ahorro", cascade="all, delete-orphan")


class AporteAhorro(Base):
    __tablename__ = "aportes_ahorro"
    id: Mapped[int] = mapped_column(primary_key=True)
    ahorro_id: Mapped[int] = mapped_column(ForeignKey("ahorros.id"))
    fecha: Mapped[date]
    valor: Mapped[int]
    ahorro: Mapped[Ahorro] = relationship(back_populates="aportes")
