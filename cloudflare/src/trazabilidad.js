// Trazabilidad del pedido: código legible único, estado visible para
// el almacén y el administrador, y registro de eventos de auditoría.
//
// Código de pedido: MSM-AAAAMMDD-AAAA-NNNN
//   - AAAAMMDD: día del pedido en Europe/Madrid.
//   - AAAA: código del almacén que pide.
//   - NNNN: secuencia diaria de ese almacén, con relleno a 4 dígitos.
// El código es único por pedido (grupo de líneas) y viaja en la web,
// en el asunto y el cuerpo del correo y en el nombre del archivo
// Excel (nunca dentro del Excel, que conserva sus 11 columnas), para
// poder seguir el pedido de principio a fin y para que el RPA de la
// compañía lo devuelva en su correo de confirmación.
//
// Estado visible (derivado de las columnas de pedidos):
//   pendiente          registrado, correo aún sin enviar
//   enviado            Brevo aceptó el correo, sin confirmar entrega
//   entregado          Brevo confirmó la entrega en el buzón destino
//   incidencia_correo  rebote / bloqueo / spam según el webhook Brevo
//   confirmado_rpa     el RPA confirmó que la orden se ejecutó bien
//   incidencia_rpa     el RPA devolvió una incidencia

export const ESTADOS_VISIBLES = {
  pendiente: {
    etiqueta: "Pendiente de envío",
    color: "gris",
    descripcion:
      "Pedido registrado; el correo con el Excel todavía no se ha enviado.",
  },
  enviado: {
    etiqueta: "Enviado",
    color: "azul",
    descripcion:
      "Correo enviado con el Excel adjunto; esperando la confirmación.",
  },
  entregado: {
    etiqueta: "Entregado",
    color: "verde",
    descripcion:
      "El correo llegó al buzón de destino; esperando la confirmación del RPA.",
  },
  incidencia_correo: {
    etiqueta: "Incidencia de correo",
    color: "rojo",
    descripcion:
      "El correo no se pudo entregar (rebote, bloqueo o spam). " +
      "Un administrador puede reenviarlo desde el panel.",
  },
  confirmado_rpa: {
    etiqueta: "Confirmado",
    color: "verde",
    descripcion: "El RPA confirmó que la orden se ejecutó correctamente.",
  },
  incidencia_rpa: {
    etiqueta: "Incidencia",
    color: "rojo",
    descripcion:
      "El RPA devolvió una incidencia al ejecutar la orden. " +
      "Revisa el detalle o contacta con un administrador.",
  },
};

/** Día (AAAAMMDD) y fecha ISO de un instante, en Europe/Madrid. */
export function diaMadrid(fecha = new Date()) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(fecha);
  const valor = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  return {
    iso: `${valor.year}-${valor.month}-${valor.day}`,
    compacto: `${valor.year}${valor.month}${valor.day}`,
  };
}

/** Prefijo del código para un almacén y un día: MSM-AAAAMMDD-AAAA- */
export function prefijoCodigoPedido(almacen, fecha = new Date()) {
  return `MSM-${diaMadrid(fecha).compacto}-${almacen}-`;
}

/** Código completo a partir del prefijo y el número de secuencia. */
export function formatearCodigoPedido(prefijo, secuencia) {
  return `${prefijo}${String(secuencia).padStart(4, "0")}`;
}

/** Número de secuencia de un código con ese prefijo, o null. */
export function secuenciaDeCodigo(codigo, prefijo) {
  if (!codigo || !String(codigo).startsWith(prefijo)) return null;
  const resto = String(codigo).slice(prefijo.length);
  return /^\d+$/.test(resto) ? Number(resto) : null;
}

/**
 * Estado visible de un pedido a partir de una de sus filas (todas las
 * líneas del grupo comparten estado, correo y respuesta RPA).
 */
export function estadoVisible(pedido) {
  if (!pedido) return "pendiente";
  if (pedido.rpa_estado === "incidencia") return "incidencia_rpa";
  if (pedido.rpa_estado === "confirmado") return "confirmado_rpa";
  if (pedido.estado === "incidencia_correo") return "incidencia_correo";
  if (pedido.email_entregado_at || pedido.estado === "entregado") {
    return "entregado";
  }
  if (pedido.estado === "enviado") return "enviado";
  return "pendiente";
}

