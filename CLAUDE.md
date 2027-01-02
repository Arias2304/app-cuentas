# CLAUDE.md — Cuentas (PWA)

App web instalable para llevar las cuentas del mes desde el celular o el computador. Es la versión para
cualquier persona de la app local en Python que vive en la rama `main`. Las dos ramas **no comparten
historia ni se mezclan**: son proyectos hermanos.

## Principios
- **Los datos no salen del dispositivo.** Se guardan en `localStorage`. Sin servidor, sin cuentas, sin
  analítica, sin CDNs. La política de seguridad de `index.html` (CSP) bloquea cualquier conexión externa.
- **Gratis:** son solo archivos estáticos. Sin paso de build ni dependencias de npm; Node solo se usa para las pruebas.
- Un dispositivo por persona. Para pasar las cuentas a otro: Ajustes → Copias.
- **Nunca** subir datos reales de nadie al repositorio. Los ejemplos y pruebas usan datos inventados.

## Estructura
| Archivo | Qué hace |
|---|---|
| `js/dominio.js` | Cálculos puros (cuotas, cupo, ahorros, proyección). Mismas reglas que `app/domain/` en `main` |
| `js/datos.js` | Cambios sobre las cuentas y validación de copias. Lanza `Aviso` con mensajes para la persona |
| `js/vistas.js` | Pantallas como HTML. Todo texto pasa por `h`, que lo escapa. El círculo de Inicio y las barras de Futuro (`reparto`) son SVG y HTML propios, sin librerías de gráficas |
| `js/app.js` | Guardado, rutas (`#/mes/2026/12`), eventos, instalación |
| `js/imagen.js` | Imagen propia en la portada. Se guarda aparte (llave `portada`) y no va en las copias |
| `css/app.css` | Estilos sobre Pico.css y los temas |
| `sw.js` | Uso sin internet. `VERSION` y `ARCHIVOS` se generan |
| `herramientas/` | `version.mjs`, `generar_casos.py` y `pasar_datos.py` |

