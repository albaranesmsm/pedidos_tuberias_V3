# Petición de materiales en Cloudflare (gratis)

Versión de la app que funciona en **Cloudflare Workers + D1**, en el plan
gratuito, como alternativa a Streamlit. La versión de Streamlit (`app.py` y
`core.py` en la carpeta superior) sigue intacta; esta carpeta es la nueva.

- La página de petición pide entrar con el **número de almacén** (4 cifras)
  y una **contraseña común a todos los almacenes**. Tras entrar, cada
  almacén ve solo los artículos que tiene permitidos, elige varios con sus
  cantidades y, antes de enviar, los comprueba en una **revisión tipo
  carrito** (solo referencia y cantidad por línea, editable con −/+ o
  escribiendo la cantidad, con botón eliminar por fila y totales; si el
  carrito queda vacío no se puede confirmar). La sesión de almacén
  dura 12 horas.
- El panel de administración (`/admin`) pide entrar con **correo y
  contraseña**. Solo entran los correos que estén en la lista de
  administradores, cada uno con su contraseña. No hace falta ninguna
  cuenta de Google ni credenciales externas.
- Al confirmarse un pedido se genera el **Excel del pedido** con el
  formato del antiguo `app.py` de `pedidos-materiales.v2` y se envía
  por **correo con el Excel adjunto** (vía Brevo, ver «Correo de los
  pedidos» más abajo).
- Cada pedido recibe un **código único** `MSM-AAAAMMDD-AAAA-NNNN`
  que aparece en la web, en el asunto y el cuerpo del correo y en el
  Excel, para poder seguirlo de principio a fin. El almacén puede
  ver el estado de sus pedidos en la pestaña **Mis pedidos** y abrir
  una **incidencia** sobre cualquiera de ellos (retraso, incidencia
  con el sistema, cancelar pedido u otras consultas, con correo y
  teléfono de contacto obligatorios), y el panel tiene un resumen de
  **salud** con las incidencias (correos que no han salido o han
  rebotado, pedidos sin confirmar, incidencias abiertas…). Ver
  «Trazabilidad, estados y confirmación del RPA» e «Incidencias del
  almacén».
- La web lleva el **logo de Mahou San Miguel** y los colores
  corporativos (rojo `#ED1C24`, blanco, negro y grises), sin
  dependencias externas: el logo va embebido en el código
  (`src/logo.js`, generado desde `assets/mahou-sanmiguel-logo.png`).
- La dirección de la app será algo como
  `https://pedidos-tuberias.<tu-subdominio>.workers.dev`. El dominio
  `workers.dev` es **gratis** y no hace falta comprar ningún dominio.

Cómo funciona el acceso de los almacenes:

- La contraseña común inicial se configura como secret
  `WAREHOUSE_PASSWORD` (ver paso 4); no va en el código ni en la base de
  datos. Un administrador puede cambiarla cuando quiera desde el panel
  (sección **Contraseña de almacenes**, mínimo 6 caracteres): se guarda su
  hash PBKDF2 en la tabla `configuracion` y a partir de ahí manda sobre el
  secret. La contraseña anterior deja de servir para entrar al momento;
  las sesiones ya abiertas siguen hasta que caduquen (12 horas).
- Tras 5 intentos fallidos seguidos para un almacén, ese almacén se
  bloquea 15 minutos. El mensaje de error es el mismo falle el almacén o
  la contraseña, para no revelar qué almacenes existen.
- El pedido se registra siempre para el almacén de la sesión; la página
  no puede pedir para otro almacén aunque se manipule.

Cómo funciona el acceso de los administradores:

- Cada administrador crea su contraseña (mínimo 10 caracteres) desde un
  **enlace de activación** de un solo uso que caduca a los 7 días. En la
  base de datos solo se guarda el hash de la contraseña (PBKDF2) y el
  hash del token del enlace, nunca los valores en claro.
- Tras 5 intentos fallidos seguidos, la cuenta se bloquea 15 minutos.
- Un superadministrador puede **restablecer** la contraseña de cualquier
  administrador desde el panel: eso invalida su contraseña anterior, sus
  sesiones abiertas y cualquier enlace anterior, y genera un enlace
  nuevo para pasarle.

