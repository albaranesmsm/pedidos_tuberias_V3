// Generador XLSX mínimo sin dependencias, con el formato del Excel que
// generaba el antiguo app.py de pedidos-materiales.v2 (hoja «Pedido»,
// protegida con contraseña).
//
// Un .xlsx es un ZIP con XML dentro. Aquí el ZIP va sin compresión
// (método "stored", con su CRC32) y las celdas de texto como
// inlineStr, así no hace falta ninguna librería ni en el Worker ni en
// los tests. El resultado se abre en Excel, LibreOffice y openpyxl.
//
// Tipos de celda, como los que producía pandas en el app.py:
//   - Fecha solicitud: fecha Excel (número de serie) con formato
//     yyyy-mm-dd, porque en el antiguo era un datetime.date.
//   - Comprador y Suc/planta: números.
//   - LM aux, Cód Prov, Dir entr, Nº artículo y OB: texto (así el
//     00004014 y los artículos que empiezan por 0 conservan sus ceros).
//   - Proveedor: vacío. Autorizar cant: número.
//
// Solo las 11 columnas originales A-K, intactas y en el mismo
// orden: el código de pedido (MSM-AAAAMMDD-AAAA-NNNN) NO va en el
// Excel en ninguna columna (decisión de David); la trazabilidad va
// en el asunto y el cuerpo del correo y en el nombre del archivo.
// En el Excel de respuesta el RPA P174 escribe en la L «OA» (el
// número de OA generado por línea, p. ej. 14131995; puede repetirse
// o cambiar según proveedor/OB) y en la M «Resultado» («OK» o el
// error de que no se ha creado): por eso no se añade ninguna
// columna extra que pueda chocar con las suyas.

export const COLUMNAS_EXCEL = [
  "Fecha solicitud",
  "OB",
  "Comprador",
  "LM aux",
  "Cód Prov",
  "Proveedor",
  "Suc/planta",
  "Dir entr",
  "Nº artículo",
  "Descripción",
  "Autorizar cant",
];

// Valores fijos del antiguo app.py.
export const COMPRADOR = 2668838;
export const LM_AUX = "00004014";
export const SUC_PLANTA = 8040;

// Contraseña de protección de la hoja en el antiguo app.py. Se puede
// cambiar con la variable EXCEL_PASSWORD del Worker; si se pone vacía,
// la hoja se genera sin protección.
const EXCEL_PASSWORD_POR_DEFECTO = "NESTARES_24";

/** Fecha (Date, ISO o yyyy-mm-dd) -> "yyyy-mm-dd" en UTC. */
export function fechaIso(fecha) {
  if (fecha instanceof Date) return fecha.toISOString().slice(0, 10);
  const texto = String(fecha ?? "");
  const coincidencia = texto.match(/^\d{4}-\d{2}-\d{2}/);
  if (coincidencia) return coincidencia[0];
  return new Date().toISOString().slice(0, 10);
}

/**
 * Nombre de archivo: TubQuim_{almacen}_{fecha}_{codigo}.xlsx con el
 * código de pedido para trazabilidad; sin código (pedidos antiguos)
 * queda el nombre del antiguo app.py, TubQuim_{almacen}_{fecha}.xlsx.
 */
export function nombreArchivoExcel(almacen, fecha, codigoPedido) {
  const base = `TubQuim_${almacen}_${fechaIso(fecha)}`;
  return codigoPedido ? `${base}_${codigoPedido}.xlsx` : `${base}.xlsx`;
}

/** "yyyy-mm-dd" -> número de serie de fecha de Excel (base 1899-12-30). */
function serieFechaExcel(iso) {
  const [ano, mes, dia] = iso.split("-").map(Number);
  const ms = Date.UTC(ano, mes - 1, dia) - Date.UTC(1899, 11, 30);
  return Math.round(ms / 86400000);
}

