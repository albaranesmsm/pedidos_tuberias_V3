// Reglas de proveedor/OB del antiguo app.py de pedidos-materiales.v2.
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  proveedorObFinales,
  ARTICULOS_SIN_CAMBIO,
  ALMACENES_ESPECIALES,
} from "../src/reglas.js";

test("las listas son las del antiguo app.py", () => {
  assert.deepEqual(
    [...ARTICULOS_SIN_CAMBIO].sort(),
    ["1600043", "1600050", "1600053", "1600055", "1600911", "1602086", "1602852"],
  );
  assert.deepEqual(
    [...ALMACENES_ESPECIALES].sort(),
    ["8005", "8021", "8720", "8722", "8753", "8793", "8795", "8796", "8798", "8801"],
  );
});

test("almacén especial + artículo con cambio + proveedor 13161: cambia proveedor y OB", () => {
  for (const almacen of ALMACENES_ESPECIALES) {
    assert.deepEqual(
      proveedorObFinales(
        { codigo: "1600051", proveedor: "13161", ob: "14001931" },
        almacen,
      ),
      { proveedor: "564689", ob: "14002291" },
      almacen,
    );
  }
});

test("almacén normal: no cambia nada aunque el artículo tenga cambio", () => {
  for (const almacen of ["8004", "8040", "1234", ""]) {
    assert.deepEqual(
      proveedorObFinales(
        { codigo: "1600051", proveedor: "13161", ob: "14001931" },
        almacen,
      ),
      { proveedor: "13161", ob: "14001931" },
      almacen,
    );
  }
});

test("artículo sin cambio: no cambia ni en almacén especial", () => {
  for (const codigo of ARTICULOS_SIN_CAMBIO) {
    assert.deepEqual(
      proveedorObFinales({ codigo, proveedor: "13161", ob: "14001931" }, "8005"),
      { proveedor: "13161", ob: "14001931" },
      codigo,
    );
  }
});

test("proveedor 10381 (químicos): no cambia en ningún almacén", () => {
  for (const almacen of ["8005", "8040"]) {
    assert.deepEqual(
      proveedorObFinales(
        { codigo: "0400153", proveedor: "10381", ob: "31005896" },
        almacen,
      ),
      { proveedor: "10381", ob: "31005896" },
      almacen,
    );
  }
});

test("si el proveedor final es 564689 y el OB es 14001931, el OB cambia", () => {
  // También cuando el proveedor ya era 564689 por defecto, como en el
  // app.py, donde la regla del OB era independiente de la del proveedor.
  assert.deepEqual(
    proveedorObFinales(
      { codigo: "1600051", proveedor: "564689", ob: "14001931" },
      "8040",
    ),
    { proveedor: "564689", ob: "14002291" },
  );
  // Pero con otro OB no se toca.
  assert.deepEqual(
    proveedorObFinales(
      { codigo: "1600051", proveedor: "564689", ob: "31005896" },
      "8005",
    ),
    { proveedor: "564689", ob: "31005896" },
  );
});

test("acepta ob_value (columna de la BD) y limpia espacios", () => {
  assert.deepEqual(
    proveedorObFinales(
      { codigo: " 1600051 ", proveedor: " 13161 ", ob_value: "14001931" },
      " 8005 ",
    ),
    { proveedor: "564689", ob: "14002291" },
  );
  assert.deepEqual(proveedorObFinales({}, "8005"), { proveedor: "", ob: "" });
});
