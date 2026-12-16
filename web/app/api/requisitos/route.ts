import { NextResponse } from "next/server";
import { puedeUsar, type Modo } from "@/lib/auth";
import { extraerRequisitos, mensajeError } from "@/lib/ia";
import { esEnlace, leerEnlace, recortarLinkedIn, ErrorEnlace } from "@/lib/enlace";

export const maxDuration = 120;

export async function POST(req: Request) {
  const { vacante, modo } = await req.json().catch(() => ({}));
  const m: Modo = modo === "personal" ? "personal" : "demo";
  if (!(await puedeUsar(m))) return NextResponse.json({ error: "Escribe la contraseña para continuar." }, { status: 401 });
  if (typeof vacante !== "string" || !vacante.trim()) return NextResponse.json({ error: "Pega el texto de la vacante." }, { status: 400 });
  const pegado = recortarLinkedIn(vacante);
  if (pegado.length > 40_000) return NextResponse.json({ error: "El texto es demasiado largo (máximo 40.000 caracteres)." }, { status: 400 });
  try {
    const texto = esEnlace(vacante) ? await leerEnlace(vacante) : pegado;
    const x = await extraerRequisitos(texto);
    if (!x.esVacante || x.requisitos.length === 0) {
      return NextResponse.json({ error: "Ese texto no parece una oferta laboral con requisitos. No voy a inventar un puntaje." }, { status: 422 });
    }
    return NextResponse.json({ ...x, textoVacante: texto, requisitos: x.requisitos.slice(0, 25) });
  } catch (e) {
    if (e instanceof ErrorEnlace) return NextResponse.json({ error: e.message }, { status: 422 });
    return NextResponse.json({ error: mensajeError(e) }, { status: 502 });
  }
}
