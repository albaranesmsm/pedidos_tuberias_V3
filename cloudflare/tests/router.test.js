// Prueba del router con un D1 falso en memoria: entiende solo las consultas
// que usa src/index.js, suficiente para validar pedidos y autorización.
import { test } from "node:test";
import assert from "node:assert/strict";

import { handleRequest } from "../src/index.js";
import { createSessionValue } from "../src/auth.js";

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
      { email: "jefe@example.com", role: "superadmin", created_at: "2026-01-01T00:00:00.000Z" },
      { email: "admin@example.com", role: "admin", created_at: "2026-01-01T00:00:00.000Z" },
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
    if (s.startsWith("SELECT role FROM admins WHERE")) {
      const row = tablas.admins.find((a) => a.email === args[0]);
      return { first: row ? { role: row.role } : null };
    }
    if (s.startsWith("SELECT COUNT(*) AS total FROM admins")) {
      return { first: { total: tablas.admins.filter((a) => a.role === "superadmin").length } };
    }
    if (s.startsWith("SELECT email, role, created_at FROM admins")) {
      return { all: [...tablas.admins] };
    }
    if (s.startsWith("INSERT INTO admins")) {
      const esBootstrap = s.includes("'superadmin', ?");
      const email = args[0];
      const role = esBootstrap ? "superadmin" : args[1];
      const created = esBootstrap ? args[1] : args[2];
      const existente = tablas.admins.find((a) => a.email === email);
      if (existente) existente.role = role;
      else tablas.admins.push({ email, role, created_at: created });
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
  assert.ok(env.DB.tablas.admins.some((a) => a.email === "nueva@example.com"));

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