## Reglas
- Dinero en pesos enteros al guardar; los cálculos con interés se redondean al peso solo al mostrar o registrar.
- Fechas como texto `AAAA-MM-DD`. `hoy` siempre llega como parámetro a `dominio.js` y `datos.js`.
- `conf.pagos`: uno si el salario es mensual, dos si es quincenal. Cada uno es `{ dia, adelanto }`; `adelanto` es cuántos meses después se gasta (0 = el mismo mes, 1 = el siguiente). La persona elige mes y año para su próximo pago; si elige un mes que ya pasó, rige desde ese mes con `adelanto` 0.
- Tarjeta: las compras hasta `diaCorte` entran en ese corte y se pagan el `diaPago` siguiente: el mismo mes si va después del corte (15 y 30) o el mes siguiente si va antes (25 y 17). `cicloDePago` da las fechas y `pagosPorMes` lo que se paga cada mes. Aquí la regla es distinta de `main`, así que la comparación con Python se salta los casos con el pago antes del corte.
- Cada compra guarda su `tasa` (la de Ajustes cuando se anotó): cambiar la de Ajustes solo vale para las compras nuevas. La de una compra se corrige en Editar.
- Cuota pagada a medias: si en «Plan de cuotas» se pone menos de la cuota, el pago guarda `falta` y la cuota sigue pendiente (cupo, deuda y proyección cuentan solo lo que falta). Marcarla la completa; «el banco cobró menos» (`perdonarFalta`) la da por pagada con ese valor; 0 quita el pago. `completas` y `pendientes` cuentan cuotas enteras; no usar `pagos.length`.
- Lo atrasado se descuenta del mes de hoy, una sola vez: las cuotas de la tarjeta de pagos anteriores (`atrasadas` en `dominio.js`, `resumen.atrasado`) y lo que se debe de una deuda con el plazo terminado (`deudaEnMes` con `vencida`). En los demás meses no aparece.
- Pago quincenal: Inicio abre en el pago de hoy, con botones para el otro y para «Mes» (`verPago` en `app.js`, no se guarda). `quincenas` en `datos.js` parte el `panel` del mes en dos con la misma forma, así que las listas y el círculo son los mismos; entre los dos suman el mes y lo libre del segundo es lo libre del mes. Cada cosa va en el último pago que llegó hasta su fecha; lo que no tiene día, en el primero; lo atrasado, en el de hoy; lo que sobra o falta del primero pasa al segundo (`viene`). El primero va del día 1 hasta antes del segundo pago y el segundo, hasta fin de mes: lo que se gasta después de que llegue el pago del mes siguiente sigue siendo de este. Con pago mensual es `null` y nada cambia. En pantalla las quincenas se llaman «Pago del 15» (`nombrePago`).
- Plata que pasa al mes siguiente (`sobrante` en `datos.js`): lo libre de un mes terminado se suma a los ingresos del siguiente, y así en cadena desde el mes de `creado`. No se guarda ni cambia el mes de donde viene; si ese mes se corrige, cambia solo. Si faltó plata, pasa 0. En Ingresos se puede poner lo que quedó de verdad (`sobro` en el mes que la recibe). Las cuotas sin pagar de ese mes no se restan, porque ya cuentan como atrasadas en el de hoy. Futuro solo la suma en el mes de hoy; los que vienen no acumulan.
- «Guardar copia» comparte un `.txt` (Chrome en Android no deja compartir `.json`) y, si no se puede, descarga un `.json`. Recuperar acepta los dos.
- `cambios`: un ingreso o gasto fijo vale otra cosa desde un mes (`registrarCambio`). En Ajustes se registran al editar el valor eligiendo «¿Desde qué mes?»; en los ingresos cada mes muestra su pago. Se ponen en los meses creados hasta el siguiente cambio, y los meses nuevos y la proyección usan el vigente. Si el valor no cambia (solo el nombre), no se registra nada.
- Gastos fijos con la tarjeta: en Ajustes cada gasto fijo dice si se paga con el dinero libre o con la tarjeta y qué día lo cobran, desde el mes elegido (`medios` en la categoría: `{ desde, dia }`, `dia` null = dinero libre; los meses anteriores no cambian). `cargosFijos` los convierte en compras a 1 cuota **que no se guardan**: salen del valor de cada mes y se dan por pagadas el día de pago. Así no suman en los gastos del mes sino en la tarjeta del mes en que se paga. El cupo, la deuda y la pantalla Tarjeta usan solo lo ya cobrado (`cargadas`); el mes y la proyección, también lo que falta por cobrar (`previstas`). Solo se pregunta si usa tarjeta.
- Deudas (`d.deudas`: `nombre`, `valor`, `meses`, `inicio` = fecha del primer pago, `tasa` al mes o 0, `pagos`): plata prestada que se paga por meses. Están en «Planes» del menú junto a los ahorros, porque se comportan igual: `planDeuda` reparte lo que falta en los meses que quedan y se reajusta si se paga menos o más (con interés, cuota fija). La cuota se resta del dinero libre de su mes; un mes pasado sin pago cuenta 0; si se acaba el plazo, lo que falta cuenta completo en el mes de hoy. En Inicio y Futuro solo aparecen si hay alguna. No tienen que ver con el cupo de la tarjeta.
- Ajustes tiene cuatro pestañas: `#/ajustes` (ingresos y gastos), `/tarjeta`, `/diseno` y `/datos`. Solo se muestran valores; los campos aparecen al abrir una fila. Las rutas viejas (`/salario`, `/instalar`…) llevan a su pestaña (`pestanaDe` en `vistas.js`). En Tarjeta cada dato es una fila con su propio formulario, que lleva los demás datos ocultos porque `leerTarjeta` los pide todos.
- Día a día: lo que se gasta o llega una sola vez son los `extras` de cada mes, con `fecha` y `cat` (claves de `CATEGORIAS_DIA` en `datos.js`; la nota va en `nombre`, que puede ir vacío). Van en el mes de su fecha, que se crea si no existe (`anotar`). Se anotan en una hoja (`hojaAnotar`) que se abre desde Inicio, con las 3 categorías más usadas o con el botón + flotante: se elige la categoría y se guarda con el botón «Cargar», que queda a la vista sobre el teclado (`--teclado`). Si usa tarjeta, un gasto sale del dinero libre (un extra) o de la tarjeta (`anotarConTarjeta`: una compra normal, a 1 cuota si no se cambia; no está en los `extras`, así que no cuenta dos veces). El acceso directo del ícono abre `#/anotar` (`shortcuts` en el manifiesto).
- Inicio (`inicio` en `vistas.js`; `#/` es el mes actual y `#/mes/2026/11`, otro) junta lo que antes eran Inicio y Mes: un círculo con dos caras (`verCara` en `app.js`, no se guarda) y debajo una sola lista a la vez. En el centro va el dinero libre de todo el mes (no lo que toca por día); en el mes actual, con lo gastado hoy y el dibujo del tema o la imagen propia.
  - «En qué se va» (`circulo`): todo es lo que entró y cada color, a dónde se fue. Tocar una parte o su botón la pone en el centro y muestra su lista (`DETALLE`), donde se corrige, se marca y se elimina. Sin parte elegida se ve «Lo que sigue». La parte es `verParte`: se conserva al cambiar de mes y no se guarda. Los colores son `--s-*` y no los del tema, que se confunden al quedar juntos; al cambiarlos o el orden de `partesDelMes`, comprobar que dos vecinos se distingan también con daltonismo.
  - «Por días» (`reloj`): un pedazo por día y afuera un punto por clase de movimiento, de `calendario` en `datos.js`. Al tocar un día, arrastrar por el borde o usar las flechas se ve lo de ese día (`diaReloj`). Solo el borde (`.zona`) atrapa el dedo; el centro deja bajar la página. Un mes que no es el actual no tiene hoy: su centro y su lista son de todo el mes.
  - «Lo que sigue» (`loQueSigue` en `datos.js`): los 3 próximos pagos y la próxima plata que llega; los de este mes que pasaron sin marcarse van primero. Tocar uno abre su lista en su mes.