## Qué necesitas

1. Una cuenta gratuita de Cloudflare.
2. El correo con el que entrarás tú como primer administrador
   (superadministrador).

No hace falta instalar nada si despliegas conectando GitHub (opción A).
La opción B usa comandos en tu ordenador.

## Paso 1. Crear la cuenta de Cloudflare

1. Entra en <https://dash.cloudflare.com/sign-up> y crea la cuenta gratuita.
2. Confirma el correo que te envíen.

## Paso 2. Crear la base de datos D1

1. En el panel de Cloudflare, ve a **Storage & Databases → D1 SQL Database**.
2. Pulsa **Create database**, ponle el nombre `pedidos-tuberias` y créala.
3. Copia el **Database ID** que aparece en su ficha.
4. Abre el archivo `wrangler.toml` de esta carpeta y sustituye el
   `database_id` por ese ID. Guarda y sube el cambio a GitHub.

## Paso 3. Crear las tablas (migraciones)

Las tablas se crean con los archivos de `migrations/`:
`0001_init.sql` (materiales, almacenes, pedidos, administradores),
`0002_password_login.sql` (contraseñas y enlaces de activación),
`0003_almacen_login.sql` (login de almacén: tabla `configuracion`,
contador de intentos y columna `grupo` en pedidos para agrupar las
líneas de un mismo pedido), `0004_correo_pedidos.sql` (columnas
`email_enviado_at` y `email_error` en pedidos para el envío por
correo), `0005_trazabilidad.sql` (código de pedido, seguimiento del
correo y del RPA, registro de códigos y tabla de eventos de
auditoría), `0006_oa_resultado_rpa.sql` (OA y resultado del RPA
por línea de pedido) y `0007_incidencias.sql` (tabla `incidencias`
con tipo, texto, contacto y estado de las que abre el almacén).

- **Con comandos** (opción B): dentro de esta carpeta, ejecuta
  `npx wrangler d1 migrations apply pedidos-tuberias --remote`
  (aplica todas las migraciones pendientes; la primera vez te pedirá
  iniciar sesión en Cloudflare en el navegador).
- **Sin comandos**: en el panel, abre tu base D1 → pestaña **Console**,
  pega el contenido de cada archivo de `migrations/` en orden y ejecútalo.

Si la base ya existía con las migraciones 0001 a 0006 aplicadas, solo
falta aplicar la 0007. Ojo: la 0003, la 0004, la 0005 y la 0006 se
aplican **una sola vez** (sus `ALTER TABLE pedidos ADD COLUMN ...`
fallarían si se repiten). Aplica cada migración **antes** de
desplegar la versión que la usa: el código nuevo guarda el código
de pedido, la OA y las incidencias en las columnas y tablas que
crean. Con `wrangler d1 migrations apply` no hay problema:
wrangler recuerda qué migraciones ya aplicó y no las repite.

La base empieza vacía: al entrar al panel crearás primero los almacenes y
después los materiales. Los datos de la versión Streamlit no se copian solos.

## Paso 4. Configurar los secrets imprescindibles

En el panel de Cloudflare: **Workers & Pages → pedidos-tuberias →
Settings → Variables and Secrets**. Añade como **Secret** (cifrado):

| Nombre | Valor |
| --- | --- |
| `SESSION_SECRET` | Una frase larga y aleatoria (mínimo 32 caracteres). Sirve para firmar las sesiones; si la cambias, todo el mundo tendrá que volver a entrar. |
| `WAREHOUSE_PASSWORD` | La contraseña común inicial de los almacenes, la que tecleará cada almacén junto a su número para entrar a pedir. No la escribas en el código ni en GitHub. Después se puede cambiar desde el panel (sección **Contraseña de almacenes**) sin tocar este secret. |

Con comandos sería `npx wrangler secret put SESSION_SECRET` y
`npx wrangler secret put WAREHOUSE_PASSWORD`.

Eso es todo para entrar: el login de administradores con correo y
contraseña no necesita más secrets. Para que los pedidos se envíen
por correo hacen falta además las variables de la sección «Correo de
los pedidos» (`BREVO_API_KEY` como secret y `EMAIL_FROM`); sin ellas
los pedidos se registran igual y quedan en estado **pendiente**.