function escaparXml(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Hash legacy de contraseña de hoja de Excel (el que guardaba openpyxl
 * en el antiguo app.py con ws.protection.set_password). No es seguridad
 * de verdad, solo replica la protección contra edición accidental.
 */
export function hashPasswordHoja(password) {
  const texto = String(password).slice(0, 15);
  let hash = 0;
  for (let i = 0; i < texto.length; i++) {
    const valor = texto.charCodeAt(i) << (i + 1);
    const rotados = valor >> 15;
    hash ^= (valor & 0x7fff) | rotados;
  }
  hash ^= texto.length;
  hash ^= 0xce4b;
  return hash.toString(16).toUpperCase();
}

// ---------- ZIP sin compresión ----------

const TABLA_CRC32 = (() => {
  const tabla = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabla[n] = c >>> 0;
  }
  return tabla;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = TABLA_CRC32[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** ZIP "stored" (sin comprimir) a partir de [{ nombre, contenido }]. */
function crearZip(archivos) {
  const codificador = new TextEncoder();
  const partes = [];
  const directorio = [];
  let desplazamiento = 0;
  // Fecha DOS fija (2026-01-01) para que el archivo sea reproducible.
  const horaDos = 0;
  const fechaDos = ((2026 - 1980) << 9) | (1 << 5) | 1;

  for (const { nombre, contenido } of archivos) {
    const nombreBytes = codificador.encode(nombre);
    const datos = codificador.encode(contenido);
    const crc = crc32(datos);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); // firma cabecera local
    local.setUint16(4, 20, true); // versión necesaria
    local.setUint16(6, 0x0800, true); // nombres en UTF-8
    local.setUint16(8, 0, true); // método: stored
    local.setUint16(10, horaDos, true);
    local.setUint16(12, fechaDos, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, datos.length, true); // tamaño comprimido
    local.setUint32(22, datos.length, true); // tamaño original
    local.setUint16(26, nombreBytes.length, true);
    local.setUint16(28, 0, true); // sin campo extra
    partes.push(new Uint8Array(local.buffer), nombreBytes, datos);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true); // firma directorio central
    central.setUint16(4, 20, true); // versión que lo creó
    central.setUint16(6, 20, true); // versión necesaria
    central.setUint16(8, 0x0800, true);
    central.setUint16(10, 0, true);
    central.setUint16(12, horaDos, true);
    central.setUint16(14, fechaDos, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, datos.length, true);
    central.setUint32(24, datos.length, true);
    central.setUint16(28, nombreBytes.length, true);
    // extra, comentario, disco, atributos: a cero
    central.setUint32(42, desplazamiento, true);
    directorio.push(new Uint8Array(central.buffer), nombreBytes);

    desplazamiento += 30 + nombreBytes.length + datos.length;
  }

  const tamanoDirectorio = directorio.reduce((total, p) => total + p.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); // firma fin de directorio
  fin.setUint16(8, archivos.length, true);
  fin.setUint16(10, archivos.length, true);
  fin.setUint32(12, tamanoDirectorio, true);
  fin.setUint32(16, desplazamiento, true);

  const todas = [...partes, ...directorio, new Uint8Array(fin.buffer)];
  const total = todas.reduce((suma, p) => suma + p.length, 0);
  const zip = new Uint8Array(total);
  let posicion = 0;
  for (const parte of todas) {
    zip.set(parte, posicion);
    posicion += parte.length;
  }
  return zip;
}

// ---------- XML del libro ----------

const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

function celdaTexto(ref, valor) {
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escaparXml(valor)}</t></is></c>`;
}

function celdaNumero(ref, valor, estilo) {
  const s = estilo ? ` s="${estilo}"` : "";
  return `<c r="${ref}"${s}><v>${valor}</v></c>`;
}

function referenciaCelda(columna, fila) {
  // Columnas A..K: basta una letra.
  return `${String.fromCharCode(64 + columna)}${fila}`;
}

function xmlHoja(pedido, password) {
  const iso = fechaIso(pedido.fecha);
  const filas = [];

  filas.push(
    `<row r="1">${COLUMNAS_EXCEL.map((titulo, i) =>
      celdaTexto(referenciaCelda(i + 1, 1), titulo),
    ).join("")}</row>`,
  );

  pedido.lineas.forEach((linea, indice) => {
    const fila = indice + 2;
    const celdas = [
      // A: Fecha solicitud (fecha Excel con formato yyyy-mm-dd, estilo 1)
      celdaNumero(referenciaCelda(1, fila), serieFechaExcel(iso), 1),
      // B: OB (texto)
      celdaTexto(referenciaCelda(2, fila), linea.ob ?? linea.ob_value ?? ""),
      // C: Comprador (número)
      celdaNumero(referenciaCelda(3, fila), COMPRADOR),
      // D: LM aux (texto, con sus ceros)
      celdaTexto(referenciaCelda(4, fila), LM_AUX),
      // E: Cód Prov (texto)
      celdaTexto(referenciaCelda(5, fila), linea.proveedor ?? ""),
      // F: Proveedor (vacío en el antiguo; se omite la celda)
      // G: Suc/planta (número)
      celdaNumero(referenciaCelda(7, fila), SUC_PLANTA),
      // H: Dir entr (texto)
      celdaTexto(referenciaCelda(8, fila), pedido.almacen),
      // I: Nº artículo (texto, conserva el 0 inicial)
      celdaTexto(referenciaCelda(9, fila), linea.codigo ?? linea.codigo_material ?? ""),
      // J: Descripción
      celdaTexto(referenciaCelda(10, fila), linea.descripcion ?? ""),
      // K: Autorizar cant (número)
      celdaNumero(referenciaCelda(11, fila), Number(linea.cantidad) || 0),
    ];
    filas.push(`<row r="${fila}">${celdas.join("")}</row>`);
  });

  const proteccion = password
    ? `<sheetProtection sheet="1" password="${hashPasswordHoja(password)}" ` +
      'objects="1" scenarios="1"/>'
    : "";
  const ultimaFila = pedido.lineas.length + 1;

  return (
    XML_DECL +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<dimension ref="A1:K${ultimaFila}"/>` +
    '<sheetViews><sheetView workbookViewId="0"/></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    `<sheetData>${filas.join("")}</sheetData>` +
    proteccion +
    "</worksheet>"
  );
}

