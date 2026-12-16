"""Pantalla de configuración: valores, categorías, Excel y copias de seguridad."""
import re
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, Response

from app.db import configuracion as bd
from app.db import copias
from app.db import salario as bd_salario
from app.exporters.excel_exporter import exportar
from app.importers import excel_importer as importador
from app.routes.comun import Hoy, Sesion, intentar, ir, plantillas
from app.utils import formato

router = APIRouter(prefix="/configuracion", default_response_class=HTMLResponse)
MAX_EXCEL = 10 * 1024 * 1024
TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
MENSAJES = {"guardado": "Cambios guardados", "eliminada": "Categoría eliminada", "copia": "Copia de seguridad creada",
            "importado": "Excel importado", "salario": "Cambio de salario guardado",
            "salario-quitado": "Cambio de salario eliminado"}
Texto = Annotated[str, Form()]


def _tasa_texto(tasa: Decimal) -> str:
    return f"{tasa * 100:f}".rstrip("0").rstrip(".").replace(".", ",") or "0"


def _ver(request, s, errores=(), valores=None, ok="", cambio=None):
    c = bd.cargar(s)
    valores = valores or {
        "tasa": _tasa_texto(c.tasa_interes_mensual), "cuota_manejo": formato.miles(c.cuota_manejo_mensual),
        "cupo": formato.miles(c.cupo_total_tarjeta), "dia_corte": c.dia_corte_compras,
        "dia_pago": c.dia_pago_tarjeta}
    return plantillas.TemplateResponse(request, "configuracion/index.html", {
        "v": valores, "categorias": bd.categorias(s), "tipos": bd.TIPOS,
        "ingresos": bd_salario.ingresos(s), "cambio": cambio or {},
        "cambios": [(x, formato.mes(x.anio, x.mes)) for x in bd_salario.listar(s)],
        "copias": [(x.name, datetime.strptime(x.stem, "cuentas-%Y%m%d-%H%M%S").strftime("%d/%m/%Y %H:%M"))
                   for x in copias.listar(s.get_bind())],
        "errores": errores, "mensaje": MENSAJES.get(ok, ""), "seccion": "configuracion"},
        status_code=422 if errores else 200)


@router.get("")
def ver(request: Request, s: Sesion, ok: str = ""):
    return _ver(request, s, ok=ok)


def _entero(texto: str, minimo: int, maximo: int) -> int | None:
    n = int(texto) if re.fullmatch(r"[0-9]{1,4}", texto.strip()) else None
    return n if n is not None and minimo <= n <= maximo else None


@router.post("")
def guardar(request: Request, s: Sesion, tasa: Texto = "", cuota_manejo: Texto = "", cupo: Texto = "",
            dia_corte: Texto = "", dia_pago: Texto = ""):
    errores, manejo, total = [], 0, 0
    if not re.fullmatch(r"[0-9]{1,2}([.,][0-9]{1,4})?", tasa.strip()):
        errores.append("La tasa debe ser un porcentaje, por ejemplo 2,12")
    try:
        manejo, total = formato.leer_pesos(cuota_manejo), formato.leer_pesos(cupo)
        if total == 0:
            errores.append("El cupo debe ser mayor que 0")
    except ValueError as e:
        errores.append(str(e))
    corte, pago = _entero(dia_corte, 1, 31), _entero(dia_pago, 1, 31)
    if corte is None or pago is None:
        errores.append("Los días deben ir de 1 a 31")
    if errores:
        return _ver(request, s, errores, {"tasa": tasa, "cuota_manejo": cuota_manejo, "cupo": cupo,
                                          "dia_corte": dia_corte, "dia_pago": dia_pago})
    bd.guardar(s, Decimal(tasa.strip().replace(",", ".")) / 100, manejo, total, corte, pago)
    return ir("/configuracion?ok=guardado")


def _guardar_categoria(request, s, categoria_id, nombre, valor, activa, tipo=None):
    try:
        intentar(bd.guardar_categoria, s, categoria_id, nombre.strip(), formato.leer_pesos(valor), activa, tipo)
    except ValueError as e:
        return _ver(request, s, [str(e)])
    return ir("/configuracion?ok=guardado")


@router.post("/categorias")
def crear_categoria(request: Request, s: Sesion, nombre: Texto = "", valor: Texto = "", tipo: Texto = ""):
    return _guardar_categoria(request, s, None, nombre, valor, True, tipo)


