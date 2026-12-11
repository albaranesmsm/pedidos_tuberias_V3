// Puerto fiel de las validaciones de core.py (versión Streamlit).
// Los mensajes de error en español son exactamente los mismos.

/** Normaliza un código: sin espacios extremos y en mayúsculas. */
export function normalizeCode(value) {
  return String(value ?? "").trim().toUpperCase();
}

/** Normaliza un correo electrónico para compararlo y guardarlo. */
export function normalizeEmail(value) {
  return String(value ?? "").trim().toLowerCase();
}

/**
 * Valida un almacén (dirección). El código ya debe venir normalizado,
 * igual que en core.py, donde save_direccion normaliza antes de validar.
 */
export function validateDireccion(codigo, descripcion) {
  const errores = [];
  if (!/^\d{4}$/.test(codigo ?? "")) {
    errores.push("El código de almacén debe tener exactamente 4 dígitos.");
  }
  if (!String(descripcion ?? "").trim()) {
    errores.push("La descripción del almacén es obligatoria.");
  }
  return errores;
}

/**
 * Valida un material. Recibe un objeto con codigo (ya normalizado),
 * descripcion, proveedor, multiplo, maximo y almacenes (lista de códigos).
 */
export function validateMaterial({ codigo, descripcion, proveedor, multiplo, maximo, almacenes }) {
  const errores = [];
  if (!codigo) {
    errores.push("El código de material es obligatorio.");
  }
  if (!String(descripcion ?? "").trim()) {
    errores.push("La descripción del material es obligatoria.");
  }
  if (!String(proveedor ?? "").trim()) {
    errores.push("El proveedor es obligatorio.");
  }
  if (multiplo < 1) {
    errores.push("El múltiplo debe ser al menos 1.");
  }
  if (maximo < 1) {
    errores.push("El máximo debe ser al menos 1.");
  } else if (multiplo >= 1 && maximo < multiplo) {
    errores.push("El máximo no puede ser menor que el múltiplo.");
  }
  if (!almacenes || almacenes.length === 0) {
    errores.push("Selecciona al menos un almacén permitido.");
  }
  return errores;
}

/** Valida la cantidad pedida frente al múltiplo y el máximo del material. */
export function validateCantidad(cantidad, multiplo, maximo) {
  const errores = [];
  if (multiplo < 1 || maximo < multiplo) {
    return [
      "El material está mal configurado: revisa múltiplo y máximo en el panel de administración.",
    ];
  }
  if (cantidad < multiplo) {
    errores.push(`La cantidad mínima es ${multiplo}.`);
  }
  if (cantidad > maximo) {
    errores.push(`La cantidad máxima permitida es ${maximo}.`);
  }
  if (cantidad % multiplo !== 0) {
    errores.push(`La cantidad debe ser múltiplo de ${multiplo}.`);
  }
  return errores;
}
