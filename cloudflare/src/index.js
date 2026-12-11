// Worker principal: router y API JSON sobre Cloudflare D1 (binding DB).
//
// Público (con sesión de almacén: nº de almacén + contraseña común):
//   GET  /                 página de petición de materiales
//   POST /api/almacen/login    entra con { almacen, password }
//   POST /api/almacen/logout   cierra la sesión de almacén
//   GET  /api/almacen/sesion   almacén de la sesión o 401
//   GET  /api/catalog      materiales permitidos para ese almacén y
//                          disclaimer, con el proveedor/OB efectivos
//                          para ese almacén (reglas del antiguo app.py)
//   POST /api/orders       registra un pedido de varias líneas
//                          { lineas: [{ codigo, cantidad }, ...] }; el
//                          almacén sale de la sesión, nunca del cuerpo.
//                          Se acepta también el formato antiguo de una
//                          línea { codigo_material, cantidad }. Cada
//                          pedido recibe un código único legible
//                          MSM-AAAAMMDD-AAAA-NNNN (trazabilidad en web,
//                          correo y Excel). Al registrarlo genera el
//                          Excel y lo envía por correo (Brevo) si está
//                          configurado: 'enviado' si sale, 'pendiente'
//                          si no; el webhook de Brevo lo pasa después a
//                          'entregado' o 'incidencia_correo'.
//   GET  /api/almacen/pedidos          sus pedidos agrupados y su estado
//   GET  /api/almacen/pedidos/:codigo  detalle con líneas de uno suyo
//   POST /api/almacen/pedidos/:codigo/incidencias
//                                      abre una incidencia sobre uno
//                                      suyo { tipo, texto?,
//                                      contacto_email,
//                                      contacto_telefono }: tipo
//                                      cerrado (retraso, sistema,
//                                      cancelar, otras), texto solo
//                                      en 'otras' (obligatorio, máx.
//                                      50 caracteres; en el resto de
//                                      tipos se rechaza si viene) y
//                                      correo y teléfono de contacto
//                                      obligatorios y validados.
//                                      Se guarda y se avisa por correo
//                                      al destinatario de incidencias.
//
// Integraciones (con token, sin sesión):
//   POST /api/brevo/webhook     eventos de entrega/rebote de Brevo
//                               (token BREVO_WEBHOOK_TOKEN)
//   POST /api/rpa/confirmacion  respuesta del RPA { codigo_pedido,
//                               resultado: 'ok'|'incidencia', detalle? }
//                               (token RPA_WEBHOOK_TOKEN en X-RPA-Token)
//
// Administradores (sesión + fila en la tabla admins):
//   GET    /admin
//   GET    /api/admin/me
//   GET    /api/admin/materiales        POST /api/admin/materiales
//   DELETE /api/admin/materiales/:codigo
//   GET    /api/admin/almacenes         POST /api/admin/almacenes
//   DELETE /api/admin/almacenes/:codigo
//   GET    /api/admin/disclaimer        PUT  /api/admin/disclaimer
//   POST   /api/admin/almacen-password  cambia la contraseña común de almacenes
//   GET    /api/admin/correo-destinatario   correo destino de los pedidos
//   POST   /api/admin/correo-destinatario   lo cambia (configuracion.email_to)
//   GET    /api/admin/correo-incidencias    correo destino de incidencias
//   POST   /api/admin/correo-incidencias    lo cambia (configuracion
//                                           .email_incidencias; vacío =
//                                           usar el de pedidos)
//   GET    /api/admin/incidencias           incidencias abiertas por
//                                           los almacenes (últimas 200)
//   POST   /api/admin/incidencias/:id/resolver  la marca resuelta
//   GET    /api/admin/pedidos           (últimos 200, con estado visible)
//   GET    /api/admin/salud             incidencias y pedidos sin confirmar
//   POST   /api/admin/pedidos/:grupo/reenviar  reenvía el correo del pedido
//   GET    /api/admin/pedidos/:grupo/excel     descarga el Excel del pedido
//   POST   /api/admin/pedidos/:grupo/rpa       marca a mano la respuesta
//                                              del RPA { resultado, detalle? }
//   POST   /api/admin/rpa/procesar-correo      analiza un correo de
//                                              respuesta del RPA P174
//                                              { from, subject, body,
//                                              adjuntos,
//                                              filas_respuesta? } y
//                                              aplica el resultado y
//                                              la OA por línea si
//                                              localiza el pedido
//   GET    /api/admin/orders.csv        GET  /api/admin/materials.csv
//   GET    /api/admin/admins            POST /api/admin/admins   (solo superadmin)
//   POST   /api/admin/admins/:email/invite  enlace de activación (solo superadmin)
//   DELETE /api/admin/admins/:email     (solo superadmin)
//
// Acceso principal: correo y contraseña (POST /auth/password-login) con
// activación por enlace de un solo uso (GET/POST /auth/setup). Google
// (auth.js: /auth/login, /auth/callback) solo si AUTH_GOOGLE_ENABLED=true.
// POST /auth/logout cierra la sesión.
// Errores siempre en JSON: { errores: [...] } con 400/401/403/404.

import {
  normalizeCode,
  normalizeEmail,
  validateDireccion,
  validateMaterial,
  validateCantidad,
} from "./logic.js";
import {
  getSession,
  getWarehouseSession,
  handleLogin,
  handleCallback,
  handleLogout,
  sessionCookieHeader,
  warehouseSessionCookieHeader,
  warehouseLogoutCookieHeader,
  googleAuthEnabled,
} from "./auth.js";
import {
  hashPassword,
  verifyPassword,
  generateSetupToken,
  sha256Hex,
  timingSafeEqualText,
  MIN_PASSWORD_LENGTH,
  MIN_WAREHOUSE_PASSWORD_LENGTH,
  MAX_FAILED_ATTEMPTS,
  LOCKOUT_MS,
} from "./passwords.js";
import { publicPage, adminPage, setupPage } from "./pages.js";
import { proveedorObFinales } from "./reglas.js";
import { generarExcelPedido, nombreArchivoExcel } from "./excel.js";
import {
  enviarCorreoPedido,
  enviarCorreoIncidencia,
  EMAIL_TO_POR_DEFECTO,
} from "./correo.js";
import {
  validarIncidencia,
  etiquetaTipoIncidencia,
} from "./incidencias.js";
import { analizarCorreoRpa, filaRespuestaOk } from "./rpa-correo.js";
import {
  prefijoCodigoPedido,
  formatearCodigoPedido,
  secuenciaDeCodigo,
  estadoVisible,
  estadoVisibleDetalle,
  agruparPedidos,
  registrarEvento,
} from "./trazabilidad.js";

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
};

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function erroresJson(errores, status) {
  return json({ errores }, status);
}

function html(body) {
  return new Response(body, {
    status: 200,
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
        "img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    },
  });
}

/**
 * CSRF básico además de SameSite=Lax: toda mutación debe traer la cabecera
 * X-Requested-With y un Origin del mismo host (los formularios de otros
 * sitios no pueden poner cabeceras personalizadas sin preflight CORS).
 */
