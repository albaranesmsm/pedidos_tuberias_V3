// Reglas de proveedor y OB por almacén, recuperadas del antiguo app.py
// de pedidos-materiales.v2.
//
// Cada artículo guarda en la tabla materiales su proveedor y su OB por
// defecto. Al pedir desde ciertos almacenes, algunos artículos cambian
// de proveedor (y, en consecuencia, de OB):
//
//   - Si el proveedor por defecto es 13161, el artículo NO está en la
//     lista de artículos sin cambio y el almacén es uno de los
//     especiales, el proveedor pasa a ser 564689.
//   - Si el proveedor final es 564689 y el OB es 14001931, el OB pasa
//     a ser 14002291 (esta segunda regla se aplica también si el
//     proveedor ya era 564689 por defecto, igual que en el app.py).

/** Artículos que nunca cambian de proveedor ni de OB. */
export const ARTICULOS_SIN_CAMBIO = new Set([
  "1600911",
  "1602852",
  "1600043",
  "1600055",
  "1600053",
  "1602086",
  "1600050",
]);

/** Almacenes que fuerzan el proveedor especial en artículos con cambio. */
export const ALMACENES_ESPECIALES = new Set([
  "8005",
  "8021",
  "8720",
  "8722",
  "8753",
  "8793",
  "8795",
  "8796",
  "8798",
  "8801",
]);

export const PROVEEDOR_POR_DEFECTO_CON_CAMBIO = "13161";
export const PROVEEDOR_ESPECIAL = "564689";
export const OB_POR_DEFECTO_CON_CAMBIO = "14001931";
export const OB_ESPECIAL = "14002291";

function texto(valor) {
  return String(valor ?? "").trim();
}

/**
 * Proveedor y OB efectivos de un artículo para un almacén concreto.
 * Recibe { codigo, proveedor, ob } (se acepta también ob_value, como se
 * llama la columna en la base de datos) y el código de almacén.
 * Devuelve { proveedor, ob } con las reglas del antiguo app.py aplicadas.
 */
export function proveedorObFinales(material, almacen) {
  const codigo = texto(material?.codigo);
  let proveedor = texto(material?.proveedor);
  let ob = texto(material?.ob ?? material?.ob_value);
  const codigoAlmacen = texto(almacen);

  if (
    proveedor === PROVEEDOR_POR_DEFECTO_CON_CAMBIO &&
    !ARTICULOS_SIN_CAMBIO.has(codigo) &&
    ALMACENES_ESPECIALES.has(codigoAlmacen)
  ) {
    proveedor = PROVEEDOR_ESPECIAL;
  }
  if (proveedor === PROVEEDOR_ESPECIAL && ob === OB_POR_DEFECTO_CON_CAMBIO) {
    ob = OB_ESPECIAL;
  }
  return { proveedor, ob };
}
