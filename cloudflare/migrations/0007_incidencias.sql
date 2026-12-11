-- Incidencias que el almacén abre sobre un pedido desde «Mis pedidos»
-- (retraso, incidencia con el sistema, cancelar pedido u otras
-- consultas con texto de hasta 50 caracteres).
--
-- - tipo: clave cerrada ('retraso', 'sistema', 'cancelar', 'otras');
--   la etiqueta legible vive en src/incidencias.js.
-- - texto: solo para 'otras' (obligatorio, máximo 50 caracteres,
--   validado en el Worker); NULL en el resto de tipos.
-- - contacto_email / contacto_telefono: correo y teléfono de quien
--   abre la incidencia (obligatorios y validados en el Worker; el
--   correo va como replyTo del aviso).
-- - estado: 'abierta' al crearla; un administrador la pasa a
--   'resuelta' desde el panel (resuelta_at guarda cuándo).
-- - email_enviado_at / email_error: resultado del aviso por correo
--   (Brevo) al destinatario de incidencias; si el correo falla, la
--   incidencia queda guardada igualmente y se ve en el panel.
-- Cada incidencia también deja un evento 'incidencia_usuario' en
-- pedido_eventos.
--
-- Aplicar UNA SOLA VEZ, antes de desplegar el Worker que la usa.
-- Con `wrangler d1 migrations apply` no hay problema: wrangler
-- recuerda qué migraciones ya aplicó y no las repite.

CREATE TABLE IF NOT EXISTS incidencias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo_pedido TEXT NOT NULL,
    grupo TEXT,
    almacen TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('retraso', 'sistema', 'cancelar', 'otras')),
    texto TEXT,
    contacto_email TEXT NOT NULL,
    contacto_telefono TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'resuelta')),
    created_at TEXT NOT NULL,
    resuelta_at TEXT,
    email_enviado_at TEXT,
    email_error TEXT
);

CREATE INDEX IF NOT EXISTS idx_incidencias_codigo_pedido
    ON incidencias(codigo_pedido, id);
CREATE INDEX IF NOT EXISTS idx_incidencias_almacen_estado
    ON incidencias(almacen, estado, id);
CREATE INDEX IF NOT EXISTS idx_incidencias_estado
    ON incidencias(estado, id);
