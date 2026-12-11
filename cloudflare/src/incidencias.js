// Incidencias que el almacén abre sobre un pedido ya hecho, desde
// «Mis pedidos»: tipo cerrado, solo para «Otras consultas» un texto
// corto de hasta 50 caracteres, y siempre correo y teléfono de
// contacto de quien la abre (obligatorios y validados).

export const TIPOS_INCIDENCIA = {
  retraso: "Retraso en el pedido",
  sistema: "Incidencia con el sistema",
  cancelar: "Cancelar pedido",
  otras: "Otras consultas",
};

export const MAX_TEXTO_INCIDENCIA = 50;

/**
 * Normaliza el tipo recibido: acepta la clave («retraso») o la
 * etiqueta exacta («Retraso en el pedido»), sin distinguir
 * mayúsculas. Devuelve la clave o null si no es un tipo válido.
 */
export function normalizarTipoIncidencia(tipo) {
  const texto = String(tipo ?? "").trim().toLowerCase();
  if (Object.hasOwn(TIPOS_INCIDENCIA, texto)) return texto;
  for (const [clave, etiqueta] of Object.entries(TIPOS_INCIDENCIA)) {
    if (etiqueta.toLowerCase() === texto) return clave;
  }
  return null;
}

/** Etiqueta legible de un tipo de incidencia (o el propio valor). */
export function etiquetaTipoIncidencia(tipo) {
  return TIPOS_INCIDENCIA[tipo] ?? String(tipo ?? "");
}

/** Correo de contacto válido (formato básico, como en el panel). */
export function validarEmailContacto(email) {
  const limpio = String(email ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpio) ? limpio : null;
}

/**
 * Teléfono español razonable: 9 dígitos (empieza por 6, 7, 8 o 9),
 * admitiendo prefijo +34 o 0034 y espacios/guiones entre grupos.
 * Devuelve el número normalizado sin espacios (con +34 si traía
 * prefijo) o null si no es válido.
 */
export function validarTelefonoContacto(telefono) {
  const limpio = String(telefono ?? "").replace(/[\s.-]/g, "");
  const coincidencia = limpio.match(/^(\+34|0034)?([6789]\d{8})$/);
  if (!coincidencia) return null;
  return coincidencia[1] ? `+34${coincidencia[2]}` : coincidencia[2];
}

/**
 * Valida { tipo, texto, contacto_email, contacto_telefono } de una
 * incidencia nueva. El texto solo se admite (y es obligatorio) en
 * «Otras consultas», con un máximo de 50 caracteres; en el resto de
 * tipos, si viene texto se rechaza para que la API sea inequívoca.
 * El correo y el teléfono de contacto son siempre obligatorios.
 * Devuelve { errores } o los datos ya normalizados (texto null si
 * no aplica).
 */
export function validarIncidencia(body) {
  const tipo = normalizarTipoIncidencia(body?.tipo);
  if (!tipo) {
    return {
      errores: [
        "Elige un tipo de incidencia: " +
          Object.values(TIPOS_INCIDENCIA).join(", ") +
          ".",
      ],
    };
  }
  const errores = [];
  const texto = String(body?.texto ?? "").trim();
  if (tipo === "otras") {
    if (!texto) errores.push("Escribe tu consulta (máximo 50 caracteres).");
    else if (texto.length > MAX_TEXTO_INCIDENCIA) {
      errores.push(
        `La consulta no puede superar los ${MAX_TEXTO_INCIDENCIA} caracteres.`,
      );
    }
  } else if (texto) {
    errores.push(
      "El texto solo se admite en «Otras consultas»; " +
        "para este tipo basta con elegirlo.",
    );
  }
  const contactoEmail = validarEmailContacto(body?.contacto_email);
  if (!contactoEmail) {
    errores.push("Escribe un correo de contacto válido.");
  }
  const contactoTelefono = validarTelefonoContacto(body?.contacto_telefono);
  if (!contactoTelefono) {
    errores.push(
      "Escribe un teléfono de contacto válido (9 dígitos, " +
        "con prefijo +34 si quieres).",
    );
  }
  if (errores.length) return { errores };
  return {
    tipo,
    texto: tipo === "otras" ? texto : null,
    contacto_email: contactoEmail,
    contacto_telefono: contactoTelefono,
  };
}
