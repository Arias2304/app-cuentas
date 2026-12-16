import re
from datetime import date
from decimal import Decimal

from app.domain.dinero import redondear_pesos

MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
         "septiembre", "octubre", "noviembre", "diciembre"]


def pesos(valor: int | Decimal) -> str:
    """1234567 -> '$ 1.234.567'."""
    n = redondear_pesos(valor)
    texto = f"$ {abs(n):,}".replace(",", ".")
    return f"-{texto}" if n < 0 else texto


def porcentaje(valor: Decimal, decimales: int = 0) -> str:
    """Decimal('0.0212') con 2 decimales -> '2,12 %'."""
    return f"{valor * 100:.{decimales}f} %".replace(".", ",")


def fecha(d: date) -> str:
    return d.strftime("%d/%m/%Y")


def mes(anio: int, numero: int) -> str:
    return f"{MESES[numero - 1]} {anio}"


def miles(valor: int | Decimal) -> str:
    """1234567 -> '1.234.567' (para campos de texto)."""
    return f"{redondear_pesos(valor):,}".replace(",", ".")


def leer_pesos(texto: str) -> int:
    """'$ 1.234.567' o '1234567' -> 1234567. Vacío es 0."""
    limpio = texto.replace("$", "").replace(" ", "").replace("\xa0", "")
    if not limpio:
        return 0
    if not re.fullmatch(r"[0-9]{1,12}|[0-9]{1,3}(\.[0-9]{3}){1,3}", limpio):
        raise ValueError(f"«{texto}» no es un valor válido. Escribe solo pesos, sin decimales "
                         "(por ejemplo 450.000)")
    return int(limpio.replace(".", ""))
