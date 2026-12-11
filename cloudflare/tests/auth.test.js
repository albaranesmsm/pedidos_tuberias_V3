// Tests de firma/verificación de sesión y state (auth.js).
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  signPayload,
  verifyPayload,
  createSessionValue,
  verifySessionValue,
  verifySessionPayload,
  SESSION_MAX_AGE,
} from "../src/auth.js";

const SECRET = "secreto-de-prueba-no-real";
const AHORA = 1_800_000_000; // instante fijo para los tests

test("la sesión firmada se verifica y devuelve el email en minúsculas", async () => {
  const value = await createSessionValue("  Jefe@Example.COM ", SECRET, AHORA);
  assert.equal(await verifySessionValue(value, SECRET, AHORA + 60), "jefe@example.com");
});

test("la sesión dura 7 días y luego caduca", async () => {
  const value = await createSessionValue("jefe@example.com", SECRET, AHORA);
  assert.equal(
    await verifySessionValue(value, SECRET, AHORA + SESSION_MAX_AGE - 1),
    "jefe@example.com",
  );
  assert.equal(await verifySessionValue(value, SECRET, AHORA + SESSION_MAX_AGE + 1), null);
});

test("una sesión manipulada o con otro secreto no se acepta", async () => {
  const value = await createSessionValue("jefe@example.com", SECRET, AHORA);
  const [payload, firma] = value.split(".");
  const payloadFalso = Buffer.from(
    JSON.stringify({ email: "intruso@example.com", exp: AHORA + 99999 }),
  ).toString("base64url");
  assert.equal(await verifySessionValue(`${payloadFalso}.${firma}`, SECRET, AHORA), null);
  assert.equal(await verifySessionValue(`${payload}.${firma}x`, SECRET, AHORA), null);
  assert.equal(await verifySessionValue(value, "otro-secreto", AHORA), null);
  assert.equal(await verifySessionValue("basura", SECRET, AHORA), null);
  assert.equal(await verifySessionValue("", SECRET, AHORA), null);
  assert.equal(await verifySessionValue(null, SECRET, AHORA), null);
});

test("el state firmado se verifica y caduca", async () => {
  const state = await signPayload({ nonce: "abc123", exp: AHORA + 600 }, SECRET);
  const payload = await verifyPayload(state, SECRET, AHORA + 10);
  assert.equal(payload.nonce, "abc123");
  assert.equal(await verifyPayload(state, SECRET, AHORA + 601), null);
});

test("la sesión lleva la versión del admin para poder revocarla", async () => {
  const value = await createSessionValue("jefe@example.com", SECRET, AHORA, 3);
  assert.deepEqual(await verifySessionPayload(value, SECRET, AHORA + 60), {
    email: "jefe@example.com",
    sessionVersion: 3,
  });
  // Sesiones antiguas sin versión cuentan como versión 0.
  const antigua = await createSessionValue("jefe@example.com", SECRET, AHORA);
  assert.equal(
    (await verifySessionPayload(antigua, SECRET, AHORA + 60)).sessionVersion,
    0,
  );
});

test("la sesión de almacén es distinta de la de administrador y dura 12 horas", async () => {
  const {
    createWarehouseSessionValue,
    verifyWarehouseSessionValue,
    WAREHOUSE_SESSION_MAX_AGE,
  } = await import("../src/auth.js");
  const value = await createWarehouseSessionValue("1234", SECRET, AHORA);
  assert.deepEqual(await verifyWarehouseSessionValue(value, SECRET, AHORA + 60), {
    codigo: "1234",
  });
  assert.equal(
    await verifyWarehouseSessionValue(value, SECRET, AHORA + WAREHOUSE_SESSION_MAX_AGE + 1),
    null,
  );
  // Ni la sesión de almacén vale como admin ni al revés.
  assert.equal(await verifySessionValue(value, SECRET, AHORA + 60), null);
  const admin = await createSessionValue("jefe@example.com", SECRET, AHORA);
  assert.equal(await verifyWarehouseSessionValue(admin, SECRET, AHORA + 60), null);
  assert.equal(await verifyWarehouseSessionValue(value, "otro-secreto", AHORA), null);
});
