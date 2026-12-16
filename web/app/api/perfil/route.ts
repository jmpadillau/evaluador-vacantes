import { NextResponse } from "next/server";
import { conSesion } from "@/lib/auth";
import { guardarPerfil, hayAlmacen, leerPerfil } from "@/lib/perfil";

export async function GET() {
  if (!(await conSesion())) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  if (!hayAlmacen()) return NextResponse.json({ almacen: false, existe: false });
  try {
    return NextResponse.json({ almacen: true, existe: !!(await leerPerfil("personal")) });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "No pude leer el almacenamiento privado." }, { status: 502 });
  }
}

export async function PUT(req: Request) {
  if (!(await conSesion())) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  if (!hayAlmacen()) return NextResponse.json({ error: "Falta conectar Vercel Blob." }, { status: 409 });
  const texto = await req.text();
  if (texto.trim().length < 100 || texto.length > 200_000) {
    return NextResponse.json({ error: "El archivo debe ser texto (.md o .txt) de entre 100 y 200.000 caracteres." }, { status: 400 });
  }
  try {
    await guardarPerfil(texto);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "No pude guardar en el almacenamiento privado." }, { status: 502 });
  }
}
