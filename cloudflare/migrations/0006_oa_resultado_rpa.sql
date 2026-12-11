-- OA y resultado del RPA P174, por línea de pedido.
--
-- En el Excel de respuesta el RPA escribe en la columna L «OA» el
-- número de OA generado para cada línea (p. ej. 14131995; puede
-- repetirse en varias líneas y cambiar según proveedor/OB) y en la
-- M «Resultado» si se creó («OK») o el error de que no se ha creado.
-- La OA es el dato que realmente interesa al usuario, así que se
-- guarda por línea y se muestra en «Mis pedidos» y en el panel.
-- Por eso el Excel saliente deja L y M vacías y lleva el código de
-- pedido en la columna N.
--
-- - oa: número de OA generado por el RPA para esa línea (texto, tal
--   cual lo devuelve; NULL hasta que el RPA responde).
-- - resultado_rpa: «OK» o el texto de error de esa línea (NULL hasta
--   que el RPA responde).
--
-- OJO: aplicar UNA SOLA VEZ. Los ALTER TABLE fallarían si se repiten
-- porque las columnas ya existirían (SQLite no admite ADD COLUMN
-- IF NOT EXISTS). Con `wrangler d1 migrations apply` no hay problema:
-- wrangler recuerda qué migraciones ya aplicó y no las repite.

ALTER TABLE pedidos ADD COLUMN oa TEXT;
ALTER TABLE pedidos ADD COLUMN resultado_rpa TEXT;