## Paso 5. Desplegar la app

### Opción A: conectando GitHub (recomendada)

1. En Cloudflare, ve a **Workers & Pages → Create → Workers → Import a repository**
   (o «Connect to Git»).
2. Autoriza tu cuenta de GitHub y elige el repositorio `pedidos_tuberias_V3`.
3. En la configuración de compilación indica:
   - **Root directory** (directorio raíz): `cloudflare`
   - **Deploy command**: `npx wrangler deploy`
4. Despliega. Al terminar verás la dirección de tu app,
   `https://pedidos-tuberias.<tu-subdominio>.workers.dev`.

A partir de ahí, cada cambio que subas a GitHub se desplegará solo.
Ojo: desplegar con `wrangler deploy` no borra los secrets ya guardados.

### Opción B: con comandos desde tu ordenador

Necesitas Node.js instalado. Dentro de esta carpeta:

```bash
npx wrangler login
npx wrangler deploy
```

## Paso 6. Crear tu contraseña de superadministrador

La primera vez todavía no hay nadie que pueda invitarte desde el panel,
así que tu enlace de activación inicial se genera a mano una sola vez:

1. Asegúrate de que tu correo está en la tabla `admins` como
   superadministrador. Si la base es nueva, en la consola D1 (o con
   `npx wrangler d1 execute pedidos-tuberias --remote --command "..."`):

   ```sql
   INSERT INTO admins (email, role, created_at)
   VALUES ('tu-correo@ejemplo.com', 'superadmin', datetime('now'))
   ON CONFLICT(email) DO UPDATE SET role = 'superadmin';
   ```

2. Genera un token aleatorio y su hash. Con Node.js en tu ordenador:

   ```bash
   node -e "const c=require('crypto');const t=c.randomBytes(32).toString('base64url');console.log('token:',t);console.log('hash :',c.createHash('sha256').update(t).digest('hex'))"
   ```

3. Guarda **solo el hash** en la base de datos, con caducidad de 7 días:

   ```sql
   UPDATE admins
   SET setup_token_hash = 'EL_HASH_QUE_SALIO',
       setup_expires = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+7 days'),
       failed_attempts = 0,
       locked_until = NULL
   WHERE email = 'tu-correo@ejemplo.com';
   ```

4. Abre en el navegador tu enlace de activación, con el token en claro:

   ```
   https://pedidos-tuberias.<tu-subdominio>.workers.dev/auth/setup?token=EL_TOKEN_QUE_SALIO
   ```

5. Crea tu contraseña y entrarás directamente al panel como
   superadministrador. El enlace deja de servir en cuanto lo usas.

## Paso 7. Dar de alta a los demás administradores

1. En el panel, sección **Administradores**, escribe el correo de la
   persona y elige el rol:
   - **Administrador**: gestiona materiales, almacenes, disclaimer, pedidos
     y la contraseña común de almacenes.
   - **Superadministrador**: además puede añadir o quitar administradores
     y restablecer contraseñas.
2. Al añadirla, el panel te muestra su **enlace de activación**. Cópialo
   y pásaselo (por ejemplo, por WhatsApp o correo). Caduca en 7 días,
   solo sirve una vez y solo se muestra en ese momento; si se pierde,
   genera otro con el botón de la tabla.
3. Esa persona abre el enlace, crea su contraseña y ya puede entrar en
   `/admin` con su correo y contraseña.
4. Si alguien olvida su contraseña, pulsa **Restablecer contraseña** en
   su fila y pásale el enlace nuevo. Su contraseña anterior y sus
   sesiones abiertas dejan de funcionar al momento.
5. Si hay que quitarle el acceso a alguien, elimínalo de la lista y
   dejará de poder entrar al momento, aunque tenga la sesión abierta.

También puedes restablecer tu propia contraseña desde tu fila: copia el
enlace que se muestra y ábrelo, porque tu sesión actual se cerrará.

## Correo de los pedidos, Excel y reglas de proveedor/OB

Es la funcionalidad del antiguo `app.py` de `pedidos-materiales.v2`,
recuperada en el Worker:

