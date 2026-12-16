# CLAUDE.md — App de Cuentas Personales

## Qué es este proyecto

Aplicación **web local** (corre en el propio computador y se abre en el navegador) para administrar las finanzas personales mes a mes. Reemplaza el archivo de Excel `Cuentas_2.xlsx` (creado originalmente en Google Sheets), que hoy maneja:

- Ingresos y gastos fijos de cada mes y el "dinero libre" resultante.
- Compras con tarjeta de crédito a cuotas, con interés, y el cupo disponible.
- Ahorros programados por objetivo (meta, meses, aporte mensual).
- Historial de pagos de cuotas de la tarjeta.
- Resumen mensual de lo que hay que pagar de la tarjeta vs. lo pagado.

El objetivo es tener lo mismo que el Excel pero **más fácil de usar, sin fórmulas que se rompan, y con una vista clara de cada mes**.

Usuario único, uso local, idioma **español (Colombia)**, moneda **pesos colombianos (COP)**.

### Alcance: solo local, NO es producción
- Corre solo en `http://127.0.0.1:8000`; nunca escuchar en `0.0.0.0` ni exponerla a la red.
- Sin login, sin usuarios, sin HTTPS, sin Docker, sin despliegue, sin servicios en la nube.
- Nada de CDNs en tiempo de ejecución: las librerías JS/CSS se guardan dentro del proyecto (`app/static/vendor/`) para que funcione sin internet.
- Priorizar simplicidad: un solo proceso, un solo comando para arrancar.

---

## Stack técnico

- **Backend:** Python 3.11+ con **FastAPI** + Uvicorn.
- **Base de datos:** SQLite (un archivo local `data/cuentas.db`) con SQLAlchemy 2.x.
- **Frontend:** plantillas **Jinja2** renderizadas por el servidor + **HTMX** para interacciones sin recargar la página. Sin React, sin Node, sin paso de build.
- **Estilos:** **Pico.css** (ligero, se ve bien sin clases) + un `app.css` propio con el tema Golden Wind (ver "Tema visual").
- **Gráficas:** **Chart.js**.
- **Importar/Exportar Excel:** `openpyxl`.
- **Pruebas:** `pytest`.

Si se decide cambiar el stack, actualizar esta sección antes de escribir código.

### Estructura de carpetas

```
cuentas/
├── CLAUDE.md
├── requirements.txt
├── run.py                  # arranca uvicorn en 127.0.0.1:8000 y abre el navegador
├── app/
│   ├── main.py             # crea la app FastAPI y registra rutas
│   ├── db/                 # modelos SQLAlchemy, sesión, creación del esquema
│   ├── domain/             # lógica de negocio PURA (cálculos), sin FastAPI ni SQL
│   ├── routes/             # endpoints por pantalla (mes, tarjeta, ahorros, ...)
│   ├── templates/          # Jinja2: base.html + una carpeta por pantalla + parciales HTMX
│   ├── static/             # app.css, app.js, vendor/ (htmx, pico, chart.js)
│   ├── importers/          # importación desde Cuentas_2.xlsx
│   └── utils/              # formato de moneda, fechas
├── tests/                  # pruebas de domain/ e importers/
└── data/                   # cuentas.db y backups/ (ignorado en git)
```

**Regla clave:** todos los cálculos financieros viven en `app/domain/` como funciones puras y probadas. Las rutas y plantillas nunca calculan; solo muestran lo que devuelve `domain`.

---

## Modelo de datos

### 1. `configuracion` (valores globales editables)
| Campo | Valor inicial |
|---|---|
| `tasa_interes_mensual` | 0.0212 (2,12 % mensual) |
| `cuota_manejo_mensual` | 17 250 |
| `cupo_total_tarjeta` | 2 000 000 |
| `dia_corte_compras` | 15 (ver regla de primer pago) |
| `dia_pago_tarjeta` | 30 (o último día del mes si tiene menos de 30) |

### 2. `meses` (equivale a la hoja "Ingresos mensuales")
Un registro por mes (`anio`, `mes`). Campos:
- `fecha_pago_salario`: el salario llega el día 30 y se usa al mes siguiente, así que la fecha de un mes es el 30 del mes anterior (o el último día). La columna B del Excel no es confiable y no se importa.
- Ingresos: `ingreso_1`, `ingreso_2`.
- Gastos fijos: `transporte`, `youtube`, `wom`, `casa`, `agua`, `otros_gastos`.

