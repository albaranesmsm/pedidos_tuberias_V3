# Petición de materiales en Cloudflare (gratis)

Versión de la app que funciona en **Cloudflare Workers + D1**, en el plan
gratuito, como alternativa a Streamlit. La versión de Streamlit (`app.py` y
`core.py` en la carpeta superior) sigue intacta; esta carpeta es la nueva.

- La página de petición pide entrar con el **número de almacén** (4 cifras)
  y una **contraseña común a todos los almacenes**. Tras entrar, cada
  almacén ve solo los artículos que tiene permitidos, elige varios con sus
  cantidades y confirma el pedido entero de una vez. La sesión de almacén
  dura 12 horas.
- El panel de administración (`/admin`) pide entrar con **correo y
  contraseña**. Solo entran los correos que estén en la lista de
  administradores, cada uno con su contraseña. No hace falta ninguna
  cuenta de Google ni credenciales externas.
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
`0002_password_login.sql` (contraseñas y enlaces de activación) y
`0003_almacen_login.sql` (login de almacén: tabla `configuracion`,
contador de intentos y columna `grupo` en pedidos para agrupar las
líneas de un mismo pedido).

- **Con comandos** (opción B): dentro de esta carpeta, ejecuta
  `npx wrangler d1 migrations apply pedidos-tuberias --remote`
  (aplica todas las migraciones pendientes; la primera vez te pedirá
  iniciar sesión en Cloudflare en el navegador).
- **Sin comandos**: en el panel, abre tu base D1 → pestaña **Console**,
  pega el contenido de cada archivo de `migrations/` en orden y ejecútalo.

Si la base ya existía con las migraciones 0001 y 0002 aplicadas, solo
falta aplicar la 0003. Ojo: la 0003 se aplica **una sola vez** (su
`ALTER TABLE pedidos ADD COLUMN grupo` fallaría si se repite). Con
`wrangler d1 migrations apply` no hay problema: wrangler recuerda qué
migraciones ya aplicó y no las repite.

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

Eso es todo: el login de administradores con correo y contraseña no
necesita más secrets.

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

## Límites del plan gratuito

De sobra para esta app: 100.000 peticiones al día al Worker y una base D1
de 5 GB. La app no se duerme ni se pausa por falta de uso. Si algún día se
quedara corto, el salto de pago de Workers es de 5 $/mes, pero no debería
hacer falta.
