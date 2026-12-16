from decimal import ROUND_HALF_UP, Decimal


def redondear_pesos(valor: int | Decimal) -> int:
    return int(Decimal(valor).quantize(Decimal(1), rounding=ROUND_HALF_UP))
