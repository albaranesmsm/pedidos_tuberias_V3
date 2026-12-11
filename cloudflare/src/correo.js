// Envío del pedido por correo con el Excel adjunto, vía la API de Brevo
// (https://developers.brevo.com/reference/sendtransacemail).
//
// Configuración por variables del Worker:
//   BREVO_API_KEY   secret con la clave de API de Brevo.
//   EMAIL_FROM      correo remitente (debe estar verificado en Brevo).
//   EMAIL_FROM_NAME nombre del remitente (por defecto
//                   «Petición de Materiales»).
//   EMAIL_TO        destinatario por defecto de los pedidos; un
//                   administrador puede cambiarlo desde el panel
//                   (configuracion.email_to), que tiene prioridad
//                   sobre esta variable. Las incidencias que abre el
//                   almacén van a configuracion.email_incidencias si
//                   está guardado, y si no, a ese mismo destinatario.
//   EMAIL_REPLY_TO  buzón al que deben volver las respuestas (la del
//                   RPA P174, robot1@mahou-sanmiguel.com); por
//                   defecto, el propio EMAIL_FROM, para que la
//                   confirmación llegue al buzón de pedidos.
//
// Si falta la clave o el remitente no se intenta enviar nada y se
// devuelve { enviado: false, motivo: "sin_configurar" }: el pedido
// queda registrado en estado 'pendiente' y se puede reenviar desde el
// panel cuando el correo esté configurado.

export const EMAIL_TO_POR_DEFECTO = "dvictoresg@mahou-sanmiguel.com";
export const EMAIL_FROM_NAME_POR_DEFECTO = "Petición de Materiales";

const URL_BREVO = "https://api.brevo.com/v3/smtp/email";
const TIPO_XLSX =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Uint8Array -> base64 (por trozos, sin depender de Buffer). */
export function bytesABase64(bytes) {
  let binario = "";
  const trozo = 0x8000;
  for (let i = 0; i < bytes.length; i += trozo) {
    binario += String.fromCharCode(...bytes.subarray(i, i + trozo));
  }
  return btoa(binario);
}

/**
 * Asunto y cuerpo del correo, con el resumen de líneas del pedido.
 * El código de pedido (MSM-AAAAMMDD-AAAA-NNNN) va en el asunto y en el
 * cuerpo para trazabilidad: es la referencia que el RPA de la
 * compañía debe devolver en su correo de confirmación. En pedidos
 * antiguos sin código se mantiene el asunto de siempre.
 */
export function componerCorreoPedido(pedido) {
  const codigo = pedido.codigo_pedido ? String(pedido.codigo_pedido) : "";
  const asunto = codigo
    ? `Pedido ${codigo} · Almacén ${pedido.almacen}` +
      (pedido.descripcion ? ` - ${pedido.descripcion}` : "")
    : `Pedido de materiales almacén ${pedido.almacen}` +
      (pedido.descripcion ? ` - ${pedido.descripcion}` : "");
  const lineas = pedido.lineas.map(
    (l) =>
      `- ${l.codigo} · ${l.descripcion} · cantidad ${l.cantidad}` +
      ` · proveedor ${l.proveedor} · OB ${l.ob}`,
  );
  const cuerpo = [
    `Nuevo pedido de materiales del almacén ${pedido.almacen}` +
      (pedido.descripcion ? ` - ${pedido.descripcion}` : "") +
      ".",
    ...(codigo ? ["", `Código de pedido: ${codigo}`] : []),
    "",
    "Artículos pedidos:",
    ...lineas,
    "",
    "Se adjunta el Excel del pedido con el formato habitual.",
    ...(codigo
      ? [
          "",
          `Para confirmar la ejecución, por favor responded indicando el ` +
            `código de pedido ${codigo} y si la orden se ejecutó ` +
            `correctamente o hubo alguna incidencia.`,
        ]
      : []),
  ].join("\n");
  return { asunto, cuerpo };
}

/**
 * Envío genérico por Brevo (con o sin adjunto). Devuelve
 * { enviado: true, destinatario, messageId? } o
 * { enviado: false, motivo, detalle? } sin lanzar nunca: un fallo de
 * correo no debe romper el registro del pedido ni de la incidencia.
 */
