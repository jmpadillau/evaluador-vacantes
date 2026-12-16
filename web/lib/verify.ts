// Comprueba que la cita que da la IA exista de verdad en el perfil.
export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function citaExiste(cita: string, perfil: string): boolean {
  const c = normalizar(cita);
  if (c.length < 6) return false;
  // Coincidencia de palabras completas, dentro de una misma línea del perfil.
  return perfil.split("\n").some((linea) => ` ${normalizar(linea)} `.includes(` ${c} `));
}

/** Quita correo y teléfono antes de enviar el perfil al proveedor de IA. */
export function quitarContacto(s: string): string {
  return s
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[correo oculto]")
    .replace(/\+\d{1,3}[\s().-]*\d{4}[\s.-]*\d{4}\b/g, "[teléfono oculto]");
}