**Mejora sobre el Excel:** en lugar de columnas fijas, usar dos tablas flexibles:
- `categorias` (nombre, tipo = `ingreso` | `gasto_fijo`, valor por defecto, activa).
- `movimientos_mes` (mes_id, categoria_id, valor).
- `extras_mes` (mes_id, tipo = `ingreso` | `gasto`, nombre, valor): lo que llega o se gasta una sola vez. Se agrega en el Panel del mes, suma solo en ese mes y no se copia ni se proyecta. Configuración es solo para lo que se repite.

- `cambios_valor` (categoria_id, anio, mes, valor): un ingreso fijo vale otra cosa desde ese mes en adelante (aumento, trabajo nuevo). Se registra en Configuración con la fecha del primer pago: el del 30 de enero rige desde febrero. Al guardarlo se actualizan los meses ya creados hasta el siguiente cambio; los anteriores no se tocan. Los meses nuevos y la proyección usan el valor vigente.

Así el usuario puede añadir o quitar categorías sin tocar código. Al crear un mes nuevo, se precargan las categorías activas con su valor por defecto (copiando el mes anterior).

Valores calculados (NO se guardan, se calculan en `domain`):
- `ahorros_del_mes` = suma de aportes de ahorros programados activos ese mes.
- `tarjeta_del_mes` = total de cuotas que el banco cobra el 30 del **mes anterior**: ese cobro se paga con el salario que llega el mismo día, que es el de este mes (lo del 30 de diciembre va en las cuentas de enero). Por eso ya no coincide mes a mes con el Excel.
- `cuota_manejo` = `cuota_manejo_mensual` si ese mes hay algo que pagar en la tarjeta.
- `total_gastos` = gastos fijos + ahorros + tarjeta + cuota de manejo.
- `dinero_libre` = total ingresos − total gastos.

### 3. `compras_tarjeta` (hoja "Tarjeta de credito")
Campos guardados: `nombre`, `valor_total`, `cuotas` (1–12, más adelante hasta 36), `fecha_compra`, `sin_interes` (booleano), `notas`.

Calculados: `tasa`, `cuota_mensual`, `primer_pago`, `ultimo_pago`, `cuotas_pagadas`, `cuotas_pendientes`, `deuda_pendiente`, `saldo_capital`, `estado`.

### 4. `pagos_tarjeta` (hoja "Historial de pagos")
Campos: `compra_id`, `numero_cuota`, `fecha_pago`, `valor_pagado`.

### 5. `ahorros` (hoja "Ahorros programados")
Campos guardados: `objetivo`, `valor_objetivo`, `fecha_inicio`, `cantidad_meses`.
Calculados: `ahorro_mensual`, `fecha_finalizacion`, `dinero_ahorrado`, `dinero_pendiente`, `porcentaje_avance`.

### 6. `aportes_ahorro` (nueva)
Campos: `ahorro_id`, `fecha`, `valor`. Reemplaza el campo manual "Dinero ahorrado" del Excel: el ahorrado es la suma de aportes.

---

## Reglas de negocio (extraídas de las fórmulas del Excel)

Estas reglas son la fuente de verdad. Cada una debe tener pruebas en `tests/`.

### Tarjeta de crédito

1. **Tasa de interés de una compra**
   - Es `0` si: `cuotas < 2`, **o** el nombre contiene "mercadolibre" / "mercado libre" (sin distinguir mayúsculas), **o** `sin_interes = True`.
   - En cualquier otro caso es `tasa_interes_mensual`.
   - En la app, al crear la compra marcar automáticamente `sin_interes` cuando aplique la regla, pero dejar que el usuario lo cambie.

2. **Cuota mensual**
   - Si tasa = 0 → `valor_total / cuotas`.
   - Si no → fórmula de anualidad (PMT): `valor_total * tasa / (1 − (1 + tasa)^(−cuotas))`.

3. **Primer pago**
   - Si el día de compra es **mayor a 15** → el pago cae el mes siguiente; si no → el mismo mes.
   - El día de pago es el 30, o el último día del mes si el mes tiene menos de 30 días (febrero).
   - ⚠️ En el Excel algunas filas usan `> 15` y otras `>= 15`. Usar `> dia_corte_compras` y dejar el día configurable.

