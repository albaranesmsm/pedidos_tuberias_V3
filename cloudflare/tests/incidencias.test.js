// Validación de incidencias del almacén: tipo cerrado, texto solo
// en «Otras consultas» (máx. 50) y contacto obligatorio validado.
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  validarIncidencia,
  validarEmailContacto,
  validarTelefonoContacto,
  normalizarTipoIncidencia,
} from "../src/incidencias.js";

test("tipos válidos por clave y por etiqueta", () => {
  assert.equal(normalizarTipoIncidencia("retraso"), "retraso");
  assert.equal(normalizarTipoIncidencia("Retraso en el pedido"), "retraso");
  assert.equal(normalizarTipoIncidencia("INCIDENCIA CON EL SISTEMA"), "sistema");
  assert.equal(normalizarTipoIncidencia("Cancelar pedido"), "cancelar");
  assert.equal(normalizarTipoIncidencia("otras"), "otras");
  assert.equal(normalizarTipoIncidencia("otra cosa"), null);
  assert.equal(normalizarTipoIncidencia(""), null);
});

test("teléfono español: 9 dígitos, prefijo +34/0034 y espacios", () => {
  assert.equal(validarTelefonoContacto("612345678"), "612345678");
  assert.equal(validarTelefonoContacto("612 345 678"), "612345678");
  assert.equal(validarTelefonoContacto("+34 612 345 678"), "+34612345678");
  assert.equal(validarTelefonoContacto("0034 912345678"), "+34912345678");
  assert.equal(validarTelefonoContacto("712-345-678"), "712345678");
  for (const malo of ["", "12345", "512345678", "+33 612345678", "61234567a", "+3461234567"]) {
    assert.equal(validarTelefonoContacto(malo), null, malo);
  }
});

test("correo de contacto: formato y normalización", () => {
  assert.equal(validarEmailContacto(" Persona@Example.COM "), "persona@example.com");
  for (const malo of ["", "sin-arroba", "a@b", "a b@example.com", "@example.com"]) {
    assert.equal(validarEmailContacto(malo), null, malo);
  }
});

test("validarIncidencia completa", () => {
  assert.deepEqual(
    validarIncidencia({
      tipo: "retraso",
      contacto_email: "a@example.com",
      contacto_telefono: "+34 612 345 678",
    }),
    {
      tipo: "retraso",
      texto: null,
      contacto_email: "a@example.com",
      contacto_telefono: "+34612345678",
    },
  );
  assert.equal(
    validarIncidencia({
      tipo: "otras",
      texto: "  ¿Cuándo llega?  ",
      contacto_email: "a@example.com",
      contacto_telefono: "612345678",
    }).texto,
    "¿Cuándo llega?",
  );
  // Sin contacto no vale, sea el tipo que sea.
  assert.ok(validarIncidencia({ tipo: "cancelar" }).errores.length >= 2);
});