**Reglas de proveedor y OB por almacén** (`src/reglas.js`). Cada
artículo guarda su proveedor y su OB por defecto en la tabla de
materiales. Al pedir:

- Si el proveedor por defecto es `13161`, el artículo no está en la
  lista de artículos sin cambio (`1600911`, `1602852`, `1600043`,
  `1600055`, `1600053`, `1602086`, `1600050`) y el almacén es uno de
  los especiales (`8005`, `8021`, `8720`, `8722`, `8753`, `8793`,
  `8795`, `8796`, `8798`, `8801`), el proveedor pasa a ser `564689`.
- Si el proveedor final es `564689` y el OB es `14001931`, el OB pasa
  a ser `14002291`.

El catálogo que ve cada almacén ya muestra el proveedor y el OB
efectivos para él, y el pedido guarda esos valores finales.

**Excel del pedido** (`src/excel.js`, sin dependencias). Hoja
«Pedido» protegida con contraseña, archivo
`TubQuim_{almacen}_{fecha}_{codigo}.xlsx` y columnas del antiguo:
`Fecha solicitud | OB | Comprador | LM aux | Cód Prov | Proveedor |
Suc/planta | Dir entr | Nº artículo | Descripción | Autorizar cant`.
Solo esas 11 columnas (A-K): el código de pedido **no va en el Excel
en ninguna columna** (va en el asunto y el cuerpo del correo y en el
nombre del archivo; en pedidos antiguos sin código el archivo se
llama como antes, `TubQuim_{almacen}_{fecha}.xlsx`). Así no choca
con el Excel de respuesta del RPA P174, que escribe en la columna L
«OA» el número de OA generado por línea y en la M «Resultado» si se
creó («OK» o el error).
con `Comprador=2668838`, `LM aux=00004014` (texto, con sus ceros),
`Suc/planta=8040`, `Proveedor` vacío y la fecha como fecha de Excel
con formato `yyyy-mm-dd`. La contraseña de la hoja es la del antiguo
`app.py`; se puede cambiar con la variable `EXCEL_PASSWORD` del
Worker (si se pone vacía, la hoja va sin proteger).

**Envío por correo** (`src/correo.js`, API de Brevo). Al confirmarse
el pedido se envía un correo con el Excel adjunto, asunto «Pedido
{codigo_pedido} · Almacén {almacen} - {descripcion}» y el cuerpo con
el código de pedido, el resumen de líneas y la petición de que la
confirmación indique ese código. El envío lleva `replyTo`
(`EMAIL_REPLY_TO`, o el remitente por defecto) para que la respuesta
del RPA vuelva al buzón de pedidos. Se guarda el `messageId` que
devuelve Brevo (`email_message_id`) para poder asociar después los
eventos de entrega o rebote del webhook. Variables del Worker:

| Nombre | Tipo | Valor |
| --- | --- | --- |
| `BREVO_API_KEY` | Secret | Clave de API de tu cuenta de Brevo. |
| `EMAIL_FROM` | Variable | Correo remitente, verificado como remitente en Brevo. |
| `EMAIL_FROM_NAME` | Variable | Nombre del remitente (por defecto «Petición de Materiales»). |
| `EMAIL_TO` | Variable | Destinatario por defecto. Si no se pone, los pedidos van a `dvictoresg@mahou-sanmiguel.com`. |
| `EMAIL_REPLY_TO` | Variable | Buzón al que deben volver las respuestas (la confirmación del RPA). Por defecto, el propio `EMAIL_FROM`. |
| `EXCEL_PASSWORD` | Variable | Contraseña de protección de la hoja del Excel (opcional; vacía = sin protección). |

El destinatario también se puede cambiar desde el panel (sección
**Correo de pedidos**); el guardado ahí manda sobre `EMAIL_TO`. En
la misma sección se configura el **correo de incidencias**
(`configuracion.email_incidencias`): a dónde se avisa cuando un
almacén abre una incidencia; si se deja vacío se usa el
destinatario de los pedidos.

En el panel, cada pedido tiene botones **Reenviar correo** y
**Descargar Excel**; el reenvío regenera el Excel desde las líneas
guardadas (con el proveedor y el OB finales) y actualiza estado,
fecha, `messageId` y motivo. Al almacén solo se le dice si el correo
se envió o quedó pendiente, sin detalles técnicos.

