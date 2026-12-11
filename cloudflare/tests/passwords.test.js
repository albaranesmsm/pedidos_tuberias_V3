// Tests de hash de contraseñas y tokens de activación (passwords.js).
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  hashPassword,
  verifyPassword,
  generateSetupToken,
  sha256Hex,
  timingSafeEqual,
  PBKDF2_ITERATIONS,
  SETUP_TOKEN_TTL_MS,
} from "../src/passwords.js";

test("el hash tiene el formato pbkdf2$iteraciones$salt$hash", async () => {
  const stored = await hashPassword("una-clave-larga-1");
  const parts = stored.split("$");
  assert.equal(parts.length, 4);
  assert.equal(parts[0], "pbkdf2");
  assert.equal(Number(parts[1]), PBKDF2_ITERATIONS);
  assert.equal(Buffer.from(parts[2], "base64").length, 16); // salt de 16 bytes
  assert.equal(Buffer.from(parts[3], "base64").length, 32); // SHA-256
  assert.ok(!stored.includes("una-clave-larga-1"));
});

test("la contraseña correcta verifica y la incorrecta no", async () => {
  const stored = await hashPassword("una-clave-larga-1");
  assert.equal(await verifyPassword("una-clave-larga-1", stored), true);
  assert.equal(await verifyPassword("una-clave-larga-2", stored), false);
  assert.equal(await verifyPassword("", stored), false);
});

test("cada hash usa un salt distinto", async () => {
  const a = await hashPassword("una-clave-larga-1");
  const b = await hashPassword("una-clave-larga-1");
  assert.notEqual(a, b);
  assert.equal(await verifyPassword("una-clave-larga-1", a), true);
  assert.equal(await verifyPassword("una-clave-larga-1", b), true);
});

test("hashes manipulados o con formato raro no verifican", async () => {
  const stored = await hashPassword("una-clave-larga-1");
  const [alg, iter, salt, hash] = stored.split("$");
  const hashFalso = Buffer.alloc(32, 7).toString("base64");
  assert.equal(await verifyPassword("una-clave-larga-1", `${alg}$${iter}$${salt}$${hashFalso}`), false);
  assert.equal(await verifyPassword("una-clave-larga-1", "basura"), false);
  assert.equal(await verifyPassword("una-clave-larga-1", ""), false);
  assert.equal(await verifyPassword("una-clave-larga-1", null), false);
  assert.equal(await verifyPassword("una-clave-larga-1", `pbkdf2$abc$${salt}$${hash}`), false);
});

test("el token de activación es aleatorio y en BD solo va su SHA-256", async () => {
  const ahora = Date.parse("2026-12-11T10:00:00.000Z");
  const { token, tokenHash, expires } = await generateSetupToken(ahora);
  assert.match(token, /^[A-Za-z0-9_-]{43}$/); // 32 bytes en base64url
  assert.equal(tokenHash, await sha256Hex(token));
  assert.match(tokenHash, /^[0-9a-f]{64}$/);
  assert.equal(Date.parse(expires), ahora + SETUP_TOKEN_TTL_MS);

  const otro = await generateSetupToken(ahora);
  assert.notEqual(otro.token, token);
});

test("timingSafeEqual compara contenido y longitud", () => {
  assert.equal(timingSafeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3])), true);
  assert.equal(timingSafeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4])), false);
  assert.equal(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3])), false);
});
