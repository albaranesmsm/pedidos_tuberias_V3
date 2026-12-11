// Sesión de almacén (página pública), sesión de administradores y login
// opcional con Google (OIDC).
//
// El usuario de la página pública entra con su número de almacén y una
// contraseña común a todos los almacenes (ver rutas /api/almacen/* en
// index.js). Su sesión va en una cookie propia (almacen_session) con
// payload { tipo: "almacen", codigo, exp } de 12 horas, para no mezclarla
// con la de administrador: ninguna de las dos sirve para la otra.
//
// El método principal es correo y contraseña (ver passwords.js y las rutas
// /auth/password-login y /auth/setup en index.js), que no necesita ningún
// secret de Google. El flujo de Google se queda en el código pero solo se
// activa con AUTH_GOOGLE_ENABLED=true y sus secrets configurados:
//
// - GET  /auth/login    redirige a Google con un state firmado en cookie.
// - GET  /auth/callback intercambia el código, verifica el id_token con el
//                       endpoint tokeninfo de Google (aud, exp, email_verified)
//                       y crea la sesión.
// - POST /auth/logout   borra la cookie de sesión.
//
// La sesión es una cookie HttpOnly/Secure/SameSite=Lax firmada con
// HMAC-SHA256 usando SESSION_SECRET. El payload lleva email, caducidad
// (7 días) y la versión de sesión del admin; el permiso se comprueba en
// cada petición contra la tabla admins, así que quitar a un admin o
// restablecer su contraseña (sube session_version) revoca su acceso
// al instante.
//
// Secrets necesarios (variables de entorno, nunca en el código):
// SESSION_SECRET siempre; GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET e
// INITIAL_ADMIN_EMAIL solo si se activa el login con Google.

import { normalizeEmail } from "./logic.js";

export const SESSION_COOKIE = "session";
export const WAREHOUSE_SESSION_COOKIE = "almacen_session";
export const STATE_COOKIE = "oauth_state";
export const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // 7 días, en segundos
export const WAREHOUSE_SESSION_MAX_AGE = 12 * 60 * 60; // 12 horas, en segundos
const STATE_MAX_AGE = 10 * 60; // 10 minutos para completar el login

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo";

// ---------- Utilidades base64url y firma HMAC-SHA256 ----------

function base64UrlEncode(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(text) {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function hmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/** Firma un payload JSON: devuelve "<payload base64url>.<firma base64url>". */
export async function signPayload(payload, secret) {
  const data = new TextEncoder().encode(JSON.stringify(payload));
  const key = await hmacKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, data);
  return `${base64UrlEncode(data)}.${base64UrlEncode(new Uint8Array(signature))}`;
}

/**
 * Verifica la firma y la caducidad (payload.exp en segundos Unix).
 * Devuelve el payload si es válido, o null si no.
 */
export async function verifyPayload(value, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!value || !secret) return null;
  const parts = String(value).split(".");
  if (parts.length !== 2) return null;
  try {
    const data = base64UrlDecode(parts[0]);
    const signature = base64UrlDecode(parts[1]);
    const key = await hmacKey(secret);
    const ok = await crypto.subtle.verify("HMAC", key, signature, data);
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(data));
    if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) return null;
    return payload;
  } catch {
    return null;
  }
}

// ---------- Sesión ----------

/** Crea el valor firmado de la cookie de sesión para un email. */
export async function createSessionValue(
  email,
  secret,
  nowSeconds = Math.floor(Date.now() / 1000),
  sessionVersion = 0,
) {
  return signPayload(
    {
      email: normalizeEmail(email),
      exp: nowSeconds + SESSION_MAX_AGE,
      sv: Number(sessionVersion) || 0,
    },
    secret,
  );
}

/** Devuelve { email, sessionVersion } si la sesión es válida y no caducó. */
export async function verifySessionPayload(value, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  const payload = await verifyPayload(value, secret, nowSeconds);
  if (!payload || typeof payload.email !== "string" || !payload.email) return null;
  return { email: payload.email, sessionVersion: Number(payload.sv) || 0 };
}

