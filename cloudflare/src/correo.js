// Envío del pedido por correo con el Excel adjunto, vía la API de Brevo
// (https://developers.brevo.com/reference/sendtransacemail).
//
// Configuración por variables del Worker:
//   BREVO_API_KEY   secret con la clave de API de Brevo.
//   EMAIL_FROM      correo remitente (debe estar verificado en Brevo).
//   EMAIL_FROM_NAME nombre del remitente (por defecto
//                   «Petición de Materiales»).
//   EMAIL_TO        destinatario por defecto; un administrador puede
//                   cambiarlo desde el panel (configuracion.email_to),
//                   que tiene prioridad sobre esta variable.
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
 * Intenta enviar el correo del pedido con el Excel adjunto.
 * pedido: { almacen, descripcion, lineas, destinatario? }.
 * Devuelve { enviado: true, destinatario, messageId? } o
 * { enviado: false, motivo, detalle? } sin lanzar nunca: un fallo de
 * correo no debe romper el registro del pedido.
 */
export async function enviarCorreoPedido(
  env,
  pedido,
  excelBytes,
  nombreArchivo,
  fetchFn = globalThis.fetch,
) {
  const apiKey = String(env?.BREVO_API_KEY ?? "").trim();
  const remitente = String(env?.EMAIL_FROM ?? "").trim();
  if (!apiKey || !remitente) {
    return { enviado: false, motivo: "sin_configurar" };
  }
  const destinatario =
    String(pedido.destinatario ?? "").trim() ||
    String(env?.EMAIL_TO ?? "").trim() ||
    EMAIL_TO_POR_DEFECTO;
  const { asunto, cuerpo } = componerCorreoPedido(pedido);
  const nombreRemitente =
    String(env?.EMAIL_FROM_NAME ?? "").trim() || EMAIL_FROM_NAME_POR_DEFECTO;
  // La respuesta (la confirmación del RPA P174) debe volver al buzón
  // de pedidos, no perderse: replyTo explícito en el envío Brevo.
  const replyTo = String(env?.EMAIL_REPLY_TO ?? "").trim() || remitente;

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
        subject: asunto,
        textContent: cuerpo,
        attachment: [
          {
            name: nombreArchivo,
            content: bytesABase64(excelBytes),
            type: TIPO_XLSX,
          },
        ],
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
