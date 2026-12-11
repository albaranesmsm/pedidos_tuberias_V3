// Lector de los correos de respuesta del RPA P174 de la compañía
// («OAs pedidos materiales operaciones de venta»).
//
// Formatos reales enseñados por David (remitente
// robot1@mahou-sanmiguel.com, «Sistema RPA»):
//
//   Asunto: «P174. OAs pedidos materiales operaciones de venta |
//            Res...» (truncado en la foto; se aceptan variantes con
//            ese prefijo).
//   Éxito:  «El automatismo de P174. OAs pedidos materiales
//            operaciones de venta ha finalizado de forma exitosa.
//            Se adjunta el fichero modificado tras el tratamiento de
//            todas las líneas con el resultado de la ejecución
//            automática.»
//   Incidencias: «El automatismo P174. OAs pedidos materiales
//            operaciones de venta ha finalizado y se han encontrado
//            un total de 6 incidencia/s. Se adjunta el fichero
//            modificado...»
//   Adjunto de respuesta, p. ej.:
//            «22102026_112945_TubQuim_8021_2026-10-22_Respuesta.xlsx»
//            (fecha_hora_TubQuim_almacén_fecha_Respuesta.xlsx). Como
//            nuestro Excel saliente se llama
//            TubQuim_{almacen}_{fecha}_{codigo_pedido}.xlsx, el
//            adjunto de respuesta puede contener también el código
//            MSM-AAAAMMDD-AAAA-NNNN, que es la mejor forma de localizar
//            el pedido; si no va, se usa el almacén del nombre
//            TubQuim_AAAA_ para proponer candidatos.
//
// El adjunto de respuesta trae además, por línea, la columna L
// «OA» (número de OA generado, p. ej. 14131995; puede repetirse o
// cambiar según proveedor/OB) y la M «Resultado» («OK» o el error
// de que no se ha creado). Por eso nuestro Excel saliente deja L y
// M vacías y el código de pedido no va en ninguna columna del
// Excel (solo en asunto, cuerpo y nombre de archivo). Cuando haya
// acceso a la bandeja que recibe las respuestas, el lector
// automático tendrá que abrir el XLSX adjunto y extraer de cada
// fila la columna I («Nº artículo»), la L («OA») y la M
// («Resultado»), y pasarlas como filas_respuesta; de momento
// se aceptan ya extraídas: [{ codigo_articulo, oa, resultado }].
//
// Función pura, sin red ni base de datos: la usa el endpoint
// POST /api/admin/rpa/procesar-correo tanto para un pegado manual
// como para un futuro lector automático de la bandeja.

export const REMITENTE_RPA = "robot1@mahou-sanmiguel.com";

const RE_CODIGO_PEDIDO = /MSM-\d{8}-\d{4}-\d{4}/i;
const RE_ALMACEN_ADJUNTO = /TubQuim_(\d{4})_/i;