Para enviar de verdad solo falta: aplicar las migraciones `0004`,
`0005`, `0006` y `0007`, crear la cuenta de Brevo, verificar el remitente
`EMAIL_FROM` y guardar el secret `BREVO_API_KEY` en el Worker.

## Trazabilidad, estados y confirmación del RPA

**Código de pedido** (`src/trazabilidad.js`). Al confirmarse, cada
pedido recibe un código único `MSM-AAAAMMDD-AAAA-NNNN`: día en
Europe/Madrid, código del almacén y secuencia diaria de ese almacén
con relleno a 4 dígitos (por ejemplo `MSM-20261211-8040-0001`). La
unicidad la garantiza la tabla `pedido_codigos` (clave primaria en
el código): si dos pedidos entran a la vez y colisionan, el Worker
reintenta con el siguiente número. El código se muestra en la
pantalla de éxito y en **Mis pedidos**, en el panel, en el asunto y
el cuerpo del correo y en el nombre del archivo Excel (dentro del
Excel no va, que conserva solo sus 11 columnas). Los pedidos
anteriores a la migración `0005` no tienen
código y la web muestra su grupo corto, como hasta ahora.

**Estados visibles** (los mismos en la web del almacén y en el
panel, con etiqueta de color y explicación):

| Estado | Color | Significado |
| --- | --- | --- |
| Pendiente de envío | gris | Registrado; el correo aún no ha salido. |
| Enviado | azul | Brevo aceptó el correo; esperando confirmación. |
| Entregado | verde | Brevo confirmó la entrega en el buzón destino. |
| Incidencia de correo | rojo | Rebote, bloqueo o spam según el webhook de Brevo. |
| Confirmado | verde | El RPA ejecutó la orden correctamente. |
| Incidencia | rojo | El RPA devolvió una incidencia (con su detalle). |

Todo lo que le pasa a un pedido queda auditado en la tabla
`pedido_eventos` (`creado`, `correo_enviado`, `correo_error`,
`correo_entregado`, `correo_rebotado`, `rpa_confirmado`,
`rpa_incidencia`, `reenviado`), incluidos los eventos del webhook
que no se pudieron asociar a ningún pedido.

**Webhook de Brevo** (`POST /api/brevo/webhook`). Para saber si el
correo llegó de verdad o rebotó hay que configurar en Brevo un
webhook transaccional:

1. Genera un token largo y aleatorio y guárdalo en el Worker como
   secret `BREVO_WEBHOOK_TOKEN`.
2. En Brevo, ve a **Settings → Webhooks** (o **Transactional →
   Settings → Webhook**) y crea un webhook con la URL
   `https://<tu-app>.workers.dev/api/brevo/webhook?token=EL_TOKEN`
   (también se acepta el token en la cabecera `X-Brevo-Token` o como
   `Authorization: Bearer`, si tu configuración lo permite).
3. Marca los eventos `delivered`, `hard_bounce`, `soft_bounce`,
   `blocked`, `spam`, `invalid_email` y `error`.

El Worker localiza el pedido por el `message-id` del evento (acepta
las variantes `message-id`, `messageId`, `message_id`…) y lo pasa a
**entregado** (guardando `email_entregado_at`) o a **incidencia de
correo** con el motivo. Con el token válido responde 200 aunque no
encuentre el pedido, para que Brevo no reintente el aviso; sin
`BREVO_WEBHOOK_TOKEN` configurado responde 503 y con token erróneo
401.

**Confirmación del RPA.** Cuando el correo de pedidos vaya al RPA
de la compañía, este devolverá un correo de confirmación con el OK
o las incidencias. La app ya guarda el resultado
(`rpa_estado`, `rpa_detalle`, `rpa_at`) y lo muestra al almacén en
**Mis pedidos** y en el panel. Hoy se puede registrar de tres formas:

- **A mano desde el panel**: botones **Marcar confirmado** y
  **Marcar incidencia** en cada pedido (con detalle opcional), para
  cuando llegue el correo del RPA a la bandeja de siempre.