@router.post("/categorias/{categoria_id}")
def editar_categoria(request: Request, categoria_id: int, s: Sesion, nombre: Texto = "", valor: Texto = "",
                     activa: Annotated[bool, Form()] = False):
    return _guardar_categoria(request, s, categoria_id, nombre, valor, activa)


@router.post("/categorias/{categoria_id}/eliminar")
def eliminar_categoria(categoria_id: int, s: Sesion, hoy: Hoy):
    intentar(bd.eliminar_categoria, s, categoria_id, hoy.year, hoy.month)
    return ir("/configuracion?ok=eliminada")


@router.post("/salario")
def cambiar_salario(request: Request, s: Sesion, categoria_id: Annotated[int, Form()],
                    fecha: Texto = "", valor: Texto = ""):
    try:
        try:
            dia = date.fromisoformat(fecha)
        except ValueError:
            raise ValueError("Elige la fecha del primer pago con el valor nuevo") from None
        if not 2000 <= dia.year < 2100:
            raise ValueError("El año del primer pago no es válido")
        if not valor.strip():
            raise ValueError("Escribe cuánto vas a recibir")
        pesos = formato.leer_pesos(valor)
    except ValueError as e:
        return _ver(request, s, [str(e)], cambio={"categoria_id": categoria_id, "fecha": fecha, "valor": valor})
    intentar(bd_salario.registrar, s, categoria_id, dia, pesos)
    return ir("/configuracion?ok=salario#salario")


@router.post("/salario/{cambio_id}/eliminar")
def eliminar_cambio_salario(cambio_id: int, s: Sesion):
    intentar(bd_salario.eliminar, s, cambio_id)
    return ir("/configuracion?ok=salario-quitado#salario")


# --- Excel -------------------------------------------------------------------

@router.get("/exportar")
def descargar_excel(s: Sesion, hoy: Hoy):
    return Response(exportar(s, hoy), media_type=TIPO_XLSX, headers={
        "Content-Disposition": f'attachment; filename="cuentas-{hoy.isoformat()}.xlsx"'})


def _archivo_subido(s) -> Path:
    """El Excel que espera confirmación, junto a la base de datos."""
    return Path(s.get_bind().url.database).parent / "importacion-pendiente.xlsx"


@router.post("/importar")
def previsualizar(request: Request, s: Sesion, hoy: Hoy, archivo: Annotated[UploadFile, File()]):
    contenido = archivo.file.read(MAX_EXCEL + 1)
    if len(contenido) > MAX_EXCEL:
        return _ver(request, s, ["El archivo es demasiado grande (máximo 10 MB)"])
    ruta = _archivo_subido(s)
    ruta.write_bytes(contenido)
    try:
        plan = importador.leer_excel(ruta, hoy)
    except importador.ErrorImportacion as e:
        ruta.unlink()
        return _ver(request, s, [str(e)])
    return plantillas.TemplateResponse(request, "configuracion/importar.html", {
        "previa": importador.vista_previa(plan), "hay_datos": importador.hay_datos(s),
        "archivo": archivo.filename, "seccion": "configuracion"})


@router.post("/importar/confirmar")
def importar(request: Request, s: Sesion, hoy: Hoy, reemplazar: Annotated[bool, Form()] = False):
    ruta, motor = _archivo_subido(s), s.get_bind()
    if not ruta.exists():
        return _ver(request, s, ["No hay ningún Excel esperando confirmación: vuelve a elegirlo"])
    try:
        plan = importador.leer_excel(ruta, hoy)
        copias.crear(motor, datetime.now())
        importador.guardar(plan, motor, reemplazar)
    except importador.ErrorImportacion as e:
        return _ver(request, s, [str(e)])
    ruta.unlink()
    return ir("/configuracion?ok=importado")


# --- Copias de seguridad -----------------------------------------------------

@router.post("/copias")
def crear_copia(s: Sesion):
    copias.crear(s.get_bind(), datetime.now())
    return ir("/configuracion?ok=copia")


@router.get("/copias/{nombre}")
def descargar_copia(nombre: str, s: Sesion):
    ruta = next((x for x in copias.listar(s.get_bind()) if x.name == nombre), None)
    if ruta is None:
        raise HTTPException(404, "No existe esa copia")
    return FileResponse(ruta, filename=nombre)
