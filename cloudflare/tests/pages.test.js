import { test } from "node:test";
import assert from "node:assert/strict";
import { adminPage } from "../src/pages.js";

test("el selector de almacenes tiene buscador, botones masivos y contador", () => {
  const html = adminPage("PETICIÓN DE MATERIALES");
  assert.match(html, /id="m-almacen-buscar" type="search"/);
  assert.match(html, /id="m-marcar-todos"[^>]*>Marcar todos</);
  assert.match(html, /id="m-desmarcar-todos"[^>]*>Desmarcar todos</);
  assert.match(html, /id="m-invertir"[^>]*>Invertir</);
  assert.match(html, /id="m-almacenes-contador"/);
  assert.match(html, /actúan solo sobre los almacenes/);
  assert.match(html, /almacenes permitidos/);
  // Lista con scroll propio y rejilla.
  assert.match(html, /\.almacenes-lista \{[^}]*max-height: 260px; overflow-y: auto;/s);
  assert.match(html, /grid-template-columns: repeat\(auto-fill, minmax\(240px, 1fr\)\)/);
});

test("la tabla de materiales resume los almacenes permitidos", () => {
  const html = adminPage("PETICIÓN DE MATERIALES");
  assert.match(html, /"Todos \(" \+ almacenes\.length \+ "\)"/);
  assert.match(html, /etiqueta-restringido/);
  assert.match(html, /Restringido · /);
  assert.match(html, /title="' \+\s*esc\(m\.almacenes\.join\(", "\)\)/);
});

test("el guardado de material sigue enviando los almacenes marcados", () => {
  const html = adminPage("PETICIÓN DE MATERIALES");
  assert.match(html, /#m-almacenes input:checked/);
  assert.match(html, /almacenes: seleccionados/);
});