- **Por HTTP**: `POST /api/rpa/confirmacion` con cabecera
  `X-RPA-Token` (secret `RPA_WEBHOOK_TOKEN` del Worker) y cuerpo
  `{ "codigo_pedido": "MSM-...", "resultado": "ok" }` o
  `{ "codigo_pedido": "MSM-...", "resultado": "incidencia",
  "detalle": "..." }`. Sirve si el RPA o un sistema intermedio
  puede llamar por HTTP al terminar.
- **Procesando el correo de respuesta**:
  `POST /api/admin/rpa/procesar-correo` (solo admin) con
  `{ "from": ..., "subject": ..., "body": ..., "adjuntos": [...] }`
  analiza el correo del RPA P174 y aplica el resultado si localiza
  el pedido por su código. Es el lector descrito justo debajo.

**Respuesta del RPA P174** (`src/rpa-correo.js`). Formatos reales
del automatismo «P174. OAs pedidos materiales operaciones de venta»
(remitente `robot1@mahou-sanmiguel.com`, «Sistema RPA»):

- Asunto: «P174. OAs pedidos materiales operaciones de venta |
  Res...» (se aceptan variantes con ese prefijo; también basta el
  remitente para reconocerlo).
- Éxito: «El automatismo de P174. OAs pedidos materiales
  operaciones de venta ha finalizado de forma exitosa. Se adjunta
  el fichero modificado tras el tratamiento de todas las líneas
  con el resultado de la ejecución automática.»
- Incidencias: «El automatismo P174. OAs pedidos materiales
  operaciones de venta ha finalizado y se han encontrado un total
  de N incidencia/s. Se adjunta el fichero modificado...».
- Adjunto de respuesta, p. ej.
  `22102026_112945_TubQuim_8021_2026-10-22_Respuesta.xlsx`
  (fecha_hora_TubQuim_almacén_fecha_Respuesta.xlsx). Dentro, el RPA
  escribe por línea la columna L **«OA»** (número de OA generado,
  p. ej. `14131995`; puede repetirse en varias líneas y cambiar
  según proveedor/OB) y la M **«Resultado»** («OK» o el error de
  que no se ha creado). La OA es el dato que realmente interesa al
  usuario: se guarda por línea (`oa`, `resultado_rpa`, migración
  `0006`) y se muestra en **Mis pedidos** y en el panel.

Cómo se localiza el pedido al procesar el correo: por el código
`MSM-AAAAMMDD-AAAA-NNNN` si aparece en el asunto, el cuerpo o el
nombre del adjunto (nuestro Excel saliente se llama
`TubQuim_{almacen}_{fecha}_{codigo}.xlsx`, así que el adjunto de
respuesta puede traerlo). Si no hay código pero el adjunto trae el
almacén (patrón `TubQuim_AAAA_`), no se aplica nada a ciegas: el
endpoint devuelve los pedidos recientes de ese almacén sin
confirmación como candidatos para marcar el correcto a mano.

Si además se pasan las filas del Excel de respuesta ya extraídas
(`filas_respuesta: [{ "codigo_articulo": ..., "oa": ...,
"resultado": ... }]`, columnas I, L y M del adjunto), se guarda la
OA y el resultado en cada línea del pedido localizado y el
veredicto sale de ellas: **confirmado** solo si todas las líneas
están «OK» y con OA; **incidencia** si alguna no está OK, no tiene
OA o no viene en la respuesta.

Qué falta para automatizar la lectura de la bandeja: acceso al
buzón que reciba las respuestas del RPA. El envío ya lleva
`replyTo` al buzón de pedidos (`EMAIL_REPLY_TO` o `EMAIL_FROM`),
pero la app hoy no puede leer ese buzón. Cuando se decida, las vías
son:

1. **Revisión automática de la bandeja de confirmaciones**: un
   proceso periódico que lea el buzón donde el RPA responde (Gmail
   API con OAuth de la cuenta de pedidos, o un buzón dedicado para
   confirmaciones), abra el XLSX adjunto, extraiga de cada fila las
   columnas I («Nº artículo»), L («OA») y M («Resultado») y llame a
   `POST /api/admin/rpa/procesar-correo` con el correo y esas
   `filas_respuesta` (o a `POST /api/rpa/confirmacion` si solo se
   quiere el OK/incidencia). Reprocesar el mismo correo es seguro:
   no duplica eventos.
