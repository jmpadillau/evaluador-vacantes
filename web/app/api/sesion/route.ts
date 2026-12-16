import { NextResponse } from "next/server";
import { COOKIE, contrasenaCorrecta, conSesion, hayContrasena, tokenSesion } from "@/lib/auth";

export async function GET() {
  return NextResponse.json({
    sesion: await conSesion(),
    configurada: hayContrasena(),
    demoLibre: process.env.VERCEL_ENV !== "production",
  });
}

export async function POST(req: Request) {
  const { contrasena } = await req.json().catch(() => ({}));
  if (!hayContrasena()) return NextResponse.json({ error: "Todavía no has definido APP_PASSWORD en Vercel." }, { status: 409 });
  if (typeof contrasena !== "string" || !contrasenaCorrecta(contrasena)) {
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "Contraseña incorrecta." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, tokenSesion(), {
    httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production",
    path: "/", maxAge: 60 * 60 * 12,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE);
  return res;
}