function checkCsrf(request) {
  if (!request.headers.get("X-Requested-With")) return false;
  const origin = request.headers.get("Origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

async function readJsonBody(request) {
  try {
    const data = await request.json();
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

// ---------- Acceso a datos (D1) ----------

async function listAlmacenes(db) {
  const { results } = await db
    .prepare("SELECT codigo, descripcion FROM direcciones ORDER BY codigo")
    .all();
  return results;
}

async function listMateriales(db, { soloDisponibles = false } = {}) {
  const sql = soloDisponibles
    ? "SELECT * FROM materiales WHERE bloqueado = 0 ORDER BY codigo"
    : "SELECT * FROM materiales ORDER BY codigo";
  const { results: materiales } = await db.prepare(sql).all();
  const { results: relaciones } = await db
    .prepare("SELECT codigo_material, almacen FROM materiales_almacenes ORDER BY almacen")
    .all();
  const porMaterial = new Map();
  for (const r of relaciones) {
    if (!porMaterial.has(r.codigo_material)) porMaterial.set(r.codigo_material, []);
    porMaterial.get(r.codigo_material).push(r.almacen);
  }
  return materiales.map((m) => ({ ...m, almacenes: porMaterial.get(m.codigo) ?? [] }));
}

async function getMaterial(db, codigo) {
  const material = await db
    .prepare("SELECT * FROM materiales WHERE codigo = ?")
    .bind(codigo)
    .first();
  if (!material) return null;
  const { results } = await db
    .prepare(
      "SELECT almacen FROM materiales_almacenes WHERE codigo_material = ? ORDER BY almacen",
    )
    .bind(codigo)
    .all();
  return { ...material, almacenes: results.map((r) => r.almacen) };
}

async function getDisclaimer(db) {
  const row = await db
    .prepare("SELECT texto FROM disclaimers ORDER BY id DESC LIMIT 1")
    .first();
  return row ? row.texto : "";
}

async function listPedidos(db, limit = 200) {
  const { results } = await db
    .prepare("SELECT * FROM pedidos ORDER BY id DESC LIMIT ?")
    .bind(limit)
    .all();
  return results;
}

async function getConfiguracion(db, clave) {
  const row = await db
    .prepare("SELECT valor FROM configuracion WHERE clave = ?")
    .bind(clave)
    .first();
  return row ? row.valor : null;
}

async function setConfiguracion(db, clave, valor) {
  await db
    .prepare(
      "INSERT INTO configuracion (clave, valor, updated_at) VALUES (?, ?, ?) " +
        "ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, " +
        "updated_at = excluded.updated_at",
    )
    .bind(clave, valor, new Date().toISOString())
    .run();
}

const CLAVE_EMAIL_TO = "email_to";
const CLAVE_EMAIL_INCIDENCIAS = "email_incidencias";

/**
 * Correo destino de los pedidos: manda el que un administrador haya
 * guardado desde el panel (configuracion.email_to); si no, la variable
 * EMAIL_TO del Worker; y si tampoco, el destinatario por defecto.
 */
async function destinatarioPedidos(env) {
  const guardado = await getConfiguracion(env.DB, CLAVE_EMAIL_TO);
  if (guardado && guardado.trim()) return { email: guardado.trim(), origen: "panel" };
  if (env.EMAIL_TO && String(env.EMAIL_TO).trim()) {
    return { email: String(env.EMAIL_TO).trim(), origen: "variable" };
  }
  return { email: EMAIL_TO_POR_DEFECTO, origen: "defecto" };
}

/**
 * Correo destino de las incidencias que abren los almacenes: manda el
 * que un administrador haya guardado desde el panel
 * (configuracion.email_incidencias); si está vacío, se usa el
 * destinatario de los pedidos (panel, variable EMAIL_TO o defecto).
 */
async function destinatarioIncidencias(env) {
  const guardado = await getConfiguracion(env.DB, CLAVE_EMAIL_INCIDENCIAS);
  if (guardado && guardado.trim()) {
    return { email: guardado.trim(), configurado: guardado.trim(), origen: "panel" };
  }
  const pedidos = await destinatarioPedidos(env);
  return { email: pedidos.email, configurado: "", origen: "pedidos" };
}

/**
 * Genera y reserva el código único del pedido
 * (MSM-AAAAMMDD-AAAA-NNNN, día en Europe/Madrid y secuencia diaria por
 * almacén). La reserva se hace insertando en pedido_codigos, cuya
 * clave primaria es el código: si dos pedidos entran a la vez y
 * colisionan, se reintenta con el siguiente número.
 */
async function generarCodigoPedido(env, almacen, grupo) {
  const prefijo = prefijoCodigoPedido(almacen);
  const { results } = await env.DB.prepare(
    "SELECT codigo_pedido FROM pedido_codigos WHERE codigo_pedido LIKE ?",
  )
    .bind(`${prefijo}%`)
    .all();
  let secuencia =
    results.reduce(
      (max, r) => Math.max(max, secuenciaDeCodigo(r.codigo_pedido, prefijo) ?? 0),
      0,
    ) + 1;
  for (let intento = 0; intento < 50; intento++) {
    const codigo = formatearCodigoPedido(prefijo, secuencia);
    try {
      await env.DB.prepare(
        "INSERT INTO pedido_codigos (codigo_pedido, grupo, almacen, created_at) " +
          "VALUES (?, ?, ?, ?)",
      )
        .bind(codigo, grupo, almacen, new Date().toISOString())
        .run();
      return codigo;
    } catch (err) {
      // Colisión con otro pedido simultáneo: siguiente número.
      if (!/unique|constraint/i.test(String(err?.message ?? err))) throw err;
      secuencia++;
    }
  }
  throw new Error("No se ha podido generar el código de pedido.");
}

/**
 * Genera el Excel de un pedido ya registrado y lo envía por correo.
 * Actualiza las líneas del grupo: 'enviado' + email_enviado_at +
 * email_message_id de Brevo si lo acepta (el webhook lo pasará luego a
 * 'entregado' o 'incidencia_correo'); 'pendiente' + email_error con el
 * motivo si no. Cada intento queda en pedido_eventos. Nunca lanza: el
 * pedido ya está registrado pase lo que pase con el correo.
 * pedido: { grupo, codigo_pedido, almacen, descripcion, fecha, lineas }
 * con proveedor/OB finales en cada línea.
 */
async function enviarPedidoPorCorreo(env, pedido, { reenviado = false } = {}) {
  let resultado;
  try {
    const excel = generarExcelPedido(pedido, { password: env.EXCEL_PASSWORD });
    const { email } = await destinatarioPedidos(env);
    resultado = await enviarCorreoPedido(
      env,
      { ...pedido, destinatario: email },
      excel,
      nombreArchivoExcel(pedido.almacen, pedido.fecha, pedido.codigo_pedido),
    );
  } catch (err) {
    resultado = {
      enviado: false,
      motivo: "error_interno",
      detalle: String(err?.message ?? err).slice(0, 300),
    };
  }
  const evento = {
    codigo_pedido: pedido.codigo_pedido ?? null,
    grupo: pedido.grupo,
  };
  if (resultado.enviado) {
    await env.DB.prepare(
      "UPDATE pedidos SET estado = 'enviado', email_enviado_at = ?, " +
        "email_error = NULL, email_message_id = ?, " +
        "email_entregado_at = NULL WHERE grupo = ?",
    )
      .bind(new Date().toISOString(), resultado.messageId ?? null, pedido.grupo)
      .run();
    await registrarEvento(env, {
      ...evento,
      tipo: reenviado ? "reenviado" : "correo_enviado",
      detalle:
        `Correo ${reenviado ? "reenviado" : "enviado"} a ${resultado.destinatario}` +
        (resultado.messageId ? ` (message-id ${resultado.messageId})` : ""),
    });
  } else {
    const motivo = resultado.detalle
      ? `${resultado.motivo}: ${resultado.detalle}`
      : resultado.motivo;
    await env.DB.prepare(
      "UPDATE pedidos SET estado = 'pendiente', email_error = ?, " +
        "email_message_id = NULL, email_entregado_at = NULL WHERE grupo = ?",
    )
      .bind(motivo.slice(0, 500), pedido.grupo)
      .run();
    await registrarEvento(env, {
      ...evento,
      tipo: "correo_error",
      detalle: `${reenviado ? "Reenvío fallido" : "Envío fallido"}: ${motivo}`,
    });
  }
  return resultado;
}

// ---------- Autorización de administradores ----------

/**
 * Comprueba sesión + tabla admins en cada petición (revocación inmediata).
 * Devuelve { email, role } o una Response de error 401/403.
 */
async function requireAdmin(request, env, { superadmin = false } = {}) {
  const session = await getSession(request, env);
  if (!session) return erroresJson(["No has iniciado sesión."], 401);
  const { email } = session;
  const row = await env.DB.prepare(
    "SELECT role, session_version FROM admins WHERE email = ?",
  )
    .bind(email)
    .first();
  if (!row) {
    return json(
      { errores: ["Tu cuenta no tiene acceso de administrador."], email },
      403,
    );
  }
  if ((Number(row.session_version) || 0) !== session.sessionVersion) {
    // La contraseña se restableció después de abrir esta sesión.
    return erroresJson(["Tu sesión ha caducado. Vuelve a entrar."], 401);
  }
  if (superadmin && row.role !== "superadmin") {
    return erroresJson(
      ["Solo un superadministrador puede gestionar administradores."],
      403,
    );
  }
  return { email, role: row.role };
}

function isResponse(value) {
  return value instanceof Response;
}

// ---------- CSV ----------

function toCsv(filas, columnas) {
  const celda = (v) => {
    const texto = String(v ?? "");
    return /[",\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
  };
  const lineas = [columnas.join(",")];
  for (const fila of filas) lineas.push(columnas.map((c) => celda(fila[c])).join(","));
  // BOM para que Excel abra bien los acentos.
  return "\uFEFF" + lineas.join("\r\n") + "\r\n";
}

function csvResponse(contenido, nombreArchivo) {
  return new Response(contenido, {
    status: 200,
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
      "Cache-Control": "no-store",
    },
  });
}

// ---------- Sesión de almacén (página pública) ----------

const ERROR_LOGIN_ALMACEN = "Almacén o contraseña incorrectos.";
const CLAVE_HASH_ALMACEN = "almacen_password_hash";
const MAX_LINEAS_PEDIDO = 50;

/**
 * Comprueba la cookie de almacén y que el almacén sigue existiendo
 * (si un admin lo borra, la sesión deja de servir al instante).
 * Devuelve { codigo, descripcion } o una Response 401.
 */
async function requireAlmacen(request, env) {
  const session = await getWarehouseSession(request, env);
  if (!session) {
    return erroresJson(["Inicia sesión con tu número de almacén."], 401);
  }
  const row = await env.DB.prepare(
    "SELECT codigo, descripcion FROM direcciones WHERE codigo = ?",
  )
    .bind(session.codigo)
    .first();
  if (!row) return erroresJson(["Inicia sesión con tu número de almacén."], 401);
  return { codigo: row.codigo, descripcion: row.descripcion };
}

/**
 * Verifica la contraseña común de almacenes: contra el hash guardado en
 * configuracion si un admin la cambió desde el panel; si no, contra el
 * secret WAREHOUSE_PASSWORD en tiempo constante. Devuelve true/false, o
 * null si no hay ninguna contraseña configurada.
 */
async function verificarPasswordAlmacen(env, password) {
  const row = await env.DB.prepare(
    "SELECT valor FROM configuracion WHERE clave = ?",
  )
    .bind(CLAVE_HASH_ALMACEN)
    .first();
  if (row && row.valor) return verifyPassword(password, row.valor);
  if (env.WAREHOUSE_PASSWORD) {
    return timingSafeEqualText(password, env.WAREHOUSE_PASSWORD);
  }
  return null;
}

/** POST /api/almacen/login { almacen, password } */
async function handleAlmacenLogin(request, env) {
  if (!env.SESSION_SECRET) {
    return erroresJson(["Falta configuración de acceso: revisa SESSION_SECRET."], 500);
  }
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const codigo = normalizeCode(body.almacen);
  const password = String(body.password ?? "");
  const ahora = Date.now();

  // Bloqueo anti-fuerza-bruta por almacén (solo códigos con forma válida
  // se registran; el resto cae en el error genérico sin tocar la tabla).
  const esCodigoValido = /^\d{4}$/.test(codigo);
  let intentos = null;
  if (esCodigoValido) {
    intentos = await env.DB.prepare(
      "SELECT fallos, bloqueado_hasta FROM intentos_almacen WHERE almacen = ?",
    )
      .bind(codigo)
      .first();
    if (intentos && intentos.bloqueado_hasta && Date.parse(intentos.bloqueado_hasta) > ahora) {
      return erroresJson(
        ["Demasiados intentos fallidos. Inténtalo de nuevo dentro de 15 minutos."],
        429,
      );
    }
  }

  // Se comprueban siempre las dos cosas y el error es el mismo falle lo
  // que falle, para no revelar si el almacén existe.
  const [almacen, passwordOk] = await Promise.all([
    esCodigoValido
      ? env.DB.prepare("SELECT codigo, descripcion FROM direcciones WHERE codigo = ?")
          .bind(codigo)
          .first()
      : null,
    verificarPasswordAlmacen(env, password),
  ]);
  if (passwordOk === null) {
    return erroresJson(
      ["Falta configuración de acceso: revisa el secret WAREHOUSE_PASSWORD."],
      500,
    );
  }

  if (!almacen || !passwordOk) {
    if (esCodigoValido) {
      // Si el bloqueo anterior ya expiró, el contador empieza de cero.
      const base =
        intentos && intentos.bloqueado_hasta && Date.parse(intentos.bloqueado_hasta) <= ahora
          ? 0
          : Number(intentos?.fallos) || 0;
      const fallos = base + 1;
      const bloqueadoHasta =
        fallos >= MAX_FAILED_ATTEMPTS ? new Date(ahora + LOCKOUT_MS).toISOString() : null;
      await env.DB.prepare(
        "INSERT INTO intentos_almacen (almacen, fallos, bloqueado_hasta) VALUES (?, ?, ?) " +
          "ON CONFLICT(almacen) DO UPDATE SET fallos = excluded.fallos, " +
          "bloqueado_hasta = excluded.bloqueado_hasta",
      )
        .bind(codigo, fallos, bloqueadoHasta)
        .run();
      if (bloqueadoHasta) {
        return erroresJson(
          ["Demasiados intentos fallidos. Inténtalo de nuevo dentro de 15 minutos."],
          429,
        );
      }
    }
    return erroresJson([ERROR_LOGIN_ALMACEN], 401);
  }

  await env.DB.prepare("DELETE FROM intentos_almacen WHERE almacen = ?")
    .bind(codigo)
    .run();
  return json(
    { ok: true, almacen: almacen.codigo, descripcion: almacen.descripcion },
    200,
    { "Set-Cookie": await warehouseSessionCookieHeader(almacen.codigo, env) },
  );
}

/** POST /api/almacen/logout — borra la cookie de almacén. */
function handleAlmacenLogout() {
  return json({ ok: true }, 200, { "Set-Cookie": warehouseLogoutCookieHeader() });
}

/** GET /api/almacen/sesion — almacén de la sesión o 401. */
async function handleAlmacenSesion(request, env) {
  const almacen = await requireAlmacen(request, env);
  if (isResponse(almacen)) return almacen;
  return json({ almacen: almacen.codigo, descripcion: almacen.descripcion });
}

// ---------- Manejadores públicos (con sesión de almacén) ----------

async function handleCatalog(request, env) {
  const almacen = await requireAlmacen(request, env);
  if (isResponse(almacen)) return almacen;
  const [{ results: materiales }, disclaimer] = await Promise.all([
    env.DB.prepare(
      "SELECT m.* FROM materiales m " +
        "JOIN materiales_almacenes ma ON ma.codigo_material = m.codigo " +
        "WHERE ma.almacen = ? AND m.bloqueado = 0 ORDER BY m.codigo",
    )
      .bind(almacen.codigo)
      .all(),
    getDisclaimer(env.DB),
  ]);
  return json({
    almacen: { codigo: almacen.codigo, descripcion: almacen.descripcion },
    // Proveedor y OB efectivos para este almacén (reglas del antiguo
    // app.py), que son los que llevará el pedido si se confirma.
    materiales: materiales.map((m) => {
      const finales = proveedorObFinales(m, almacen.codigo);
      return {
        codigo: m.codigo,
        descripcion: m.descripcion,
        proveedor: finales.proveedor,
        ob: finales.ob,
        ob_value: finales.ob,
        multiplo: m.multiplo,
        maximo: m.maximo,
      };
    }),
    disclaimer,
  });
}

async function handleCreateOrder(request, env) {
  const almacen = await requireAlmacen(request, env);
  if (isResponse(almacen)) return almacen;

  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);

  // Formato nuevo: { lineas: [{ codigo, cantidad }, ...] }. Se acepta el
  // antiguo de una línea { codigo_material, cantidad }; en ambos casos el
  // almacén sale de la sesión y cualquier "almacen" del cuerpo se ignora.
  let lineasCrudas;
  if (Array.isArray(body.lineas)) {
    lineasCrudas = body.lineas;
  } else if (body.codigo_material !== undefined || body.material !== undefined) {
    lineasCrudas = [
      { codigo: body.codigo_material ?? body.material, cantidad: body.cantidad },
    ];
  } else {
    return erroresJson(["Añade al menos un artículo al pedido."], 400);
  }
  if (lineasCrudas.length === 0) {
    return erroresJson(["Añade al menos un artículo al pedido."], 400);
  }
  if (lineasCrudas.length > MAX_LINEAS_PEDIDO) {
    return erroresJson(
      [`Un pedido puede tener como máximo ${MAX_LINEAS_PEDIDO} artículos.`],
      400,
    );
  }

  const errores = [];
  const vistos = new Set();
  const lineas = [];
  for (const cruda of lineasCrudas) {
    const codigo = normalizeCode(cruda?.codigo ?? cruda?.codigo_material ?? cruda?.material);
    const cantidad = Number(cruda?.cantidad);
    const etiqueta = codigo || "Artículo sin código";
    if (!codigo) {
      errores.push("Falta el código de un artículo del pedido.");
      continue;
    }
    if (vistos.has(codigo)) {
      errores.push(`${etiqueta}: artículo repetido en el pedido.`);
      continue;
    }
    vistos.add(codigo);
    if (!Number.isInteger(cantidad)) {
      errores.push(`${etiqueta}: la cantidad debe ser un número entero.`);
      continue;
    }
    // Misma validación que crear_pedido() en core.py, línea a línea.
    const material = await getMaterial(env.DB, codigo);
    if (!material) {
      errores.push(`${etiqueta}: material inexistente.`);
      continue;
    }
    if (material.bloqueado) {
      errores.push(`${etiqueta}: material bloqueado.`);
      continue;
    }
    if (!material.almacenes.includes(almacen.codigo)) {
      errores.push(`${etiqueta}: material no permitido para este almacén.`);
      continue;
    }
    const erroresCantidad = validateCantidad(cantidad, material.multiplo, material.maximo);
    if (erroresCantidad.length) {
      errores.push(...erroresCantidad.map((e) => `${etiqueta}: ${e}`));
      continue;
    }
    lineas.push({ material, cantidad });
  }
  // Si una línea falla no se registra ninguna.
  if (errores.length) return erroresJson(errores, 400);

  const fecha = new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");
  const grupo = crypto.randomUUID();
  // Código único legible del pedido (trazabilidad en web, correo y
  // Excel). Se reserva antes de insertar las líneas; si algo fallara
  // después, quedaría un hueco en la secuencia, sin mayor problema.
  const codigoPedido = await generarCodigoPedido(env, almacen.codigo, grupo);
  // Proveedor y OB finales según el almacén (reglas del antiguo
  // app.py): son los que se guardan y los que salen en el Excel.
  const lineasFinales = lineas.map(({ material, cantidad }) => {
    const finales = proveedorObFinales(material, almacen.codigo);
    return {
      codigo: material.codigo,
      descripcion: material.descripcion,
      proveedor: finales.proveedor,
      ob: finales.ob,
      cantidad,
    };
  });
  const statements = lineasFinales.map((linea) =>
    env.DB.prepare(
      "INSERT INTO pedidos (fecha, almacen, codigo_material, descripcion, proveedor, ob_value, cantidad, grupo, codigo_pedido) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(
      fecha,
      almacen.codigo,
      linea.codigo,
      linea.descripcion,
      linea.proveedor,
      linea.ob,
      linea.cantidad,
      grupo,
      codigoPedido,
    ),
  );
  const resultados = await env.DB.batch(statements);
  await registrarEvento(env, {
    codigo_pedido: codigoPedido,
    grupo,
    tipo: "creado",
    detalle:
      `Pedido creado por el almacén ${almacen.codigo} con ` +
      `${lineasFinales.length} línea(s) y ` +
      `${lineasFinales.reduce((t, l) => t + l.cantidad, 0)} unidades.`,
  });

  // Con el pedido ya registrado (estado 'pendiente'), se genera el
  // Excel y se intenta enviar por correo. Si sale, queda 'enviado';
  // si no, 'pendiente' con el motivo, para reenviarlo desde el panel.
  // Al almacén solo se le dice si se envió o quedó pendiente, sin
  // detalles técnicos.
  const envio = await enviarPedidoPorCorreo(env, {
    grupo,
    codigo_pedido: codigoPedido,
    almacen: almacen.codigo,
    descripcion: almacen.descripcion,
    fecha,
    lineas: lineasFinales,
  });

  const estado = envio.enviado ? "enviado" : "pendiente";
  const visible = estadoVisibleDetalle({ estado });
  return json(
    {
      ok: true,
      grupo,
      codigo_pedido: codigoPedido,
      almacen: almacen.codigo,
      descripcion: almacen.descripcion,
      total_lineas: lineasFinales.length,
      estado,
      estado_visible: visible.clave,
      estado_etiqueta: visible.etiqueta,
      estado_descripcion: visible.descripcion,
      correo_enviado: envio.enviado,
      mensaje: envio.enviado
        ? `Pedido ${codigoPedido} registrado y enviado por correo con el Excel adjunto.`
        : `Pedido ${codigoPedido} registrado. El envío por correo queda pendiente; ` +
          "un administrador podrá reenviarlo desde el panel.",
      lineas: lineasFinales.map((linea, i) => ({
        id: resultados[i]?.meta?.last_row_id ?? null,
        ...linea,
      })),
    },
    201,
  );
}

/**
 * GET /api/almacen/pedidos — pedidos del almacén de la sesión,
 * agrupados y con su estado visible, del más reciente al más antiguo.
 * Solo ve los suyos: el almacén sale de la sesión.
 */
/** Incidencias abiertas de un almacén, contadas por código de pedido. */
async function incidenciasAbiertasAlmacen(env, almacen) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM incidencias WHERE almacen = ? AND estado = 'abierta' ORDER BY id DESC",
  )
    .bind(almacen)
    .all();
  const porCodigo = new Map();
  for (const incidencia of results) {
    porCodigo.set(
      incidencia.codigo_pedido,
      (porCodigo.get(incidencia.codigo_pedido) ?? 0) + 1,
    );
  }
  return porCodigo;
}

function conIncidenciasAbiertas(pedido, porCodigo) {
  const abiertas = pedido.codigo_pedido
    ? (porCodigo.get(pedido.codigo_pedido) ?? 0)
    : 0;
  return {
    ...pedido,
    incidencias_abiertas: abiertas,
    incidencia_abierta: abiertas > 0,
  };
}

async function handleMisPedidos(request, env) {
  const almacen = await requireAlmacen(request, env);
  if (isResponse(almacen)) return almacen;
  const [{ results }, abiertas] = await Promise.all([
    env.DB.prepare(
      "SELECT * FROM pedidos WHERE almacen = ? ORDER BY id DESC LIMIT 1000",
    )
      .bind(almacen.codigo)
      .all(),
    incidenciasAbiertasAlmacen(env, almacen.codigo),
  ]);
  return json({
    almacen: { codigo: almacen.codigo, descripcion: almacen.descripcion },
    pedidos: agruparPedidos(results).map(({ lineas, ...resumen }) =>
      conIncidenciasAbiertas(resumen, abiertas),
    ),
  });
}

/**
 * GET /api/almacen/pedidos/:codigo — detalle con líneas de un pedido
 * del almacén de la sesión, localizado por su código MSM-... Si el
 * código es de otro almacén responde 404, igual que si no existiera.
 */
async function handleMiPedido(request, env, codigoRaw) {
  const almacen = await requireAlmacen(request, env);
  if (isResponse(almacen)) return almacen;
  const codigo = decodeURIComponent(codigoRaw).trim().toUpperCase();
  const { results } = await env.DB.prepare(
    "SELECT * FROM pedidos WHERE almacen = ? AND codigo_pedido = ? ORDER BY id",
  )
    .bind(almacen.codigo, codigo)
    .all();
  if (!results.length) return erroresJson(["Pedido inexistente."], 404);
  const abiertas = await incidenciasAbiertasAlmacen(env, almacen.codigo);
  return json({
    pedido: conIncidenciasAbiertas(agruparPedidos(results)[0], abiertas),
  });
}

/**
 * POST /api/almacen/pedidos/:codigo/incidencias
 * { tipo, texto?, contacto_email, contacto_telefono }
 * El almacén abre una incidencia sobre uno de sus pedidos: tipo
 * cerrado (retraso, sistema, cancelar, otras), texto solo en
 * 'otras' (obligatorio, máximo 50 caracteres; en el resto de tipos
 * se rechaza si viene) y correo y teléfono de contacto
 * obligatorios y validados (el correo va como replyTo del aviso).
 * La incidencia se guarda siempre y se avisa
 * por correo (Brevo, sin adjunto) al destinatario de incidencias
 * (configuracion.email_incidencias o, si está vacío, el de pedidos).
 * Si el correo falla, la incidencia queda registrada igualmente y la
 * respuesta lo dice sin detalles técnicos.
 */
async function handleCrearIncidencia(request, env, codigoRaw) {
  const almacen = await requireAlmacen(request, env);
  if (isResponse(almacen)) return almacen;
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const validada = validarIncidencia(body);
  if (validada.errores) return erroresJson(validada.errores, 400);

  const codigo = decodeURIComponent(codigoRaw).trim().toUpperCase();
  const { results } = await env.DB.prepare(
    "SELECT * FROM pedidos WHERE almacen = ? AND codigo_pedido = ? ORDER BY id",
  )
    .bind(almacen.codigo, codigo)
    .all();
  if (!results.length) return erroresJson(["Pedido inexistente."], 404);
  const pedido = agruparPedidos(results)[0];
  const tipoEtiqueta = etiquetaTipoIncidencia(validada.tipo);
  const creadaAt = new Date().toISOString();

  const insercion = await env.DB.prepare(
    "INSERT INTO incidencias (codigo_pedido, grupo, almacen, tipo, texto, " +
      "contacto_email, contacto_telefono, estado, created_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, 'abierta', ?)",
  )
    .bind(
      codigo,
      pedido.grupo ?? null,
      almacen.codigo,
      validada.tipo,
      validada.texto,
      validada.contacto_email,
      validada.contacto_telefono,
      creadaAt,
    )
    .run();
  const incidenciaId = insercion?.meta?.last_row_id ?? null;
  await registrarEvento(env, {
    codigo_pedido: codigo,
    grupo: pedido.grupo ?? null,
    tipo: "incidencia_usuario",
    detalle:
      `Incidencia abierta por el almacén ${almacen.codigo}: ${tipoEtiqueta}` +
      (validada.texto ? ` — «${validada.texto}»` : "") +
      ` (contacto ${validada.contacto_email}, ${validada.contacto_telefono})`,
  });

  let envio;
  try {
    const { email } = await destinatarioIncidencias(env);
    envio = await enviarCorreoIncidencia(
      env,
      {
        tipo_etiqueta: tipoEtiqueta,
        texto: validada.texto,
        contacto_email: validada.contacto_email,
        contacto_telefono: validada.contacto_telefono,
        created_at: creadaAt,
      },
      {
        codigo_pedido: codigo,
        almacen: almacen.codigo,
        descripcion: almacen.descripcion,
        fecha: pedido.fecha,
        lineas: pedido.lineas,
      },
      email,
    );
  } catch (err) {
    envio = {
      enviado: false,
      motivo: "error_interno",
      detalle: String(err?.message ?? err).slice(0, 300),
    };
  }
  if (incidenciaId) {
    if (envio.enviado) {
      await env.DB.prepare(
        "UPDATE incidencias SET email_enviado_at = ?, email_error = NULL WHERE id = ?",
      )
        .bind(new Date().toISOString(), incidenciaId)
        .run();
    } else {
      const motivo = envio.detalle
        ? `${envio.motivo}: ${envio.detalle}`
        : envio.motivo;
      await env.DB.prepare(
        "UPDATE incidencias SET email_error = ? WHERE id = ?",
      )
        .bind(String(motivo).slice(0, 500), incidenciaId)
        .run();
    }
  }

  return json(
    {
      ok: true,
      incidencia: {
        id: incidenciaId,
        codigo_pedido: codigo,
        grupo: pedido.grupo ?? null,
        almacen: almacen.codigo,
        tipo: validada.tipo,
        tipo_etiqueta: tipoEtiqueta,
        texto: validada.texto,
        contacto_email: validada.contacto_email,
        contacto_telefono: validada.contacto_telefono,
        estado: "abierta",
        created_at: creadaAt,
      },
      correo_enviado: envio.enviado,
      mensaje: envio.enviado
        ? "Incidencia registrada y aviso enviado por correo."
        : "Incidencia registrada; el aviso por correo no pudo enviarse, " +
          "el administrador la verá en el panel.",
    },
    201,
  );
}

// ---------- Webhook de Brevo y confirmación del RPA ----------

/**
 * Comprueba el token de una integración (webhook Brevo / RPA) en las
 * cabeceras indicadas, como Bearer o en ?token=. Devuelve una Response
 * de error (503 si no está configurado, 401 si no coincide) o null si
 * el token es válido.
 */
async function checkTokenIntegracion(request, url, env, variable, cabeceras) {
  const esperado = String(env[variable] ?? "").trim();
  if (!esperado) {
    return erroresJson(
      [`Integración no configurada: falta ${variable} en el Worker.`],
      503,
    );
  }
  let recibido = "";
  for (const cabecera of cabeceras) {
    recibido = request.headers.get(cabecera) || "";
    if (recibido) break;
  }
  if (!recibido) {
    const auth = request.headers.get("Authorization") || "";
    if (auth.toLowerCase().startsWith("bearer ")) recibido = auth.slice(7);
  }
  if (!recibido) recibido = url.searchParams.get("token") || "";
  if (!(await timingSafeEqualText(recibido.trim(), esperado))) {
    return erroresJson(["Token no válido."], 401);
  }
  return null;
}

/** Fecha ISO de un evento de Brevo (ts_event en segundos o date). */
function fechaEventoBrevo(evento) {
  const ts = Number(evento?.ts_event ?? evento?.ts ?? evento?.timestamp);
  if (Number.isFinite(ts) && ts > 0) {
    return new Date(ts < 1e12 ? ts * 1000 : ts).toISOString();
  }
  const fecha = Date.parse(evento?.date ?? "");
  return Number.isFinite(fecha) ? new Date(fecha).toISOString() : new Date().toISOString();
}

const EVENTOS_BREVO_ENTREGA = new Set(["delivered"]);
const EVENTOS_BREVO_REBOTE = new Set([
  "hard_bounce",
  "soft_bounce",
  "blocked",
  "spam",
  "invalid_email",
  "error",
]);

/**
 * Procesa un evento transaccional de Brevo: localiza el pedido por el
 * message-id que se guardó al enviar y actualiza su estado
 * ('entregado' o 'incidencia_correo') y la auditoría. Si no se
 * encuentra el pedido, el evento queda registrado como huérfano.
 */
async function procesarEventoBrevo(env, evento) {
  const tipo = String(evento?.event ?? evento?.evento ?? "").trim().toLowerCase();
  const messageId = String(
    evento?.["message-id"] ??
      evento?.messageId ??
      evento?.message_id ??
      evento?.MessageId ??
      evento?.msg_id ??
      "",
  ).trim();
  if (!EVENTOS_BREVO_ENTREGA.has(tipo) && !EVENTOS_BREVO_REBOTE.has(tipo)) {
    return { evento: tipo || null, procesado: false, motivo: "evento_ignorado" };
  }
  const esEntrega = EVENTOS_BREVO_ENTREGA.has(tipo);
  const tipoEvento = esEntrega ? "correo_entregado" : "correo_rebotado";
  const motivoBrevo = String(evento?.reason ?? evento?.motivo ?? "").trim();

  // Brevo puede mandar el message-id con o sin <...>: se buscan ambas
  // formas contra el que se guardó al enviar.
  const sinAngulos = messageId.replace(/^<|>$/g, "");
  const variantes = [...new Set([messageId, sinAngulos, `<${sinAngulos}>`].filter(Boolean))];
  let filas = [];
  if (variantes.length) {
    const { results } = await env.DB.prepare(
      "SELECT * FROM pedidos WHERE email_message_id IN (?, ?, ?) ORDER BY id",
    )
      .bind(variantes[0], variantes[1] ?? variantes[0], variantes[2] ?? variantes[0])
      .all();
    filas = results;
  }
  if (!filas.length) {
    await registrarEvento(env, {
      codigo_pedido: null,
      grupo: null,
      tipo: tipoEvento,
      detalle:
        `Evento Brevo «${tipo}» sin pedido asociado` +
        (messageId ? ` (message-id ${messageId})` : "") +
        (motivoBrevo ? `: ${motivoBrevo}` : ""),
    });
    return { evento: tipo, procesado: true, asociado: false };
  }

  const primera = filas[0];
  const cuando = fechaEventoBrevo(evento);
  if (esEntrega) {
    await env.DB.prepare(
      "UPDATE pedidos SET estado = 'entregado', email_entregado_at = ?, " +
        "email_error = NULL WHERE grupo = ?",
    )
      .bind(cuando, primera.grupo)
      .run();
  } else {
    const motivo = `rebote: ${tipo}${motivoBrevo ? ` - ${motivoBrevo}` : ""}`;
    await env.DB.prepare(
      "UPDATE pedidos SET estado = 'incidencia_correo', email_error = ? WHERE grupo = ?",
    )
      .bind(motivo.slice(0, 500), primera.grupo)
      .run();
  }
  await registrarEvento(env, {
    codigo_pedido: primera.codigo_pedido ?? null,
    grupo: primera.grupo,
    tipo: tipoEvento,
    detalle:
      `Evento Brevo «${tipo}»` +
      (motivoBrevo ? `: ${motivoBrevo}` : "") +
      (messageId ? ` (message-id ${messageId})` : ""),
  });
  return {
    evento: tipo,
    procesado: true,
    asociado: true,
    codigo_pedido: primera.codigo_pedido ?? null,
    estado_visible: esEntrega ? "entregado" : "incidencia_correo",
  };
}

/**
 * POST /api/brevo/webhook — eventos transaccionales de Brevo
 * (delivered, hard_bounce, soft_bounce, blocked, spam, invalid_email,
 * error). Protegido con BREVO_WEBHOOK_TOKEN (cabecera X-Brevo-Token,
 * Bearer o ?token=, según se configure la URL en Brevo). Con el token
 * válido responde 200 aunque el pedido no se encuentre, para que
 * Brevo no reintente el aviso.
 */
async function handleBrevoWebhook(request, env, url) {
  const errorToken = await checkTokenIntegracion(
    request, url, env, "BREVO_WEBHOOK_TOKEN", ["X-Brevo-Token"],
  );
  if (errorToken) return errorToken;
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const eventos = Array.isArray(body) ? body : [body];
  const resultados = [];
  for (const evento of eventos) {
    resultados.push(await procesarEventoBrevo(env, evento));
  }
  return json({ ok: true, resultados });
}

/**
 * Aplica la respuesta del RPA a un pedido (por grupo): marca
 * rpa_estado/rpa_detalle/rpa_at en todas sus líneas y lo audita.
 * resultado: 'ok' -> confirmado; 'incidencia' -> incidencia.
 */
async function aplicarRespuestaRpa(env, pedido, resultado, detalle, origen) {
  const rpaEstado = resultado === "ok" ? "confirmado" : "incidencia";
  const ahora = new Date().toISOString();
  await env.DB.prepare(
    "UPDATE pedidos SET rpa_estado = ?, rpa_detalle = ?, rpa_at = ? WHERE grupo = ?",
  )
    .bind(rpaEstado, detalle ? String(detalle).slice(0, 1000) : null, ahora, pedido.grupo)
    .run();
  await registrarEvento(env, {
    codigo_pedido: pedido.codigo_pedido ?? null,
    grupo: pedido.grupo,
    tipo: rpaEstado === "confirmado" ? "rpa_confirmado" : "rpa_incidencia",
    detalle:
      `Respuesta RPA registrada (${origen}): ` +
      (rpaEstado === "confirmado" ? "orden ejecutada correctamente" : "incidencia") +
      (detalle ? `. ${detalle}` : ""),
  });
  return {
    rpa_estado: rpaEstado,
    rpa_detalle: detalle || null,
    rpa_at: ahora,
    estado_visible: estadoVisible({ ...pedido, rpa_estado: rpaEstado }),
  };
}

/**
 * POST /api/rpa/confirmacion { codigo_pedido, resultado, detalle? }
 * Punto de integración para cuando el RPA (o un sistema intermedio
 * que lea su correo de confirmación) pueda avisar por HTTP. Protegido
 * con RPA_WEBHOOK_TOKEN en la cabecera X-RPA-Token.
 */
async function handleRpaConfirmacion(request, env, url) {
  const errorToken = await checkTokenIntegracion(
    request, url, env, "RPA_WEBHOOK_TOKEN", ["X-RPA-Token"],
  );
  if (errorToken) return errorToken;
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const codigo = String(body.codigo_pedido ?? "").trim().toUpperCase();
  const resultado = String(body.resultado ?? "").trim().toLowerCase();
  if (!codigo) return erroresJson(["Falta el código de pedido."], 400);
  if (resultado !== "ok" && resultado !== "incidencia") {
    return erroresJson(["El resultado debe ser 'ok' o 'incidencia'."], 400);
  }
  const { results } = await env.DB.prepare(
    "SELECT * FROM pedidos WHERE codigo_pedido = ? ORDER BY id",
  )
    .bind(codigo)
    .all();
  if (!results.length) return erroresJson(["Pedido inexistente."], 404);
  const primera = results[0];
  const aplicado = await aplicarRespuestaRpa(
    env,
    primera,
    resultado,
    String(body.detalle ?? "").trim(),
    "webhook RPA",
  );
  return json({ ok: true, codigo_pedido: codigo, ...aplicado });
}

/**
 * Pedidos recientes de un almacén aún sin respuesta del RPA, como
 * candidatos cuando el correo de respuesta no trae el código de
 * pedido (solo el almacén, en el nombre TubQuim_AAAA_ del adjunto).
 */
async function candidatosSinConfirmacionRpa(env, almacen) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM pedidos WHERE almacen = ? ORDER BY id DESC LIMIT ?",
  )
    .bind(almacen, 200)
    .all();
  return agruparPedidos(results)
    .filter((p) => !p.rpa_estado)
    .slice(0, 10)
    .map(({ lineas, ...resumen }) => resumen);
}