/** Minúsculas y sin acentos, para comparar sin sorpresas. */
function normalizar(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Nombre de un adjunto, venga como texto o como objeto. */
function nombreAdjunto(adjunto) {
  if (typeof adjunto === "string") return adjunto;
  if (adjunto && typeof adjunto === "object") {
    return String(
      adjunto.name ?? adjunto.filename ?? adjunto.nombre ?? "",
    );
  }
  return "";
}

/** Correo del remitente, venga «Nombre <correo>» o solo el correo. */
function correoRemitente(from) {
  const coincidencia = String(from ?? "").match(
    /[^\s<>]+@[^\s<>]+\.[^\s<>]+/,
  );
  return coincidencia ? coincidencia[0].toLowerCase() : "";
}

/** OA como texto limpio (el Excel puede traerla como número). */
function normalizarOa(valor) {
  if (valor == null) return null;
  const texto = String(valor).trim();
  if (!texto) return null;
  // 14131995.0 (celda numérica leída como decimal) -> «14131995».
  const decimal = texto.match(/^(\d+)\.0+$/);
  return decimal ? decimal[1] : texto;
}

/**
 * Filas del Excel de respuesta ya extraídas, normalizadas a
 * { codigo_articulo, oa, resultado }. Se aceptan alias de campo
 * (codigo/articulo, OA, resultado_rpa) porque quien extraiga el
 * adjunto puede nombrarlos de varias formas. Las filas sin artículo
 * se descartan.
 */
function normalizarFilasRespuesta(correo) {
  const filas =
    correo.filas_respuesta ?? correo.filas ?? correo.lineas_respuesta ?? [];
  if (!Array.isArray(filas)) return [];
  return filas
    .map((fila) => {
      if (!fila || typeof fila !== "object") return null;
      const codigo = String(
        fila.codigo_articulo ?? fila.codigo ?? fila.articulo ??
          fila.numero_articulo ?? fila["Nº artículo"] ?? "",
      ).trim();
      if (!codigo) return null;
      const resultado = String(
        fila.resultado ?? fila.resultado_rpa ?? fila.Resultado ?? "",
      ).trim();
      return {
        codigo_articulo: codigo,
        oa: normalizarOa(fila.oa ?? fila.OA),
        resultado: resultado || null,
      };
    })
    .filter(Boolean);
}

/** Una fila está bien solo si el RPA puso «OK» y generó OA. */
export function filaRespuestaOk(fila) {
  return normalizar(fila?.resultado) === "ok" && Boolean(fila?.oa);
}

/**
 * Analiza un correo y dice si es la respuesta del RPA P174, con qué
 * resultado y a qué pedido parece referirse.
 *
 * Entrada: { from, subject, body, adjuntos, filas_respuesta? } donde
 * adjuntos es una lista de nombres de archivo (o de objetos con
 * name/filename) y filas_respuesta las filas ya extraídas del Excel
 * de respuesta [{ codigo_articulo, oa, resultado }] (columnas I, L
 * y M del adjunto).
 * Devuelve { es_rpa, resultado, incidencias, codigo_pedido,
 * almacen, filas_respuesta, detalle }:
 *   es_rpa        remitente robot1@mahou-sanmiguel.com o asunto
 *                 P174/OAs pedidos materiales.
 *   resultado     'ok' | 'incidencia' | null (null si no es del RPA
 *                 o no se reconoce el desenlace).
 *   incidencias   nº de incidencias si el cuerpo lo dice, si no null
 *                 (0 en un éxito sin incidencias declaradas).
 *   codigo_pedido MSM-AAAAMMDD-AAAA-NNNN encontrado en asunto,
 *                 cuerpo o nombres de adjunto, o null.
 *   almacen       código de 4 cifras del patrón TubQuim_AAAA_ de un
 *                 adjunto (o el del propio código de pedido), o null.
 *   filas_respuesta filas normalizadas [{ codigo_articulo, oa,
 *                 resultado }]; si vienen, el resultado se decide
 *                 por ellas: confirmado solo si todas están «OK» y
 *                 con OA; incidencia si alguna no está OK o no
 *                 tiene OA (y el nº de incidencias es el de filas
 *                 malas).
 *   detalle       resumen en español listo para guardar/mostrar,
 *                 con las OA generadas si se conocen.
 */
export function analizarCorreoRpa(correo = {}) {
  const from = correo.from ?? correo.remitente ?? "";
  const subject = String(correo.subject ?? correo.asunto ?? "");
  const body = String(correo.body ?? correo.cuerpo ?? correo.texto ?? "");
  const adjuntos = (Array.isArray(correo.adjuntos)
    ? correo.adjuntos
    : Array.isArray(correo.attachments)
      ? correo.attachments
      : []
  ).map(nombreAdjunto);

  const asuntoNorm = normalizar(subject);
  const cuerpoNorm = normalizar(body);

  const es_rpa =
    correoRemitente(from) === REMITENTE_RPA ||
    (asuntoNorm.includes("p174") &&
      asuntoNorm.includes("oas pedidos materiales"));

  // Código de pedido y almacén: se buscan aunque el correo no sea del
  // RPA (sirven para diagnosticar), pero el resultado solo se da por
  // bueno si el correo es del RPA.
  const textoCompleto = [subject, body, ...adjuntos].join("\n");
  const coincidenciaCodigo = textoCompleto.match(RE_CODIGO_PEDIDO);
  const codigo_pedido = coincidenciaCodigo
    ? coincidenciaCodigo[0].toUpperCase()
    : null;

  let almacen = null;
  for (const nombre of adjuntos) {
    const coincidencia = nombre.match(RE_ALMACEN_ADJUNTO);
    if (coincidencia) {
      almacen = coincidencia[1];
      break;
    }
  }
  if (!almacen && codigo_pedido) {
    almacen = codigo_pedido.split("-")[2] ?? null;
  }

  const filas_respuesta = normalizarFilasRespuesta(correo);

  let resultado = null;
  let incidencias = null;
  if (es_rpa) {
    const coincidenciaIncidencias =
      cuerpoNorm.match(/total de (\d+) incidencia/) ||
      cuerpoNorm.match(/(\d+) incidencia\/s/) ||
      cuerpoNorm.match(/encontrado[^.]*?(\d+) incidencia/);
    if (coincidenciaIncidencias) {
      incidencias = Number(coincidenciaIncidencias[1]);
      resultado = incidencias > 0 ? "incidencia" : "ok";
    } else if (
      /finaliz\w+ de forma exitosa/.test(cuerpoNorm) ||
      /finaliz\w+ correctamente/.test(cuerpoNorm) ||
      /finaliz\w+ sin incidencias/.test(cuerpoNorm) ||
      /ejecucion (exitosa|correcta)/.test(cuerpoNorm) ||
      /sin incidencias/.test(cuerpoNorm)
    ) {
      resultado = "ok";
      incidencias = 0;
    }
    // Con las filas del Excel de respuesta manda el detalle por
    // línea: «OK» sin OA no es una orden creada, y una línea con
    // error es incidencia aunque el cuerpo suene a éxito.
    if (filas_respuesta.length) {
      const malas = filas_respuesta.filter((f) => !filaRespuestaOk(f));
      incidencias = malas.length;
      resultado = malas.length ? "incidencia" : "ok";
    }
  }

  const oas = [
    ...new Set(filas_respuesta.map((f) => f.oa).filter(Boolean)),
  ];

  let detalle;
  if (!es_rpa) {
    detalle =
      "El correo no parece una respuesta del RPA P174 " +
      `(remitente distinto de ${REMITENTE_RPA} y asunto sin ` +
      "«P174. OAs pedidos materiales»).";
  } else if (resultado === "ok") {
    detalle =
      "El RPA P174 confirmó que la orden se ejecutó correctamente" +
      (incidencias === 0 ? " (sin incidencias)" : "") +
      (oas.length ? `. OA generada/s: ${oas.join(", ")}.` : ".");
  } else if (resultado === "incidencia") {
    const errores = filas_respuesta
      .filter((f) => !filaRespuestaOk(f))
      .map(
        (f) =>
          `${f.codigo_articulo}: ${f.resultado || "sin resultado"}` +
          (f.oa ? ` (OA ${f.oa})` : " (sin OA)"),
      );
    detalle =
      `El RPA P174 encontró ${incidencias} incidencia/s al ejecutar ` +
      "la orden" +
      (errores.length
        ? `: ${errores.join("; ")}.`
        : "; el detalle por línea va en el fichero de respuesta " +
          "adjunto al correo.") +
      (oas.length ? ` OA generada/s: ${oas.join(", ")}.` : "");
  } else {
    detalle =
      "Correo del RPA P174 sin un resultado reconocible en el cuerpo " +
      "(ni «finalizado de forma exitosa» ni un total de incidencias); " +
      "revisa el correo y el adjunto a mano.";
  }

  return {
    es_rpa,
    resultado,
    incidencias,
    codigo_pedido,
    almacen,
    filas_respuesta,
    detalle,
  };
}
