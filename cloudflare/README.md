# Petición de materiales en Cloudflare (gratis)

Versión de la app que funciona en **Cloudflare Workers + D1**, en el plan
gratuito, como alternativa a Streamlit. La versión de Streamlit (`app.py` y
`core.py` en la carpeta superior) sigue intacta; esta carpeta es la nueva.

- La página de petición es pública: cualquiera con el enlace puede pedir.
- El panel de administración (`/admin`) pide entrar con una **cuenta de
  Google**. Solo entran los correos que estén en la lista de administradores.
  Puede haber varios administradores, cada uno con su cuenta.
- La dirección de la app será algo como
  `https://pedidos-tuberias.<tu-subdominio>.workers.dev`. El dominio
  `workers.dev` es **gratis** y no hace falta comprar ningún dominio.

## Qué necesitas

1. Una cuenta gratuita de Cloudflare.
2. Una cuenta de Google (la tuya) para crear las credenciales de acceso.
3. El correo de Google con el que entrarás tú como primer administrador.

No hace falta instalar nada si despliegas conectando GitHub (opción A).
La opción B usa comandos en tu ordenador.

## Paso 1. Crear la cuenta de Cloudflare

1. Entra en <https://dash.cloudflare.com/sign-up> y crea la cuenta gratuita.
2. Confirma el correo que te envíen.

## Paso 2. Crear la base de datos D1

1. En el panel de Cloudflare, ve a **Storage & Databases → D1 SQL Database**.
2. Pulsa **Create database**, ponle el nombre `pedidos-tuberias` y créala.
3. Copia el **Database ID** que aparece en su ficha.
4. Abre el archivo `wrangler.toml` de esta carpeta y sustituye
   `PON_AQUI_EL_ID_DE_TU_BASE_D1` por ese ID. Guarda y sube el cambio a GitHub.

## Paso 3. Crear las tablas (migración)

Las tablas se crean con el archivo `migrations/0001_init.sql`.

- **Con comandos** (opción B): dentro de esta carpeta, ejecuta
  `npx wrangler d1 migrations apply pedidos-tuberias --remote`
  (la primera vez te pedirá iniciar sesión en Cloudflare en el navegador).
- **Sin comandos**: en el panel, abre tu base D1 → pestaña **Console**,
  pega el contenido de `migrations/0001_init.sql` y ejecútalo.

La base empieza vacía: al entrar al panel crearás primero los almacenes y
después los materiales. Los datos de la versión Streamlit no se copian solos.

## Paso 4. Desplegar la app

### Opción A: conectando GitHub (recomendada)

1. En Cloudflare, ve a **Workers & Pages → Create → Workers → Import a repository**
   (o «Connect to Git»).
2. Autoriza tu cuenta de GitHub y elige el repositorio `pedidos_tuberias_V3`.
3. En la configuración de compilación indica:
   - **Root directory** (directorio raíz): `cloudflare`
   - **Deploy command**: `npx wrangler deploy`
4. Despliega. Al terminar verás la dirección de tu app,
   `https://pedidos-tuberias.<tu-subdominio>.workers.dev`. Guárdala: la
   necesitas en el paso siguiente.

A partir de ahí, cada cambio que subas a GitHub se desplegará solo.

### Opción B: con comandos desde tu ordenador

Necesitas Node.js instalado. Dentro de esta carpeta:

```bash
npx wrangler login
npx wrangler deploy
```

## Paso 5. Crear las credenciales de Google

Esto permite que los administradores entren con su cuenta de Google.

1. Entra en <https://console.cloud.google.com> con tu cuenta de Google.
2. Crea un proyecto nuevo (arriba, selector de proyecto → **Nuevo proyecto**),
   por ejemplo «Pedidos tuberías».
3. Ve a **APIs y servicios → Pantalla de consentimiento de OAuth**:
   - Tipo de usuario: **Externo**.
   - Nombre de la aplicación: «Petición de materiales».
   - Correos de asistencia y de contacto: el tuyo.
   - Guarda. No hace falta añadir permisos especiales ni publicar nada más;
     si te pide añadir usuarios de prueba, añade tu correo y el de los
     administradores que vayan a entrar.
4. Ve a **APIs y servicios → Credenciales → Crear credenciales →
   ID de cliente de OAuth**:
   - Tipo de aplicación: **Aplicación web**.
   - Nombre: «Pedidos tuberías».
   - **URI de redireccionamiento autorizado**: la dirección de tu app
     seguida de `/auth/callback`. Por ejemplo:
     `https://pedidos-tuberias.<tu-subdominio>.workers.dev/auth/callback`
5. Al crearla, Google te dará un **ID de cliente** y un **secreto de cliente**.
   Guárdalos para el paso siguiente. No los subas a GitHub.

## Paso 6. Configurar los secrets en Cloudflare

En el panel de Cloudflare: **Workers & Pages → pedidos-tuberias →
Settings → Variables and Secrets**. Añade estas cuatro variables como
**Secret** (cifradas):

| Nombre | Valor |
| --- | --- |
| `GOOGLE_CLIENT_ID` | El ID de cliente de Google del paso 5 |
| `GOOGLE_CLIENT_SECRET` | El secreto de cliente de Google del paso 5 |
| `SESSION_SECRET` | Una frase larga y aleatoria inventada por ti (mínimo 32 caracteres). Sirve para firmar las sesiones; si la cambias, todo el mundo tendrá que volver a entrar. |
| `INITIAL_ADMIN_EMAIL` | Tu correo de Google. Al entrar por primera vez quedarás como superadministrador. |

Con comandos sería `npx wrangler secret put GOOGLE_CLIENT_ID`, etc.,
uno por cada nombre.

Después de guardar los secrets, vuelve a desplegar (en GitHub basta con
subir cualquier cambio, o pulsa **Retry deployment** / ejecuta
`npx wrangler deploy`).

## Paso 7. Entrar y dar de alta a los demás administradores

1. Abre `https://pedidos-tuberias.<tu-subdominio>.workers.dev/admin`.
2. Pulsa **Entrar con Google** y elige la cuenta cuyo correo pusiste en
   `INITIAL_ADMIN_EMAIL`. Entrarás como **superadministrador**.
3. Crea los almacenes y los materiales, y escribe el disclaimer.
4. Para añadir a otra persona: sección **Administradores** → escribe su
   correo de Google y elige el rol:
   - **Administrador**: gestiona materiales, almacenes, disclaimer y pedidos.
   - **Superadministrador**: además puede añadir o quitar administradores.
5. Esa persona ya puede entrar en `/admin` con su cuenta de Google.
   Si un día hay que quitarle el acceso, elimínala de la lista y dejará de
   poder entrar al momento, aunque tenga la sesión abierta.

## Desarrollo y tests en local

```bash
npm test          # tests de lógica, sesión y router (no instala nada)
npm run dev       # servidor local con wrangler (npx)
```

Para probar el login en local crea un archivo `.dev.vars` en esta carpeta
(está en `.gitignore`, no se sube a GitHub) con tus valores de prueba:

```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
SESSION_SECRET=una-frase-larga-de-prueba
INITIAL_ADMIN_EMAIL=tu-correo@gmail.com
```

Y añade `http://localhost:8787/auth/callback` como URI de redireccionamiento
en las credenciales de Google si quieres probar el acceso en local.

## Límites del plan gratuito

De sobra para esta app: 100.000 peticiones al día al Worker y una base D1
de 5 GB. La app no se duerme ni se pausa por falta de uso. Si algún día se
quedara corto, el salto de pago de Workers es de 5 $/mes, pero no debería
hacer falta.