/**
 * POST /api/admin/rpa/procesar-correo { from, subject, body,
 * adjuntos, filas_respuesta? }
 * Lector de los correos de respuesta del RPA P174
 * (robot1@mahou-sanmiguel.com): analiza el correo con
 * analizarCorreoRpa y, si localiza el pedido por su código
 * MSM-AAAAMMDD-AAAA-NNNN (asunto, cuerpo o nombre del adjunto),
 * aplica la confirmación o la incidencia igual que el webhook RPA.
 * Si vienen las filas del Excel de respuesta ya extraídas
 * (filas_respuesta: [{ codigo_articulo, oa, resultado }], columnas
 * I, L y M del adjunto), guarda la OA y el resultado en cada línea
 * del pedido y el veredicto sale de ellas: confirmado solo si
 * todas las líneas están «OK» y con OA; incidencia si alguna no
 * está OK, no tiene OA o no viene en la respuesta. Si no hay
 * código pero sí almacén (patrón TubQuim_AAAA_ del adjunto), no
 * aplica nada y devuelve los pedidos recientes de ese almacén sin
 * confirmación como candidatos, para marcarlo a mano desde el
 * panel. Sirve igual para un pegado manual del correo que para un
 * futuro lector automático de la bandeja que reciba las respuestas
 * (que tendrá que abrir el XLSX adjunto y extraer I/L/M). Solo
 * administradores (la ruta va bajo /api/admin/).
 */