4. **Último pago** = primer pago + (cuotas − 1) meses, con la misma regla de día 30 / fin de mes.

5. **Cuotas pagadas**
   - ⚠️ El Excel lo calcula de dos formas distintas (por fecha de hoy en unas filas, contando el historial en otras). **La app usa siempre los pagos registrados** en `pagos_tarjeta`.
   - Al llegar el día de pago (30), la app registra sola los pagos de ese día y libera el cupo. Cada fecha se procesa una única vez (`pagos_automaticos_hasta`), para que un pago que el usuario quite no vuelva a aparecer.
   - El botón "Marcar cuotas vencidas como pagadas" queda para las compras viejas que se agreguen tarde.

6. **Cuotas pendientes** = `max(0, cuotas − cuotas_pagadas)`.
7. **Deuda pendiente** = `cuotas_pendientes × cuota_mensual`.
8. **Saldo de capital** = si tasa = 0 → `valor_total × pendientes / cuotas`; si no → valor presente (PV) de las cuotas pendientes.
9. **Estado**: `PAGADO` si pendientes = 0; `EN PROCESO` si ya hay alguna pagada; `PENDIENTE` si ninguna.

10. **Cupo**
    - `cupo_utilizado` = Σ (`valor_total × cuotas_pendientes / cuotas`) de todas las compras.
    - `cupo_disponible` = `cupo_total − cupo_utilizado`.
    - `porcentaje_utilizado` = `cupo_utilizado / cupo_total`.
    - En el Panel se muestra el `cupo_disponible`: en el mes actual y los pasados, el de hoy; en los futuros, el que habrá al empezar el mes si se pagan las cuotas anteriores y no hay compras nuevas.
    - Alertar visualmente cuando pase del 70 % y del 90 %.

### Historial de pagos

11. Al registrar un pago: `numero_cuota` = siguiente número para esa compra; `valor_pagado` = `cuota_mensual` por defecto (editable); `fecha_pago` = fecha programada de esa cuota.
12. No permitir registrar más pagos que cuotas tenga la compra (en el Excel aparece "FINALIZADO").

### Resumen mensual de la tarjeta

13. Para cada mes:
    - `total_cuotas` = Σ `cuota_mensual` de las compras cuyo rango [primer_pago, último_pago] incluye ese mes.
    - `cuota_manejo` = valor de configuración (si hay deuda ese mes).
    - `total_a_pagar` = `total_cuotas + cuota_manejo`.
    - `total_pagado` = Σ pagos registrados con fecha dentro de ese mes.
    - `pendiente` = `total_a_pagar − total_pagado`.

### Ahorros programados

14. `ahorro_mensual` inicial = `valor_objetivo / cantidad_meses`. Cada mes toca aportar `(objetivo − ahorrado hasta el mes anterior) / meses que quedan`: si un mes se aporta menos o más, los siguientes se reajustan. El gasto de un mes es lo aportado; si aún no se ha aportado, lo que toca (un mes pasado sin aportes cuenta 0).
15. `fecha_finalizacion` = último día del mes (`fecha_inicio` + `cantidad_meses` − 1).
16. Un ahorro está **activo en un mes** si `fecha_inicio ≤ fin de ese mes` y `fecha_finalizacion ≥ inicio de ese mes`. Su valor según la regla 14 suma a los gastos de ese mes.
17. `dinero_ahorrado` = Σ aportes; `pendiente` = `max(0, objetivo − ahorrado)`; `avance` = `min(1, ahorrado / objetivo)`.
18. Ahorros sin fecha de inicio o sin meses son "ideas" (p. ej. BICICLETA, VIAJE): se muestran pero no afectan ningún mes.

---

## Pantallas

0. **Inicio (`/`)**
   - Portada con el dinero libre del mes actual y el próximo cobro de la tarjeta.
   - Cinco puertas ilustradas para elegir a dónde ir, cada una con su dato principal. `/mes` lleva al mes actual.

1. **Panel del mes**
   - Selector de mes (◀ Diciembre 2026 ▶).
   - Tarjetas resumen: Ingresos, Gastos, Tarjeta, Ahorros, **Dinero libre** (verde si es positivo, rojo si es negativo) y lo que aún se puede gastar con la tarjeta.
   - Tabla editable de ingresos y gastos del mes.
   - Lista de cuotas de tarjeta que se pagan con la plata de ese mes (cobradas el 30 del mes anterior), con casilla "pagado".
   - Aportes de ahorro que tocan ese mes, con casilla "aportado".

