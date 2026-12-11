// Equivalentes a los tests de Python (tests/test_core.py) para logic.js.
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  normalizeCode,
  validateDireccion,
  validateMaterial,
  validateCantidad,
} from "../src/logic.js";

test("normalizeCode quita espacios y pasa a mayúsculas", () => {
  assert.equal(normalizeCode(" abc123 "), "ABC123");
  assert.equal(normalizeCode(null), "");
  assert.equal(normalizeCode(undefined), "");
});

test("el código de almacén debe tener exactamente 4 dígitos", () => {
  assert.deepEqual(validateDireccion("ABCD", "Almacén"), [
    "El código de almacén debe tener exactamente 4 dígitos.",
  ]);
  assert.deepEqual(validateDireccion("123", "Almacén"), [
    "El código de almacén debe tener exactamente 4 dígitos.",
  ]);
  assert.deepEqual(validateDireccion("12345", "Almacén"), [
    "El código de almacén debe tener exactamente 4 dígitos.",
  ]);
  assert.deepEqual(validateDireccion("1234", "Almacén central"), []);
  assert.deepEqual(validateDireccion("1234", "  "), [
    "La descripción del almacén es obligatoria.",
  ]);
});

const materialValido = {
  codigo: "ABC123",
  descripcion: "Tubo de ejemplo",
  proveedor: "Proveedor SA",
  multiplo: 5,
  maximo: 50,
  almacenes: ["1234"],
};

test("material válido no da errores", () => {
  assert.deepEqual(validateMaterial(materialValido), []);
});

test("material sin almacenes es rechazado", () => {
  assert.deepEqual(validateMaterial({ ...materialValido, almacenes: [] }), [
    "Selecciona al menos un almacén permitido.",
  ]);
});

test("material con máximo menor que el múltiplo es rechazado", () => {
  assert.deepEqual(validateMaterial({ ...materialValido, multiplo: 10, maximo: 5 }), [
    "El máximo no puede ser menor que el múltiplo.",
  ]);
});

test("material exige código, descripción, proveedor, múltiplo y máximo", () => {
  const errores = validateMaterial({
    codigo: "",
    descripcion: " ",
    proveedor: "",
    multiplo: 0,
    maximo: 0,
    almacenes: ["1234"],
  });
  assert.deepEqual(errores, [
    "El código de material es obligatorio.",
    "La descripción del material es obligatoria.",
    "El proveedor es obligatorio.",
    "El múltiplo debe ser al menos 1.",
    "El máximo debe ser al menos 1.",
  ]);
});

test("cantidad válida en múltiplos", () => {
  assert.deepEqual(validateCantidad(15, 5, 50), []);
  assert.deepEqual(validateCantidad(50, 5, 50), []);
});

test("cantidad no múltiplo, menor que el mínimo y mayor que el máximo", () => {
  assert.deepEqual(validateCantidad(12, 5, 50), ["La cantidad debe ser múltiplo de 5."]);
  assert.deepEqual(validateCantidad(3, 5, 50), [
    "La cantidad mínima es 5.",
    "La cantidad debe ser múltiplo de 5.",
  ]);
  assert.deepEqual(validateCantidad(55, 5, 50), ["La cantidad máxima permitida es 50."]);
});

test("material mal configurado da el aviso de core.py", () => {
  assert.deepEqual(validateCantidad(10, 0, 50), [
    "El material está mal configurado: revisa múltiplo y máximo en el panel de administración.",
  ]);
  assert.deepEqual(validateCantidad(10, 10, 5), [
    "El material está mal configurado: revisa múltiplo y máximo en el panel de administración.",
  ]);
});
