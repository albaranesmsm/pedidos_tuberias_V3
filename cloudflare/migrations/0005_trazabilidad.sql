-- Trazabilidad completa del pedido: código legible único, seguimiento
-- del correo (Brevo) y confirmación del RPA.
--
-- - codigo_pedido: código único por pedido (grupo de líneas) con
--   formato MSM-AAAAMMDD-AAAA-NNNN, visible en la web, en el asunto y
--   el cuerpo del correo y en el Excel. Los pedidos anteriores a esta
--   migración quedan con NULL y la web muestra su grupo corto.
-- - email_message_id: identificador que devuelve Brevo al aceptar el
--   correo; el webhook de Brevo lo usa para localizar el pedido cuando
--   llega el evento de entrega o de rebote.
-- - email_entregado_at: cuándo Brevo confirmó la entrega.
-- - rpa_estado / rpa_detalle / rpa_at: respuesta del RPA de la
--   compañía ('confirmado' o 'incidencia'), registrada por webhook,
--   a mano desde el panel o, en el futuro, revisando la bandeja de
--   confirmaciones.
-- - pedido_codigos: registro de códigos ya usados, con clave primaria
--   en el código, para garantizar que no se repiten aunque dos
--   pedidos del mismo almacén entren a la vez (si colisiona, el
--   Worker reintenta con el siguiente número de secuencia).
-- - pedido_eventos: auditoría de todo lo que le pasa a un pedido
--   (creado, correo enviado/error/entregado/rebotado, respuesta RPA,
--   reenvíos), incluidos eventos huérfanos del webhook que no se
--   pudieron asociar a ningún pedido (codigo_pedido y grupo NULL).
--
-- OJO: aplicar UNA SOLA VEZ. Los ALTER TABLE fallarían si se repiten
-- porque las columnas ya existirían (SQLite no admite ADD COLUMN
-- IF NOT EXISTS). Con `wrangler d1 migrations apply` no hay problema:
-- wrangler recuerda qué migraciones ya aplicó y no las repite.

ALTER TABLE pedidos ADD COLUMN codigo_pedido TEXT;
ALTER TABLE pedidos ADD COLUMN email_message_id TEXT;
ALTER TABLE pedidos ADD COLUMN email_entregado_at TEXT;
ALTER TABLE pedidos ADD COLUMN rpa_estado TEXT;
ALTER TABLE pedidos ADD COLUMN rpa_detalle TEXT;
ALTER TABLE pedidos ADD COLUMN rpa_at TEXT;

-- El código se repite en cada línea del pedido, así que el índice no
-- es único; la unicidad la garantiza pedido_codigos.
CREATE INDEX IF NOT EXISTS idx_pedidos_codigo_pedido
    ON pedidos(codigo_pedido);
CREATE INDEX IF NOT EXISTS idx_pedidos_email_message_id
    ON pedidos(email_message_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_almacen_fecha
    ON pedidos(almacen, fecha);

CREATE TABLE IF NOT EXISTS pedido_codigos (
    codigo_pedido TEXT PRIMARY KEY,
    grupo TEXT NOT NULL UNIQUE,
    almacen TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pedido_eventos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo_pedido TEXT,
    grupo TEXT,
    tipo TEXT NOT NULL,
    detalle TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pedido_eventos_codigo
    ON pedido_eventos(codigo_pedido, id);
CREATE INDEX IF NOT EXISTS idx_pedido_eventos_grupo
    ON pedido_eventos(grupo, id);