2. **Tarjeta de crédito**
   - Tabla de compras con filtros por estado; formulario para agregar/editar.
   - Al escribir valor y cuotas, mostrar en vivo la cuota mensual, el primer y último pago y el costo total en intereses.
   - Indicador de cupo (barra de progreso).
   - Detalle de cada compra: plan de cuotas con estado de cada una.

3. **Ahorros**
   - Tarjetas por objetivo con barra de avance, aporte mensual y fecha de fin.
   - Registrar aportes.

4. **Proyección anual**
   - Tabla y gráfica de los próximos 12 meses: ingresos, gastos, tarjeta, ahorros y dinero libre.
   - Responde a "¿cuándo termino de pagar la tarjeta?" y "¿cuánto me queda libre en marzo?".

5. **Configuración**
   - Tasa, cuota de manejo, cupo, día de corte, día de pago, categorías, cambios de salario.
   - Importar desde Excel, exportar a Excel, copia de seguridad de la base de datos.

---

## Importación desde `Cuentas_2.xlsx`

Crear `app/importers/excel_importer.py` que lea el archivo original con `openpyxl` (con `data_only=False` para fórmulas y `data_only=True` para valores):

- **Ingresos mensuales:** filas desde la 2; la fecha del mes está en la columna A (fórmulas `DATE`/`EDATE` encadenadas desde noviembre 2026, por lo que hay que calcularla: fila 2 = nov 2026, cada fila +1 mes). Columnas C–J son valores; K, L, N y O son fórmulas → **no importarlas**, se recalculan.
- **Tarjeta de credito:** encabezados en la fila 3, datos desde la fila 4. Importar solo A (nombre), B (valor), C (cuotas), F (fecha de compra). La tasa está en `W3` y la cuota de manejo en `W5`. Saltar filas sin nombre. Si `cuotas` está vacío, preguntar al usuario o asumir 1.
- **Ahorros programados:** encabezados en la fila 1; importar A, B, C, D y G (G como un aporte inicial si es > 0).
- **Historial de pagos:** importar solo la columna B (compra) de cada fila; el número de cuota, la fecha y el valor se recalculan con las reglas 11–12.
- **Resumen mensual:** no se importa; se calcula.
- La celda `C20` de "Ingresos mensuales" tiene el cupo total.

La importación debe mostrar una vista previa con lo que va a crear y un reporte de advertencias (filas saltadas, datos raros) antes de confirmar.

Datos raros conocidos en el archivo original:
- La fila 2 de "Ingresos mensuales" tiene fecha de salario 26/12/2026 en vez de 26/11/2026 (probable error de digitación).
- El valor de tarjeta de noviembre 2026 (`L2`) está escrito a mano en vez de calculado.
- Las columnas D de la hoja de tarjeta usan `REGEXMATCH` de Google Sheets, que Excel no entiende (`__xludf.DUMMYFUNCTION`).

---

## Tema visual: Golden Wind

Inspirado en "JoJo's Bizarre Adventure: Golden Wind". Siempre oscuro (`data-theme="dark"` en `base.html`), hecho solo con CSS local sobre Pico.css: sin fuentes, imágenes ni librerías externas.

- **Ilustraciones:** SVG propios en `app/static/img/` (`portada` y una por pantalla), con la misma paleta. La de cada pantalla se repite como medalla junto al título. Son decorativas (`alt=""`) y originales: no usar personajes ni arte de la serie.
- **Colores:** son variables al inicio de `app/static/app.css`; las gráficas (`proyeccion.js`) leen las mismas. No escribir colores sueltos en plantillas ni JS.
  - Fondo `--noche` #110E1B, tarjetas `--violeta` #1B162B con borde dorado muy tenue y sombra suave. `--oro-viejo` #C89B3C enmarca las ilustraciones.
  - `--oro` #E5B84B: acciones, encabezados y lo activo. Texto `--marfil` #F4F1EA y etiquetas `--lavanda` #A99EC4.
  - `--esmeralda` #2ECC71 con `★`: solo lo positivo (dinero libre, meta cumplida, pagado).
  - Alertas y negativos: `--magenta` #E91E63 en rellenos y `--magenta-texto` #FF2A6D en texto. `--rojo` solo con más del 90 % del cupo.
  - Gráficas: gastos dorado, tarjeta magenta, ahorros esmeralda, ingresos marfil. Magenta va entre dorado y verde para separarlos.
