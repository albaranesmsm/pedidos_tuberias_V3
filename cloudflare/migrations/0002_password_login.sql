-- Login de administradores con correo y contraseña (sin depender de Google).
--
-- password_hash:    hash PBKDF2 de la contraseña (NULL hasta activarla).
-- setup_token_hash: SHA-256 hex del token de activación/restablecimiento;
--                   el token en claro solo va en el enlace de invitación.
-- setup_expires:    caducidad del enlace (ISO 8601 UTC).
-- failed_attempts / locked_until: bloqueo temporal tras intentos fallidos.
-- session_version:  se incrementa al restablecer la contraseña para
--                   invalidar al instante las sesiones ya abiertas.

ALTER TABLE admins ADD COLUMN password_hash TEXT;
ALTER TABLE admins ADD COLUMN setup_token_hash TEXT;
ALTER TABLE admins ADD COLUMN setup_expires TEXT;
ALTER TABLE admins ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE admins ADD COLUMN locked_until TEXT;
ALTER TABLE admins ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0;
