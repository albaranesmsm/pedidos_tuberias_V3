// Excel del pedido con el formato del antiguo app.py: se genera un
// ejemplo en /tmp y se verifica con python3 + openpyxl si está
// disponible; si no, se valida el ZIP/XML en el propio test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

import {
  generarExcelPedido,
  nombreArchivoExcel,
  hashPasswordHoja,
  COLUMNAS_EXCEL,
} from "../src/excel.js";

const PEDIDO = {
  almacen: "8005",
  codigo_pedido: "MSM-20261211-8005-0001",
  fecha: "2026-12-11T10:30:00+00:00",
  lineas: [
    {
      codigo: "0400153", descripcion: "DINFEX Antialgas",
      proveedor: "10381", ob: "31005896", cantidad: 20,
    },
    {
      codigo: "1600051", descripcion: "PYTHON A2 Inund 2 P",
      proveedor: "564689", ob: "14002291", cantidad: 25,
    },
  ],
};

test("nombre de archivo como el del antiguo app.py", () => {
  assert.equal(
    nombreArchivoExcel("8005", "2026-12-11T10:30:00+00:00"),
    "TubQuim_8005_2026-12-11.xlsx",
  );
  assert.equal(
    nombreArchivoExcel("8040", new Date(Date.UTC(2026, 0, 5))),
    "TubQuim_8040_2026-01-05.xlsx",
  );
  // Con código de pedido, el nombre lo lleva para trazabilidad.
  assert.equal(
    nombreArchivoExcel("8005", "2026-12-11", "MSM-20261211-8005-0001"),
    "TubQuim_8005_2026-12-11_MSM-20261211-8005-0001.xlsx",
  );
});

test("hash legacy de la contraseña de hoja", () => {
  // El mismo valor que produce openpyxl para la contraseña del antiguo.
  assert.equal(hashPasswordHoja("NESTARES_24"), "F333");
});

test("el Excel generado se abre con openpyxl con valores y tipos correctos", (t) => {
  const bytes = generarExcelPedido(PEDIDO);
  const ruta = "/tmp/pedido_ejemplo.xlsx";
  writeFileSync(ruta, bytes);

  // Validación básica del ZIP en JS: firmas y hoja «Pedido» protegida.
  assert.deepEqual([...bytes.slice(0, 2)], [0x50, 0x4b]); // "PK"
  const texto = new TextDecoder().decode(bytes);
  assert.match(texto, /<sheet name="Pedido"/);
  assert.match(texto, /<sheetProtection sheet="1" password="F333"/);
  for (const columna of COLUMNAS_EXCEL) assert.ok(texto.includes(columna), columna);
  // Solo las 11 columnas originales: el código de pedido NO va en el
  // Excel en ninguna columna (va en asunto, cuerpo y nombre de archivo).
  assert.equal(COLUMNAS_EXCEL.length, 11);
  assert.ok(!texto.includes("MSM-20261211-8005-0001"));
  assert.ok(!texto.includes("Código pedido"));

  let salida;
  try {
    salida = execFileSync(
      "python3",
      [
        "-c",
        `
import datetime, openpyxl, sys
wb = openpyxl.load_workbook(sys.argv[1])
assert wb.sheetnames == ["Pedido"], wb.sheetnames
ws = wb["Pedido"]
filas = list(ws.iter_rows(values_only=True))
assert filas[0] == ("Fecha solicitud", "OB", "Comprador", "LM aux", "Cód Prov", "Proveedor", "Suc/planta", "Dir entr", "Nº artículo", "Descripción", "Autorizar cant"), filas[0]
assert filas[1] == (datetime.datetime(2026, 12, 11), "31005896", 2668838, "00004014", "10381", None, 8040, "8005", "0400153", "DINFEX Antialgas", 20), filas[1]
assert filas[2] == (datetime.datetime(2026, 12, 11), "14002291", 2668838, "00004014", "564689", None, 8040, "8005", "1600051", "PYTHON A2 Inund 2 P", 25), filas[2]
# Tipos: fecha de verdad, LM aux y artículo como texto con sus ceros.
assert ws["A2"].number_format == "yyyy-mm-dd", ws["A2"].number_format
assert isinstance(ws["D2"].value, str) and ws["D2"].value == "00004014"
assert isinstance(ws["I2"].value, str) and ws["I2"].value == "0400153"
# Sin columnas extra: L/M/N vacías (L y M las rellena el RPA con
# OA/Resultado) y el código de pedido no aparece en ninguna celda.
assert ws.max_column == 11, ws.max_column
assert ws["L1"].value is None and ws["M1"].value is None and ws["N1"].value is None
assert ws["L2"].value is None and ws["M2"].value is None and ws["N2"].value is None
assert all("MSM-" not in str(c.value or "") for fila in ws.iter_rows() for c in fila)
assert ws.protection.sheet is True
assert ws.protection.password == "F333", ws.protection.password
print("openpyxl OK")
`,
        ruta,
      ],
      { encoding: "utf8" },
    );
  } catch (err) {
    if (String(err.stderr || err.message).includes("No module named 'openpyxl'")) {
      t.skip("openpyxl no está disponible; validado solo el ZIP/XML");
      return;
    }
    throw err;
  }
  assert.match(salida, /openpyxl OK/);
});

test("con EXCEL_PASSWORD vacía la hoja va sin proteger y con otra cambia el hash", () => {
  const sinProteger = new TextDecoder().decode(
    generarExcelPedido(PEDIDO, { password: "" }),
  );
  assert.doesNotMatch(sinProteger, /sheetProtection/);

  const otra = new TextDecoder().decode(
    generarExcelPedido(PEDIDO, { password: "otra-clave" }),
  );
  assert.match(
    otra,
    new RegExp(`<sheetProtection sheet="1" password="${hashPasswordHoja("otra-clave")}"`),
  );
});

test("escapa el XML de las descripciones", () => {
  const bytes = generarExcelPedido({
    almacen: "8040",
    fecha: "2026-12-11",
    lineas: [
      {
        codigo: "1600051", descripcion: 'Tubo & <especial> "x"',
        proveedor: "13161", ob: "14001931", cantidad: 25,
      },
    ],
  });
  const texto = new TextDecoder().decode(bytes);
  assert.match(texto, /Tubo &amp; &lt;especial&gt; &quot;x&quot;/);
});
