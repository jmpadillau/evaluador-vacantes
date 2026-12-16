import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const COOKIE = "afinia_sesion";
const clave = () => process.env.APP_PASSWORD || "";
export const hayContrasena = () => clave().length > 0;
export const tokenSesion = () => createHmac("sha256", clave()).update("afinia-sesion-v1").digest("hex");

function igual(a: string, b: string) {
  const x = createHmac("sha256", "cmp").update(a).digest();
  const y = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(x, y);
}
export const contrasenaCorrecta = (intento: string) => hayContrasena() && igual(intento, clave());

export async function conSesion() {
  if (!hayContrasena()) return false;
  const v = (await cookies()).get(COOKIE)?.value;
  return !!v && igual(v, tokenSesion());
}

export type Modo = "demo" | "personal";

/** Personal siempre exige contraseña. Demo la exige en producción. */
export async function puedeUsar(modo: Modo) {
  if (await conSesion()) return true;
  return modo === "demo" && process.env.VERCEL_ENV !== "production";
}