- **Forma:** redondeada, no cuadrada: tarjetas de 1.5rem, botones en píldora y arcos venecianos en el inicio. No poner una caja por cada dato: agruparlos en una franja (`balance`). Títulos en mayúsculas con `letter-spacing: .06em`, y números tabulares en toda la app.
- **Detalles:** `ゴゴゴゴ` como marca de agua al 5 % en el cupo (más del 70 %) y en estados vacíos (clases `vacio` y `sin-datos`); flechas en el selector de mes; cartas del mes con marco dorado y emblema (`i-*.svg`); secciones `desplegable` que empiezan cerradas. No usar "To Be Continued".
- Al cambiar `app.css` o `proyeccion.js`, cambiar también el `?v=` de su enlace para que el navegador no use la versión guardada.

---

## Convenciones

- **Dinero:** guardar como **enteros en pesos** (sin decimales) en la base de datos. Para cálculos con interés usar `Decimal` y redondear al peso al final. Nunca `float` para dinero.
- **Formato de moneda en la UI:** `$ 1.234.567` (punto como separador de miles, sin decimales).
- **Fechas:** guardar en ISO `AAAA-MM-DD`; mostrar como `27/12/2026` y meses como `diciembre 2026`.
- **Idioma:** toda la interfaz, los mensajes de error y los nombres visibles en español. El código (variables, funciones) puede ir en español o inglés, pero de forma consistente; se prefiere español para el dominio (`cuota_mensual`, `dinero_libre`).
- **Fecha de "hoy":** inyectarla como parámetro en las funciones de `domain` (no llamar `date.today()` dentro), para poder probar.
- **Borrado:** pedir confirmación antes de borrar compras, pagos o ahorros. Preferir "archivar" a borrar.
- **Copias de seguridad:** copiar `cuentas.db` automáticamente a `data/backups/` al abrir la app (conservar las últimas 10).

---

## Pruebas obligatorias

Antes de dar por terminada cualquier funcionalidad de cálculo, debe haber pruebas en `tests/` que verifiquen como mínimo:

- Compra de 800 000 a 3 cuotas con 2,12 % → cuota mensual correcta según PMT.
- Compra "Teclado mercadolibre" a 9 cuotas → tasa 0, cuota = valor / 9.
- Compra el día 16 → primer pago el día 30 del mes siguiente; compra el día 15 → el mismo mes.
- Cuota que cae en febrero → día 28/29.
- Ahorro de 700 000 en 2 meses desde dic 2026 → 350 000 en diciembre y enero, 0 en febrero.
- Dinero libre de un mes = ingresos − (gastos fijos + ahorros + tarjeta + cuota de manejo).
- Comparar contra los valores que da el Excel original para noviembre y diciembre 2026.

Comando: `pytest -q`

---

## Comandos

```bash
# crear entorno e instalar dependencias
python -m venv .venv
.venv\Scripts\activate          # Windows  (en macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt   # fastapi, uvicorn, sqlalchemy, jinja2, python-multipart, openpyxl, pytest

# ejecutar la app (abre http://127.0.0.1:8000)
python run.py

# pruebas
pytest -q
```

Opcional: un `iniciar.bat` en Windows que active el entorno y ejecute `python run.py`, para abrir la app con doble clic.

---

## Orden de desarrollo sugerido

1. Esqueleto del proyecto, esquema SQLite y funciones de `domain/` con sus pruebas (sin UI).
2. Importador del Excel y verificación de que los totales coinciden con el archivo original.
3. Pantalla "Panel del mes".
4. Pantalla "Tarjeta de crédito" + registro de pagos.
5. Pantalla "Ahorros".
6. Proyección anual con gráfica.
7. Configuración, exportar a Excel, copias de seguridad, `iniciar.bat`.

## Ideas para después (no hacer todavía)

- Recordatorios de fechas de pago.
- Varias tarjetas de crédito.
- Registro de gastos variables del día a día con categorías.
- Contraseña al abrir la app.