async function handleProcesarCorreoRpa(request, env) {
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const analisis = analizarCorreoRpa({
    from: body.from ?? body.remitente ?? "",
    subject: body.subject ?? body.asunto ?? "",
    body: body.body ?? body.cuerpo ?? body.texto ?? "",
    adjuntos: body.adjuntos ?? body.attachments ?? [],
    filas_respuesta:
      body.filas_respuesta ?? body.filas ?? body.lineas_respuesta ?? [],
  });

  if (!analisis.es_rpa) {
    return json({
      ok: false,
      aplicado: false,
      analisis,
      mensaje: analisis.detalle,
    });
  }
  if (!analisis.resultado) {
    return json({
      ok: false,
      aplicado: false,
      analisis,
      candidatos: analisis.almacen
        ? await candidatosSinConfirmacionRpa(env, analisis.almacen)
        : [],
      mensaje: analisis.detalle,
    });
  }

  if (analisis.codigo_pedido) {
    const { results } = await env.DB.prepare(
      "SELECT * FROM pedidos WHERE codigo_pedido = ? ORDER BY id",
    )
      .bind(analisis.codigo_pedido)
      .all();
    if (results.length) {
      const primera = results[0];

      // Filas del Excel de respuesta: se casan con las líneas del
      // pedido por código de artículo (cada fila consume una línea,
      // por si un artículo se repitiera) y se guarda OA/resultado
      // en cada una. Las líneas sin fila o con fila no OK/sin OA
      // hacen el pedido incidencia aunque el cuerpo diga éxito.
      const filas = analisis.filas_respuesta;
      const lineasActualizadas = [];
      const filasSinCoincidencia = [];
      let resultadoFinal = analisis.resultado;
      let incidenciasFinales = analisis.incidencias;
      let detalleFinal = analisis.detalle;
      if (filas.length) {
        const pendientes = [...results];
        const estadoPorLinea = new Map();
        for (const fila of filas) {
          const indice = pendientes.findIndex(
            (l) =>
              String(l.codigo_material).trim().toUpperCase() ===
              fila.codigo_articulo.trim().toUpperCase(),
          );
          if (indice < 0) {
            filasSinCoincidencia.push(fila);
            continue;
          }
          const [linea] = pendientes.splice(indice, 1);
          estadoPorLinea.set(linea.id, fila);
        }
        const malas = results.filter((linea) => {
          const fila = estadoPorLinea.get(linea.id);
          return !fila || !filaRespuestaOk(fila);
        });
        incidenciasFinales = malas.length;
        resultadoFinal = malas.length ? "incidencia" : "ok";
        const oas = [
          ...new Set(filas.map((f) => f.oa).filter(Boolean)),
        ];
        detalleFinal =
          resultadoFinal === "ok"
            ? "El RPA P174 confirmó que la orden se ejecutó " +
              "correctamente (todas las líneas OK)" +
              (oas.length ? `. OA generada/s: ${oas.join(", ")}.` : ".")
            : `El RPA P174 encontró ${malas.length} incidencia/s al ` +
              "ejecutar la orden: " +
              malas
                .map((linea) => {
                  const fila = estadoPorLinea.get(linea.id);
                  return fila
                    ? `${linea.codigo_material}: ` +
                        `${fila.resultado || "sin resultado"}` +
                        (fila.oa ? ` (OA ${fila.oa})` : " (sin OA)")
                    : `${linea.codigo_material}: sin fila en la ` +
                        "respuesta del RPA";
                })
                .join("; ") +
              "." +
              (oas.length ? ` OA generada/s: ${oas.join(", ")}.` : "");

        const yaIgual =
          primera.rpa_estado ===
            (resultadoFinal === "ok" ? "confirmado" : "incidencia") &&
          results.every((linea) => {
            const fila = estadoPorLinea.get(linea.id);
            return (
              !fila ||
              ((linea.oa ?? null) === fila.oa &&
                (linea.resultado_rpa ?? null) === fila.resultado)
            );
          });
        if (!yaIgual) {
          for (const linea of results) {
            const fila = estadoPorLinea.get(linea.id);
            if (!fila) continue;
            await env.DB.prepare(
              "UPDATE pedidos SET oa = ?, resultado_rpa = ? WHERE id = ?",
            )
              .bind(fila.oa, fila.resultado, linea.id)
              .run();
            lineasActualizadas.push({
              codigo: linea.codigo_material,
              oa: fila.oa,
              resultado: fila.resultado,
            });
          }
        }
      }

      const rpaEstado =
        resultadoFinal === "ok" ? "confirmado" : "incidencia";
      if (
        primera.rpa_estado === rpaEstado &&
        !lineasActualizadas.length
      ) {
        // Reprocesar el mismo correo (p. ej. el lector de bandeja lo
        // ve dos veces) no debe duplicar eventos ni fechas.
        return json({
          ok: true,
          aplicado: false,
          ya_registrado: true,
          analisis,
          codigo_pedido: analisis.codigo_pedido,
          grupo: primera.grupo,
          rpa_estado: primera.rpa_estado,
          rpa_detalle: primera.rpa_detalle ?? null,
          rpa_at: primera.rpa_at ?? null,
          estado_visible: estadoVisible(primera),
          lineas: results.map((l) => ({
            codigo: l.codigo_material,
            oa: l.oa ?? null,
            resultado: l.resultado_rpa ?? null,
          })),
          mensaje:
            `El pedido ${analisis.codigo_pedido} ya constaba como ` +
            (rpaEstado === "confirmado"
              ? "confirmado por el RPA."
              : "con incidencia del RPA."),
        });
      }
      const aplicado = await aplicarRespuestaRpa(
        env,
        primera,
        resultadoFinal,
        detalleFinal,
        "correo RPA P174",
      );
      return json({
        ok: true,
        aplicado: true,
        analisis,
        codigo_pedido: analisis.codigo_pedido,
        grupo: primera.grupo,
        ...aplicado,
        lineas: lineasActualizadas,
        ...(filasSinCoincidencia.length
          ? { filas_sin_coincidencia: filasSinCoincidencia }
          : {}),
        mensaje:
          resultadoFinal === "ok"
            ? `Pedido ${analisis.codigo_pedido} confirmado por el RPA P174.`
            : `Pedido ${analisis.codigo_pedido} marcado con ` +
              `${incidenciasFinales} incidencia/s del RPA P174.`,
      });
    }
  }

  // Sin código, o con un código que no existe en la base: no se
  // aplica nada a ciegas; se proponen los pedidos sin confirmación
  // del almacén que trae el adjunto, si lo hay.
  const candidatos = analisis.almacen
    ? await candidatosSinConfirmacionRpa(env, analisis.almacen)
    : [];
  return json({
    ok: false,
    aplicado: false,
    analisis,
    candidatos,
    mensaje: analisis.codigo_pedido
      ? `El correo trae el código ${analisis.codigo_pedido}, pero no ` +
        "existe ningún pedido con ese código; no se ha aplicado nada." +
        (candidatos.length
          ? ` Estos son los pedidos recientes del almacén ` +
            `${analisis.almacen} sin confirmación del RPA, por si ` +
            "alguno es el suyo."
          : "")
      : candidatos.length
        ? "El correo del RPA no trae el código de pedido; no se ha " +
          `aplicado nada. Estos son los pedidos recientes del almacén ` +
          `${analisis.almacen} sin confirmación del RPA: marca el ` +
          "correcto desde el panel."
        : "El correo del RPA no trae ni el código de pedido ni el " +
          "almacén en el adjunto; no se ha podido localizar el pedido " +
          "y no se ha aplicado nada.",
  });
}

