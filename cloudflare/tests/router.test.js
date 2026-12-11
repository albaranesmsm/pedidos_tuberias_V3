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
    ],
    materiales_almacenes: [
      { codigo_material: "ABC123", almacen: "1234" },
      { codigo_material: "BLOQ1", almacen: "1234" },
    ],
    disclaimers: [{ id: 1, texto: "Texto de aviso" }],
    pedidos: [],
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

  function ejecutar(sql, args) {
    const s = sql.replace(/\s+/g, " ").trim();
    if (s.startsWith("SELECT codigo, descripcion FROM direcciones")) {
      return { all: [...tablas.direcciones] };
    }
    if (s.startsWith("SELECT codigo FROM direcciones WHERE")) {
      return { first: tablas.direcciones.find((d) => d.codigo === args[0]) ?? null };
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
    if (s.startsWith("SELECT * FROM pedidos")) {
      return { all: [...tablas.pedidos].reverse().slice(0, args[0]) };
    }
    if (s.startsWith("INSERT INTO pedidos")) {
      const id = siguientePedidoId++;
      tablas.pedidos.push({
        id, fecha: args[0], almacen: args[1], codigo_material: args[2],
        descripcion: args[3], proveedor: args[4], ob_value: args[5],
        cantidad: args[6], estado: "pendiente",
      });
      return { run: { meta: { last_row_id: id } } };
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
  };
}

function peticion(ruta, { method = "GET", body, cookie, csrf = true } = {}) {
  const headers = {};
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

test("GET /api/catalog devuelve almacenes, materiales disponibles y disclaimer", async () => {
  const env = crearEnv();
  const res = await handleRequest(peticion("/api/catalog"), env);
  assert.equal(res.status, 200);
  const datos = await res.json();
  assert.equal(datos.almacenes.length, 2);
  assert.deepEqual(datos.materiales.map((m) => m.codigo), ["ABC123"]); // sin el bloqueado
  assert.deepEqual(datos.materiales[0].almacenes, ["1234"]);
  assert.equal(datos.disclaimer, "Texto de aviso");
});

test("POST /api/orders válido registra el pedido y devuelve su id", async () => {
  const env = crearEnv();
  const res = await handleRequest(
    peticion("/api/orders", {
      method: "POST",
      body: { almacen: "1234", codigo_material: " abc123 ", cantidad: 15 },
    }),
    env,
  );
  assert.equal(res.status, 201);
  const datos = await res.json();
  assert.equal(datos.id, 1);
  assert.equal(env.DB.tablas.pedidos.length, 1);
  assert.equal(env.DB.tablas.pedidos[0].cantidad, 15);
  assert.equal(env.DB.tablas.pedidos[0].estado, "pendiente");
});

test("POST /api/orders inválido devuelve los errores de core.py", async () => {
  const env = crearEnv();
  const casos = [
    [{ almacen: "1234", codigo_material: "ABC123", cantidad: 12 }, "La cantidad debe ser múltiplo de 5."],
    [{ almacen: "1234", codigo_material: "ABC123", cantidad: 55 }, "La cantidad máxima permitida es 50."],
    [{ almacen: "5678", codigo_material: "ABC123", cantidad: 10 }, "Material no permitido para este almacén."],
    [{ almacen: "1234", codigo_material: "BLOQ1", cantidad: 5 }, "Material bloqueado."],
    [{ almacen: "1234", codigo_material: "NOPE", cantidad: 5 }, "Material inexistente."],
  ];
  for (const [body, mensaje] of casos) {
    const res = await handleRequest(peticion("/api/orders", { method: "POST", body }), env);
    assert.equal(res.status, 400, mensaje);
    const datos = await res.json();
    assert.ok(datos.errores.includes(mensaje), `esperaba "${mensaje}" en ${datos.errores}`);
  }
  assert.equal(env.DB.tablas.pedidos.length, 0);
});

test("POST /api/orders sin cabeceras anti-CSRF devuelve 403", async () => {
  const env = crearEnv();
  const res = await handleRequest(
    peticion("/api/orders", {
      method: "POST",
      csrf: false,
      body: { almacen: "1234", codigo_material: "ABC123", cantidad: 10 },
    }),
    env,
  );
  assert.equal(res.status, 403);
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