- Pantalla Tarjeta (`tarjeta` en `vistas.js`): responde cuándo se sale de la deuda. El dibujo de la tarjeta muestra el cupo y su parte usada; el control de los meses la vacía pago por pago (`pasosTarjeta` en `dominio.js`, solo mira: no registra pagos). Cada compra a cuotas es un aro partido en sus cuotas que avanza con el control. Lo demás (de una cuota, gastos fijos, pagadas y pagar todo hoy) va en secciones cerradas. `verTarjeta` en `app.js` guarda el paso y la compra elegida mientras se está en Tarjeta.
- Pantalla Planes (`planes` en `vistas.js`; `#/ahorros` y `#/deudas` llevan a la misma): un frasco por plan. Todos se llenan: los ahorros con lo ahorrado y las deudas con lo pagado (sin pagos, vacío). Las ideas van punteadas. El elegido muestra lo que falta, un control para probar otro valor al mes (`terminarCon` y `valoresAlMes` en `dominio.js`; no cambia el plan) y un botón que registra ese valor con fecha de hoy. Los cumplidos van cerrados al final. `verPlan` en `app.js` no se guarda.
- Futuro responde si alcanza la plata. Las montañas (`montes` en `vistas.js`) son el dinero libre de los 12 meses; bajo la línea no alcanza, y las banderas son los `hitos` de `datos.js` (cambios de valor, última cuota de la tarjeta, deudas y ahorros que terminan). Se toca o arrastra para ver un mes. «¿Y si compro algo?» usa `probarCompra` (`datos.js`), que proyecta con una compra que no se guarda: sin tarjeta, sale del dinero libre de este mes. La escala no cambia al probar. `verFuturo` en `app.js` no se guarda. «Lo que viene», «Mes a mes» y «Detalle» empiezan cerrados.
- Pantalla Calendario (`calendario` en `vistas.js`): responde qué falta pagar antes de que llegue plata. Arriba va esa suma (`hastaElPago` en `datos.js`: hasta el próximo salario, sin contar lo de ese mismo día; lo que pasó sin marcarse va aparte); en los meses que no son el de hoy, lo que entra y lo que sale. Se ve el mes de hoy o los demás con las flechas, del primero creado hasta un año después. Cada día lleva su valor corto (`corto` en `formato.js`: «80k», «2,4 M»): apagado ya pasó, resaltado falta, en `--magenta-texto` pasó sin marcarse y en verde entra. Debajo, una raya por movimiento con los colores `--s-*` del círculo de Inicio. La franja (`.tramo`) une hoy con el próximo pago y sigue en el mes siguiente si llega hasta allá. Al tocar un día se ve su semana, siempre abierta; lo que no tiene día va al final, cerrado (`.plegable`). Dos botones cambian entre el calendario y la gráfica (`barras`): una barra por día, hacia arriba lo que entra y hacia abajo todo lo que sale, con la misma escala; más clara si falta. Se toca un día o se arrastra el dedo. Lo que no tiene día no sale y se avisa. Es solo para consultar. Todo sale de `calendario` en `datos.js`, que pone cada cosa **en la fecha en que pasa**, no en el mes en que se gasta: el salario del 30 para enero sale en diciembre con `para`, así que no tiene por qué sumar lo mismo que el dinero libre. Las compras con la tarjeta van con `info` (no suman, solo llevan su raya); lo que sale es el pago de la tarjeta. Los gastos fijos se dan por pagados al llegar su día. El día tocado, el mes y la cara (`verDias` en `app.js`) no se guardan.
- `dia` en cada categoría: el día en que llega un ingreso o se paga un gasto con el dinero libre, opcional (`null` = un gasto sale bajo «sin día»; un ingreso, con el último pago del mes, como en `pagoDe`). Solo ubica en el calendario, no cambia cuentas y vale para todos los meses. El salario no lo usa (tiene `conf.pagos` y `fechas`) y los gastos con la tarjeta usan el de `medios`. Ahorros y deudas se repiten el día de su `inicio`; lo que se registra sale en su fecha real.
- Corregir lo anotado: se toca (con el lápiz `LAPIZ`) en «Día a día», en «Por días» y en Calendario, y abre la misma hoja. Las compras con la tarjeta del mes salen al final de «Día a día», sin sumarse, y llevan a su Editar.
- Los extras sin día (`fecha: null`) son los anotados antes de que se guardara el día; salen al final, bajo «Sin día». Los ingresos de una vez se ven en «Ingresos» del mes; «Día a día» es solo para gastos.
- Las categorías del salario llevan `pago` (0 o 1); las demás, `null`. Cambiar entre mensual y quincenal reemplaza esas categorías desde los próximos pagos.
- Cada cambio se aplica sobre una copia de las cuentas y solo se guarda si no hubo error (`cambiar` en `app.js`).
- Si cambia la forma de los datos: subir `VERSION` en `datos.js` y convertir las cuentas y copias anteriores en `leerCopia`.
- Temas: cada uno es un bloque de variables `[data-tema=…]` en `app.css`, más su nombre en `TEMAS` (`datos.js`).
  `dulce` y `dulce-noche` usan además dibujos propios (`img/dulce-*.svg`, sin fondo: lo pone `--cielo`); no usar personajes con marca registrada.
  `mascotas-todos` (La manada) es el diseño por defecto: sus dibujos son los de nombre base (`img/panel.svg`, `img/portada.svg`, `img/i-*.svg`…) y los demás temas los reemplazan con `content: url(...)`.
  `mascotas-gatos`, `mascotas-perro` y `mascotas-todos` comparten los íconos `img/i-*.svg` y los estilos `[data-tema^=mascotas]`; gatos y perro tienen sus escenas (`img/mascotas-gatos-*.svg`, `img/mascotas-perro-*.svg`). Son las mascotas de la casa (gata negra gordita de ojos verdes y bigotes blancos, gato blanco con manchas grises y perrito pincher).
  `neon` también tiene dibujos propios (`img/neon-*.svg`). Una cuenta o copia con un tema que ya no existe pasa a `mascotas-todos` (`leerCopia`).
  No poner colores sueltos. Los claros se listan también en `ponerTema` (`app.js`).
- Interfaz en español de Colombia. Debe verse bien desde 320 px de ancho.

## Comandos
```bash
npm test           # pruebas (Node 20 o superior)
npm run version    # SIEMPRE antes de subir: sin esto los celulares se quedan con la versión vieja
python -m http.server 8123 --bind 127.0.0.1   # probar en http://localhost:8123
```
En `localhost` no se activa el uso sin internet; para probarlo, abrir `http://127.0.0.1:8123`.

Si cambian las reglas en `main`, regenerar los casos de comparación desde la carpeta de la app de Python:
`python pwa/herramientas/generar_casos.py`.

## Publicación
GitHub Pages desde la rama `pwa`, carpeta raíz. Cada `git push` a `pwa` la actualiza sola.