/** Estado visible con su etiqueta, color y explicación en español. */
export function estadoVisibleDetalle(pedido) {
  const clave = estadoVisible(pedido);
  return { clave, ...ESTADOS_VISIBLES[clave] };
}

/**
 * Agrupa filas de pedidos (líneas) en pedidos completos, del más
 * reciente al más antiguo, con el resumen que muestran la web del
 * almacén, el panel y el informe de salud. Las filas sin grupo (muy
 * antiguas) se tratan como pedidos de una sola línea.
 */
export function agruparPedidos(filas) {
  const porClave = new Map();
  for (const fila of filas) {
    const clave = fila.grupo || `linea-${fila.id}`;
    if (!porClave.has(clave)) porClave.set(clave, []);
    porClave.get(clave).push(fila);
  }
  const pedidos = [...porClave.values()].map((lineas) => {
    const ordenadas = [...lineas].sort((a, b) => a.id - b.id);
    const primera = ordenadas[0];
    const detalle = estadoVisibleDetalle(primera);
    return {
      grupo: primera.grupo ?? null,
      codigo_pedido: primera.codigo_pedido ?? null,
      // Referencia a mostrar: el código legible si existe; si no, el
      // grupo corto como hasta ahora.
      referencia:
        primera.codigo_pedido ??
        (primera.grupo ? String(primera.grupo).slice(0, 8) : `Nº ${primera.id}`),
      almacen: primera.almacen,
      fecha: primera.fecha,
      total_lineas: ordenadas.length,
      total_unidades: ordenadas.reduce(
        (total, l) => total + (Number(l.cantidad) || 0),
        0,
      ),
      estado: primera.estado,
      estado_visible: detalle.clave,
      estado_etiqueta: detalle.etiqueta,
      estado_color: detalle.color,
      estado_descripcion: detalle.descripcion,
      email_enviado_at: primera.email_enviado_at ?? null,
      email_entregado_at: primera.email_entregado_at ?? null,
      email_error: primera.email_error ?? null,
      email_message_id: primera.email_message_id ?? null,
      rpa_estado: primera.rpa_estado ?? null,
      rpa_detalle: primera.rpa_detalle ?? null,
      rpa_at: primera.rpa_at ?? null,
      // OA generadas por el RPA (una por línea; pueden repetirse o
      // cambiar según proveedor/OB): es el dato que interesa al
      // usuario, así que va también en el resumen del pedido.
      oas: [
        ...new Set(
          ordenadas.map((l) => l.oa).filter((oa) => oa != null && oa !== ""),
        ),
      ],
      lineas: ordenadas.map((l) => ({
        id: l.id,
        codigo: l.codigo_material,
        descripcion: l.descripcion,
        proveedor: l.proveedor,
        ob: l.ob_value,
        cantidad: l.cantidad,
        oa: l.oa ?? null,
        resultado_rpa: l.resultado_rpa ?? null,
      })),
    };
  });
  // Más reciente primero (por la línea más nueva del grupo).
  pedidos.sort((a, b) => {
    const idA = Math.max(...a.lineas.map((l) => l.id));
    const idB = Math.max(...b.lineas.map((l) => l.id));
    return idB - idA;
  });
  return pedidos;
}

/**
 * Registra un evento de auditoría del pedido. Nunca lanza: la
 * trazabilidad no debe romper el registro ni el envío del pedido
 * (por ejemplo si la migración 0005 aún no se hubiera aplicado).
 */
export async function registrarEvento(env, { codigo_pedido, grupo, tipo, detalle }) {
  try {
    await env.DB.prepare(
      "INSERT INTO pedido_eventos (codigo_pedido, grupo, tipo, detalle, created_at) " +
        "VALUES (?, ?, ?, ?, ?)",
    )
      .bind(
        codigo_pedido ?? null,
        grupo ?? null,
        tipo,
        detalle ? String(detalle).slice(0, 1000) : null,
        new Date().toISOString(),
      )
      .run();
  } catch (err) {
    console.error("No se ha podido registrar el evento del pedido:", err);
  }
}
