// Código de pedido, estado visible y agrupación (src/trazabilidad.js).
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  diaMadrid,
  prefijoCodigoPedido,
  formatearCodigoPedido,
  secuenciaDeCodigo,
  estadoVisible,
  estadoVisibleDetalle,
  agruparPedidos,
} from "../src/trazabilidad.js";

test("el día del código es el de Europe/Madrid, no el UTC", () => {
  // 23:30 UTC del 11 de diciembre ya es 12 de diciembre en Madrid.
  assert.deepEqual(diaMadrid(new Date("2026-12-11T23:30:00Z")), {
    iso: "2026-12-12",
    compacto: "20261212",
  });
  // En verano (CEST, UTC+2) el cambio de día llega antes.
  assert.equal(diaMadrid(new Date("2026-07-01T22:30:00Z")).compacto, "20260702");
  assert.equal(diaMadrid(new Date("2026-07-01T10:00:00Z")).compacto, "20260701");
});

test("formato del código MSM-AAAAMMDD-AAAA-NNNN con relleno a 4", () => {
  const prefijo = prefijoCodigoPedido("8040", new Date("2026-12-11T10:00:00Z"));
  assert.equal(prefijo, "MSM-20261211-8040-");
  assert.equal(formatearCodigoPedido(prefijo, 1), "MSM-20261211-8040-0001");
  assert.equal(formatearCodigoPedido(prefijo, 123), "MSM-20261211-8040-0123");
  assert.equal(secuenciaDeCodigo("MSM-20261211-8040-0123", prefijo), 123);
  assert.equal(secuenciaDeCodigo("MSM-20261211-9999-0123", prefijo), null);
  assert.equal(secuenciaDeCodigo(null, prefijo), null);
});

test("estado visible: prioridad RPA > rebote > entregado > enviado > pendiente", () => {
  assert.equal(estadoVisible({ estado: "pendiente" }), "pendiente");
  assert.equal(estadoVisible({ estado: "enviado" }), "enviado");
  assert.equal(
    estadoVisible({ estado: "enviado", email_entregado_at: "2026-12-11T10:00:00Z" }),
    "entregado",
  );
  assert.equal(estadoVisible({ estado: "entregado" }), "entregado");
  assert.equal(
    estadoVisible({ estado: "incidencia_correo", email_entregado_at: "2026-12-11" }),
    "incidencia_correo",
  );
  assert.equal(
    estadoVisible({ estado: "entregado", rpa_estado: "confirmado" }),
    "confirmado_rpa",
  );
  assert.equal(
    estadoVisible({ estado: "incidencia_correo", rpa_estado: "incidencia" }),
    "incidencia_rpa",
  );
  const detalle = estadoVisibleDetalle({ estado: "enviado" });
  assert.equal(detalle.etiqueta, "Enviado");
  assert.equal(detalle.color, "azul");
  assert.match(detalle.descripcion, /esperando la confirmación/);
});

test("agruparPedidos resume líneas, unidades y referencia", () => {
  const base = {
    almacen: "8040", fecha: "2026-12-11T10:00:00+00:00", estado: "enviado",
    email_enviado_at: "2026-12-11T10:01:00.000Z", email_error: null,
    email_message_id: "<x@brevo>", email_entregado_at: null,
    rpa_estado: null, rpa_detalle: null, rpa_at: null,
  };
  const pedidos = agruparPedidos([
    {
      ...base, id: 1, grupo: "grupo-1", codigo_pedido: "MSM-20261211-8040-0001",
      codigo_material: "1600043", descripcion: "TUB DESAG", proveedor: "13161",
      ob_value: "14001931", cantidad: 50,
    },
    {
      ...base, id: 2, grupo: "grupo-1", codigo_pedido: "MSM-20261211-8040-0001",
      codigo_material: "1600051", descripcion: "PYTHON A2", proveedor: "13161",
      ob_value: "14001931", cantidad: 25,
    },
    // Pedido antiguo sin código: referencia = grupo corto.
    {
      ...base, id: 3, grupo: "abcdef123456", codigo_pedido: null,
      estado: "pendiente", email_enviado_at: null,
      codigo_material: "1600043", descripcion: "TUB DESAG", proveedor: "13161",
      ob_value: "14001931", cantidad: 50,
    },
  ]);
  assert.equal(pedidos.length, 2);
  // Más reciente primero.
  assert.equal(pedidos[0].referencia, "abcdef12");
  assert.equal(pedidos[0].estado_visible, "pendiente");
  assert.equal(pedidos[1].codigo_pedido, "MSM-20261211-8040-0001");
  assert.equal(pedidos[1].total_lineas, 2);
  assert.equal(pedidos[1].total_unidades, 75);
  assert.equal(pedidos[1].estado_visible, "enviado");
  assert.equal(pedidos[1].lineas[0].codigo, "1600043");
});