// ---------- Manejadores de administración ----------

async function handleSaveMaterial(request, env) {
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);

  const codigo = normalizeCode(body.codigo);
  const descripcion = String(body.descripcion ?? "").trim();
  const proveedor = String(body.proveedor ?? "").trim();
  const obValue = String(body.ob_value ?? "").trim();
  const multiplo = Number(body.multiplo);
  const maximo = Number(body.maximo);
  const bloqueado = body.bloqueado ? 1 : 0;
  const almacenes = [
    ...new Set(
      (Array.isArray(body.almacenes) ? body.almacenes : [])
        .map(normalizeCode)
        .filter(Boolean),
    ),
  ].sort();

  const errores = [];
  if (!Number.isInteger(multiplo)) errores.push("El múltiplo debe ser un número entero.");
  if (!Number.isInteger(maximo)) errores.push("El máximo debe ser un número entero.");
  errores.push(
    ...validateMaterial({ codigo, descripcion, proveedor, multiplo, maximo, almacenes }),
  );
  if (errores.length) return erroresJson(errores, 400);

  const existentes = new Set((await listAlmacenes(env.DB)).map((a) => a.codigo));
  const desconocidos = almacenes.filter((a) => !existentes.has(a));
  if (desconocidos.length) {
    return erroresJson([`Almacenes no existentes: ${desconocidos.join(", ")}.`], 400);
  }

  const statements = [
    env.DB.prepare(
      "INSERT INTO materiales (codigo, descripcion, proveedor, ob_value, multiplo, maximo, bloqueado) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?) " +
        "ON CONFLICT(codigo) DO UPDATE SET descripcion = excluded.descripcion, " +
        "proveedor = excluded.proveedor, ob_value = excluded.ob_value, " +
        "multiplo = excluded.multiplo, maximo = excluded.maximo, bloqueado = excluded.bloqueado",
    ).bind(codigo, descripcion, proveedor, obValue, multiplo, maximo, bloqueado),
    env.DB.prepare("DELETE FROM materiales_almacenes WHERE codigo_material = ?").bind(codigo),
    ...almacenes.map((a) =>
      env.DB.prepare(
        "INSERT INTO materiales_almacenes (codigo_material, almacen) VALUES (?, ?)",
      ).bind(codigo, a),
    ),
  ];
  await env.DB.batch(statements);
  return json({ ok: true, codigo });
}