async function enviarCorreoBrevo(
  env,
  { destinatario, cc, asunto, cuerpo, adjunto, replyTo: replyToPedido },
  fetchFn = globalThis.fetch,
) {
  const apiKey = String(env?.BREVO_API_KEY ?? "").trim();
  const remitente = String(env?.EMAIL_FROM ?? "").trim();
  if (!apiKey || !remitente) {
    return { enviado: false, motivo: "sin_configurar" };
  }
  const nombreRemitente =
    String(env?.EMAIL_FROM_NAME ?? "").trim() || EMAIL_FROM_NAME_POR_DEFECTO;
  // La respuesta (la confirmación del RPA P174) debe volver al buzón
  // de pedidos, no perderse: replyTo explícito en el envío Brevo.
  const replyTo =
    String(replyToPedido ?? "").trim() ||
    String(env?.EMAIL_REPLY_TO ?? "").trim() ||
    remitente;

  let respuesta;
  try {
    respuesta = await fetchFn(URL_BREVO, {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: {
          email: remitente,
          name: nombreRemitente,
        },
        replyTo: {
          email: replyTo,
          name: nombreRemitente,
        },
        to: [{ email: destinatario }],
        ...(cc ? { cc: [{ email: cc }] } : {}),
        subject: asunto,
        textContent: cuerpo,
        ...(adjunto ? { attachment: [adjunto] } : {}),
      }),
    });
  } catch (err) {
    return {
      enviado: false,
      motivo: "error_red",
      detalle: String(err?.message ?? err).slice(0, 300),
    };
  }

  if (!respuesta.ok) {
    let detalle = "";
    try {
      detalle = (await respuesta.text()).slice(0, 300);
    } catch {
      // Sin detalle: basta el código HTTP.
    }
    return {
      enviado: false,
      motivo: `http_${respuesta.status}`,
      detalle,
    };
  }

  let messageId;
  try {
    const datos = await respuesta.json();
    messageId = datos?.messageId;
  } catch {
    // Brevo puede responder sin JSON; el envío ya está aceptado.
  }
  return { enviado: true, destinatario, messageId };
}

/**
 * Intenta enviar el correo del pedido con el Excel adjunto.
 * pedido: { almacen, descripcion, lineas, destinatario? }.
 */
export async function enviarCorreoPedido(
  env,
  pedido,
  excelBytes,
  nombreArchivo,
  fetchFn = globalThis.fetch,
) {
  const destinatario =
    String(pedido.destinatario ?? "").trim() ||
    String(env?.EMAIL_TO ?? "").trim() ||
    EMAIL_TO_POR_DEFECTO;
  const { asunto, cuerpo } = componerCorreoPedido(pedido);
  return enviarCorreoBrevo(
    env,
    {
      destinatario,
      asunto,
      cuerpo,
      adjunto: {
        name: nombreArchivo,
        content: bytesABase64(excelBytes),
        type: TIPO_XLSX,
      },
    },
    fetchFn,
  );
}

/**
 * Asunto y cuerpo del aviso de una incidencia abierta por el almacén
 * sobre un pedido. Sin adjunto: van los datos del pedido, el tipo, el
 * texto si lo hay y las líneas del pedido.
 * incidencia: { tipo_etiqueta, texto, contacto_email,
 *               contacto_telefono, created_at? }
 * pedido: { codigo_pedido, almacen, descripcion, fecha, lineas }
 */
export function componerCorreoIncidencia(incidencia, pedido) {
  const asunto =
    `Incidencia ${incidencia.tipo_etiqueta} · Pedido ${pedido.codigo_pedido}` +
    ` · Almacén ${pedido.almacen}`;
  const lineas = (pedido.lineas ?? []).map(
    (l) => `- ${l.codigo} · cantidad ${l.cantidad}`,
  );
  const cuerpo = [
    `El almacén ${pedido.almacen}` +
      (pedido.descripcion ? ` - ${pedido.descripcion}` : "") +
      ` ha abierto una incidencia sobre el pedido ${pedido.codigo_pedido}.`,
    "",
    `Código de pedido: ${pedido.codigo_pedido}`,
    `Almacén: ${pedido.almacen}` +
      (pedido.descripcion ? ` - ${pedido.descripcion}` : ""),
    `Tipo de incidencia: ${incidencia.tipo_etiqueta}`,
    ...(incidencia.texto ? [`Consulta: ${incidencia.texto}`] : []),
    ...(incidencia.contacto_email
      ? [`Correo de contacto: ${incidencia.contacto_email}`]
      : []),
    ...(incidencia.contacto_telefono
      ? [`Teléfono de contacto: ${incidencia.contacto_telefono}`]
      : []),
    ...(incidencia.created_at
      ? [`Fecha de la incidencia: ${incidencia.created_at}`]
      : []),
    ...(pedido.fecha ? [`Fecha del pedido: ${pedido.fecha}`] : []),
    "",
    "Artículos del pedido (referencia y cantidad):",
    ...lineas,
    "",
    "La incidencia queda registrada como abierta en el panel de " +
      "administración hasta que un administrador la marque resuelta. " +
      "Este aviso se envía también en copia al correo de contacto.",
  ].join("\n");
  return { asunto, cuerpo };
}

/**
 * Intenta enviar el aviso de incidencia (sin adjunto) al
 * destinatario indicado. Mismo contrato de retorno que el correo
 * del pedido: nunca lanza.
 */
export async function enviarCorreoIncidencia(
  env,
  incidencia,
  pedido,
  destinatario,
  fetchFn = globalThis.fetch,
) {
  const { asunto, cuerpo } = componerCorreoIncidencia(incidencia, pedido);
  // El aviso va al destinatario principal configurable y en copia
  // (CC) al correo de contacto de quien abrió la incidencia; además
  // ese correo es el replyTo, para responderle directamente.
  return enviarCorreoBrevo(
    env,
    {
      destinatario,
      cc: incidencia.contacto_email,
      asunto,
      cuerpo,
      replyTo: incidencia.contacto_email,
    },
    fetchFn,
  );
}
