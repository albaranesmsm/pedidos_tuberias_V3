// Envío del correo del pedido vía Brevo, con fetch simulado: nunca se
// envía un correo real en los tests.
import { test } from "node:test";
import assert from "node:assert/strict";

import { enviarCorreoPedido, componerCorreoPedido } from "../src/correo.js";
import { generarExcelPedido } from "../src/excel.js";

const PEDIDO = {
  almacen: "8005",
  codigo_pedido: "MSM-20261211-8005-0001",
  descripcion: "Almacén especial de prueba",
  fecha: "2026-12-11",
  lineas: [
    {
      codigo: "1600051", descripcion: "PYTHON A2 Inund 2 P",
      proveedor: "564689", ob: "14002291", cantidad: 25,
    },
  ],
};
const EXCEL = generarExcelPedido(PEDIDO);
const NOMBRE = "TubQuim_8005_2026-12-11.xlsx";

test("asunto y cuerpo con el resumen de líneas", () => {
  const { asunto, cuerpo } = componerCorreoPedido(PEDIDO);
  assert.equal(
    asunto,
    "Pedido MSM-20261211-8005-0001 · Almacén 8005 - Almacén especial de prueba",
  );
  assert.match(cuerpo, /Código de pedido: MSM-20261211-8005-0001/);
  assert.match(cuerpo, /1600051 · PYTHON A2 Inund 2 P · cantidad 25/);
  assert.match(cuerpo, /proveedor 564689 · OB 14002291/);
  assert.match(cuerpo, /Se adjunta el Excel/);
});

test("sin BREVO_API_KEY o sin EMAIL_FROM no se intenta enviar", async () => {
  let llamadas = 0;
  const fetchFn = async () => {
    llamadas++;
    throw new Error("no debería llamarse");
  };
  for (const env of [
    {},
    { BREVO_API_KEY: "clave-de-prueba" },
    { EMAIL_FROM: "remitente@example.com" },
    { BREVO_API_KEY: "  ", EMAIL_FROM: "remitente@example.com" },
  ]) {
    assert.deepEqual(
      await enviarCorreoPedido(env, PEDIDO, EXCEL, NOMBRE, fetchFn),
      { enviado: false, motivo: "sin_configurar" },
    );
  }
  assert.equal(llamadas, 0);
});