async function handleDeleteMaterial(env, codigoRaw) {
  const codigo = normalizeCode(codigoRaw);
  const material = await getMaterial(env.DB, codigo);
  if (!material) return erroresJson(["Material inexistente."], 404);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM materiales_almacenes WHERE codigo_material = ?").bind(codigo),
    env.DB.prepare("DELETE FROM materiales WHERE codigo = ?").bind(codigo),
  ]);
  return json({ ok: true });
}

async function handleSaveAlmacen(request, env) {
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const codigo = normalizeCode(body.codigo);
  const descripcion = String(body.descripcion ?? "").trim();
  const errores = validateDireccion(codigo, descripcion);
  if (errores.length) return erroresJson(errores, 400);
  await env.DB.prepare(
    "INSERT INTO direcciones (codigo, descripcion) VALUES (?, ?) " +
      "ON CONFLICT(codigo) DO UPDATE SET descripcion = excluded.descripcion",
  )
    .bind(codigo, descripcion)
    .run();
  return json({ ok: true, codigo });
}

async function handleDeleteAlmacen(env, codigoRaw) {
  const codigo = normalizeCode(codigoRaw);
  const row = await env.DB.prepare("SELECT codigo FROM direcciones WHERE codigo = ?")
    .bind(codigo)
    .first();
  if (!row) return erroresJson(["Almacén inexistente."], 404);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM materiales_almacenes WHERE almacen = ?").bind(codigo),
    env.DB.prepare("DELETE FROM direcciones WHERE codigo = ?").bind(codigo),
  ]);
  return json({ ok: true });
}

async function handleSaveDisclaimer(request, env) {
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const texto = String(body.texto ?? "").trim();
  if (!texto) {
    return erroresJson(["El texto del disclaimer no puede estar vacío."], 400);
  }
  const row = await env.DB.prepare(
    "SELECT id FROM disclaimers ORDER BY id DESC LIMIT 1",
  ).first();
  if (row) {
    // Actualiza el vigente en vez de acumular una fila por guardado.
    await env.DB.prepare("UPDATE disclaimers SET texto = ? WHERE id = ?")
      .bind(texto, row.id)
      .run();
  } else {
    await env.DB.prepare("INSERT INTO disclaimers (texto) VALUES (?)").bind(texto).run();
  }
  return json({ ok: true });
}

/**
 * POST /api/admin/almacen-password { password, password_confirm? }
 * Cambia la contraseña común de almacenes: se guarda su hash PBKDF2 en
 * configuracion y a partir de ahí manda sobre el secret
 * WAREHOUSE_PASSWORD. También limpia los bloqueos por intentos fallidos.
 * Las sesiones de almacén ya abiertas siguen hasta que caduquen (12 h).
 */
async function handleSaveAlmacenPassword(request, env) {
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const password = String(body.password ?? "");
  const errores = [];
  if (password.length < MIN_WAREHOUSE_PASSWORD_LENGTH) {
    errores.push(
      `La contraseña de almacenes debe tener al menos ${MIN_WAREHOUSE_PASSWORD_LENGTH} caracteres.`,
    );
  }
  if (body.password_confirm !== undefined && String(body.password_confirm) !== password) {
    errores.push("Las contraseñas no coinciden.");
  }
  if (errores.length) return erroresJson(errores, 400);

  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO configuracion (clave, valor, updated_at) VALUES (?, ?, ?) " +
        "ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, " +
        "updated_at = excluded.updated_at",
    ).bind(CLAVE_HASH_ALMACEN, await hashPassword(password), new Date().toISOString()),
    env.DB.prepare("DELETE FROM intentos_almacen"),
  ]);
  return json({ ok: true });
}

/** GET /api/admin/correo-destinatario — destino actual de los pedidos. */
async function handleGetCorreoDestinatario(env) {
  const { email, origen } = await destinatarioPedidos(env);
  return json({ email_to: email, origen });
}

/**
 * POST /api/admin/correo-destinatario { email_to }
 * Cambia el correo al que se envían los pedidos. Se guarda en
 * configuracion y manda sobre la variable EMAIL_TO del Worker.
 */
async function handleSaveCorreoDestinatario(request, env) {
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const email = normalizeEmail(body.email_to ?? body.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return erroresJson(["Escribe un correo electrónico válido."], 400);
  }
  await setConfiguracion(env.DB, CLAVE_EMAIL_TO, email);
  return json({ ok: true, email_to: email, origen: "panel" });
}

/**
 * GET /api/admin/correo-incidencias — destino actual de los avisos de
 * incidencia: el configurado en el panel (puede estar vacío) y el
 * efectivo al que se enviaría ahora.
 */
async function handleGetCorreoIncidencias(env) {
  const { email, configurado, origen } = await destinatarioIncidencias(env);
  return json({ email_incidencias: configurado, email_efectivo: email, origen });
}

/**
 * POST /api/admin/correo-incidencias { email_incidencias }
 * Cambia el correo al que se avisa de las incidencias que abren los
 * almacenes. Vacío = usar el destinatario de los pedidos.
 */
async function handleSaveCorreoIncidencias(request, env) {
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const crudo = String(body.email_incidencias ?? body.email ?? "").trim();
  const email = crudo ? normalizeEmail(crudo) : "";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return erroresJson(["Escribe un correo electrónico válido o déjalo vacío."], 400);
  }
  await setConfiguracion(env.DB, CLAVE_EMAIL_INCIDENCIAS, email);
  const efectivo = await destinatarioIncidencias(env);
  return json({
    ok: true,
    email_incidencias: email,
    email_efectivo: efectivo.email,
    origen: efectivo.origen,
  });
}

function incidenciaConEtiqueta(incidencia) {
  return {
    ...incidencia,
    tipo_etiqueta: etiquetaTipoIncidencia(incidencia.tipo),
  };
}

/** GET /api/admin/incidencias — últimas 200, abiertas primero. */
async function handleListIncidencias(env) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM incidencias ORDER BY id DESC LIMIT ?",
  )
    .bind(200)
    .all();
  const ordenadas = [...results].sort((a, b) => {
    if (a.estado !== b.estado) return a.estado === "abierta" ? -1 : 1;
    return b.id - a.id;
  });
  return json({ incidencias: ordenadas.map(incidenciaConEtiqueta) });
}

/** POST /api/admin/incidencias/:id/resolver — la marca resuelta. */
async function handleResolverIncidencia(env, idRaw) {
  const id = Number(decodeURIComponent(idRaw));
  if (!Number.isInteger(id) || id <= 0) {
    return erroresJson(["Incidencia inexistente."], 404);
  }
  const incidencia = await env.DB.prepare(
    "SELECT * FROM incidencias WHERE id = ?",
  )
    .bind(id)
    .first();
  if (!incidencia) return erroresJson(["Incidencia inexistente."], 404);
  if (incidencia.estado !== "resuelta") {
    const resueltaAt = new Date().toISOString();
    await env.DB.prepare(
      "UPDATE incidencias SET estado = 'resuelta', resuelta_at = ? WHERE id = ?",
    )
      .bind(resueltaAt, id)
      .run();
    incidencia.estado = "resuelta";
    incidencia.resuelta_at = resueltaAt;
    await registrarEvento(env, {
      codigo_pedido: incidencia.codigo_pedido,
      grupo: incidencia.grupo ?? null,
      tipo: "incidencia_usuario_resuelta",
      detalle:
        `Incidencia «${etiquetaTipoIncidencia(incidencia.tipo)}» ` +
        "marcada resuelta desde el panel.",
    });
  }
  return json({
    ok: true,
    incidencia: incidenciaConEtiqueta(incidencia),
    mensaje: "Incidencia marcada como resuelta.",
  });
}

/**
 * Carga un pedido completo por su grupo, con la forma que necesitan el
 * Excel y el correo. Las líneas guardadas ya llevan el proveedor y el
 * OB finales, así que no se vuelven a aplicar las reglas.
 */
async function cargarPedidoGrupo(env, grupo) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM pedidos WHERE grupo = ? ORDER BY id",
  )
    .bind(grupo)
    .all();
  if (!results.length) return null;
  const primera = results[0];
  const almacen = await env.DB.prepare(
    "SELECT codigo, descripcion FROM direcciones WHERE codigo = ?",
  )
    .bind(primera.almacen)
    .first();
  return {
    grupo,
    codigo_pedido: primera.codigo_pedido ?? null,
    estado: primera.estado,
    rpa_estado: primera.rpa_estado ?? null,
    almacen: primera.almacen,
    descripcion: almacen ? almacen.descripcion : "",
    fecha: primera.fecha,
    lineas: results.map((p) => ({
      codigo: p.codigo_material,
      descripcion: p.descripcion,
      proveedor: p.proveedor,
      ob: p.ob_value,
      cantidad: p.cantidad,
    })),
  };
}

/** POST /api/admin/pedidos/:grupo/reenviar — reenvía el correo del pedido. */
async function handleReenviarPedido(env, grupoRaw) {
  const pedido = await cargarPedidoGrupo(env, decodeURIComponent(grupoRaw));
  if (!pedido) return erroresJson(["Pedido inexistente."], 404);
  const envio = await enviarPedidoPorCorreo(env, pedido, { reenviado: true });
  return json({
    ok: envio.enviado,
    grupo: pedido.grupo,
    codigo_pedido: pedido.codigo_pedido,
    estado: envio.enviado ? "enviado" : "pendiente",
    estado_visible: estadoVisible({
      ...pedido,
      estado: envio.enviado ? "enviado" : "pendiente",
      email_entregado_at: null,
    }),
    correo_enviado: envio.enviado,
    mensaje: envio.enviado
      ? `Correo del pedido enviado a ${envio.destinatario}.`
      : envio.motivo === "sin_configurar"
        ? "El correo todavía no está configurado (faltan BREVO_API_KEY " +
          "o EMAIL_FROM en el Worker); el pedido sigue pendiente."
        : "No se ha podido enviar el correo; el pedido sigue pendiente. " +
          "Revisa el motivo en la tabla de pedidos.",
  });
}