const XML_ESTILOS =
  XML_DECL +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts>' +
  '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill>' +
  '<fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border/></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="2">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  "</cellXfs>" +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  "</styleSheet>";

const XML_LIBRO =
  XML_DECL +
  '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
  '<sheets><sheet name="Pedido" sheetId="1" r:id="rId1"/></sheets>' +
  "</workbook>";

const XML_TIPOS =
  XML_DECL +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
  '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
  '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
  "</Types>";

const XML_RELS_RAIZ =
  XML_DECL +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
  "</Relationships>";

const XML_RELS_LIBRO =
  XML_DECL +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
  "</Relationships>";

/**
 * Genera el Excel del pedido como Uint8Array.
 * pedido: { almacen, fecha, lineas: [{ codigo,
 * descripcion, proveedor, ob, cantidad }] } con proveedor/OB ya
 * finales (reglas aplicadas).
 * opciones.password: contraseña de protección de la hoja; si es
 * undefined se usa la del antiguo app.py, y si es "" o null la hoja va
 * sin proteger.
 */
export function generarExcelPedido(pedido, { password } = {}) {
  const clave = password === undefined ? EXCEL_PASSWORD_POR_DEFECTO : password;
  return crearZip([
    { nombre: "[Content_Types].xml", contenido: XML_TIPOS },
    { nombre: "_rels/.rels", contenido: XML_RELS_RAIZ },
    { nombre: "xl/workbook.xml", contenido: XML_LIBRO },
    { nombre: "xl/_rels/workbook.xml.rels", contenido: XML_RELS_LIBRO },
    { nombre: "xl/worksheets/sheet1.xml", contenido: xmlHoja(pedido, clave) },
    { nombre: "xl/styles.xml", contenido: XML_ESTILOS },
  ]);
}
