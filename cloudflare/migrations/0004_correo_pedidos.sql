-- Envío del pedido por correo con el Excel adjunto.
--
-- Al confirmarse un pedido se intenta enviar el correo: si Brevo lo
-- acepta, las líneas del grupo pasan a estado 'enviado' y se guarda
-- email_enviado_at; si el correo no está configurado o el envío
-- falla, quedan en estado 'pendiente' y email_error guarda el motivo
-- (por ejemplo 'sin_configurar') para que un administrador lo vea en
-- el panel y pueda reenviarlo.
--
-- OJO: aplicar UNA SOLA VEZ. Los ALTER TABLE fallarían si se repiten
-- porque las columnas ya existirían (SQLite no admite ADD COLUMN
-- IF NOT EXISTS). Con `wrangler d1 migrations apply` no hay problema:
-- wrangler recuerda qué migraciones ya aplicó y no las repite.

ALTER TABLE pedidos ADD COLUMN email_enviado_at TEXT;
ALTER TABLE pedidos ADD COLUMN email_error TEXT;