/** GET /api/admin/pedidos/:grupo/excel — descarga el Excel del pedido. */
async function handleDescargarExcelPedido(env, grupoRaw) {
  const pedido = await cargarPedidoGrupo(env, decodeURIComponent(grupoRaw));
  if (!pedido) return erroresJson(["Pedido inexistente."], 404);
  const excel = generarExcelPedido(pedido, { password: env.EXCEL_PASSWORD });
  return new Response(excel, {
    status: 200,
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        `attachment; filename="${nombreArchivoExcel(pedido.almacen, pedido.fecha, pedido.codigo_pedido)}"`,
      "Cache-Control": "no-store",
    },
  });
}

/**
 * POST /api/admin/pedidos/:grupo/rpa { resultado, detalle? }
 * Registro manual de la respuesta del RPA desde el panel, mientras no
 * haya integración automática con la bandeja de confirmaciones.
 */
async function handleMarcarRpaPedido(request, env, grupoRaw) {
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const resultado = String(body.resultado ?? "").trim().toLowerCase();
  if (resultado !== "ok" && resultado !== "incidencia") {
    return erroresJson(["El resultado debe ser 'ok' o 'incidencia'."], 400);
  }
  const pedido = await cargarPedidoGrupo(env, decodeURIComponent(grupoRaw));
  if (!pedido) return erroresJson(["Pedido inexistente."], 404);
  const aplicado = await aplicarRespuestaRpa(
    env,
    pedido,
    resultado,
    String(body.detalle ?? "").trim(),
    "panel admin",
  );
  return json({
    ok: true,
    grupo: pedido.grupo,
    codigo_pedido: pedido.codigo_pedido,
    ...aplicado,
    mensaje:
      resultado === "ok"
        ? `Pedido ${pedido.codigo_pedido ?? ""} marcado como confirmado por el RPA.`
        : `Pedido ${pedido.codigo_pedido ?? ""} marcado con incidencia del RPA.`,
  });
}

const HORAS_SIN_CONFIRMACION = 48;

/**
 * GET /api/admin/salud — resumen de incidencias para detectar
 * problemas sin revisar pedido a pedido: pendientes sin enviar, con
 * error de correo, rebotados, incidencias del RPA y enviados sin
 * confirmación del RPA de más de 48 horas. Pensado también para una
 * revisión diaria externa que avise si hay algo en estas listas.
 */
async function handleSalud(env) {
  const [{ results }, { results: incidencias }] = await Promise.all([
    env.DB.prepare("SELECT * FROM pedidos ORDER BY id DESC LIMIT 10000").all(),
    env.DB.prepare(
      "SELECT * FROM incidencias WHERE estado = 'abierta' ORDER BY id DESC LIMIT ?",
    )
      .bind(200)
      .all(),
  ]);
  const pedidos = agruparPedidos(results);
  const limiteSinConfirmacion = Date.now() - HORAS_SIN_CONFIRMACION * 3600 * 1000;
  const resumenPedido = ({ lineas, ...resumen }) => resumen;
  const categorias = {
    pendientes_sin_enviar: pedidos.filter((p) => p.estado_visible === "pendiente"),
    con_error_correo: pedidos.filter(
      (p) => p.estado_visible === "pendiente" && p.email_error,
    ),
    rebotados: pedidos.filter((p) => p.estado_visible === "incidencia_correo"),
    incidencias_rpa: pedidos.filter((p) => p.estado_visible === "incidencia_rpa"),
    sin_confirmacion_48h: pedidos.filter(
      (p) =>
        (p.estado_visible === "enviado" || p.estado_visible === "entregado") &&
        p.email_enviado_at &&
        Date.parse(p.email_enviado_at) < limiteSinConfirmacion,
    ),
    // Pedidos con alguna incidencia abierta por el almacén.
    incidencias_abiertas: pedidos.filter((p) =>
      incidencias.some((i) => i.codigo_pedido === p.codigo_pedido),
    ),
  };
  return json({
    generado_at: new Date().toISOString(),
    horas_sin_confirmacion: HORAS_SIN_CONFIRMACION,
    resumen: {
      ...Object.fromEntries(
        Object.entries(categorias).map(([clave, lista]) => [clave, lista.length]),
      ),
      incidencias_abiertas: incidencias.length,
    },
    pedidos: Object.fromEntries(
      Object.entries(categorias).map(([clave, lista]) => [
        clave,
        lista.slice(0, 100).map(resumenPedido),
      ]),
    ),
    incidencias_abiertas: incidencias.map(incidenciaConEtiqueta),
  });
}

async function countSuperadmins(db) {
  const row = await db
    .prepare("SELECT COUNT(*) AS total FROM admins WHERE role = 'superadmin'")
    .first();
  return row ? row.total : 0;
}

/**
 * Genera un enlace de activación nuevo para un admin y guarda solo el hash
 * del token. Invalida cualquier enlace anterior. Devuelve la URL completa.
 */
async function crearEnlaceActivacion(env, request, email) {
  const { token, tokenHash, expires } = await generateSetupToken();
  await env.DB.prepare(
    "UPDATE admins SET setup_token_hash = ?, setup_expires = ?, " +
      "failed_attempts = 0, locked_until = NULL WHERE email = ?",
  )
    .bind(tokenHash, expires, email)
    .run();
  return new URL(`/auth/setup?token=${encodeURIComponent(token)}`, request.url).toString();
}

async function handleSaveAdmin(request, env, yo) {
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const email = normalizeEmail(body.email);
  const role = String(body.role ?? "admin");
  const errores = [];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errores.push("Escribe un correo electrónico válido.");
  }
  if (role !== "admin" && role !== "superadmin") {
    errores.push("El rol debe ser 'admin' o 'superadmin'.");
  }
  if (errores.length) return erroresJson(errores, 400);

  // Nadie puede quitarse a sí mismo el rol de superadmin ni dejar la app
  // sin ningún superadministrador.
  if (email === yo.email && role !== "superadmin") {
    return erroresJson(["No puedes quitarte a ti mismo el rol de superadministrador."], 400);
  }
  const existente = await env.DB.prepare("SELECT role FROM admins WHERE email = ?")
    .bind(email)
    .first();
  if (
    existente &&
    existente.role === "superadmin" &&
    role !== "superadmin" &&
    (await countSuperadmins(env.DB)) <= 1
  ) {
    return erroresJson(["Debe quedar al menos un superadministrador."], 400);
  }

  await env.DB.prepare(
    "INSERT INTO admins (email, role, created_at) VALUES (?, ?, ?) " +
      "ON CONFLICT(email) DO UPDATE SET role = excluded.role",
  )
    .bind(email, role, new Date().toISOString())
    .run();
  const respuesta = { ok: true, email, role };
  if (!existente) {
    // Admin nuevo: enlace de activación de un solo uso (7 días) para que
    // cree su contraseña. Solo se muestra esta vez; en la BD va el hash.
    respuesta.invite_url = await crearEnlaceActivacion(env, request, email);
  }
  return json(respuesta);
}

/**
 * POST /api/admin/admins/:email/invite (solo superadmin): regenera el
 * enlace de activación. Es también el restablecimiento de contraseña:
 * invalida el enlace anterior, la contraseña actual y las sesiones
 * abiertas de ese admin (session_version + 1). Se permite sobre uno
 * mismo: la respuesta trae el enlace antes de que la sesión caduque,
 * así que hay que copiarlo y abrirlo para crear la contraseña nueva.
 */
async function handleInviteAdmin(request, env, emailRaw) {
  const email = normalizeEmail(decodeURIComponent(emailRaw));
  const existente = await env.DB.prepare("SELECT email FROM admins WHERE email = ?")
    .bind(email)
    .first();
  if (!existente) return erroresJson(["Administrador inexistente."], 404);
  const { token, tokenHash, expires } = await generateSetupToken();
  await env.DB.prepare(
    "UPDATE admins SET password_hash = NULL, setup_token_hash = ?, " +
      "setup_expires = ?, failed_attempts = 0, locked_until = NULL, " +
      "session_version = session_version + 1 WHERE email = ?",
  )
    .bind(tokenHash, expires, email)
    .run();
  const inviteUrl = new URL(
    `/auth/setup?token=${encodeURIComponent(token)}`,
    request.url,
  ).toString();
  return json({ ok: true, email, invite_url: inviteUrl });
}

async function handleDeleteAdmin(env, yo, emailRaw) {
  const email = normalizeEmail(decodeURIComponent(emailRaw));
  if (email === yo.email) {
    return erroresJson(["No puedes eliminarte a ti mismo."], 400);
  }
  const existente = await env.DB.prepare("SELECT role FROM admins WHERE email = ?")
    .bind(email)
    .first();
  if (!existente) return erroresJson(["Administrador inexistente."], 404);
  if (existente.role === "superadmin" && (await countSuperadmins(env.DB)) <= 1) {
    return erroresJson(["Debe quedar al menos un superadministrador."], 400);
  }
  await env.DB.prepare("DELETE FROM admins WHERE email = ?").bind(email).run();
  return json({ ok: true });
}

// ---------- Login con correo y contraseña ----------

const ERROR_LOGIN = "Correo o contraseña incorrectos.";

/** POST /auth/password-login { email, password } */
async function handlePasswordLogin(request, env) {
  if (!env.SESSION_SECRET) {
    return erroresJson(["Falta configuración de acceso: revisa SESSION_SECRET."], 500);
  }
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const email = normalizeEmail(body.email);
  const password = String(body.password ?? "");

  const admin = email
    ? await env.DB.prepare("SELECT * FROM admins WHERE email = ?").bind(email).first()
    : null;

  const ahora = Date.now();
  if (admin && admin.locked_until && Date.parse(admin.locked_until) > ahora) {
    return erroresJson(
      ["Demasiados intentos fallidos. Inténtalo de nuevo dentro de 15 minutos."],
      429,
    );
  }

  if (!admin || !admin.password_hash) {
    // Mismo coste y mismo mensaje que una contraseña incorrecta, para no
    // revelar si el correo existe o aún no ha activado su contraseña.
    await hashPassword(password);
    return erroresJson([ERROR_LOGIN], 401);
  }

  const correcta = await verifyPassword(password, admin.password_hash);
  if (!correcta) {
    // Si el bloqueo anterior ya expiró, el contador empieza de cero.
    const base =
      admin.locked_until && Date.parse(admin.locked_until) <= ahora
        ? 0
        : Number(admin.failed_attempts) || 0;
    const intentos = base + 1;
    const lockedUntil =
      intentos >= MAX_FAILED_ATTEMPTS ? new Date(ahora + LOCKOUT_MS).toISOString() : null;
    await env.DB.prepare(
      "UPDATE admins SET failed_attempts = ?, locked_until = ? WHERE email = ?",
    )
      .bind(intentos, lockedUntil, email)
      .run();
    if (lockedUntil) {
      return erroresJson(
        ["Demasiados intentos fallidos. Inténtalo de nuevo dentro de 15 minutos."],
        429,
      );
    }
    return erroresJson([ERROR_LOGIN], 401);
  }

  await env.DB.prepare(
    "UPDATE admins SET failed_attempts = 0, locked_until = NULL WHERE email = ?",
  )
    .bind(email)
    .run();
  return json(
    { ok: true, email, role: admin.role },
    200,
    { "Set-Cookie": await sessionCookieHeader(email, env, admin.session_version) },
  );
}

/** Busca el admin de un token de activación válido y no caducado. */
async function adminPorToken(env, token) {
  if (!token || typeof token !== "string") return null;
  const tokenHash = await sha256Hex(token);
  const admin = await env.DB.prepare(
    "SELECT * FROM admins WHERE setup_token_hash = ?",
  )
    .bind(tokenHash)
    .first();
  if (!admin) return null;
  if (!admin.setup_expires || Date.parse(admin.setup_expires) <= Date.now()) return null;
  return admin;
}

