import "server-only";
import { get, put } from "@vercel/blob";
import { PERFIL_DEMO } from "./demo";
import type { Modo } from "./auth";

const RUTA = "perfil/perfil.md";
export const hayAlmacen = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

export async function leerPerfil(modo: Modo): Promise<string | null> {
  if (modo === "demo") return PERFIL_DEMO;
  if (!hayAlmacen()) return null;
  const r = await get(RUTA, { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return await new Response(r.stream).text();
}

export async function guardarPerfil(texto: string) {
  await put(RUTA, texto, {
    access: "private",
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: "text/markdown; charset=utf-8",
  });
}
