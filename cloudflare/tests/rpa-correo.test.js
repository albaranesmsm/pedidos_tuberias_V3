// Lector de correos de respuesta del RPA P174, con los formatos
// reales enseñados por David (fotos del correo de Sistema RPA,
// robot1@mahou-sanmiguel.com).
import { test } from "node:test";
import assert from "node:assert/strict";

import { analizarCorreoRpa, filaRespuestaOk } from "../src/rpa-correo.js";

const ASUNTO =
  "P174. OAs pedidos materiales operaciones de venta | Respuesta";
const CUERPO_EXITO =
  "Hola,\n\nEl automatismo de P174. OAs pedidos materiales " +
  "operaciones de venta ha finalizado de forma exitosa.\n\n" +
  "Se adjunta el fichero modificado tras el tratamiento de todas " +
  "las líneas con el resultado de la ejecución automática.\n\n" +
  "Reciba un cordial saludo.";
const CUERPO_INCIDENCIAS =
  "Hola,\n\nEl automatismo P174. OAs pedidos materiales " +
  "operaciones de venta ha finalizado y se han encontrado un " +
  "total de 6 incidencia/s.\n\nSe adjunta el fichero modificado " +
  "tras el tratamiento de todas las líneas con el resultado de " +
  "la ejecución automática.";

test("ejemplo real de éxito del RPA P174", () => {
  const analisis = analizarCorreoRpa({
    from: "Sistema RPA <robot1@mahou-sanmiguel.com>",
    subject: ASUNTO,
    body: CUERPO_EXITO,
    adjuntos: ["22102026_112945_TubQuim_8021_2026-10-22_Respuesta.xlsx"],
  });
  assert.equal(analisis.es_rpa, true);
  assert.equal(analisis.resultado, "ok");
  assert.equal(analisis.incidencias, 0);
  assert.equal(analisis.codigo_pedido, null);
  // El almacén sale del patrón TubQuim_AAAA_ del adjunto.
  assert.equal(analisis.almacen, "8021");
  assert.deepEqual(analisis.filas_respuesta, []);
  assert.match(analisis.detalle, /ejecutó correctamente/);
});

test("ejemplo real con incidencias del RPA P174", () => {
  const analisis = analizarCorreoRpa({
    from: "robot1@mahou-sanmiguel.com",
    subject: ASUNTO,
    body: CUERPO_INCIDENCIAS,
    adjuntos: [
      "16112026_095440_PLANTILLA CREACION OAs - Nueva Plantilla.xlsx",
    ],
  });
  assert.equal(analisis.es_rpa, true);
  assert.equal(analisis.resultado, "incidencia");
  assert.equal(analisis.incidencias, 6);
  assert.match(analisis.detalle, /6 incidencia\/s/);
});

test("se reconoce por asunto aunque cambie el remitente, sin acentos ni mayúsculas", () => {
  const analisis = analizarCorreoRpa({
    from: "otro@mahou-sanmiguel.com",
    subject: "p174. oas pedidos materiales operaciones de venta | respuesta",
    body: "HA FINALIZADO DE FORMA EXITOSA",
    adjuntos: [],
  });
  assert.equal(analisis.es_rpa, true);
  assert.equal(analisis.resultado, "ok");
});

test("correo que no es del RPA: no se da resultado por bueno", () => {
  const analisis = analizarCorreoRpa({
    from: "alguien@example.com",
    subject: "Pedido MSM-20261211-8040-0001 confirmado",
    body: "Ha finalizado de forma exitosa, total de 0 incidencias.",
    adjuntos: ["TubQuim_8040_2026-12-11.xlsx"],
  });
  assert.equal(analisis.es_rpa, false);
  assert.equal(analisis.resultado, null);
  assert.equal(analisis.incidencias, null);
  assert.match(analisis.detalle, /no parece una respuesta del RPA/);
});

test("código de pedido en el nombre del adjunto de respuesta", () => {
  const analisis = analizarCorreoRpa({
    from: "robot1@mahou-sanmiguel.com",
    subject: ASUNTO,
    body: CUERPO_EXITO,
    adjuntos: [
      "11122026_133000_TubQuim_8040_2026-12-11_" +
        "MSM-20261211-8040-0001_Respuesta.xlsx",
    ],
  });
  assert.equal(analisis.codigo_pedido, "MSM-20261211-8040-0001");
  assert.equal(analisis.almacen, "8040");
  assert.equal(analisis.resultado, "ok");
});

