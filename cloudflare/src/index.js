// Worker principal: router y API JSON sobre Cloudflare D1 (binding DB).
//
// Público:
//   GET  /                 página de petición de materiales
//   GET  /api/catalog      almacenes, materiales no bloqueados y disclaimer
//   POST /api/orders       registra un pedido (validación de core.py)
//
// Administradores (sesión de Google + fila en la tabla admins):
//   GET    /admin
//   GET    /api/admin/me
//   GET    /api/admin/materiales        POST /api/admin/materiales
//   DELETE /api/admin/materiales/:codigo
//   GET    /api/admin/almacenes         POST /api/admin/almacenes
//   DELETE /api/admin/almacenes/:codigo
//   GET    /api/admin/disclaimer        PUT  /api/admin/disclaimer
//   GET    /api/admin/pedidos           (últimos 200)
//   GET    /api/admin/orders.csv        GET  /api/admin/materials.csv
//   GET    /api/admin/admins            POST /api/admin/admins   (solo superadmin)
//   DELETE /api/admin/admins/:email     (solo superadmin)
//
// Acceso: ver auth.js (/auth/login, /auth/callback, /auth/logout).
// Errores siempre en JSON: { errores: [...] } con 400/401/403/404.

import {
  normalizeCode,
  normalizeEmail,
  validateDireccion,
  validateMaterial,
  validateCantidad,
} from "./logic.js";
import { getSessionEmail, handleLogin, handleCallback, handleLogout } from "./auth.js";
import { publicPage, adminPage } from "./pages.js";

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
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

// ---------- Autorización de administradores ----------

/**
 * Comprueba sesión + tabla admins en cada petición (revocación inmediata).
 * Devuelve { email, role } o una Response de error 401/403.
 */
async function requireAdmin(request, env, { superadmin = false } = {}) {
  const email = await getSessionEmail(request, env);
  if (!email) return erroresJson(["No has iniciado sesión."], 401);
  const row = await env.DB.prepare("SELECT role FROM admins WHERE email = ?")
    .bind(email)
    .first();
  if (!row) {
    return json(
      { errores: ["Tu cuenta no tiene acceso de administrador."], email },
      403,
    );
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

// ---------- Manejadores públicos ----------

async function handleCatalog(env) {
  const [almacenes, materiales, disclaimer] = await Promise.all([
    listAlmacenes(env.DB),
    listMateriales(env.DB, { soloDisponibles: true }),
    getDisclaimer(env.DB),
  ]);
  return json({
    almacenes,
    materiales: materiales.map((m) => ({
      codigo: m.codigo,
      descripcion: m.descripcion,
      proveedor: m.proveedor,
      multiplo: m.multiplo,
      maximo: m.maximo,
      almacenes: m.almacenes,
    })),
    disclaimer,
  });
}

async function handleCreateOrder(request, env) {
  const body = await readJsonBody(request);
  if (!body) return erroresJson(["Cuerpo JSON no válido."], 400);

  const almacen = normalizeCode(body.almacen);
  const codigoMaterial = normalizeCode(body.codigo_material ?? body.material);
  const cantidad = Number(body.cantidad);
  if (!Number.isInteger(cantidad)) {
    return erroresJson(["La cantidad debe ser un número entero."], 400);
  }

  // Misma validación que crear_pedido() en core.py.
  const material = await getMaterial(env.DB, codigoMaterial);
  if (!material) return erroresJson(["Material inexistente."], 400);
  if (material.bloqueado) return erroresJson(["Material bloqueado."], 400);
  if (!material.almacenes.includes(almacen)) {
    return erroresJson(["Material no permitido para este almacén."], 400);
  }
  const errores = validateCantidad(cantidad, material.multiplo, material.maximo);
  if (errores.length) return erroresJson(errores, 400);

  const fecha = new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");
  const result = await env.DB.prepare(
    "INSERT INTO pedidos (fecha, almacen, codigo_material, descripcion, proveedor, ob_value, cantidad) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      fecha,
      almacen,
      material.codigo,
      material.descripcion,
      material.proveedor,
      material.ob_value,
      cantidad,
    )
    .run();
  return json({ id: result.meta.last_row_id }, 201);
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

async function countSuperadmins(db) {
  const row = await db
    .prepare("SELECT COUNT(*) AS total FROM admins WHERE role = 'superadmin'")
    .first();
  return row ? row.total : 0;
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
  return json({ ok: true, email, role });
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

// ---------- Router ----------

export async function handleRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const appName = env.APP_NAME || "PETICIÓN DE MATERIALES";

  try {
    // Páginas
    if (method === "GET" && path === "/") return html(publicPage(appName));
    if (method === "GET" && path === "/admin") return html(adminPage(appName));

    // Acceso con Google
    if (method === "GET" && path === "/auth/login") return handleLogin(request, env);
    if (method === "GET" && path === "/auth/callback") return handleCallback(request, env);
    if (method === "POST" && path === "/auth/logout") {
      if (!checkCsrf(request)) return erroresJson(["Petición no válida."], 403);
      return handleLogout();
    }

    // API pública
    if (method === "GET" && path === "/api/catalog") return handleCatalog(env);
    if (method === "POST" && path === "/api/orders") {
      if (!checkCsrf(request)) return erroresJson(["Petición no válida."], 403);
      return handleCreateOrder(request, env);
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
      if (method === "GET" && path === "/api/admin/pedidos") {
        return json({ pedidos: await listPedidos(env.DB, 200) });
      }
      if (method === "GET" && path === "/api/admin/orders.csv") {
        const pedidos = await listPedidos(env.DB, 10000);
        return csvResponse(
          toCsv(pedidos, [
            "id", "fecha", "almacen", "codigo_material", "descripcion",
            "proveedor", "ob_value", "cantidad", "estado",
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
          "SELECT email, role, created_at FROM admins ORDER BY email",
        ).all();
        return json({ admins: results });
      }
      if (method === "POST" && path === "/api/admin/admins") {
        return handleSaveAdmin(request, env, yo);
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