/** Devuelve el email de la sesión si el valor es válido y no ha caducado. */
export async function verifySessionValue(value, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  const session = await verifySessionPayload(value, secret, nowSeconds);
  return session ? session.email : null;
}

export function parseCookies(request) {
  const header = request.headers.get("Cookie") ?? "";
  const cookies = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (name) cookies[name] = part.slice(idx + 1).trim();
  }
  return cookies;
}

/** Sesión actual { email, sessionVersion }, o null si no hay sesión válida. */
export async function getSession(request, env) {
  const cookies = parseCookies(request);
  return verifySessionPayload(cookies[SESSION_COOKIE], env.SESSION_SECRET);
}

/** Email de la sesión actual, o null si no hay sesión válida. */
export async function getSessionEmail(request, env) {
  const session = await getSession(request, env);
  return session ? session.email : null;
}

function cookieHeader(name, value, maxAge, path = "/") {
  return `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

/**
 * Cabecera Set-Cookie con una sesión nueva para el admin indicado.
 * La usan el login con contraseña, la activación y el callback de Google.
 */
export async function sessionCookieHeader(email, env, sessionVersion = 0) {
  const value = await createSessionValue(
    email,
    env.SESSION_SECRET,
    Math.floor(Date.now() / 1000),
    sessionVersion,
  );
  return cookieHeader(SESSION_COOKIE, value, SESSION_MAX_AGE);
}

// ---------- Sesión de almacén (página pública) ----------

/** Crea el valor firmado de la cookie de sesión de un almacén. */
export async function createWarehouseSessionValue(
  codigo,
  secret,
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  return signPayload(
    {
      tipo: "almacen",
      codigo: String(codigo ?? "").trim(),
      exp: nowSeconds + WAREHOUSE_SESSION_MAX_AGE,
    },
    secret,
  );
}

/** Devuelve { codigo } si la sesión de almacén es válida y no caducó. */
export async function verifyWarehouseSessionValue(
  value,
  secret,
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  const payload = await verifyPayload(value, secret, nowSeconds);
  if (!payload || payload.tipo !== "almacen") return null;
  if (typeof payload.codigo !== "string" || !/^\d{4}$/.test(payload.codigo)) return null;
  return { codigo: payload.codigo };
}

/** Sesión de almacén actual { codigo }, o null si no hay sesión válida. */
export async function getWarehouseSession(request, env) {
  const cookies = parseCookies(request);
  return verifyWarehouseSessionValue(cookies[WAREHOUSE_SESSION_COOKIE], env.SESSION_SECRET);
}

/** Cabecera Set-Cookie con una sesión de almacén nueva (12 horas). */
export async function warehouseSessionCookieHeader(codigo, env) {
  const value = await createWarehouseSessionValue(
    codigo,
    env.SESSION_SECRET,
    Math.floor(Date.now() / 1000),
  );
  return cookieHeader(WAREHOUSE_SESSION_COOKIE, value, WAREHOUSE_SESSION_MAX_AGE);
}

/** Cabecera Set-Cookie que borra la sesión de almacén. */
export function warehouseLogoutCookieHeader() {
  return cookieHeader(WAREHOUSE_SESSION_COOKIE, "", 0);
}

/** ¿Está activado el login con Google? (botón y rutas /auth/login|callback) */
export function googleAuthEnabled(env) {
  return env.AUTH_GOOGLE_ENABLED === "true";
}

// ---------- Flujo OAuth con Google ----------

function redirectUri(request) {
  return new URL("/auth/callback", request.url).toString();
}

function configError() {
  return new Response(
    "Falta configuración de acceso: revisa los secrets GOOGLE_CLIENT_ID, " +
      "GOOGLE_CLIENT_SECRET y SESSION_SECRET (ver cloudflare/README.md).",
    { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
}

/** GET /auth/login — redirige a Google con state firmado en cookie. */
export async function handleLogin(request, env) {
  if (!googleAuthEnabled(env)) {
    return new Response("El acceso con Google no está activado.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  if (!env.GOOGLE_CLIENT_ID || !env.SESSION_SECRET) return configError();
  const nonceBytes = crypto.getRandomValues(new Uint8Array(24));
  const nonce = base64UrlEncode(nonceBytes);
  const state = await signPayload(
    { nonce, exp: Math.floor(Date.now() / 1000) + STATE_MAX_AGE },
    env.SESSION_SECRET,
  );
  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", redirectUri(request));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return new Response(null, {
    status: 302,
    headers: {
      Location: url.toString(),
      "Set-Cookie": cookieHeader(STATE_COOKIE, state, STATE_MAX_AGE, "/auth"),
    },
  });
}

/**
 * GET /auth/callback — Google vuelve aquí con ?code=...&state=...
 * Verifica el state, intercambia el código y valida el id_token.
 * Si el email es INITIAL_ADMIN_EMAIL, lo da de alta como superadmin.
 */
export async function handleCallback(request, env) {
  if (!googleAuthEnabled(env)) {
    return new Response("El acceso con Google no está activado.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.SESSION_SECRET) {
    return configError();
  }
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookies = parseCookies(request);

  const fail = () =>
    new Response(null, {
      status: 302,
      headers: {
        Location: new URL("/admin?error=login", request.url).toString(),
        "Set-Cookie": cookieHeader(STATE_COOKIE, "", 0, "/auth"),
      },
    });

  // El state debe coincidir con la cookie y llevar firma válida y vigente.
  if (!code || !state || state !== cookies[STATE_COOKIE]) return fail();
  const statePayload = await verifyPayload(state, env.SESSION_SECRET);
  if (!statePayload || typeof statePayload.nonce !== "string") return fail();

  // Intercambio del código por tokens.
  let idToken;
  try {
    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri(request),
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) return fail();
    const tokenData = await tokenRes.json();
    idToken = tokenData.id_token;
  } catch {
    return fail();
  }
  if (!idToken) return fail();

  // Verificación del id_token con el endpoint oficial de Google:
  // audiencia = nuestro client_id, no caducado y email verificado.
  let claims;
  try {
    const infoRes = await fetch(
      `${GOOGLE_TOKENINFO_URL}?id_token=${encodeURIComponent(idToken)}`,
    );
    if (!infoRes.ok) return fail();
    claims = await infoRes.json();
  } catch {
    return fail();
  }
  const email = normalizeEmail(claims.email);
  const emailVerified = claims.email_verified === true || claims.email_verified === "true";
  const issuerOk =
    claims.iss === "accounts.google.com" || claims.iss === "https://accounts.google.com";
  if (
    !email ||
    !emailVerified ||
    !issuerOk ||
    claims.aud !== env.GOOGLE_CLIENT_ID ||
    Number(claims.exp) <= Math.floor(Date.now() / 1000)
  ) {
    return fail();
  }

  // Bootstrap: el email inicial entra siempre como superadmin.
  const initialAdmin = normalizeEmail(env.INITIAL_ADMIN_EMAIL);
  if (initialAdmin && email === initialAdmin && env.DB) {
    await env.DB.prepare(
      "INSERT INTO admins (email, role, created_at) VALUES (?, 'superadmin', ?) " +
        "ON CONFLICT(email) DO UPDATE SET role = 'superadmin'",
    )
      .bind(email, new Date().toISOString())
      .run();
  }

  // La sesión lleva la versión actual del admin (0 si aún no está en la
  // tabla: verá el aviso de sin acceso y un superadmin podrá darlo de alta).
  let sessionVersion = 0;
  if (env.DB) {
    const row = await env.DB.prepare(
      "SELECT session_version FROM admins WHERE email = ?",
    )
      .bind(email)
      .first();
    if (row) sessionVersion = Number(row.session_version) || 0;
  }
  const headers = new Headers({
    Location: new URL("/admin", request.url).toString(),
  });
  headers.append("Set-Cookie", await sessionCookieHeader(email, env, sessionVersion));
  headers.append("Set-Cookie", cookieHeader(STATE_COOKIE, "", 0, "/auth"));
  return new Response(null, { status: 302, headers });
}

/** POST /auth/logout — borra la cookie de sesión. */
export function handleLogout() {
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Set-Cookie": cookieHeader(SESSION_COOKIE, "", 0),
    },
  });
}
