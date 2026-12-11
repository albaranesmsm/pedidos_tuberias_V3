// Prueba del router con un D1 falso en memoria: entiende solo las consultas
// que usa src/index.js, suficiente para validar pedidos y autorización.
import { test } from "node:test";
import assert from "node:assert/strict";

import { handleRequest } from "../src/index.js";
import { createSessionValue } from "../src/auth.js";
import { hashPassword } from "../src/passwords.js";

function crearDbFalsa() {
  const tablas = {
    direcciones: [
      { codigo: "1234", descripcion: "Almacén central" },
      { codigo: "5678", descripcion: "Otro almacén" },
      // Almacén de la lista especial del antiguo app.py (reglas de
      // proveedor/OB por almacén).
      { codigo: "8005", descripcion: "Almacén especial" },
    ],
    materiales: [
      {
        codigo: "ABC123", descripcion: "Tubo de ejemplo", proveedor: "Proveedor SA",
        ob_value: "OB-1", multiplo: 5, maximo: 50, bloqueado: 0,
      },
      {
        codigo: "BLOQ1", descripcion: "Material bloqueado", proveedor: "Proveedor SA",
        ob_value: "", multiplo: 1, maximo: 10, bloqueado: 1,
      },
      {
        codigo: "XYZ789", descripcion: "Solo para el otro almacén", proveedor: "Proveedor SA",
        ob_value: "OB-2", multiplo: 1, maximo: 10, bloqueado: 0,
      },
      {
        codigo: "DEF456", descripcion: "Segundo material", proveedor: "Proveedor SA",
        ob_value: "OB-1", multiplo: 10, maximo: 100, bloqueado: 0,
      },
      // Artículos reales del antiguo app.py para probar las reglas:
      // con cambio, sin cambio y químico de otro proveedor.
      {
        codigo: "1600051", descripcion: "PYTHON A2 Inund 2 P", proveedor: "13161",
        ob_value: "14001931", multiplo: 25, maximo: 500, bloqueado: 0,
      },
      {
        codigo: "1600043", descripcion: "TUB DESAG PVC//PVC", proveedor: "13161",
        ob_value: "14001931", multiplo: 50, maximo: 1500, bloqueado: 0,
      },
      {
        codigo: "0400153", descripcion: "DINFEX Antialgas", proveedor: "10381",
        ob_value: "31005896", multiplo: 10, maximo: 300, bloqueado: 0,
      },
    ],
    materiales_almacenes: [
      { codigo_material: "ABC123", almacen: "1234" },
      { codigo_material: "BLOQ1", almacen: "1234" },
      { codigo_material: "DEF456", almacen: "1234" },
      { codigo_material: "XYZ789", almacen: "5678" },
      { codigo_material: "1600051", almacen: "1234" },
      { codigo_material: "1600051", almacen: "8005" },
      { codigo_material: "1600043", almacen: "8005" },
      { codigo_material: "0400153", almacen: "8005" },
    ],
    configuracion: [],
    intentos_almacen: [],
    disclaimers: [{ id: 1, texto: "Texto de aviso" }],
    pedidos: [],
    pedido_codigos: [],
    pedido_eventos: [],
    incidencias: [],
    admins: [
      {
        email: "jefe@example.com", role: "superadmin", created_at: "2026-01-01T00:00:00.000Z",
        password_hash: null, setup_token_hash: null, setup_expires: null,
        failed_attempts: 0, locked_until: null, session_version: 0,
      },
      {
        email: "admin@example.com", role: "admin", created_at: "2026-01-01T00:00:00.000Z",
        password_hash: null, setup_token_hash: null, setup_expires: null,
        failed_attempts: 0, locked_until: null, session_version: 0,
      },
    ],
  };
  let siguientePedidoId = 1;
  let siguienteEventoId = 1;
  let siguienteIncidenciaId = 1;

  function ejecutar(sql, args) {
    const s = sql.replace(/\s+/g, " ").trim();
    if (s.startsWith("SELECT codigo, descripcion FROM direcciones ORDER")) {
      return { all: [...tablas.direcciones] };
    }
    if (s.startsWith("SELECT codigo FROM direcciones WHERE")) {
      return { first: tablas.direcciones.find((d) => d.codigo === args[0]) ?? null };
    }
    if (s.startsWith("SELECT codigo, descripcion FROM direcciones WHERE")) {
      return { first: tablas.direcciones.find((d) => d.codigo === args[0]) ?? null };
    }
    if (s.startsWith("SELECT valor FROM configuracion WHERE")) {
      return { first: tablas.configuracion.find((c) => c.clave === args[0]) ?? null };
    }
    if (s.startsWith("INSERT INTO configuracion")) {
      const fila = { clave: args[0], valor: args[1], updated_at: args[2] };
      const idx = tablas.configuracion.findIndex((c) => c.clave === args[0]);
      if (idx >= 0) tablas.configuracion[idx] = fila;
      else tablas.configuracion.push(fila);
      return { run: { meta: {} } };
    }
    if (s.startsWith("SELECT fallos, bloqueado_hasta FROM intentos_almacen")) {
      return { first: tablas.intentos_almacen.find((i) => i.almacen === args[0]) ?? null };
    }
    if (s.startsWith("INSERT INTO intentos_almacen")) {
      const fila = { almacen: args[0], fallos: args[1], bloqueado_hasta: args[2] };
      const idx = tablas.intentos_almacen.findIndex((i) => i.almacen === args[0]);
      if (idx >= 0) tablas.intentos_almacen[idx] = fila;
      else tablas.intentos_almacen.push(fila);
      return { run: { meta: {} } };
    }
    if (s === "DELETE FROM intentos_almacen") {
      tablas.intentos_almacen = [];
      return { run: { meta: {} } };
    }
    if (s.startsWith("DELETE FROM intentos_almacen WHERE")) {
      tablas.intentos_almacen = tablas.intentos_almacen.filter((i) => i.almacen !== args[0]);
      return { run: { meta: {} } };
    }
    if (s.startsWith("SELECT m.* FROM materiales m JOIN")) {
      const permitidos = new Set(
        tablas.materiales_almacenes
          .filter((r) => r.almacen === args[0])
          .map((r) => r.codigo_material),
      );
      return {
        all: tablas.materiales.filter((m) => !m.bloqueado && permitidos.has(m.codigo)),
      };
    }
    if (s.startsWith("SELECT * FROM materiales WHERE bloqueado")) {
      return { all: tablas.materiales.filter((m) => !m.bloqueado) };
    }
    if (s.startsWith("SELECT * FROM materiales WHERE codigo")) {
      return { first: tablas.materiales.find((m) => m.codigo === args[0]) ?? null };
    }
    if (s.startsWith("SELECT * FROM materiales")) {
      return { all: [...tablas.materiales] };
    }
    if (s.startsWith("SELECT codigo_material, almacen FROM materiales_almacenes")) {
      return { all: [...tablas.materiales_almacenes] };
    }
    if (s.startsWith("SELECT almacen FROM materiales_almacenes WHERE")) {
      return {
        all: tablas.materiales_almacenes
          .filter((r) => r.codigo_material === args[0])
          .map((r) => ({ almacen: r.almacen })),
      };
    }
    if (s.startsWith("SELECT texto FROM disclaimers")) {
      const ultimo = tablas.disclaimers[tablas.disclaimers.length - 1];
      return { first: ultimo ? { texto: ultimo.texto } : null };
    }
    if (s.startsWith("SELECT id FROM disclaimers")) {
      const ultimo = tablas.disclaimers[tablas.disclaimers.length - 1];
      return { first: ultimo ? { id: ultimo.id } : null };
    }
    if (s.startsWith("SELECT codigo_pedido FROM pedido_codigos WHERE")) {
      const prefijo = String(args[0]).replace(/%$/, "");
      return {
        all: tablas.pedido_codigos
          .filter((c) => c.codigo_pedido.startsWith(prefijo))
          .map((c) => ({ codigo_pedido: c.codigo_pedido })),
      };
    }
    if (s.startsWith("INSERT INTO pedido_codigos")) {
      if (
        tablas.pedido_codigos.some(
          (c) => c.codigo_pedido === args[0] || c.grupo === args[1],
        )
      ) {
        throw new Error("UNIQUE constraint failed: pedido_codigos.codigo_pedido");
      }
      tablas.pedido_codigos.push({
        codigo_pedido: args[0], grupo: args[1], almacen: args[2],
        created_at: args[3],
      });
      return { run: { meta: {} } };
    }
    if (s.startsWith("INSERT INTO pedido_eventos")) {
      tablas.pedido_eventos.push({
        id: siguienteEventoId++, codigo_pedido: args[0], grupo: args[1],
        tipo: args[2], detalle: args[3], created_at: args[4],
      });
      return { run: { meta: {} } };
    }
    if (s.startsWith("SELECT * FROM pedidos WHERE almacen = ? AND codigo_pedido")) {
      return {
        all: tablas.pedidos.filter(
          (p) => p.almacen === args[0] && p.codigo_pedido === args[1],
        ),
      };
    }
    if (s.startsWith("SELECT * FROM pedidos WHERE almacen")) {
      return {
        all: [...tablas.pedidos]
          .filter((p) => p.almacen === args[0])
          .reverse()
          .slice(0, args[1]),
      };
    }
    if (s.startsWith("SELECT * FROM pedidos WHERE codigo_pedido")) {
      return {
        all: tablas.pedidos.filter((p) => p.codigo_pedido === args[0]),
      };
    }
    if (s.startsWith("SELECT * FROM pedidos WHERE email_message_id IN")) {
      return {
        all: tablas.pedidos.filter((p) => args.includes(p.email_message_id)),
      };
    }
    if (s.startsWith("SELECT * FROM pedidos WHERE grupo")) {
      return {
        all: tablas.pedidos.filter((p) => p.grupo === args[0]),
      };
    }
    if (s.startsWith("SELECT * FROM pedidos")) {
      return { all: [...tablas.pedidos].reverse().slice(0, args[0]) };
    }
    if (s.startsWith("INSERT INTO pedidos")) {
      const id = siguientePedidoId++;
      tablas.pedidos.push({
        id, fecha: args[0], almacen: args[1], codigo_material: args[2],
        descripcion: args[3], proveedor: args[4], ob_value: args[5],
        cantidad: args[6], grupo: args[7] ?? null,
        codigo_pedido: args[8] ?? null, estado: "pendiente",
        email_enviado_at: null, email_error: null,
        email_message_id: null, email_entregado_at: null,
        rpa_estado: null, rpa_detalle: null, rpa_at: null,
        oa: null, resultado_rpa: null,
      });
      return { run: { meta: { last_row_id: id } } };
    }
    if (s.startsWith("UPDATE pedidos SET") && s.endsWith("WHERE id = ?")) {
      const fila = tablas.pedidos.find((p) => p.id === args[args.length - 1]);
      if (fila) {
        const asignaciones = s
          .slice("UPDATE pedidos SET ".length, s.lastIndexOf(" WHERE id = ?"))
          .split(", ");
        let i = 0;
        for (const asignacion of asignaciones) {
          const [columna, valor] = asignacion.split(" = ");
          if (valor === "?") fila[columna] = args[i++];
          else if (valor === "NULL") fila[columna] = null;
          else fila[columna] = valor.replace(/^'|'$/g, "");
        }
      }
      return { run: { meta: {} } };
    }
    if (s.startsWith("UPDATE pedidos SET")) {
      const grupo = args[args.length - 1];
      const asignaciones = s
        .slice("UPDATE pedidos SET ".length, s.lastIndexOf(" WHERE grupo = ?"))
        .split(", ");
      for (const pedido of tablas.pedidos.filter((p) => p.grupo === grupo)) {
        let i = 0;
        for (const asignacion of asignaciones) {
          const [columna, valor] = asignacion.split(" = ");
          if (valor === "?") pedido[columna] = args[i++];
          else if (valor === "NULL") pedido[columna] = null;
          else pedido[columna] = valor.replace(/^'|'$/g, "");
        }
      }
      return { run: { meta: {} } };
    }
    if (s.startsWith("INSERT INTO incidencias")) {
      const id = siguienteIncidenciaId++;
      tablas.incidencias.push({
        id, codigo_pedido: args[0], grupo: args[1], almacen: args[2],
        tipo: args[3], texto: args[4], contacto_email: args[5],
        contacto_telefono: args[6], estado: "abierta",
        created_at: args[7], resuelta_at: null,
        email_enviado_at: null, email_error: null,
      });
      return { run: { meta: { last_row_id: id } } };
    }
    if (s.startsWith("SELECT * FROM incidencias WHERE almacen")) {
      return {
        all: [...tablas.incidencias]
          .filter((i) => i.almacen === args[0] && i.estado === "abierta")
          .reverse(),
      };
    }
    if (s.startsWith("SELECT * FROM incidencias WHERE estado")) {
      return {
        all: [...tablas.incidencias]
          .filter((i) => i.estado === "abierta")
          .reverse()
          .slice(0, args[0]),
      };
    }
    if (s.startsWith("SELECT * FROM incidencias WHERE id")) {
      return { first: tablas.incidencias.find((i) => i.id === args[0]) ?? null };
    }
    if (s.startsWith("SELECT * FROM incidencias")) {
      return { all: [...tablas.incidencias].reverse().slice(0, args[0]) };
    }
    if (s.startsWith("UPDATE incidencias SET")) {
      const fila = tablas.incidencias.find((i) => i.id === args[args.length - 1]);
      if (fila) {
        const asignaciones = s
          .slice("UPDATE incidencias SET ".length, s.lastIndexOf(" WHERE id = ?"))
          .split(", ");
        let i = 0;
        for (const asignacion of asignaciones) {
          const [columna, valor] = asignacion.split(" = ");
          if (valor === "?") fila[columna] = args[i++];
          else if (valor === "NULL") fila[columna] = null;
          else fila[columna] = valor.replace(/^'|'$/g, "");
        }
      }
      return { run: { meta: {} } };
    }
    if (s.startsWith("SELECT * FROM admins WHERE email")) {
      return { first: tablas.admins.find((a) => a.email === args[0]) ?? null };
    }
    if (s.startsWith("SELECT * FROM admins WHERE setup_token_hash")) {
      return { first: tablas.admins.find((a) => a.setup_token_hash === args[0]) ?? null };
    }
    if (s.startsWith("SELECT role, session_version FROM admins WHERE")) {
      const row = tablas.admins.find((a) => a.email === args[0]);
      return { first: row ? { role: row.role, session_version: row.session_version } : null };
    }
    if (s.startsWith("SELECT role FROM admins WHERE")) {
      const row = tablas.admins.find((a) => a.email === args[0]);
      return { first: row ? { role: row.role } : null };
    }
    if (s.startsWith("SELECT session_version FROM admins WHERE")) {
      const row = tablas.admins.find((a) => a.email === args[0]);
      return { first: row ? { session_version: row.session_version } : null };
    }
    if (s.startsWith("SELECT email FROM admins WHERE")) {
      const row = tablas.admins.find((a) => a.email === args[0]);
      return { first: row ? { email: row.email } : null };
    }
    if (s.startsWith("UPDATE admins SET")) {
      const email = args[args.length - 1];
      const row = tablas.admins.find((a) => a.email === email);
      if (!row) return { run: { meta: {} } };
      const asignaciones = s
        .slice("UPDATE admins SET ".length, s.lastIndexOf(" WHERE email = ?"))
        .split(", ");
      let i = 0;
      for (const asignacion of asignaciones) {
        const [columna, valor] = asignacion.split(" = ");
        if (valor === "?") row[columna] = args[i++];
        else if (valor === "NULL") row[columna] = null;
        else if (valor === "session_version + 1") row.session_version += 1;
        else row[columna] = Number(valor);
      }
      return { run: { meta: {} } };
    }
    if (s.startsWith("SELECT COUNT(*) AS total FROM admins")) {
      return { first: { total: tablas.admins.filter((a) => a.role === "superadmin").length } };
    }
    if (s.startsWith("SELECT email, role, created_at")) {
      return {
        all: tablas.admins.map((a) => ({
          email: a.email, role: a.role, created_at: a.created_at,
          has_password: a.password_hash ? 1 : 0,
        })),
      };
    }
    if (s.startsWith("INSERT INTO admins")) {
      const esBootstrap = s.includes("'superadmin', ?");
      const email = args[0];
      const role = esBootstrap ? "superadmin" : args[1];
      const created = esBootstrap ? args[1] : args[2];
      const existente = tablas.admins.find((a) => a.email === email);
      if (existente) existente.role = role;
      else {
        tablas.admins.push({
          email, role, created_at: created,
          password_hash: null, setup_token_hash: null, setup_expires: null,
          failed_attempts: 0, locked_until: null, session_version: 0,
        });
      }
      return { run: { meta: {} } };
    }
    if (s.startsWith("DELETE FROM admins")) {
      tablas.admins = tablas.admins.filter((a) => a.email !== args[0]);
      return { run: { meta: {} } };
    }
    if (s.startsWith("INSERT INTO direcciones")) {
      const existente = tablas.direcciones.find((d) => d.codigo === args[0]);
      if (existente) existente.descripcion = args[1];
      else tablas.direcciones.push({ codigo: args[0], descripcion: args[1] });
      return { run: { meta: {} } };
    }
    if (s.startsWith("INSERT INTO materiales (")) {
      const datos = {
        codigo: args[0], descripcion: args[1], proveedor: args[2], ob_value: args[3],
        multiplo: args[4], maximo: args[5], bloqueado: args[6],
      };
      const idx = tablas.materiales.findIndex((m) => m.codigo === datos.codigo);
      if (idx >= 0) tablas.materiales[idx] = datos;
      else tablas.materiales.push(datos);
      return { run: { meta: {} } };
    }
    if (s.startsWith("INSERT INTO materiales_almacenes")) {
      tablas.materiales_almacenes.push({ codigo_material: args[0], almacen: args[1] });
      return { run: { meta: {} } };
    }
    if (s.startsWith("DELETE FROM materiales_almacenes WHERE codigo_material")) {
      tablas.materiales_almacenes = tablas.materiales_almacenes.filter(
        (r) => r.codigo_material !== args[0],
      );
      return { run: { meta: {} } };
    }
    if (s.startsWith("DELETE FROM materiales_almacenes WHERE almacen")) {
      tablas.materiales_almacenes = tablas.materiales_almacenes.filter(
        (r) => r.almacen !== args[0],
      );
      return { run: { meta: {} } };
    }
    if (s.startsWith("DELETE FROM materiales WHERE")) {
      tablas.materiales = tablas.materiales.filter((m) => m.codigo !== args[0]);
      return { run: { meta: {} } };
    }
    if (s.startsWith("DELETE FROM direcciones WHERE")) {
      tablas.direcciones = tablas.direcciones.filter((d) => d.codigo !== args[0]);
      return { run: { meta: {} } };
    }
    if (s.startsWith("UPDATE disclaimers")) {
      const row = tablas.disclaimers.find((d) => d.id === args[1]);
      if (row) row.texto = args[0];
      return { run: { meta: {} } };
    }
    if (s.startsWith("INSERT INTO disclaimers")) {
      tablas.disclaimers.push({ id: tablas.disclaimers.length + 1, texto: args[0] });
      return { run: { meta: {} } };
    }
    throw new Error(`Consulta no soportada por el D1 falso: ${s}`);
  }

  return {
    tablas,
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...valores) {
          args = valores;
          return stmt;
        },
        async all() {
          return { results: ejecutar(sql, args).all ?? [] };
        },
        async first() {
          return ejecutar(sql, args).first ?? null;
        },
        async run() {
          return ejecutar(sql, args).run ?? { meta: {} };
        },
      };
      return stmt;
    },
    async batch(statements) {
      const resultados = [];
      for (const stmt of statements) resultados.push(await stmt.run());
      return resultados;
    },
  };
}

