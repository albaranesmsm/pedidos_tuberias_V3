-- Esquema inicial para Cloudflare D1.
-- Mismo esquema que core.py (versión Streamlit) más la tabla de administradores.

CREATE TABLE IF NOT EXISTS materiales (
    codigo TEXT PRIMARY KEY,
    descripcion TEXT NOT NULL,
    proveedor TEXT NOT NULL,
    ob_value TEXT NOT NULL DEFAULT '',
    multiplo INTEGER NOT NULL CHECK (multiplo >= 1),
    maximo INTEGER NOT NULL CHECK (maximo >= multiplo),
    bloqueado INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS direcciones (
    codigo TEXT PRIMARY KEY,
    descripcion TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS materiales_almacenes (
    codigo_material TEXT NOT NULL
        REFERENCES materiales(codigo) ON DELETE CASCADE,
    almacen TEXT NOT NULL
        REFERENCES direcciones(codigo) ON DELETE CASCADE,
    PRIMARY KEY (codigo_material, almacen)
);

CREATE TABLE IF NOT EXISTS disclaimers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    texto TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pedidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha TEXT NOT NULL,
    almacen TEXT NOT NULL,
    codigo_material TEXT NOT NULL,
    descripcion TEXT NOT NULL,
    proveedor TEXT NOT NULL,
    ob_value TEXT NOT NULL DEFAULT '',
    cantidad INTEGER NOT NULL CHECK (cantidad >= 1),
    estado TEXT NOT NULL DEFAULT 'pendiente'
);

CREATE INDEX IF NOT EXISTS idx_pedidos_fecha ON pedidos(fecha);

-- Administradores con acceso al panel. El correo es el de su cuenta de Google.
-- role: 'superadmin' puede además gestionar esta lista; 'admin' gestiona
-- materiales, almacenes, disclaimer y pedidos.
CREATE TABLE IF NOT EXISTS admins (
    email TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK (role IN ('superadmin', 'admin')),
    created_at TEXT NOT NULL
);
