import { NextResponse } from "next/server";
import { puedeUsar, type Modo } from "@/lib/auth";
import { extraerRequisitos, mensajeError } from "@/lib/ia";

export const maxDuration = 120;

export async function POST(req: Request) {
  const { vacante, modo } = await req.json().catch(() => ({}));
  const m: Modo = modo === "personal" ? "personal" : "demo";
  if (!(await puedeUsar(m))) return NextResponse.json({ error: "Escribe la contraseña para continuar." }, { status: 401 });
  if (typeof vacante !== "string" || !vacante.trim()) return NextResponse.json({ error: "Pega el texto de la vacante." }, { status: 400 });
  if (vacante.length > 40_000) return NextResponse.json({ error: "El texto es demasiado largo (máximo 40.000 caracteres)." }, { status: 400 });
  try {
    const x = await extraerRequisitos(vacante);
    if (!x.esVacante || x.requisitos.length === 0) {
      return NextResponse.json({ error: "Ese texto no parece una oferta laboral con requisitos. No voy a inventar un puntaje." }, { status: 422 });
    }
    return NextResponse.json({ ...x, requisitos: x.requisitos.slice(0, 25) });
  } catch (e) {
    return NextResponse.json({ error: mensajeError(e) }, { status: 502 });
  }
}