2. **El webhook HTTP**, si el RPA o la plataforma que lo aloja
   puede hacer una llamada HTTP al terminar cada orden (la opción
   más limpia: el código de pedido va en el asunto y en el nombre
   del archivo).
3. **Brevo inbound parsing** con dominio propio: si algún día la
   app tiene un dominio en Cloudflare/Brevo, las respuestas del RPA
   podrían llegar a una dirección de ese dominio y Brevo las
   reenviaría por webhook a un endpoint parecido al de confirmación.

**Salud y alertas.** El panel abre con un resumen de incidencias:
pedidos pendientes sin enviar, con error de correo, rebotados,
incidencias del RPA, incidencias abiertas por los almacenes y
enviados sin confirmación del RPA de más de
48 horas, con la lista de pedidos afectados y sus acciones
(reenviar, descargar Excel, marcar respuesta RPA). El mismo informe
está en `GET /api/admin/salud` (contadores y pedidos por categoría)
para poder programar una revisión diaria externa que avise si hay
algo en esas listas; de momento no hay cron dentro del Worker.

**Mis pedidos.** Con su sesión, cada almacén ve en la pestaña
**Mis pedidos** solo sus pedidos, agrupados por código, con fecha,
líneas, unidades, estado con su explicación, la OA generada por el
RPA cuando la hay, el detalle del RPA si lo hay y una etiqueta si
tiene una incidencia abierta; el botón **Ver
detalle** despliega las líneas con su OA y resultado por línea. Por API:
`GET /api/almacen/pedidos` y `GET /api/almacen/pedidos/:codigo`
(404 si el código es de otro almacén).

## Incidencias del almacén

Desde **Mis pedidos**, cada pedido tiene un botón **Abrir
incidencia** con cuatro motivos cerrados: **Retraso en el pedido**,
**Incidencia con el sistema**, **Cancelar pedido** y **Otras
consultas** (esta última con un texto obligatorio de máximo 50
caracteres y contador; en el resto de motivos el texto se rechaza
si viene). Siempre se piden **correo y teléfono de contacto**
obligatorios y validados (formato de correo; teléfono español de 9
dígitos admitiendo prefijo `+34`/`0034` y espacios).

Al enviarla (`POST /api/almacen/pedidos/:codigo/incidencias`, solo
pedidos del almacén de la sesión; 404 si es de otro) la incidencia
se guarda en la tabla `incidencias` (migración `0007`, estado
`abierta`, evento `incidencia_usuario` en `pedido_eventos`) y se
avisa por correo vía Brevo, sin adjunto, al destinatario de
incidencias configurado en el panel (sección **Correo de pedidos**;
vacío = destinatario de pedidos, por defecto
`dvictoresg@mahou-sanmiguel.com`), **en copia (CC) al correo de
contacto** y con ese correo como `replyTo`. El aviso lleva toda la
información: código de pedido, almacén (código y descripción), tipo
de incidencia, texto si hay, correo y teléfono de contacto, fechas
de la incidencia y del pedido, y las líneas con referencia y
cantidad. Si el correo falla, la incidencia queda registrada
igualmente, el almacén recibe un mensaje honesto sin detalles
técnicos y el motivo queda en `email_error`.

En el panel, la sección **Incidencias** lista las abiertas primero
(fecha, pedido, almacén, tipo, texto, contacto, estado y si el
aviso salió) con botón **Marcar resuelta**
(`POST /api/admin/incidencias/:id/resolver`, idempotente). Las
abiertas también cuentan en la salud (`incidencias_abiertas` en
`GET /api/admin/salud`, con la lista y los pedidos afectados).

## Opción futura: entrar con Google

El código conserva el login con Google (OIDC), desactivado por defecto.
Para activarlo algún día haría falta crear credenciales OAuth en Google
Cloud (URI de redirección `https://<tu-app>.workers.dev/auth/callback`)
y configurar en Cloudflare los secrets `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET` e `INITIAL_ADMIN_EMAIL`, además de la variable
`AUTH_GOOGLE_ENABLED=true`. Entonces aparecerá también el botón
«Entrar con Google» en `/admin`. Los administradores seguirían siendo
los de la lista, entren por el método que entren.