/** POST /auth/setup { token, password, password_confirm? } */
async function handleSetup(request, env) {
  if (!env.SESSION_SECRET) {
    return erroresJson(["Falta configuración de acceso: revisa SESSION_SECRET."], 500);
  }
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);
  const password = String(body.password ?? "");
  const errores = [];
  if (password.length < MIN_PASSWORD_LENGTH) {
    errores.push(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
  }
  if (
    body.password_confirm !== undefined &&
    String(body.password_confirm) !== password
  ) {
    errores.push("Las contraseñas no coinciden.");
  }
  if (errores.length) return erroresJson(errores, 400);

  const admin = await adminPorToken(env, body.token);
  if (!admin) {
    return erroresJson(
      ["El enlace de activación no es válido o ha caducado. Pide uno nuevo a un superadministrador."],
      400,
    );
  }

  await env.DB.prepare(
    "UPDATE admins SET password_hash = ?, setup_token_hash = NULL, " +
      "setup_expires = NULL, failed_attempts = 0, locked_until = NULL WHERE email = ?",
  )
    .bind(await hashPassword(password), admin.email)
    .run();
  return json(
    { ok: true, email: admin.email, role: admin.role },
    200,
    { "Set-Cookie": await sessionCookieHeader(admin.email, env, admin.session_version) },
  );
}

// ---------- Router ----------

export async function handleRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const appName = env.APP_NAME || "PETICIÓN DE MATERIALES";

  try {
    // Páginas
    if (method === "GET" && path === "/") return html(publicPage(appName));
    if (method === "GET" && path === "/admin") {
      return html(adminPage(appName, { googleEnabled: googleAuthEnabled(env) }));
    }
    if (method === "GET" && path === "/auth/setup") {
      const admin = await adminPorToken(env, url.searchParams.get("token"));
      return html(
        setupPage(appName, { valid: Boolean(admin), email: admin ? admin.email : "" }),
      );
    }

    // Acceso con correo y contraseña
    if (method === "POST" && path === "/auth/password-login") {
      if (!checkCsrf(request)) return erroresJson(["Petición no válida."], 403);
      return handlePasswordLogin(request, env);
    }
    if (method === "POST" && path === "/auth/setup") {
      if (!checkCsrf(request)) return erroresJson(["Petición no válida."], 403);
      return handleSetup(request, env);
    }

    // Acceso con Google (opcional, AUTH_GOOGLE_ENABLED=true)
    if (method === "GET" && path === "/auth/login") return handleLogin(request, env);
    if (method === "GET" && path === "/auth/callback") return handleCallback(request, env);
    if (method === "POST" && path === "/auth/logout") {
      if (!checkCsrf(request)) return erroresJson(["Petición no válida."], 403);
      return handleLogout();
    }

    // API pública: sesión de almacén + catálogo y pedidos de ese almacén
    if (method === "POST" && path === "/api/almacen/login") {
      if (!checkCsrf(request)) return erroresJson(["Petición no válida."], 403);
      return handleAlmacenLogin(request, env);
    }
    if (method === "POST" && path === "/api/almacen/logout") {
      if (!checkCsrf(request)) return erroresJson(["Petición no válida."], 403);
      return handleAlmacenLogout();
    }
    if (method === "GET" && path === "/api/almacen/sesion") {
      return handleAlmacenSesion(request, env);
    }
    if (method === "GET" && path === "/api/almacen/pedidos") {
      return handleMisPedidos(request, env);
    }
    const incidenciaPedido = path.match(
      /^\/api\/almacen\/pedidos\/([^/]+)\/incidencias$/,
    );
    if (method === "POST" && incidenciaPedido) {
      if (!checkCsrf(request)) return erroresJson(["Petición no válida."], 403);
      return handleCrearIncidencia(request, env, incidenciaPedido[1]);
    }
    if (method === "GET" && path.startsWith("/api/almacen/pedidos/")) {
      return handleMiPedido(request, env, path.slice("/api/almacen/pedidos/".length));
    }
    if (method === "GET" && path === "/api/catalog") return handleCatalog(request, env);
    if (method === "POST" && path === "/api/orders") {
      if (!checkCsrf(request)) return erroresJson(["Petición no válida."], 403);
      return handleCreateOrder(request, env);
    }

    // Integraciones con token (sin sesión ni CSRF: no vienen de un
    // navegador, vienen de Brevo o del RPA/sistema intermedio).
    if (method === "POST" && path === "/api/brevo/webhook") {
      return handleBrevoWebhook(request, env, url);
    }
    if (method === "POST" && path === "/api/rpa/confirmacion") {
      return handleRpaConfirmacion(request, env, url);
    }

    // API de administración
    if (path.startsWith("/api/admin/")) {
      const esMutacion = method !== "GET";
      if (esMutacion && !checkCsrf(request)) {
        return erroresJson(["Petición no válida."], 403);
      }
      const gestionAdmins = path === "/api/admin/admins" || path.startsWith("/api/admin/admins/");
      const yo = await requireAdmin(request, env, { superadmin: gestionAdmins });
      if (isResponse(yo)) return yo;

      if (method === "GET" && path === "/api/admin/me") {
        return json({ email: yo.email, role: yo.role });
      }
      if (method === "GET" && path === "/api/admin/materiales") {
        const materiales = await listMateriales(env.DB);
        return json({
          materiales: materiales.map((m) => ({ ...m, bloqueado: Boolean(m.bloqueado) })),
        });
      }
      if (method === "POST" && path === "/api/admin/materiales") {
        return handleSaveMaterial(request, env);
      }
      if (method === "DELETE" && path.startsWith("/api/admin/materiales/")) {
        return handleDeleteMaterial(env, decodeURIComponent(path.slice("/api/admin/materiales/".length)));
      }
      if (method === "GET" && path === "/api/admin/almacenes") {
        return json({ almacenes: await listAlmacenes(env.DB) });
      }
      if (method === "POST" && path === "/api/admin/almacenes") {
        return handleSaveAlmacen(request, env);
      }
      if (method === "DELETE" && path.startsWith("/api/admin/almacenes/")) {
        return handleDeleteAlmacen(env, decodeURIComponent(path.slice("/api/admin/almacenes/".length)));
      }
      if (method === "GET" && path === "/api/admin/disclaimer") {
        return json({ disclaimer: await getDisclaimer(env.DB) });
      }
      if (method === "PUT" && path === "/api/admin/disclaimer") {
        return handleSaveDisclaimer(request, env);
      }
      if (method === "POST" && path === "/api/admin/almacen-password") {
        return handleSaveAlmacenPassword(request, env);
      }
      if (method === "GET" && path === "/api/admin/correo-destinatario") {
        return handleGetCorreoDestinatario(env);
      }
      if (method === "POST" && path === "/api/admin/correo-destinatario") {
        return handleSaveCorreoDestinatario(request, env);
      }
      if (method === "GET" && path === "/api/admin/correo-incidencias") {
        return handleGetCorreoIncidencias(env);
      }
      if (method === "POST" && path === "/api/admin/correo-incidencias") {
        return handleSaveCorreoIncidencias(request, env);
      }
      if (method === "GET" && path === "/api/admin/incidencias") {
        return handleListIncidencias(env);
      }
      const resolverIncidencia = path.match(
        /^\/api\/admin\/incidencias\/(\d+)\/resolver$/,
      );
      if (method === "POST" && resolverIncidencia) {
        return handleResolverIncidencia(env, resolverIncidencia[1]);
      }
      if (method === "GET" && path === "/api/admin/pedidos") {
        const pedidos = await listPedidos(env.DB, 200);
        return json({
          pedidos: pedidos.map((p) => {
            const visible = estadoVisibleDetalle(p);
            return {
              ...p,
              estado_visible: visible.clave,
              estado_etiqueta: visible.etiqueta,
              estado_color: visible.color,
              estado_descripcion: visible.descripcion,
            };
          }),
        });
      }
      if (method === "GET" && path === "/api/admin/salud") {
        return handleSalud(env);
      }
      if (method === "POST" && path === "/api/admin/rpa/procesar-correo") {
        return handleProcesarCorreoRpa(request, env);
      }
      const pedidoGrupo = path.match(
        /^\/api\/admin\/pedidos\/([^/]+)\/(reenviar|excel|rpa)$/,
      );
      if (pedidoGrupo && method === "POST" && pedidoGrupo[2] === "reenviar") {
        return handleReenviarPedido(env, pedidoGrupo[1]);
      }
      if (pedidoGrupo && method === "GET" && pedidoGrupo[2] === "excel") {
        return handleDescargarExcelPedido(env, pedidoGrupo[1]);
      }
      if (pedidoGrupo && method === "POST" && pedidoGrupo[2] === "rpa") {
        return handleMarcarRpaPedido(request, env, pedidoGrupo[1]);
      }
      if (method === "GET" && path === "/api/admin/orders.csv") {
        const pedidos = await listPedidos(env.DB, 10000);
        return csvResponse(
          toCsv(pedidos, [
            "id", "codigo_pedido", "grupo", "fecha", "almacen",
            "codigo_material", "descripcion", "proveedor", "ob_value",
            "cantidad", "estado", "email_enviado_at", "email_entregado_at",
            "email_message_id", "email_error", "rpa_estado", "rpa_detalle",
            "oa", "resultado_rpa",
            "rpa_at",
          ]),
          "pedidos.csv",
        );
      }
      if (method === "GET" && path === "/api/admin/materials.csv") {
        const materiales = await listMateriales(env.DB);
        const filas = materiales.map((m) => ({ ...m, almacenes: m.almacenes.join(";") }));
        return csvResponse(
          toCsv(filas, [
            "codigo", "descripcion", "proveedor", "ob_value",
            "multiplo", "maximo", "bloqueado", "almacenes",
          ]),
          "materiales.csv",
        );
      }
      if (method === "GET" && path === "/api/admin/admins") {
        const { results } = await env.DB.prepare(
          "SELECT email, role, created_at, " +
            "(password_hash IS NOT NULL) AS has_password FROM admins ORDER BY email",
        ).all();
        return json({
          admins: results.map((a) => ({ ...a, has_password: Boolean(a.has_password) })),
        });
      }
      if (method === "POST" && path === "/api/admin/admins") {
        return handleSaveAdmin(request, env, yo);
      }
      if (
        method === "POST" &&
        path.startsWith("/api/admin/admins/") &&
        path.endsWith("/invite")
      ) {
        const emailRaw = path.slice(
          "/api/admin/admins/".length,
          -"/invite".length,
        );
        return handleInviteAdmin(request, env, emailRaw);
      }
      if (method === "DELETE" && path.startsWith("/api/admin/admins/")) {
        return handleDeleteAdmin(env, yo, path.slice("/api/admin/admins/".length));
      }
      return erroresJson(["Ruta no encontrada."], 404);
    }

    if (path.startsWith("/api/") || path.startsWith("/auth/")) {
      return erroresJson(["Ruta no encontrada."], 404);
    }
    return new Response("Página no encontrada.", {
      status: 404,
      headers: { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" },
    });
  } catch (err) {
    console.error("Error inesperado:", err);
    return erroresJson(["Ha ocurrido un error inesperado."], 500);
  }
}

export default {
  fetch(request, env) {
    return handleRequest(request, env);
  },
};
