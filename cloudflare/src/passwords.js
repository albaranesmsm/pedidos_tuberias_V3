// Contraseñas de administradores y tokens de activación.
//
// - Contraseña: PBKDF2-HMAC-SHA256 con WebCrypto, salt aleatorio de
//   16 bytes y 50.000 iteraciones (pensado para el límite de CPU del
//   plan gratuito de Workers). Formato guardado:
//   pbkdf2$<iteraciones>$<salt base64>$<hash base64>
// - Token de activación/restablecimiento: 32 bytes aleatorios en
//   base64url que viajan en el enlace de invitación; en la base de datos
//   solo se guarda su SHA-256 en hexadecimal, así que filtrar la BD no
//   permite usar los enlaces.

export const PBKDF2_ITERATIONS = 50_000;
export const MIN_PASSWORD_LENGTH = 10;
// Contraseña común de almacenes: más corta que la de administrador porque
// la comparte mucha gente y se teclea a menudo; el bloqueo tras 5 fallos
// (intentos_almacen) compensa.
export const MIN_WAREHOUSE_PASSWORD_LENGTH = 6;
export const SETUP_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 días
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutos

function bytesToBase64(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function base64ToBytes(text) {
  const bin = atob(text);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Comparación en tiempo constante de dos arrays de bytes. */
export function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * Comparación en tiempo constante de dos textos: se comparan sus SHA-256,
 * así ni la longitud ni el primer carácter distinto filtran información.
 * Se usa contra el secret WAREHOUSE_PASSWORD mientras el admin no haya
 * guardado un hash en la tabla configuracion.
 */
export async function timingSafeEqualText(a, b) {
  const encoder = new TextEncoder();
  const [da, db] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(String(a ?? ""))),
    crypto.subtle.digest("SHA-256", encoder.encode(String(b ?? ""))),
  ]);
  return timingSafeEqual(new Uint8Array(da), new Uint8Array(db));
}

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

/**
 * Hash de una contraseña para guardar en admins.password_hash.
 * Las opciones existen para los tests; en producción se usan los valores
 * por defecto (salt aleatorio de 16 bytes, 50.000 iteraciones).
 */
export async function hashPassword(password, { iterations = PBKDF2_ITERATIONS, salt } = {}) {
  const saltBytes = salt ?? crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(String(password), saltBytes, iterations);
  return `pbkdf2$${iterations}$${bytesToBase64(saltBytes)}$${bytesToBase64(hash)}`;
}

/** Verifica una contraseña contra el hash guardado, en tiempo constante. */
export async function verifyPassword(password, stored) {
  if (!stored || typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1) return false;
  let salt;
  let expected;
  try {
    salt = base64ToBytes(parts[2]);
    expected = base64ToBytes(parts[3]);
  } catch {
    return false;
  }
  if (!salt.length || !expected.length) return false;
  const actual = await pbkdf2(String(password), salt, iterations);
  return timingSafeEqual(actual, expected);
}

/** SHA-256 en hexadecimal de un texto (para guardar tokens sin el valor). */
export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Genera un token de activación nuevo.
 * Devuelve el token en claro (solo para el enlace), su hash para la BD
 * y la caducidad en ISO 8601 UTC.
 */
export async function generateSetupToken(now = Date.now()) {
  const token = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  return {
    token,
    tokenHash: await sha256Hex(token),
    expires: new Date(now + SETUP_TOKEN_TTL_MS).toISOString(),
  };
}
