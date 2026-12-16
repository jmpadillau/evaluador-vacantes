import { NextResponse } from "next/server";
import { z } from "zod";
import { puedeUsar, type Modo } from "@/lib/auth";
import { evaluarRequisitos, mensajeError } from "@/lib/ia";
import { leerPerfil } from "@/lib/perfil";
import { calcular, ESCALA, IDS, type DimensionId } from "@/lib/scoring";
import { citaExiste, quitarContacto } from "@/lib/verify";

export const maxDuration = 120;

const Entrada = z.object({
  modo: z.enum(["demo", "personal"]),
  requisitos: z.array(z.object({
    texto: z.string().max(600),
    dimension: z.enum(IDS as [DimensionId, ...DimensionId[]]),
    indispensable: z.boolean(),
  })).min(1).max(25),
});

export async function POST(req: Request) {
  const p = Entrada.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  const modo: Modo = p.data.modo;
  if (!(await puedeUsar(modo))) return NextResponse.json({ error: "Escribe la contraseña para continuar." }, { status: 401 });
  try {
    const original = await leerPerfil(modo);
    if (!original) return NextResponse.json({ error: "Todavía no has subido tu perfil." }, { status: 409 });
    const perfil = quitarContacto(original);
    const ia = await evaluarRequisitos(p.data.requisitos, perfil);

    const requisitos = p.data.requisitos.map((r, i) => {
      const e = ia.evaluaciones.find((x) => x.indice === i);
      const propuesto = e && (ESCALA as readonly number[]).includes(e.puntaje) ? e.puntaje : 0;
      if (propuesto === 0) {
        return { ...r, puntaje: 0, cita: "", explicacion: e?.explicacion ?? "La IA no devolvió una evaluación válida.", verificacion: "brecha" as const };
      }
      // Punto de verificación: sin cita real en el perfil, no hay puntos.
      if (!citaExiste(e!.cita, perfil)) {
        return { ...r, puntaje: 0, cita: e!.cita, explicacion: `La IA propuso ${propuesto} pts, pero la cita no existe en el perfil. ${e!.explicacion}`, verificacion: "no_verificada" as const };
      }
      return { ...r, puntaje: propuesto, cita: e!.cita, explicacion: e!.explicacion, verificacion: "verificada" as const };
    });

    return NextResponse.json({
      requisitos,
      recomendaciones: ia.recomendaciones.slice(0, 5),
      resultado: calcular(requisitos),
    });
  } catch (e) {
    return NextResponse.json({ error: mensajeError(e) }, { status: 502 });
  }
}