test("código de pedido en asunto o cuerpo, en minúsculas", () => {
  const enAsunto = analizarCorreoRpa({
    from: "robot1@mahou-sanmiguel.com",
    subject: `${ASUNTO} msm-20261211-8005-0003`,
    body: CUERPO_INCIDENCIAS,
    adjuntos: [],
  });
  assert.equal(enAsunto.codigo_pedido, "MSM-20261211-8005-0003");
  assert.equal(enAsunto.almacen, "8005");

  const enCuerpo = analizarCorreoRpa({
    from: "robot1@mahou-sanmiguel.com",
    subject: ASUNTO,
    body: `${CUERPO_EXITO}\nCódigo de pedido: MSM-20261211-8021-0010`,
    adjuntos: [],
  });
  assert.equal(enCuerpo.codigo_pedido, "MSM-20261211-8021-0010");
  assert.equal(enCuerpo.almacen, "8021");
});

test("filas de respuesta: todas OK con OA confirman y traen la OA", () => {
  const analisis = analizarCorreoRpa({
    from: "robot1@mahou-sanmiguel.com",
    subject: ASUNTO,
    body: CUERPO_EXITO,
    adjuntos: ["22102026_112945_TubQuim_8021_2026-10-22_Respuesta.xlsx"],
    filas_respuesta: [
      { codigo_articulo: "1600051", oa: 14131995, resultado: "OK" },
      { codigo_articulo: "0400153", oa: "14131996", resultado: "ok" },
    ],
  });
  assert.equal(analisis.resultado, "ok");
  assert.equal(analisis.incidencias, 0);
  assert.deepEqual(analisis.filas_respuesta, [
    { codigo_articulo: "1600051", oa: "14131995", resultado: "OK" },
    { codigo_articulo: "0400153", oa: "14131996", resultado: "ok" },
  ]);
  assert.match(analisis.detalle, /OA generada\/s: 14131995, 14131996/);
});

test("filas de respuesta: una no OK o sin OA es incidencia aunque el cuerpo diga éxito", () => {
  const analisis = analizarCorreoRpa({
    from: "robot1@mahou-sanmiguel.com",
    subject: ASUNTO,
    body: CUERPO_EXITO,
    adjuntos: [],
    filas_respuesta: [
      { codigo_articulo: "1600051", oa: "14131995", resultado: "OK" },
      {
        codigo_articulo: "0400153",
        oa: null,
        resultado: "Error: no se ha creado la OA",
      },
      { codigo_articulo: "1600043", oa: "", resultado: "OK" },
    ],
  });
  assert.equal(analisis.resultado, "incidencia");
  assert.equal(analisis.incidencias, 2);
  assert.match(analisis.detalle, /0400153: Error: no se ha creado la OA \(sin OA\)/);
  assert.match(analisis.detalle, /1600043: OK \(sin OA\)/);
  assert.match(analisis.detalle, /OA generada\/s: 14131995/);
});

test("filaRespuestaOk exige OK y OA", () => {
  assert.equal(filaRespuestaOk({ oa: "14131995", resultado: "OK" }), true);
  assert.equal(filaRespuestaOk({ oa: null, resultado: "OK" }), false);
  assert.equal(filaRespuestaOk({ oa: "14131995", resultado: "Error" }), false);
  assert.equal(filaRespuestaOk(null), false);
});

test("correo del RPA sin desenlace reconocible", () => {
  const analisis = analizarCorreoRpa({
    from: "robot1@mahou-sanmiguel.com",
    subject: ASUNTO,
    body: "Hola, adjuntamos el fichero de respuesta.",
    adjuntos: ["TubQuim_8021_2026-10-22_Respuesta.xlsx"],
  });
  assert.equal(analisis.es_rpa, true);
  assert.equal(analisis.resultado, null);
  assert.equal(analisis.almacen, "8021");
  assert.match(analisis.detalle, /sin un resultado reconocible/);
});
