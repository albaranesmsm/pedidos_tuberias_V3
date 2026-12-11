-- Login de almacén en la página pública y pedidos de varias líneas.
--
-- configuracion:    ajustes clave/valor. De momento guarda el hash PBKDF2
--                   de la contraseña común de almacenes (clave
--                   'almacen_password_hash') cuando un administrador la
--                   cambia desde el panel; si no existe esa fila, se usa
--                   el secret WAREHOUSE_PASSWORD del Worker.
-- intentos_almacen: contador anti-fuerza-bruta por almacén (5 fallos =>
--                   bloqueo de 15 minutos, igual que los administradores).
-- pedidos.grupo:    identificador común de las líneas de un mismo pedido
--                   (un pedido puede llevar varios artículos). Los pedidos
--                   antiguos quedan con grupo NULL.
--
-- OJO: aplicar UNA SOLA VEZ. Las tablas usan IF NOT EXISTS, pero el
-- ALTER TABLE de pedidos fallaría si se repite porque la columna grupo
-- ya existiría (SQLite no admite ADD COLUMN IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS configuracion (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL,
    updated_at TEXT
);

CREATE TABLE IF NOT EXISTS intentos_almacen (
    almacen TEXT PRIMARY KEY,
    fallos INTEGER NOT NULL DEFAULT 0,
    bloqueado_hasta TEXT
);

ALTER TABLE pedidos ADD COLUMN grupo TEXT;

CREATE INDEX IF NOT EXISTS idx_pedidos_grupo ON pedidos(grupo);