test("envío correcto: llama a Brevo con adjunto base64 y destinatario por defecto", async () => {
  let peticion;
  const fetchFn = async (url, opciones) => {
    peticion = { url, opciones };
    return new Response(JSON.stringify({ messageId: "<abc@brevo>" }), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  };
  const env = {
    BREVO_API_KEY: "clave-de-prueba",
    EMAIL_FROM: "pedidos@example.com",
  };
  const resultado = await enviarCorreoPedido(env, PEDIDO, EXCEL, NOMBRE, fetchFn);
  assert.deepEqual(resultado, {
    enviado: true,
    destinatario: "dvictoresg@mahou-sanmiguel.com",
    messageId: "<abc@brevo>",
  });

  assert.equal(peticion.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(peticion.opciones.method, "POST");
  assert.equal(peticion.opciones.headers["api-key"], "clave-de-prueba");
  const cuerpo = JSON.parse(peticion.opciones.body);
  assert.deepEqual(cuerpo.sender, {
    email: "pedidos@example.com",
    name: "Petición de Materiales",
  });
  assert.deepEqual(cuerpo.to, [{ email: "dvictoresg@mahou-sanmiguel.com" }]);
  // Sin EMAIL_REPLY_TO, la respuesta del RPA vuelve al remitente.
  assert.deepEqual(cuerpo.replyTo, {
    email: "pedidos@example.com",
    name: "Petición de Materiales",
  });
  assert.match(cuerpo.subject, /Pedido MSM-20261211-8005-0001 · Almacén 8005/);
  assert.match(cuerpo.textContent, /PYTHON A2 Inund 2 P/);
  assert.equal(cuerpo.attachment.length, 1);
  assert.equal(cuerpo.attachment[0].name, NOMBRE);
  // El adjunto base64 decodifica al Excel generado (empieza por "PK").
  const adjunto = Buffer.from(cuerpo.attachment[0].content, "base64");
  assert.deepEqual([...adjunto.slice(0, 2)], [0x50, 0x4b]);
  assert.equal(adjunto.length, EXCEL.length);
});

test("EMAIL_TO y el destinatario del pedido mandan sobre el defecto", async () => {
  const destinos = [];
  const fetchFn = async (url, opciones) => {
    destinos.push(JSON.parse(opciones.body).to[0].email);
    return new Response("{}", { status: 201 });
  };
  const env = {
    BREVO_API_KEY: "clave-de-prueba",
    EMAIL_FROM: "pedidos@example.com",
    EMAIL_FROM_NAME: "Pedidos MSM",
    EMAIL_TO: "variable@example.com",
  };
  await enviarCorreoPedido(env, PEDIDO, EXCEL, NOMBRE, fetchFn);
  await enviarCorreoPedido(
    env,
    { ...PEDIDO, destinatario: "panel@example.com" },
    EXCEL,
    NOMBRE,
    fetchFn,
  );
  assert.deepEqual(destinos, ["variable@example.com", "panel@example.com"]);
});

test("EMAIL_REPLY_TO manda como replyTo para la respuesta del RPA", async () => {
  let cuerpo;
  const fetchFn = async (url, opciones) => {
    cuerpo = JSON.parse(opciones.body);
    return new Response("{}", { status: 201 });
  };
  const env = {
    BREVO_API_KEY: "clave-de-prueba",
    EMAIL_FROM: "pedidos@example.com",
    EMAIL_REPLY_TO: "respuestas-rpa@example.com",
  };
  await enviarCorreoPedido(env, PEDIDO, EXCEL, NOMBRE, fetchFn);
  assert.equal(cuerpo.replyTo.email, "respuestas-rpa@example.com");
  assert.equal(cuerpo.sender.email, "pedidos@example.com");
});

test("error HTTP de Brevo y error de red no lanzan", async () => {
  const env = {
    BREVO_API_KEY: "clave-de-prueba",
    EMAIL_FROM: "pedidos@example.com",
  };
  const http = await enviarCorreoPedido(env, PEDIDO, EXCEL, NOMBRE, async () =>
    new Response('{"message":"sender not valid"}', { status: 400 }),
  );
  assert.equal(http.enviado, false);
  assert.equal(http.motivo, "http_400");
  assert.match(http.detalle, /sender not valid/);

  const red = await enviarCorreoPedido(env, PEDIDO, EXCEL, NOMBRE, async () => {
    throw new Error("sin conexión");
  });
  assert.deepEqual(red, {
    enviado: false,
    motivo: "error_red",
    detalle: "sin conexión",
  });
});

test("correo de incidencia: CC al contacto, replyTo y todos los datos", async () => {
  const { enviarCorreoIncidencia, componerCorreoIncidencia } =
    await import("../src/correo.js");
  const incidencia = {
    tipo_etiqueta: "Otras consultas",
    texto: "¿Cuándo llega?",
    contacto_email: "persona@example.com",
    contacto_telefono: "+34612345678",
    created_at: "2026-12-11T13:00:00.000Z",
  };
  const { asunto, cuerpo } = componerCorreoIncidencia(incidencia, PEDIDO);
  assert.equal(
    asunto,
    "Incidencia Otras consultas · Pedido MSM-20261211-8005-0001 · Almacén 8005",
  );
  for (const fragmento of [
    "Código de pedido: MSM-20261211-8005-0001",
    "Almacén: 8005 - Almacén especial de prueba",
    "Tipo de incidencia: Otras consultas",
    "Consulta: ¿Cuándo llega?",
    "Correo de contacto: persona@example.com",
    "Teléfono de contacto: +34612345678",
    "Fecha de la incidencia: 2026-12-11T13:00:00.000Z",
    "Fecha del pedido: 2026-12-11",
    "- 1600051 · cantidad 25",
  ]) {
    assert.ok(cuerpo.includes(fragmento), fragmento);
  }

  let peticion;
  const resultado = await enviarCorreoIncidencia(
    { BREVO_API_KEY: "clave-de-prueba", EMAIL_FROM: "pedidos@example.com" },
    incidencia,
    PEDIDO,
    "incidencias@example.com",
    async (url, opciones) => {
      peticion = { url, opciones };
      return new Response("{}", { status: 201 });
    },
  );
  assert.equal(resultado.enviado, true);
  assert.equal(resultado.destinatario, "incidencias@example.com");
  const enviado = JSON.parse(peticion.opciones.body);
  assert.deepEqual(enviado.to, [{ email: "incidencias@example.com" }]);
  assert.deepEqual(enviado.cc, [{ email: "persona@example.com" }]);
  assert.equal(enviado.replyTo.email, "persona@example.com");
  assert.equal(enviado.attachment, undefined);
});