## Desarrollo y tests en local

```bash
npm test          # tests de lógica, sesión, contraseñas y router (no instala nada)
npm run dev       # servidor local con wrangler (npx)
```

Para probar en local crea un archivo `.dev.vars` en esta carpeta
(está en `.gitignore`, no se sube a GitHub):

```
SESSION_SECRET=una-frase-larga-de-prueba
WAREHOUSE_PASSWORD=una-clave-de-almacen-de-prueba
```

Y crea la base local con `npx wrangler d1 migrations apply pedidos-tuberias --local`,
siguiendo después el paso 6 contra la base local (`--local` en vez de
`--remote`) para generar tu enlace de activación.

## Nota para quien toque la API

- `GET /api/catalog` y `POST /api/orders` exigen sesión de almacén
  (cookie `almacen_session`, creada por `POST /api/almacen/login`).
- El pedido nuevo es `POST /api/orders` con
  `{ "lineas": [{ "codigo": "...", "cantidad": 10 }, ...] }` (1 a 50
  líneas, sin artículos repetidos). Si una línea falla no se registra
  ninguna. Todas las filas comparten el mismo `grupo`.
- Se sigue aceptando el formato antiguo de una línea
  `{ "codigo_material": "...", "cantidad": 10 }`, pero el campo
  `almacen` del cuerpo se ignora: manda el almacén de la sesión.
- `GET /api/catalog` devuelve el proveedor y el OB efectivos para el
  almacén de la sesión, y la respuesta de `POST /api/orders` trae las
  líneas con esos valores finales, el `codigo_pedido`, el `estado`
  (`enviado` o `pendiente`), el `estado_visible` con su etiqueta y
  descripción, `correo_enviado` y un `mensaje` para enseñar al
  almacén.
- `GET /api/almacen/pedidos` lista los pedidos del almacén de la
  sesión agrupados por código y con su estado visible (incluido
  `incidencia_abierta`/`incidencias_abiertas`);
  `GET /api/almacen/pedidos/:codigo` da el detalle con líneas.
- `POST /api/almacen/pedidos/:codigo/incidencias` abre una
  incidencia `{ "tipo": "retraso|sistema|cancelar|otras",
  "texto": "...", "contacto_email": "...",
  "contacto_telefono": "..." }` (texto solo en `otras`, obligatorio
  y máximo 50 caracteres; contacto siempre obligatorio). Responde
  201 con la incidencia, `correo_enviado` y un `mensaje`.
- Integraciones con token: `POST /api/brevo/webhook` (secret
  `BREVO_WEBHOOK_TOKEN`) y `POST /api/rpa/confirmacion` (secret
  `RPA_WEBHOOK_TOKEN`, cabecera `X-RPA-Token`). Sin el secret
  configurado responden 503; con token erróneo, 401.
- En el panel: `GET`/`POST /api/admin/correo-destinatario` lee y
  cambia el destinatario de pedidos,
  `GET`/`POST /api/admin/correo-incidencias` el de incidencias
  (vacío = el de pedidos), `GET /api/admin/incidencias` las lista y
  `POST /api/admin/incidencias/:id/resolver` marca una resuelta, `POST /api/admin/pedidos/:grupo/reenviar`
  reenvía el correo de un pedido,
  `GET /api/admin/pedidos/:grupo/excel` descarga su Excel,
  `POST /api/admin/pedidos/:grupo/rpa` marca a mano la respuesta del
  RPA, `POST /api/admin/rpa/procesar-correo` analiza un correo de
  respuesta del RPA P174 (con `filas_respuesta` opcionales del Excel
  adjunto) y aplica resultado y OA por línea si localiza el pedido,
  y `GET /api/admin/salud` da el informe de incidencias.

## Límites del plan gratuito

De sobra para esta app: 100.000 peticiones al día al Worker y una base D1
de 5 GB. La app no se duerme ni se pausa por falta de uso. Si algún día se
quedara corto, el salto de pago de Workers es de 5 $/mes, pero no debería
hacer falta.