const SECRET = "secreto-de-prueba-no-real";

function crearEnv() {
  return {
    DB: crearDbFalsa(),
    APP_NAME: "PETICIÓN DE MATERIALES",
    SESSION_SECRET: SECRET,
    GOOGLE_CLIENT_ID: "cliente-de-prueba",
    GOOGLE_CLIENT_SECRET: "secreto-google-de-prueba",
    INITIAL_ADMIN_EMAIL: "jefe@example.com",
    WAREHOUSE_PASSWORD: "clave-comun-de-prueba",
  };
}

function peticion(ruta, { method = "GET", body, cookie, csrf = true, headers: extra } = {}) {
  const headers = { ...(extra || {}) };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (csrf && method !== "GET") {
    headers["X-Requested-With"] = "fetch";
    headers.Origin = "https://example.com";
  }
  if (cookie) headers.Cookie = cookie;
  return new Request(`https://example.com${ruta}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function cookieSesion(email) {
  return `session=${await createSessionValue(email, SECRET)}`;
}

// ---------- Login de almacén y pedidos de varias líneas ----------

async function loginAlmacen(env, almacen = "1234", password = "clave-comun-de-prueba") {
  const res = await handleRequest(
    peticion("/api/almacen/login", { method: "POST", body: { almacen, password } }),
    env,
  );
  assert.equal(res.status, 200, `login almacén ${almacen}`);
  return res.headers.get("Set-Cookie").split(";")[0];
}

test("login de almacén correcto crea sesión y /api/almacen/sesion la reconoce", async () => {
  const env = crearEnv();
  const sinSesion = await handleRequest(peticion("/api/almacen/sesion"), env);
  assert.equal(sinSesion.status, 401);

  const res = await handleRequest(
    peticion("/api/almacen/login", {
      method: "POST",
      body: { almacen: "1234", password: "clave-comun-de-prueba" },
    }),
    env,
  );
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    ok: true, almacen: "1234", descripcion: "Almacén central",
  });
  const setCookie = res.headers.get("Set-Cookie");
  assert.ok(setCookie.startsWith("almacen_session="));
  assert.ok(setCookie.includes("HttpOnly"));
  assert.ok(setCookie.includes("Secure"));
  assert.ok(setCookie.includes("SameSite=Lax"));

  const cookie = setCookie.split(";")[0];
  const sesion = await handleRequest(peticion("/api/almacen/sesion", { cookie }), env);
  assert.equal(sesion.status, 200);
  assert.deepEqual(await sesion.json(), { almacen: "1234", descripcion: "Almacén central" });

  // La sesión de almacén no sirve como sesión de administrador.
  const admin = await handleRequest(peticion("/api/admin/me", { cookie }), env);
  assert.equal(admin.status, 401);

  // Logout: borra la cookie.
  const logout = await handleRequest(
    peticion("/api/almacen/logout", { method: "POST", cookie, body: {} }),
    env,
  );
  assert.equal(logout.status, 200);
  assert.ok(logout.headers.get("Set-Cookie").includes("Max-Age=0"));
});

test("login de almacén incorrecto: mismo 401 genérico falle lo que falle", async () => {
  const env = crearEnv();
  const casos = [
    { almacen: "1234", password: "clave-equivocada" }, // contraseña mal
    { almacen: "9999", password: "clave-comun-de-prueba" }, // almacén no existe
    { almacen: "abc", password: "clave-comun-de-prueba" }, // formato mal
    { almacen: "", password: "" },
  ];
  for (const body of casos) {
    const res = await handleRequest(
      peticion("/api/almacen/login", { method: "POST", body }),
      env,
    );
    assert.equal(res.status, 401, JSON.stringify(body));
    assert.deepEqual((await res.json()).errores, ["Almacén o contraseña incorrectos."]);
    assert.equal(res.headers.get("Set-Cookie"), null);
  }
  const sinCsrf = await handleRequest(
    peticion("/api/almacen/login", {
      method: "POST",
      csrf: false,
      body: { almacen: "1234", password: "clave-comun-de-prueba" },
    }),
    env,
  );
  assert.equal(sinCsrf.status, 403);
});

test("tras 5 fallos el almacén se bloquea 15 minutos y acertar reinicia", async () => {
  const env = crearEnv();
  const intentar = (password) =>
    handleRequest(
      peticion("/api/almacen/login", {
        method: "POST",
        body: { almacen: "1234", password },
      }),
      env,
    );
  for (let i = 0; i < 4; i++) assert.equal((await intentar("mala")).status, 401);
  assert.equal((await intentar("mala")).status, 429);
  // Ni con la contraseña correcta se entra durante el bloqueo.
  assert.equal((await intentar("clave-comun-de-prueba")).status, 429);
  // Otro almacén no queda bloqueado.
  await loginAlmacen(env, "5678");

  const fila = env.DB.tablas.intentos_almacen.find((i) => i.almacen === "1234");
  assert.ok(fila.bloqueado_hasta);
  fila.bloqueado_hasta = new Date(Date.now() - 1000).toISOString();
  assert.equal((await intentar("mala")).status, 401); // no rebloquea al instante
  assert.equal((await intentar("clave-comun-de-prueba")).status, 200);
  assert.equal(
    env.DB.tablas.intentos_almacen.some((i) => i.almacen === "1234"),
    false,
  );
});

test("GET /api/catalog exige sesión y solo trae lo permitido para ese almacén", async () => {
  const env = crearEnv();
  const sinSesion = await handleRequest(peticion("/api/catalog"), env);
  assert.equal(sinSesion.status, 401);

  const cookie = await loginAlmacen(env, "1234");
  const res = await handleRequest(peticion("/api/catalog", { cookie }), env);
  assert.equal(res.status, 200);
  const datos = await res.json();
  assert.deepEqual(datos.almacen, { codigo: "1234", descripcion: "Almacén central" });
  // Sin el bloqueado y sin el que solo puede pedir el otro almacén.
  assert.deepEqual(
    datos.materiales.map((m) => m.codigo),
    ["ABC123", "DEF456", "1600051"],
  );
  assert.equal(datos.materiales[0].ob, "OB-1");
  assert.equal(datos.materiales[0].multiplo, 5);
  assert.equal(datos.disclaimer, "Texto de aviso");
  // Ya no se expone la lista de almacenes.
  assert.equal(datos.almacenes, undefined);
});

test("POST /api/orders con varias líneas registra todas con el mismo grupo", async () => {
  const env = crearEnv();
  const cookie = await loginAlmacen(env, "1234");
  const res = await handleRequest(
    peticion("/api/orders", {
      method: "POST",
      cookie,
      body: {
        lineas: [
          { codigo: " abc123 ", cantidad: 15 },
          { codigo: "DEF456", cantidad: 20 },
        ],
      },
    }),
    env,
  );
  assert.equal(res.status, 201);
  const datos = await res.json();
  assert.equal(datos.almacen, "1234");
  assert.equal(datos.total_lineas, 2);
  assert.ok(datos.grupo);
  assert.deepEqual(
    datos.lineas.map((l) => [l.codigo, l.cantidad]),
    [["ABC123", 15], ["DEF456", 20]],
  );
  assert.equal(env.DB.tablas.pedidos.length, 2);
  assert.ok(env.DB.tablas.pedidos.every((p) => p.grupo === datos.grupo));
  assert.ok(env.DB.tablas.pedidos.every((p) => p.almacen === "1234"));
  assert.ok(env.DB.tablas.pedidos.every((p) => p.estado === "pendiente"));
});

test("si una línea del pedido falla no se registra ninguna", async () => {
  const env = crearEnv();
  const cookie = await loginAlmacen(env, "1234");
  const casos = [
    [
      [{ codigo: "ABC123", cantidad: 10 }, { codigo: "DEF456", cantidad: 15 }],
      "DEF456: La cantidad debe ser múltiplo de 10.",
    ],
    [
      [{ codigo: "ABC123", cantidad: 55 }],
      "ABC123: La cantidad máxima permitida es 50.",
    ],
    [
      [{ codigo: "XYZ789", cantidad: 5 }],
      "XYZ789: material no permitido para este almacén.",
    ],
    [[{ codigo: "BLOQ1", cantidad: 5 }], "BLOQ1: material bloqueado."],
    [[{ codigo: "NOPE", cantidad: 5 }], "NOPE: material inexistente."],
    [
      [{ codigo: "ABC123", cantidad: 10 }, { codigo: "ABC123", cantidad: 5 }],
      "ABC123: artículo repetido en el pedido.",
    ],
    [[{ codigo: "ABC123", cantidad: 2.5 }], "ABC123: la cantidad debe ser un número entero."],
  ];
  for (const [lineas, mensaje] of casos) {
    const res = await handleRequest(
      peticion("/api/orders", { method: "POST", cookie, body: { lineas } }),
      env,
    );
    assert.equal(res.status, 400, mensaje);
    assert.ok((await res.json()).errores.includes(mensaje), mensaje);
  }
  for (const body of [{ lineas: [] }, {}, { lineas: "no" }]) {
    const res = await handleRequest(
      peticion("/api/orders", { method: "POST", cookie, body }),
      env,
    );
    assert.equal(res.status, 400, JSON.stringify(body));
  }
  const muchas = Array.from({ length: 51 }, (_, i) => ({ codigo: `M${i}`, cantidad: 1 }));
  const resMuchas = await handleRequest(
    peticion("/api/orders", { method: "POST", cookie, body: { lineas: muchas } }),
    env,
  );
  assert.equal(resMuchas.status, 400);
  assert.equal(env.DB.tablas.pedidos.length, 0);
});

test("el almacén del pedido sale de la sesión, no del cuerpo", async () => {
  const env = crearEnv();
  const cookie = await loginAlmacen(env, "1234");
  // Aunque el cuerpo diga otro almacén, se registra el de la sesión…
  const res = await handleRequest(
    peticion("/api/orders", {
      method: "POST",
      cookie,
      body: { almacen: "5678", lineas: [{ codigo: "ABC123", cantidad: 10 }] },
    }),
    env,
  );
  assert.equal(res.status, 201);
  assert.equal(env.DB.tablas.pedidos[0].almacen, "1234");
  // …y un artículo solo permitido en el otro almacén sigue rechazado.
  const prohibido = await handleRequest(
    peticion("/api/orders", {
      method: "POST",
      cookie,
      body: { almacen: "5678", lineas: [{ codigo: "XYZ789", cantidad: 5 }] },
    }),
    env,
  );
  assert.equal(prohibido.status, 400);
  // Sin sesión no hay pedido, diga lo que diga el cuerpo.
  const sinSesion = await handleRequest(
    peticion("/api/orders", {
      method: "POST",
      body: { almacen: "1234", lineas: [{ codigo: "ABC123", cantidad: 10 }] },
    }),
    env,
  );
  assert.equal(sinSesion.status, 401);
});

test("el formato antiguo de una línea sigue funcionando con sesión", async () => {
  const env = crearEnv();
  const cookie = await loginAlmacen(env, "1234");
  const res = await handleRequest(
    peticion("/api/orders", {
      method: "POST",
      cookie,
      body: { almacen: "5678", codigo_material: "ABC123", cantidad: 15 },
    }),
    env,
  );
  assert.equal(res.status, 201);
  const datos = await res.json();
  assert.equal(datos.total_lineas, 1);
  assert.equal(env.DB.tablas.pedidos[0].almacen, "1234");
  assert.equal(env.DB.tablas.pedidos[0].cantidad, 15);
});

test("POST /api/orders sin cabeceras anti-CSRF devuelve 403", async () => {
  const env = crearEnv();
  const cookie = await loginAlmacen(env, "1234");
  const res = await handleRequest(
    peticion("/api/orders", {
      method: "POST",
      csrf: false,
      cookie,
      body: { lineas: [{ codigo: "ABC123", cantidad: 10 }] },
    }),
    env,
  );
  assert.equal(res.status, 403);
});

test("un admin cambia la contraseña común y manda sobre el secret", async () => {
  const env = crearEnv();
  // Sin sesión de admin: 401.
  const sinSesion = await handleRequest(
    peticion("/api/admin/almacen-password", {
      method: "POST",
      body: { password: "nueva-clave-comun", password_confirm: "nueva-clave-comun" },
    }),
    env,
  );
  assert.equal(sinSesion.status, 401);

  const cookieAdmin = await cookieSesion("admin@example.com");
  // Demasiado corta o sin coincidir: 400.
  for (const body of [
    { password: "corta", password_confirm: "corta" },
    { password: "nueva-clave-comun", password_confirm: "otra-clave-comun" },
  ]) {
    const mal = await handleRequest(
      peticion("/api/admin/almacen-password", { method: "POST", cookie: cookieAdmin, body }),
      env,
    );
    assert.equal(mal.status, 400);
  }

  const res = await handleRequest(
    peticion("/api/admin/almacen-password", {
      method: "POST",
      cookie: cookieAdmin,
      body: { password: "nueva-clave-comun", password_confirm: "nueva-clave-comun" },
    }),
    env,
  );
  assert.equal(res.status, 200);
  // En la BD solo va el hash, nunca la contraseña en claro.
  const fila = env.DB.tablas.configuracion.find((c) => c.clave === "almacen_password_hash");
  assert.ok(fila);
  assert.ok(fila.valor.startsWith("pbkdf2$"));
  assert.ok(!fila.valor.includes("nueva-clave-comun"));

  // La contraseña del secret ya no sirve; la nueva sí.
  const vieja = await handleRequest(
    peticion("/api/almacen/login", {
      method: "POST",
      body: { almacen: "1234", password: "clave-comun-de-prueba" },
    }),
    env,
  );
  assert.equal(vieja.status, 401);
  await loginAlmacen(env, "1234", "nueva-clave-comun");
});

test("/api/admin/* sin sesión devuelve 401", async () => {
  const env = crearEnv();
  for (const ruta of ["/api/admin/me", "/api/admin/pedidos", "/api/admin/materiales", "/api/admin/orders.csv"]) {
    const res = await handleRequest(peticion(ruta), env);
    assert.equal(res.status, 401, ruta);
  }
});

test("sesión de una cuenta no administradora devuelve 403", async () => {
  const env = crearEnv();
  const res = await handleRequest(
    peticion("/api/admin/me", { cookie: await cookieSesion("intruso@example.com") }),
    env,
  );
  assert.equal(res.status, 403);
});

test("un admin entra, pero solo el superadmin gestiona administradores", async () => {
  const env = crearEnv();
  const cookieAdmin = await cookieSesion("admin@example.com");
  const me = await handleRequest(peticion("/api/admin/me", { cookie: cookieAdmin }), env);
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), { email: "admin@example.com", role: "admin" });

  const lista = await handleRequest(peticion("/api/admin/admins", { cookie: cookieAdmin }), env);
  assert.equal(lista.status, 403);

  const cookieJefe = await cookieSesion("jefe@example.com");
  const alta = await handleRequest(
    peticion("/api/admin/admins", {
      method: "POST",
      cookie: cookieJefe,
      body: { email: "Nueva@Example.com", role: "admin" },
    }),
    env,
  );
  assert.equal(alta.status, 200);
  const altaDatos = await alta.json();
  assert.ok(altaDatos.invite_url.startsWith("https://example.com/auth/setup?token="));
  assert.ok(env.DB.tablas.admins.some((a) => a.email === "nueva@example.com"));
  // En la BD solo va el hash del token, nunca el token en claro.
  const token = new URL(altaDatos.invite_url).searchParams.get("token");
  const fila = env.DB.tablas.admins.find((a) => a.email === "nueva@example.com");
  assert.ok(fila.setup_token_hash);
  assert.notEqual(fila.setup_token_hash, token);

  // El superadmin no puede eliminarse a sí mismo.
  const borrarse = await handleRequest(
    peticion("/api/admin/admins/jefe%40example.com", { method: "DELETE", cookie: cookieJefe }),
    env,
  );
  assert.equal(borrarse.status, 400);
  assert.ok(env.DB.tablas.admins.some((a) => a.email === "jefe@example.com"));
});

test("un admin puede guardar un material y se valida como en core.py", async () => {
  const env = crearEnv();
  const cookie = await cookieSesion("admin@example.com");
  const invalido = await handleRequest(
    peticion("/api/admin/materiales", {
      method: "POST",
      cookie,
      body: {
        codigo: "XYZ", descripcion: "Tubo", proveedor: "Proveedor SA",
        multiplo: 10, maximo: 5, almacenes: ["9999"],
      },
    }),
    env,
  );
  assert.equal(invalido.status, 400);
  assert.ok((await invalido.json()).errores.includes("El máximo no puede ser menor que el múltiplo."));

  const desconocido = await handleRequest(
    peticion("/api/admin/materiales", {
      method: "POST",
      cookie,
      body: {
        codigo: "XYZ", descripcion: "Tubo", proveedor: "Proveedor SA",
        multiplo: 1, maximo: 10, almacenes: ["9999"],
      },
    }),
    env,
  );
  assert.equal(desconocido.status, 400);
  assert.deepEqual((await desconocido.json()).errores, ["Almacenes no existentes: 9999."]);

  const valido = await handleRequest(
    peticion("/api/admin/materiales", {
      method: "POST",
      cookie,
      body: {
        codigo: " xyz ", descripcion: "Tubo", proveedor: "Proveedor SA",
        ob_value: "OB-2", multiplo: 2, maximo: 20, bloqueado: false, almacenes: ["1234", "5678"],
      },
    }),
    env,
  );
  assert.equal(valido.status, 200);
  const guardado = env.DB.tablas.materiales.find((m) => m.codigo === "XYZ");
  assert.ok(guardado);
  assert.equal(
    env.DB.tablas.materiales_almacenes.filter((r) => r.codigo_material === "XYZ").length,
    2,
  );
});

// ---------- Login con correo y contraseña ----------

function tokenDe(inviteUrl) {
  return new URL(inviteUrl).searchParams.get("token");
}

async function crearAdminConInvitacion(env, email = "nueva@example.com") {
  const cookieJefe = await cookieSesion("jefe@example.com");
  const res = await handleRequest(
    peticion("/api/admin/admins", {
      method: "POST",
      cookie: cookieJefe,
      body: { email, role: "admin" },
    }),
    env,
  );
  assert.equal(res.status, 200);
  return res.json();
}

test("el enlace de invitación permite crear la contraseña y entrar", async () => {
  const env = crearEnv();
  const { invite_url } = await crearAdminConInvitacion(env);
  const token = tokenDe(invite_url);

  const pagina = await handleRequest(peticion(`/auth/setup?token=${token}`), env);
  assert.equal(pagina.status, 200);
  assert.ok((await pagina.text()).includes("Crear tu contraseña"));

  // Contraseña corta o que no coincide: 400 y el token sigue vivo.
  for (const body of [
    { token, password: "corta", password_confirm: "corta" },
    { token, password: "una-clave-larga-1", password_confirm: "otra-clave-larga-2" },
  ]) {
    const mal = await handleRequest(peticion("/auth/setup", { method: "POST", body }), env);
    assert.equal(mal.status, 400);
  }

  const setup = await handleRequest(
    peticion("/auth/setup", {
      method: "POST",
      body: { token, password: "una-clave-larga-1", password_confirm: "una-clave-larga-1" },
    }),
    env,
  );
  assert.equal(setup.status, 200);
  const cookie = setup.headers.get("Set-Cookie").split(";")[0];
  const me = await handleRequest(peticion("/api/admin/me", { cookie }), env);
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), { email: "nueva@example.com", role: "admin" });

  // El token es de un solo uso.
  const reuso = await handleRequest(
    peticion("/auth/setup", {
      method: "POST",
      body: { token, password: "otra-clave-larga-9", password_confirm: "otra-clave-larga-9" },
    }),
    env,
  );
  assert.equal(reuso.status, 400);

  // Y ya puede entrar con correo y contraseña.
  const login = await handleRequest(
    peticion("/auth/password-login", {
      method: "POST",
      body: { email: " Nueva@Example.com ", password: "una-clave-larga-1" },
    }),
    env,
  );
  assert.equal(login.status, 200);
  assert.ok(login.headers.get("Set-Cookie").includes("session="));
});

test("login incorrecto: mismo 401 genérico exista o no el correo", async () => {
  const env = crearEnv();
  env.DB.tablas.admins[1].password_hash = await hashPassword("la-clave-buena-123");
  const casos = [
    { email: "admin@example.com", password: "la-clave-mala-123" }, // contraseña mal
    { email: "nadie@example.com", password: "la-clave-buena-123" }, // no existe
    { email: "jefe@example.com", password: "la-clave-buena-123" }, // sin contraseña activada
  ];
  for (const body of casos) {
    const res = await handleRequest(
      peticion("/auth/password-login", { method: "POST", body }),
      env,
    );
    assert.equal(res.status, 401, body.email);
    assert.deepEqual((await res.json()).errores, ["Correo o contraseña incorrectos."]);
    assert.equal(res.headers.get("Set-Cookie"), null);
  }
  // Sin cabeceras anti-CSRF ni siquiera se intenta.
  const sinCsrf = await handleRequest(
    peticion("/auth/password-login", {
      method: "POST",
      csrf: false,
      body: { email: "admin@example.com", password: "la-clave-buena-123" },
    }),
    env,
  );
  assert.equal(sinCsrf.status, 403);
});

test("tras 5 fallos se bloquea 15 minutos y luego el contador se reinicia", async () => {
  const env = crearEnv();
  const fila = env.DB.tablas.admins[1];
  fila.password_hash = await hashPassword("la-clave-buena-123");
  const intentar = (password) =>
    handleRequest(
      peticion("/auth/password-login", {
        method: "POST",
        body: { email: "admin@example.com", password },
      }),
      env,
    );

  for (let i = 0; i < 4; i++) assert.equal((await intentar("mala-clave-123")).status, 401);
  const quinto = await intentar("mala-clave-123");
  assert.equal(quinto.status, 429);
  assert.ok(fila.locked_until);

  // Ni con la contraseña correcta se entra durante el bloqueo.
  assert.equal((await intentar("la-clave-buena-123")).status, 429);

  // Bloqueo expirado: un fallo más no rebloquea al instante…
  fila.locked_until = new Date(Date.now() - 1000).toISOString();
  assert.equal((await intentar("mala-clave-123")).status, 401);
  // …y acertar entra y deja el contador a cero.
  assert.equal((await intentar("la-clave-buena-123")).status, 200);
  assert.equal(fila.failed_attempts, 0);
  assert.equal(fila.locked_until, null);
});

test("token caducado no sirve; regenerar invalida el anterior", async () => {
  const env = crearEnv();
  const { invite_url } = await crearAdminConInvitacion(env);
  const fila = env.DB.tablas.admins.find((a) => a.email === "nueva@example.com");
  fila.setup_expires = new Date(Date.now() - 1000).toISOString();

  const pagina = await handleRequest(
    peticion(`/auth/setup?token=${tokenDe(invite_url)}`),
    env,
  );
  assert.ok((await pagina.text()).includes("Enlace no válido"));
  const setup = await handleRequest(
    peticion("/auth/setup", {
      method: "POST",
      body: { token: tokenDe(invite_url), password: "una-clave-larga-1" },
    }),
    env,
  );
  assert.equal(setup.status, 400);

  // Regenerar: enlace nuevo válido, el viejo sigue sin servir.
  const cookieJefe = await cookieSesion("jefe@example.com");
  const regenerado = await handleRequest(
    peticion("/api/admin/admins/nueva%40example.com/invite", {
      method: "POST",
      cookie: cookieJefe,
      body: {},
    }),
    env,
  );
  assert.equal(regenerado.status, 200);
  const nuevoToken = tokenDe((await regenerado.json()).invite_url);
  assert.notEqual(nuevoToken, tokenDe(invite_url));
  const setupNuevo = await handleRequest(
    peticion("/auth/setup", {
      method: "POST",
      body: { token: nuevoToken, password: "una-clave-larga-1" },
    }),
    env,
  );
  assert.equal(setupNuevo.status, 200);
});

test("restablecer contraseña invalida la anterior y las sesiones abiertas", async () => {
  const env = crearEnv();
  const fila = env.DB.tablas.admins[1];
  fila.password_hash = await hashPassword("la-clave-vieja-123");
  const cookieVieja = await cookieSesion("admin@example.com");
  assert.equal(
    (await handleRequest(peticion("/api/admin/me", { cookie: cookieVieja }), env)).status,
    200,
  );

  const cookieJefe = await cookieSesion("jefe@example.com");
  const res = await handleRequest(
    peticion("/api/admin/admins/admin%40example.com/invite", {
      method: "POST",
      cookie: cookieJefe,
      body: {},
    }),
    env,
  );
  assert.equal(res.status, 200);
  const { invite_url } = await res.json();

  // Sesión anterior y contraseña anterior dejan de funcionar.
  assert.equal(
    (await handleRequest(peticion("/api/admin/me", { cookie: cookieVieja }), env)).status,
    401,
  );
  const loginViejo = await handleRequest(
    peticion("/auth/password-login", {
      method: "POST",
      body: { email: "admin@example.com", password: "la-clave-vieja-123" },
    }),
    env,
  );
  assert.equal(loginViejo.status, 401);

  const setup = await handleRequest(
    peticion("/auth/setup", {
      method: "POST",
      body: { token: tokenDe(invite_url), password: "la-clave-nueva-456" },
    }),
    env,
  );
  assert.equal(setup.status, 200);
  const loginNuevo = await handleRequest(
    peticion("/auth/password-login", {
      method: "POST",
      body: { email: "admin@example.com", password: "la-clave-nueva-456" },
    }),
    env,
  );
  assert.equal(loginNuevo.status, 200);
});

test("un superadmin puede regenerar su propio enlace y recuperar el acceso", async () => {
  const env = crearEnv();
  const cookieJefe = await cookieSesion("jefe@example.com");
  const res = await handleRequest(
    peticion("/api/admin/admins/jefe%40example.com/invite", {
      method: "POST",
      cookie: cookieJefe,
      body: {},
    }),
    env,
  );
  assert.equal(res.status, 200);
  const { invite_url } = await res.json();
  // Su sesión actual queda invalidada, pero el enlace le deja volver.
  assert.equal(
    (await handleRequest(peticion("/api/admin/me", { cookie: cookieJefe }), env)).status,
    401,
  );
  const setup = await handleRequest(
    peticion("/auth/setup", {
      method: "POST",
      body: { token: tokenDe(invite_url), password: "mi-clave-nueva-789" },
    }),
    env,
  );
  assert.equal(setup.status, 200);
  const cookieNueva = setup.headers.get("Set-Cookie").split(";")[0];
  const me = await handleRequest(peticion("/api/admin/me", { cookie: cookieNueva }), env);
  assert.deepEqual(await me.json(), { email: "jefe@example.com", role: "superadmin" });
});

test("solo el superadmin regenera enlaces y el admin debe existir", async () => {
  const env = crearEnv();
  const cookieAdmin = await cookieSesion("admin@example.com");
  const prohibido = await handleRequest(
    peticion("/api/admin/admins/admin%40example.com/invite", {
      method: "POST",
      cookie: cookieAdmin,
      body: {},
    }),
    env,
  );
  assert.equal(prohibido.status, 403);

  const cookieJefe = await cookieSesion("jefe@example.com");
  const inexistente = await handleRequest(
    peticion("/api/admin/admins/nadie%40example.com/invite", {
      method: "POST",
      cookie: cookieJefe,
      body: {},
    }),
    env,
  );
  assert.equal(inexistente.status, 404);
});

test("la página admin muestra correo y contraseña; Google solo si se activa", async () => {
  const env = crearEnv();
  const sinGoogle = await (await handleRequest(peticion("/admin"), env)).text();
  assert.ok(sinGoogle.includes('id="form-login"'));
  assert.ok(!sinGoogle.includes("Entrar con Google"));

  env.AUTH_GOOGLE_ENABLED = "true";
  const conGoogle = await (await handleRequest(peticion("/admin"), env)).text();
  assert.ok(conGoogle.includes("Entrar con Google"));

  // Y las rutas de Google responden 404 mientras no esté activado.
  delete env.AUTH_GOOGLE_ENABLED;
  const loginGoogle = await handleRequest(peticion("/auth/login"), env);
  assert.equal(loginGoogle.status, 404);
});

// ---------- Reglas de proveedor/OB, Excel y correo del pedido ----------

async function conFetchSimulado(fetchFn, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = fetchFn;
  try {
    return await fn();
  } finally {
    globalThis.fetch = original;
  }
}

test("el catálogo muestra proveedor/OB efectivos según el almacén", async () => {
  const env = crearEnv();

  const cookieEspecial = await loginAlmacen(env, "8005");
  const especial = await (
    await handleRequest(peticion("/api/catalog", { cookie: cookieEspecial }), env)
  ).json();
  const porCodigo = Object.fromEntries(
    especial.materiales.map((m) => [m.codigo, m]),
  );
  // Con cambio en almacén especial: proveedor y OB especiales.
  assert.equal(porCodigo["1600051"].proveedor, "564689");
  assert.equal(porCodigo["1600051"].ob, "14002291");
  // Sin cambio: se queda como está.
  assert.equal(porCodigo["1600043"].proveedor, "13161");
  assert.equal(porCodigo["1600043"].ob, "14001931");
  // Químico de otro proveedor: no cambia.
  assert.equal(porCodigo["0400153"].proveedor, "10381");
  assert.equal(porCodigo["0400153"].ob, "31005896");

  const cookieNormal = await loginAlmacen(env, "1234");
  const normal = await (
    await handleRequest(peticion("/api/catalog", { cookie: cookieNormal }), env)
  ).json();
  const articulo = normal.materiales.find((m) => m.codigo === "1600051");
  assert.equal(articulo.proveedor, "13161");
  assert.equal(articulo.ob, "14001931");
});

test("pedido sin correo configurado: pendiente con motivo y valores finales guardados", async () => {
  const env = crearEnv(); // sin BREVO_API_KEY ni EMAIL_FROM
  const cookie = await loginAlmacen(env, "8005");
  const res = await handleRequest(
    peticion("/api/orders", {
      method: "POST",
      cookie,
      body: {
        lineas: [
          { codigo: "1600051", cantidad: 25 },
          { codigo: "1600043", cantidad: 50 },
        ],
      },
    }),
    env,
  );
  assert.equal(res.status, 201);
  const datos = await res.json();
  assert.equal(datos.estado, "pendiente");
  assert.equal(datos.correo_enviado, false);
  assert.match(datos.mensaje, /queda pendiente/);
  assert.doesNotMatch(datos.mensaje, /Brevo|sin_configurar/);
  assert.deepEqual(
    datos.lineas.map((l) => [l.codigo, l.proveedor, l.ob]),
    [
      ["1600051", "564689", "14002291"],
      ["1600043", "13161", "14001931"],
    ],
  );
  assert.ok(
    env.DB.tablas.pedidos.every(
      (p) => p.estado === "pendiente" && p.email_error === "sin_configurar",
    ),
  );
  assert.equal(env.DB.tablas.pedidos[0].proveedor, "564689");
  assert.equal(env.DB.tablas.pedidos[0].ob_value, "14002291");
});

test("pedido con correo configurado: se envía el Excel y queda enviado", async () => {
  const env = crearEnv();
  env.BREVO_API_KEY = "clave-de-prueba";
  env.EMAIL_FROM = "pedidos@example.com";
  const cookie = await loginAlmacen(env, "8005");

  let llamada;
  const datos = await conFetchSimulado(
    async (url, opciones) => {
      llamada = { url, opciones };
      return new Response(JSON.stringify({ messageId: "<x@brevo>" }), {
        status: 201,
      });
    },
    async () => {
      const res = await handleRequest(
        peticion("/api/orders", {
          method: "POST",
          cookie,
          body: { lineas: [{ codigo: "1600051", cantidad: 50 }] },
        }),
        env,
      );
      assert.equal(res.status, 201);
      return res.json();
    },
  );

  assert.equal(datos.estado, "enviado");
  assert.equal(datos.correo_enviado, true);
  assert.match(datos.mensaje, /enviado por correo/);
  const pedido = env.DB.tablas.pedidos[0];
  assert.equal(pedido.estado, "enviado");
  assert.ok(pedido.email_enviado_at);
  assert.equal(pedido.email_error, null);

  assert.equal(llamada.url, "https://api.brevo.com/v3/smtp/email");
  const cuerpo = JSON.parse(llamada.opciones.body);
  assert.deepEqual(cuerpo.to, [{ email: "dvictoresg@mahou-sanmiguel.com" }]);
  assert.match(
    cuerpo.subject,
    /^Pedido MSM-\d{8}-8005-0001 · Almacén 8005 - Almacén especial$/,
  );
  assert.match(cuerpo.textContent, /Código de pedido: MSM-\d{8}-8005-0001/);
  assert.match(
    cuerpo.attachment[0].name,
    /^TubQuim_8005_\d{4}-\d{2}-\d{2}_MSM-\d{8}-8005-0001\.xlsx$/,
  );
  assert.equal(pedido.email_message_id, "<x@brevo>");
  const adjunto = Buffer.from(cuerpo.attachment[0].content, "base64");
  assert.deepEqual([...adjunto.slice(0, 2)], [0x50, 0x4b]); // ZIP/XLSX
  assert.ok(adjunto.includes(Buffer.from("564689")));
  assert.ok(adjunto.includes(Buffer.from("14002291")));
});

test("si Brevo falla, el pedido queda pendiente con el motivo guardado", async () => {
  const env = crearEnv();
  env.BREVO_API_KEY = "clave-de-prueba";
  env.EMAIL_FROM = "pedidos@example.com";
  const cookie = await loginAlmacen(env, "1234");

  const datos = await conFetchSimulado(
    async () => new Response('{"message":"error interno"}', { status: 500 }),
    async () => {
      const res = await handleRequest(
        peticion("/api/orders", {
          method: "POST",
          cookie,
          body: { lineas: [{ codigo: "ABC123", cantidad: 10 }] },
        }),
        env,
      );
      assert.equal(res.status, 201);
      return res.json();
    },
  );
  assert.equal(datos.estado, "pendiente");
  assert.equal(datos.correo_enviado, false);
  assert.doesNotMatch(datos.mensaje, /500|Brevo/);
  assert.match(env.DB.tablas.pedidos[0].email_error, /^http_500/);
});

test("admin: destinatario configurable, reenvío y descarga del Excel", async () => {
  const env = crearEnv();
  env.EMAIL_TO = "variable@example.com";
  // Pedido pendiente: todavía sin correo configurado.
  const cookieAlmacen = await loginAlmacen(env, "8005");
  const creado = await (
    await handleRequest(
      peticion("/api/orders", {
        method: "POST",
        cookie: cookieAlmacen,
        body: { lineas: [{ codigo: "1600051", cantidad: 25 }] },
      }),
      env,
    )
  ).json();
  assert.equal(creado.estado, "pendiente");

  const cookieAdmin = await cookieSesion("admin@example.com");

  // Sin sesión de admin no hay reenvío ni descarga.
  for (const ruta of [
    `/api/admin/pedidos/${creado.grupo}/reenviar`,
    `/api/admin/pedidos/${creado.grupo}/excel`,
    "/api/admin/correo-destinatario",
  ]) {
    const res = await handleRequest(
      peticion(ruta, { method: ruta.endsWith("reenviar") ? "POST" : "GET", body: ruta.endsWith("reenviar") ? {} : undefined }),
      env,
    );
    assert.equal(res.status, 401, ruta);
  }

  // Destinatario: primero manda la variable EMAIL_TO…
  let datos = await (
    await handleRequest(
      peticion("/api/admin/correo-destinatario", { cookie: cookieAdmin }),
      env,
    )
  ).json();
  assert.deepEqual(datos, { email_to: "variable@example.com", origen: "variable" });

  // …un correo no válido se rechaza…
  const invalido = await handleRequest(
    peticion("/api/admin/correo-destinatario", {
      method: "POST",
      cookie: cookieAdmin,
      body: { email_to: "esto-no-es-un-correo" },
    }),
    env,
  );
  assert.equal(invalido.status, 400);

  // …y el guardado en el panel manda sobre la variable.
  datos = await (
    await handleRequest(
      peticion("/api/admin/correo-destinatario", {
        method: "POST",
        cookie: cookieAdmin,
        body: { email_to: "Panel@Example.com" },
      }),
      env,
    )
  ).json();
  assert.deepEqual(datos, { ok: true, email_to: "panel@example.com", origen: "panel" });

  // Reenvío sin configurar: sigue pendiente y lo explica.
  datos = await (
    await handleRequest(
      peticion(`/api/admin/pedidos/${creado.grupo}/reenviar`, {
        method: "POST",
        cookie: cookieAdmin,
        body: {},
      }),
      env,
    )
  ).json();
  assert.equal(datos.correo_enviado, false);
  assert.equal(datos.estado, "pendiente");
  assert.match(datos.mensaje, /no está configurado/);

  // Con Brevo configurado, el reenvío sale al destinatario del panel.
  env.BREVO_API_KEY = "clave-de-prueba";
  env.EMAIL_FROM = "pedidos@example.com";
  let destino;
  datos = await conFetchSimulado(
    async (url, opciones) => {
      destino = JSON.parse(opciones.body).to[0].email;
      return new Response("{}", { status: 201 });
    },
    async () =>
      (
        await handleRequest(
          peticion(`/api/admin/pedidos/${creado.grupo}/reenviar`, {
            method: "POST",
            cookie: cookieAdmin,
            body: {},
          }),
          env,
        )
      ).json(),
  );
  assert.equal(destino, "panel@example.com");
  assert.equal(datos.correo_enviado, true);
  assert.equal(datos.estado, "enviado");
  assert.equal(env.DB.tablas.pedidos[0].estado, "enviado");
  assert.ok(env.DB.tablas.pedidos[0].email_enviado_at);
  assert.equal(env.DB.tablas.pedidos[0].email_error, null);

  // Descarga del Excel del grupo, con los valores finales guardados.
  const descarga = await handleRequest(
    peticion(`/api/admin/pedidos/${creado.grupo}/excel`, { cookie: cookieAdmin }),
    env,
  );
  assert.equal(descarga.status, 200);
  assert.match(descarga.headers.get("Content-Type"), /spreadsheetml\.sheet/);
  assert.match(
    descarga.headers.get("Content-Disposition"),
    /attachment; filename="TubQuim_8005_\d{4}-\d{2}-\d{2}_MSM-\d{8}-8005-0001\.xlsx"/,
  );
  const bytes = Buffer.from(await descarga.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 2)], [0x50, 0x4b]);
  assert.ok(bytes.includes(Buffer.from("564689")));
  assert.ok(bytes.includes(Buffer.from("00004014")));

  // Grupo inexistente: 404 en reenvío y descarga.
  for (const [metodo, ruta] of [
    ["POST", "/api/admin/pedidos/no-existe/reenviar"],
    ["GET", "/api/admin/pedidos/no-existe/excel"],
  ]) {
    const res = await handleRequest(
      peticion(ruta, {
        method: metodo,
        cookie: cookieAdmin,
        body: metodo === "POST" ? {} : undefined,
      }),
      env,
    );
    assert.equal(res.status, 404, ruta);
  }
});

test("destinatario por defecto si no hay variable ni ajuste del panel", async () => {
  const env = crearEnv();
  const cookieAdmin = await cookieSesion("admin@example.com");
  const datos = await (
    await handleRequest(
      peticion("/api/admin/correo-destinatario", { cookie: cookieAdmin }),
      env,
    )
  ).json();
  assert.deepEqual(datos, {
    email_to: "dvictoresg@mahou-sanmiguel.com",
    origen: "defecto",
  });
});

// ---------- Trazabilidad: código, webhook Brevo, RPA, mis pedidos, salud ----------

async function crearPedido(env, cookie, codigo = "ABC123", cantidad = 10) {
  const res = await handleRequest(
    peticion("/api/orders", {
      method: "POST",
      cookie,
      body: { lineas: [{ codigo, cantidad }] },
    }),
    env,
  );
  assert.equal(res.status, 201);
  return res.json();
}

test("cada pedido recibe código MSM único con secuencia diaria por almacén", async () => {
  const env = crearEnv(); // sin correo: quedan pendientes
  const cookie1234 = await loginAlmacen(env, "1234");
  const cookie8005 = await loginAlmacen(env, "8005");

  const primero = await crearPedido(env, cookie1234);
  const segundo = await crearPedido(env, cookie1234);
  const otroAlmacen = await crearPedido(env, cookie8005, "1600051", 25);

  assert.match(primero.codigo_pedido, /^MSM-\d{8}-1234-0001$/);
  assert.match(segundo.codigo_pedido, /^MSM-\d{8}-1234-0002$/);
  assert.match(otroAlmacen.codigo_pedido, /^MSM-\d{8}-8005-0001$/);
  assert.equal(primero.estado_visible, "pendiente");
  assert.equal(primero.estado_etiqueta, "Pendiente de envío");
  assert.match(primero.mensaje, new RegExp(primero.codigo_pedido));

  // El código queda en las líneas, en el registro de códigos y auditado.
  assert.ok(
    env.DB.tablas.pedidos
      .filter((p) => p.grupo === primero.grupo)
      .every((p) => p.codigo_pedido === primero.codigo_pedido),
  );
  assert.equal(env.DB.tablas.pedido_codigos.length, 3);
  const tipos = env.DB.tablas.pedido_eventos
    .filter((e) => e.codigo_pedido === primero.codigo_pedido)
    .map((e) => e.tipo);
  assert.deepEqual(tipos, ["creado", "correo_error"]);
});

test("webhook de Brevo: token, entrega, rebote, desconocido e ignorado", async () => {
  const env = crearEnv();
  env.BREVO_API_KEY = "clave-de-prueba";
  env.EMAIL_FROM = "pedidos@example.com";
  const cookie = await loginAlmacen(env, "1234");
  let n = 0;
  const creado = await conFetchSimulado(
    async () =>
      new Response(JSON.stringify({ messageId: `<msg-${++n}@brevo>` }), {
        status: 201,
      }),
    () => crearPedido(env, cookie),
  );
  assert.equal(creado.estado, "enviado");
  assert.equal(env.DB.tablas.pedidos[0].email_message_id, "<msg-1@brevo>");

  const evento = {
    event: "delivered",
    "message-id": "<msg-1@brevo>",
    email: "dvictoresg@mahou-sanmiguel.com",
    ts_event: 1797000000,
  };
  // Sin token configurado: 503. Con token erróneo: 401.
  let res = await handleRequest(
    peticion("/api/brevo/webhook", { method: "POST", body: evento, csrf: false }),
    env,
  );
  assert.equal(res.status, 503);
  env.BREVO_WEBHOOK_TOKEN = "token-webhook-de-prueba";
  res = await handleRequest(
    peticion("/api/brevo/webhook", {
      method: "POST", body: evento, csrf: false,
      headers: { "X-Brevo-Token": "mal" },
    }),
    env,
  );
  assert.equal(res.status, 401);
  assert.equal(env.DB.tablas.pedidos[0].estado, "enviado");

  // Entrega confirmada (token en query, como se configura en Brevo).
  res = await handleRequest(
    peticion("/api/brevo/webhook?token=token-webhook-de-prueba", {
      method: "POST", body: evento, csrf: false,
    }),
    env,
  );
  assert.equal(res.status, 200);
  let datos = await res.json();
  assert.equal(datos.resultados[0].asociado, true);
  assert.equal(datos.resultados[0].estado_visible, "entregado");
  assert.equal(env.DB.tablas.pedidos[0].estado, "entregado");
  assert.ok(env.DB.tablas.pedidos[0].email_entregado_at);
  assert.ok(
    env.DB.tablas.pedido_eventos.some((e) => e.tipo === "correo_entregado"),
  );

  // Segundo pedido que rebota: incidencia de correo con motivo.
  const rebotado = await conFetchSimulado(
    async () =>
      new Response(JSON.stringify({ messageId: "msg-2@brevo" }), { status: 201 }),
    () => crearPedido(env, cookie),
  );
  res = await handleRequest(
    peticion("/api/brevo/webhook", {
      method: "POST", csrf: false,
      headers: { "X-Brevo-Token": "token-webhook-de-prueba" },
      body: {
        event: "hard_bounce",
        messageId: "<msg-2@brevo>", // variante de campo y con <...>
        reason: "buzón inexistente",
      },
    }),
    env,
  );
  assert.equal(res.status, 200);
  datos = await res.json();
  assert.equal(datos.resultados[0].codigo_pedido, rebotado.codigo_pedido);
  const fila = env.DB.tablas.pedidos.find((p) => p.grupo === rebotado.grupo);
  assert.equal(fila.estado, "incidencia_correo");
  assert.match(fila.email_error, /rebote: hard_bounce - buzón inexistente/);
  assert.ok(
    env.DB.tablas.pedido_eventos.some((e) => e.tipo === "correo_rebotado"),
  );

  // Message-id desconocido: 200 igualmente y evento huérfano auditado.
  res = await handleRequest(
    peticion("/api/brevo/webhook", {
      method: "POST", csrf: false,
      headers: { Authorization: "Bearer token-webhook-de-prueba" },
      body: { event: "delivered", "message-id": "<nadie@brevo>" },
    }),
    env,
  );
  assert.equal(res.status, 200);
  datos = await res.json();
  assert.equal(datos.resultados[0].asociado, false);
  assert.ok(
    env.DB.tablas.pedido_eventos.some(
      (e) => e.grupo === null && /sin pedido asociado/.test(e.detalle),
    ),
  );

  // Eventos que no cambian el estado se ignoran con 200.
  res = await handleRequest(
    peticion("/api/brevo/webhook", {
      method: "POST", csrf: false,
      headers: { "X-Brevo-Token": "token-webhook-de-prueba" },
      body: { event: "opened", "message-id": "<msg-1@brevo>" },
    }),
    env,
  );
  assert.equal(res.status, 200);
  datos = await res.json();
  assert.equal(datos.resultados[0].procesado, false);
});

test("confirmación RPA por webhook y marcado manual desde el panel", async () => {
  const env = crearEnv();
  const cookie = await loginAlmacen(env, "1234");
  const creado = await crearPedido(env, cookie);
  const cuerpo = { codigo_pedido: creado.codigo_pedido, resultado: "ok" };

  // Sin token configurado: 503; con token erróneo: 401.
  let res = await handleRequest(
    peticion("/api/rpa/confirmacion", { method: "POST", body: cuerpo, csrf: false }),
    env,
  );
  assert.equal(res.status, 503);
  env.RPA_WEBHOOK_TOKEN = "token-rpa-de-prueba";
  res = await handleRequest(
    peticion("/api/rpa/confirmacion", {
      method: "POST", body: cuerpo, csrf: false,
      headers: { "X-RPA-Token": "mal" },
    }),
    env,
  );
  assert.equal(res.status, 401);

  // Resultado no válido y código desconocido.
  res = await handleRequest(
    peticion("/api/rpa/confirmacion", {
      method: "POST", csrf: false,
      headers: { "X-RPA-Token": "token-rpa-de-prueba" },
      body: { codigo_pedido: creado.codigo_pedido, resultado: "quizá" },
    }),
    env,
  );
  assert.equal(res.status, 400);
  res = await handleRequest(
    peticion("/api/rpa/confirmacion", {
      method: "POST", csrf: false,
      headers: { "X-RPA-Token": "token-rpa-de-prueba" },
      body: { codigo_pedido: "MSM-20261211-1234-9999", resultado: "ok" },
    }),
    env,
  );
  assert.equal(res.status, 404);

  // Confirmación correcta.
  res = await handleRequest(
    peticion("/api/rpa/confirmacion", {
      method: "POST", body: cuerpo, csrf: false,
      headers: { "X-RPA-Token": "token-rpa-de-prueba" },
    }),
    env,
  );
  assert.equal(res.status, 200);
  let datos = await res.json();
  assert.equal(datos.rpa_estado, "confirmado");
  assert.equal(datos.estado_visible, "confirmado_rpa");
  assert.equal(env.DB.tablas.pedidos[0].rpa_estado, "confirmado");
  assert.ok(env.DB.tablas.pedidos[0].rpa_at);
  assert.ok(
    env.DB.tablas.pedido_eventos.some((e) => e.tipo === "rpa_confirmado"),
  );

  // Marcado manual desde el panel: incidencia con detalle.
  const cookieAdmin = await cookieSesion("admin@example.com");
  res = await handleRequest(
    peticion(`/api/admin/pedidos/${creado.grupo}/rpa`, {
      method: "POST",
      body: { resultado: "incidencia", detalle: "Sin stock en planta" },
    }),
    env,
  );
  assert.equal(res.status, 401); // sin sesión de admin
  res = await handleRequest(
    peticion(`/api/admin/pedidos/${creado.grupo}/rpa`, {
      method: "POST",
      cookie: cookieAdmin,
      body: { resultado: "incidencia", detalle: "Sin stock en planta" },
    }),
    env,
  );
  assert.equal(res.status, 200);
  datos = await res.json();
  assert.equal(datos.estado_visible, "incidencia_rpa");
  assert.equal(env.DB.tablas.pedidos[0].rpa_detalle, "Sin stock en planta");
  assert.ok(
    env.DB.tablas.pedido_eventos.some(
      (e) => e.tipo === "rpa_incidencia" && /panel admin/.test(e.detalle),
    ),
  );
});


test("procesar correo RPA: aplica por código, candidatos por almacén y 401 sin admin", async () => {
  const env = crearEnv();
  const cookie8005 = await loginAlmacen(env, "8005");
  const creado = await crearPedido(env, cookie8005, "1600051", 25);
  const correoExito = {
    from: "Sistema RPA <robot1@mahou-sanmiguel.com>",
    subject:
      "P174. OAs pedidos materiales operaciones de venta | Respuesta " +
      creado.codigo_pedido,
    body:
      "Hola,\n\nEl automatismo de P174. OAs pedidos materiales " +
      "operaciones de venta ha finalizado de forma exitosa.\n\n" +
      "Se adjunta el fichero modificado tras el tratamiento de todas " +
      "las líneas con el resultado de la ejecución automática.",
    adjuntos: [
      `11122026_133000_TubQuim_8005_2026-12-11_${creado.codigo_pedido}_Respuesta.xlsx`,
    ],
  };

  // Sin sesión de admin: 401 y no se aplica nada.
  let res = await handleRequest(
    peticion("/api/admin/rpa/procesar-correo", {
      method: "POST",
      body: correoExito,
    }),
    env,
  );
  assert.equal(res.status, 401);
  assert.equal(env.DB.tablas.pedidos[0].rpa_estado, null);

  const cookieAdmin = await cookieSesion("admin@example.com");
  const procesar = (body) =>
    handleRequest(
      peticion("/api/admin/rpa/procesar-correo", {
        method: "POST",
        cookie: cookieAdmin,
        body,
      }),
      env,
    );

  // Correo que no es del RPA: se analiza pero no se aplica.
  res = await procesar({
    from: "alguien@example.com",
    subject: "Confirmación",
    body: "Ha finalizado de forma exitosa.",
    adjuntos: [],
  });
  assert.equal(res.status, 200);
  let datos = await res.json();
  assert.equal(datos.aplicado, false);
  assert.equal(datos.analisis.es_rpa, false);
  assert.equal(env.DB.tablas.pedidos[0].rpa_estado, null);

  // Éxito con código en asunto/adjunto: confirma el pedido.
  res = await procesar(correoExito);
  assert.equal(res.status, 200);
  datos = await res.json();
  assert.equal(datos.aplicado, true);
  assert.equal(datos.codigo_pedido, creado.codigo_pedido);
  assert.equal(datos.rpa_estado, "confirmado");
  assert.equal(datos.estado_visible, "confirmado_rpa");
  assert.equal(env.DB.tablas.pedidos[0].rpa_estado, "confirmado");
  assert.ok(
    env.DB.tablas.pedido_eventos.some(
      (e) => e.tipo === "rpa_confirmado" && /correo RPA P174/.test(e.detalle),
    ),
  );

  // Reprocesar el mismo correo no duplica eventos.
  const eventosAntes = env.DB.tablas.pedido_eventos.length;
  res = await procesar(correoExito);
  datos = await res.json();
  assert.equal(datos.aplicado, false);
  assert.equal(datos.ya_registrado, true);
  assert.equal(env.DB.tablas.pedido_eventos.length, eventosAntes);

  // Incidencias sin código pero con almacén en el adjunto: no aplica
  // nada y propone los pedidos sin confirmación de ese almacén.
  const cookie1234 = await loginAlmacen(env, "1234");
  const candidato = await crearPedido(env, cookie1234);
  res = await procesar({
    from: "robot1@mahou-sanmiguel.com",
    subject: "P174. OAs pedidos materiales operaciones de venta | Respuesta",
    body:
      "El automatismo P174. OAs pedidos materiales operaciones de " +
      "venta ha finalizado y se han encontrado un total de 6 " +
      "incidencia/s. Se adjunta el fichero modificado tras el " +
      "tratamiento de todas las líneas.",
    adjuntos: ["11122026_140000_TubQuim_1234_2026-12-11_Respuesta.xlsx"],
  });
  assert.equal(res.status, 200);
  datos = await res.json();
  assert.equal(datos.aplicado, false);
  assert.equal(datos.analisis.resultado, "incidencia");
  assert.equal(datos.analisis.incidencias, 6);
  assert.equal(datos.analisis.almacen, "1234");
  assert.deepEqual(
    datos.candidatos.map((c) => c.codigo_pedido),
    [candidato.codigo_pedido],
  );
  const filaCandidato = env.DB.tablas.pedidos.find(
    (p) => p.codigo_pedido === candidato.codigo_pedido,
  );
  assert.equal(filaCandidato.rpa_estado, null);
});

test("procesar correo RPA con filas de respuesta guarda OA y resultado por línea", async () => {
  const env = crearEnv();
  const cookie = await loginAlmacen(env, "1234");
  const resPedido = await handleRequest(
    peticion("/api/orders", {
      method: "POST",
      cookie,
      body: {
        lineas: [
          { codigo: "ABC123", cantidad: 10 },
          { codigo: "DEF456", cantidad: 20 },
        ],
      },
    }),
    env,
  );
  assert.equal(resPedido.status, 201);
  const creado = await resPedido.json();
  const cookieAdmin = await cookieSesion("admin@example.com");
  const procesar = (body) =>
    handleRequest(
      peticion("/api/admin/rpa/procesar-correo", {
        method: "POST",
        cookie: cookieAdmin,
        body,
      }),
      env,
    );
  const base = {
    from: "robot1@mahou-sanmiguel.com",
    subject:
      "P174. OAs pedidos materiales operaciones de venta | Respuesta " +
      creado.codigo_pedido,
    body:
      "El automatismo de P174. OAs pedidos materiales operaciones " +
      "de venta ha finalizado de forma exitosa.",
    adjuntos: ["TubQuim_1234_2026-12-11_Respuesta.xlsx"],
  };

  // Una línea OK con OA y otra con error sin OA: incidencia, y la
  // OA/resultado quedan guardados por línea.
  let res = await procesar({
    ...base,
    filas_respuesta: [
      { codigo_articulo: "ABC123", oa: 14131995, resultado: "OK" },
      {
        codigo_articulo: "DEF456",
        oa: null,
        resultado: "Error: no se ha creado la OA",
      },
    ],
  });
  assert.equal(res.status, 200);
  let datos = await res.json();
  assert.equal(datos.aplicado, true);
  assert.equal(datos.rpa_estado, "incidencia");
  assert.equal(datos.estado_visible, "incidencia_rpa");
  assert.match(datos.rpa_detalle, /DEF456: Error: no se ha creado la OA/);
  assert.match(datos.rpa_detalle, /OA generada\/s: 14131995/);
  const porCodigo = Object.fromEntries(
    env.DB.tablas.pedidos.map((p) => [p.codigo_material, p]),
  );
  assert.equal(porCodigo.ABC123.oa, "14131995");
  assert.equal(porCodigo.ABC123.resultado_rpa, "OK");
  assert.equal(porCodigo.DEF456.oa, null);
  assert.equal(porCodigo.DEF456.resultado_rpa, "Error: no se ha creado la OA");

  // La OA se ve en «Mis pedidos» (resumen y detalle).
  res = await handleRequest(
    peticion("/api/almacen/pedidos", { cookie }),
    env,
  );
  datos = await res.json();
  assert.deepEqual(datos.pedidos[0].oas, ["14131995"]);
  res = await handleRequest(
    peticion(`/api/almacen/pedidos/${creado.codigo_pedido}`, { cookie }),
    env,
  );
  datos = await res.json();
  assert.equal(datos.pedido.lineas[0].oa, "14131995");
  assert.equal(datos.pedido.lineas[0].resultado_rpa, "OK");
  assert.equal(datos.pedido.lineas[1].resultado_rpa, "Error: no se ha creado la OA");

  // Respuesta corregida con todas las líneas OK y OA (puede repetirse
  // la misma OA en varias líneas): pasa a confirmado.
  res = await procesar({
    ...base,
    filas_respuesta: [
      { codigo_articulo: "ABC123", oa: "14131995", resultado: "OK" },
      { codigo_articulo: "DEF456", oa: "14131995", resultado: "OK" },
    ],
  });
  datos = await res.json();
  assert.equal(datos.aplicado, true);
  assert.equal(datos.rpa_estado, "confirmado");
  assert.equal(porCodigo.DEF456.oa, "14131995");
  assert.equal(porCodigo.DEF456.resultado_rpa, "OK");
});

test("mis pedidos: solo los del almacén, con estado y detalle", async () => {
  const env = crearEnv();
  const cookie1234 = await loginAlmacen(env, "1234");
  const cookie8005 = await loginAlmacen(env, "8005");
  const mio = await crearPedido(env, cookie1234);
  await crearPedido(env, cookie8005, "1600051", 25);

  // Sin sesión: 401 en lista y detalle.
  assert.equal(
    (await handleRequest(peticion("/api/almacen/pedidos"), env)).status,
    401,
  );
  assert.equal(
    (
      await handleRequest(
        peticion(`/api/almacen/pedidos/${mio.codigo_pedido}`),
        env,
      )
    ).status,
    401,
  );

  const lista = await (
    await handleRequest(peticion("/api/almacen/pedidos", { cookie: cookie1234 }), env)
  ).json();
  assert.equal(lista.pedidos.length, 1);
  assert.equal(lista.pedidos[0].codigo_pedido, mio.codigo_pedido);
  assert.equal(lista.pedidos[0].referencia, mio.codigo_pedido);
  assert.equal(lista.pedidos[0].estado_visible, "pendiente");
  assert.equal(lista.pedidos[0].total_lineas, 1);
  assert.equal(lista.pedidos[0].total_unidades, 10);
  assert.equal(lista.pedidos[0].lineas, undefined);

  const detalle = await (
    await handleRequest(
      peticion(`/api/almacen/pedidos/${mio.codigo_pedido}`, { cookie: cookie1234 }),
      env,
    )
  ).json();
  assert.equal(detalle.pedido.lineas.length, 1);
  assert.equal(detalle.pedido.lineas[0].codigo, "ABC123");

  // El pedido de otro almacén no se ve: 404.
  const ajeno = await handleRequest(
    peticion(`/api/almacen/pedidos/${mio.codigo_pedido}`, { cookie: cookie8005 }),
    env,
  );
  assert.equal(ajeno.status, 404);
});

test("salud admin: contadores de incidencias y sin confirmación 48 h", async () => {
  const env = crearEnv();
  const hace = (horas) => new Date(Date.now() - horas * 3600 * 1000).toISOString();
  let id = 0;
  const fila = (extra) => ({
    id: ++id, grupo: `grupo-${id}`, codigo_pedido: `MSM-20261211-1234-000${id}`,
    almacen: "1234", fecha: hace(72), codigo_material: "ABC123",
    descripcion: "Tubo", proveedor: "P", ob_value: "OB", cantidad: 10,
    estado: "pendiente", email_enviado_at: null, email_error: null,
    email_message_id: null, email_entregado_at: null,
    rpa_estado: null, rpa_detalle: null, rpa_at: null,
        oa: null, resultado_rpa: null, ...extra,
  });
  env.DB.tablas.pedidos.push(
    fila({ email_error: "sin_configurar" }), // pendiente con error
    fila({ estado: "incidencia_correo", email_error: "rebote: hard_bounce" }),
    fila({ estado: "entregado", email_enviado_at: hace(72),
           email_entregado_at: hace(71), rpa_estado: "incidencia",
           rpa_detalle: "Sin stock", rpa_at: hace(70) }),
    fila({ estado: "enviado", email_enviado_at: hace(72) }), // sin confirmar +48 h
    fila({ estado: "entregado", email_enviado_at: hace(2),
           email_entregado_at: hace(1) }), // reciente: no cuenta
    fila({ estado: "entregado", email_enviado_at: hace(72),
           email_entregado_at: hace(71), rpa_estado: "confirmado",
           rpa_at: hace(70) }), // confirmado: no cuenta
  );

  assert.equal(
    (await handleRequest(peticion("/api/admin/salud"), env)).status,
    401,
  );
  const cookieAdmin = await cookieSesion("admin@example.com");
  const salud = await (
    await handleRequest(peticion("/api/admin/salud", { cookie: cookieAdmin }), env)
  ).json();
  assert.deepEqual(salud.resumen, {
    pendientes_sin_enviar: 1,
    con_error_correo: 1,
    rebotados: 1,
    incidencias_rpa: 1,
    sin_confirmacion_48h: 1,
    incidencias_abiertas: 0,
  });
  assert.equal(salud.pedidos.rebotados[0].estado_visible, "incidencia_correo");
  assert.equal(salud.pedidos.sin_confirmacion_48h[0].codigo_pedido,
    "MSM-20261211-1234-0004");
  assert.ok(salud.generado_at);
});

// ---------- Incidencias abiertas por el almacén ----------

const CONTACTO = {
  contacto_email: "Persona@Example.com",
  contacto_telefono: "+34 612 345 678",
};

async function abrirIncidencia(env, cookie, codigo, body) {
  return handleRequest(
    peticion(`/api/almacen/pedidos/${codigo}/incidencias`, {
      method: "POST",
      cookie,
      body,
    }),
    env,
  );
}

test("incidencia: tipos válidos, contacto obligatorio y correo con CC al contacto", async () => {
  const env = crearEnv();
  env.BREVO_API_KEY = "clave-de-prueba";
  env.EMAIL_FROM = "pedidos@example.com";
  const cookie = await loginAlmacen(env, "1234");
  const pedido = await conFetchSimulado(
    async () => new Response("{}", { status: 201 }),
    () => crearPedido(env, cookie),
  );

  const correos = [];
  const datos = await conFetchSimulado(
    async (url, opciones) => {
      correos.push(JSON.parse(opciones.body));
      return new Response("{}", { status: 201 });
    },
    async () => {
      const res = await abrirIncidencia(env, cookie, pedido.codigo_pedido, {
        tipo: "retraso",
        ...CONTACTO,
      });
      assert.equal(res.status, 201);
      return res.json();
    },
  );
  assert.equal(datos.correo_enviado, true);
  assert.equal(datos.incidencia.tipo, "retraso");
  assert.equal(datos.incidencia.tipo_etiqueta, "Retraso en el pedido");
  assert.equal(datos.incidencia.estado, "abierta");
  assert.equal(datos.incidencia.contacto_email, "persona@example.com");
  assert.equal(datos.incidencia.contacto_telefono, "+34612345678");
  assert.equal(env.DB.tablas.incidencias.length, 1);
  assert.ok(env.DB.tablas.incidencias[0].email_enviado_at);
  assert.ok(
    env.DB.tablas.pedido_eventos.some((e) => e.tipo === "incidencia_usuario"),
  );

  // Correo: destinatario de pedidos por defecto, CC y replyTo al
  // contacto, y toda la información en el cuerpo.
  assert.equal(correos.length, 1);
  assert.deepEqual(correos[0].to, [{ email: "dvictoresg@mahou-sanmiguel.com" }]);
  assert.deepEqual(correos[0].cc, [{ email: "persona@example.com" }]);
  assert.equal(correos[0].replyTo.email, "persona@example.com");
  assert.equal(
    correos[0].subject,
    `Incidencia Retraso en el pedido · Pedido ${pedido.codigo_pedido} · Almacén 1234`,
  );
  assert.match(correos[0].textContent, new RegExp(`Código de pedido: ${pedido.codigo_pedido}`));
  assert.match(correos[0].textContent, /Almacén: 1234 - Almacén central/);
  assert.match(correos[0].textContent, /Tipo de incidencia: Retraso en el pedido/);
  assert.match(correos[0].textContent, /Correo de contacto: persona@example\.com/);
  assert.match(correos[0].textContent, /Teléfono de contacto: \+34612345678/);
  assert.match(correos[0].textContent, /Fecha de la incidencia: /);
  assert.match(correos[0].textContent, /Fecha del pedido: /);
  assert.match(correos[0].textContent, /- ABC123 · cantidad 10/);
  assert.equal(correos[0].attachment, undefined);

  // El almacén ve la incidencia abierta en su pedido.
  const lista = await (
    await handleRequest(peticion("/api/almacen/pedidos", { cookie }), env)
  ).json();
  assert.equal(lista.pedidos[0].incidencia_abierta, true);
  assert.equal(lista.pedidos[0].incidencias_abiertas, 1);
});

test("incidencia: validación de tipo, texto y contacto", async () => {
  const env = crearEnv();
  const cookie = await loginAlmacen(env, "1234");
  const pedido = await crearPedido(env, cookie);
  const casos = [
    [{ tipo: "inventado", ...CONTACTO }, /Elige un tipo de incidencia/],
    [{ tipo: "otras", ...CONTACTO }, /Escribe tu consulta/],
    [
      { tipo: "otras", texto: "x".repeat(51), ...CONTACTO },
      /no puede superar los 50 caracteres/,
    ],
    [
      { tipo: "cancelar", texto: "porque sí", ...CONTACTO },
      /solo se admite en «Otras consultas»/,
    ],
    [{ tipo: "retraso" }, /correo de contacto válido/],
    [
      { tipo: "retraso", contacto_email: "no-es-correo", contacto_telefono: "612345678" },
      /correo de contacto válido/,
    ],
    [
      { tipo: "retraso", contacto_email: "a@example.com" },
      /teléfono de contacto válido/,
    ],
    [
      { tipo: "retraso", contacto_email: "a@example.com", contacto_telefono: "12345" },
      /teléfono de contacto válido/,
    ],
    [
      { tipo: "retraso", contacto_email: "a@example.com", contacto_telefono: "+33 612345678" },
      /teléfono de contacto válido/,
    ],
  ];
  for (const [body, patron] of casos) {
    const res = await abrirIncidencia(env, cookie, pedido.codigo_pedido, body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.match((await res.json()).errores.join(" "), patron);
  }
  assert.equal(env.DB.tablas.incidencias.length, 0);

  // «Otras consultas» con texto de 50 caracteres y teléfono sin
  // prefijo: válida (sin correo configurado, queda registrada).
  const res = await abrirIncidencia(env, cookie, pedido.codigo_pedido, {
    tipo: "Otras consultas",
    texto: "x".repeat(50),
    contacto_email: "a@example.com",
    contacto_telefono: "612 345 678",
  });
  assert.equal(res.status, 201);
  const datos = await res.json();
  assert.equal(datos.incidencia.tipo, "otras");
  assert.equal(datos.incidencia.contacto_telefono, "612345678");
  // Sin BREVO configurado el aviso no sale, pero no se pierde.
  assert.equal(datos.correo_enviado, false);
  assert.match(datos.mensaje, /el administrador la verá en el panel/);
  assert.equal(env.DB.tablas.incidencias[0].email_error, "sin_configurar");
});

test("incidencia: pedido de otro almacén 404 y sin sesión 401", async () => {
  const env = crearEnv();
  const cookie = await loginAlmacen(env, "1234");
  const cookieOtro = await loginAlmacen(env, "5678");
  const pedido = await crearPedido(env, cookie);
  const ajeno = await abrirIncidencia(env, cookieOtro, pedido.codigo_pedido, {
    tipo: "retraso",
    ...CONTACTO,
  });
  assert.equal(ajeno.status, 404);
  const sinSesion = await handleRequest(
    peticion(`/api/almacen/pedidos/${pedido.codigo_pedido}/incidencias`, {
      method: "POST",
      body: { tipo: "retraso", ...CONTACTO },
    }),
    env,
  );
  assert.equal(sinSesion.status, 401);
  assert.equal(env.DB.tablas.incidencias.length, 0);
});

test("incidencia: fallo de correo no pierde la incidencia", async () => {
  const env = crearEnv();
  env.BREVO_API_KEY = "clave-de-prueba";
  env.EMAIL_FROM = "pedidos@example.com";
  const cookie = await loginAlmacen(env, "1234");
  const pedido = await conFetchSimulado(
    async () => new Response("{}", { status: 201 }),
    () => crearPedido(env, cookie),
  );
  const datos = await conFetchSimulado(
    async () => new Response('{"message":"error"}', { status: 500 }),
    async () => {
      const res = await abrirIncidencia(env, cookie, pedido.codigo_pedido, {
        tipo: "sistema",
        ...CONTACTO,
      });
      assert.equal(res.status, 201);
      return res.json();
    },
  );
  assert.equal(datos.correo_enviado, false);
  assert.doesNotMatch(datos.mensaje, /500|Brevo/);
  assert.match(datos.mensaje, /el administrador la verá en el panel/);
  assert.equal(env.DB.tablas.incidencias.length, 1);
  assert.match(env.DB.tablas.incidencias[0].email_error, /^http_500/);
});

test("admin: lista y resuelve incidencias, correo de incidencias y salud", async () => {
  const env = crearEnv();
  env.BREVO_API_KEY = "clave-de-prueba";
  env.EMAIL_FROM = "pedidos@example.com";
  env.EMAIL_TO = "pedidos-destino@example.com";
  const cookie = await loginAlmacen(env, "1234");
  const cookieAdmin = await cookieSesion("admin@example.com");
  const pedido = await conFetchSimulado(
    async () => new Response("{}", { status: 201 }),
    () => crearPedido(env, cookie),
  );

  // Sin correo de incidencias configurado, el aviso va al de pedidos.
  let destino;
  await conFetchSimulado(
    async (url, opciones) => {
      destino = JSON.parse(opciones.body).to[0].email;
      return new Response("{}", { status: 201 });
    },
    () =>
      abrirIncidencia(env, cookie, pedido.codigo_pedido, {
        tipo: "cancelar",
        ...CONTACTO,
      }),
  );
  assert.equal(destino, "pedidos-destino@example.com");

  // GET correo-incidencias: vacío pero efectivo el de pedidos.
  let datos = await (
    await handleRequest(
      peticion("/api/admin/correo-incidencias", { cookie: cookieAdmin }),
      env,
    )
  ).json();
  assert.deepEqual(datos, {
    email_incidencias: "",
    email_efectivo: "pedidos-destino@example.com",
    origen: "pedidos",
  });

  // Correo no válido: 400. Válido: manda sobre el de pedidos.
  const invalido = await handleRequest(
    peticion("/api/admin/correo-incidencias", {
      method: "POST",
      cookie: cookieAdmin,
      body: { email_incidencias: "esto-no-es-un-correo" },
    }),
    env,
  );
  assert.equal(invalido.status, 400);
  datos = await (
    await handleRequest(
      peticion("/api/admin/correo-incidencias", {
        method: "POST",
        cookie: cookieAdmin,
        body: { email_incidencias: "Incidencias@Example.com" },
      }),
      env,
    )
  ).json();
  assert.deepEqual(datos, {
    ok: true,
    email_incidencias: "incidencias@example.com",
    email_efectivo: "incidencias@example.com",
    origen: "panel",
  });
  await conFetchSimulado(
    async (url, opciones) => {
      destino = JSON.parse(opciones.body).to[0].email;
      return new Response("{}", { status: 201 });
    },
    () =>
      abrirIncidencia(env, cookie, pedido.codigo_pedido, {
        tipo: "retraso",
        ...CONTACTO,
      }),
  );
  assert.equal(destino, "incidencias@example.com");

  // Vaciarlo vuelve al destinatario de pedidos.
  datos = await (
    await handleRequest(
      peticion("/api/admin/correo-incidencias", {
        method: "POST",
        cookie: cookieAdmin,
        body: { email_incidencias: "" },
      }),
      env,
    )
  ).json();
  assert.equal(datos.email_efectivo, "pedidos-destino@example.com");
  assert.equal(datos.origen, "pedidos");

  // Lista admin con contacto y salud con incidencias abiertas.
  assert.equal(
    (await handleRequest(peticion("/api/admin/incidencias"), env)).status,
    401,
  );
  datos = await (
    await handleRequest(
      peticion("/api/admin/incidencias", { cookie: cookieAdmin }),
      env,
    )
  ).json();
  assert.equal(datos.incidencias.length, 2);
  assert.equal(datos.incidencias[0].tipo_etiqueta, "Retraso en el pedido");
  assert.equal(datos.incidencias[0].contacto_email, "persona@example.com");
  assert.equal(datos.incidencias[0].contacto_telefono, "+34612345678");
  assert.ok(datos.incidencias[0].email_enviado_at);

  const salud = await (
    await handleRequest(peticion("/api/admin/salud", { cookie: cookieAdmin }), env)
  ).json();
  assert.equal(salud.resumen.incidencias_abiertas, 2);
  assert.equal(salud.incidencias_abiertas.length, 2);
  assert.equal(salud.pedidos.incidencias_abiertas.length, 1);
  assert.equal(
    salud.pedidos.incidencias_abiertas[0].codigo_pedido,
    pedido.codigo_pedido,
  );

  // Resolver una: sale de abiertas; resolver de nuevo es idempotente.
  const id = datos.incidencias[0].id;
  const resuelta = await (
    await handleRequest(
      peticion(`/api/admin/incidencias/${id}/resolver`, {
        method: "POST",
        cookie: cookieAdmin,
        body: {},
      }),
      env,
    )
  ).json();
  assert.equal(resuelta.incidencia.estado, "resuelta");
  assert.ok(resuelta.incidencia.resuelta_at);
  const otraVez = await handleRequest(
    peticion(`/api/admin/incidencias/${id}/resolver`, {
      method: "POST",
      cookie: cookieAdmin,
      body: {},
    }),
    env,
  );
  assert.equal(otraVez.status, 200);
  const noExiste = await handleRequest(
    peticion("/api/admin/incidencias/9999/resolver", {
      method: "POST",
      cookie: cookieAdmin,
      body: {},
    }),
    env,
  );
  assert.equal(noExiste.status, 404);
  const salud2 = await (
    await handleRequest(peticion("/api/admin/salud", { cookie: cookieAdmin }), env)
  ).json();
  assert.equal(salud2.resumen.incidencias_abiertas, 1);
});
