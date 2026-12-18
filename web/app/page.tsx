"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { PERFIL_DEMO, VACANTES_EJEMPLO } from "@/lib/demo";
import type { Resultado, Veredicto } from "@/lib/scoring";

type Modo = "demo" | "personal";
type Req = {
  texto: string; indispensable: boolean; puntaje: number; cita: string; explicacion: string;
  verificacion: "verificada" | "no_verificada" | "brecha";
};
type Informe = {
  puesto: string; empresa: string; modalidad: string; textoVacante: string;
  requisitos: Req[]; recomendaciones: string[]; resultado: Resultado;
};

const PASOS = ["Vacante", "Extraer requisitos", "Evaluar y verificar citas", "Decisión humana", "Entrega"];
const TITULOS: Record<Veredicto, string> = {
  aplicar: "Afinidad alta: se recomienda aplicar",
  ajustar: "Afinidad media: aplicar ajustando CV y carta",
  no_recomendado: "Afinidad baja: no se recomienda aplicar",
  revisar: "Revisar: falta un requisito indispensable",
};
const DECISIONES = ["Aplicar", "Aplicar con ajustes", "Descartar"];
const fmt = (n: number) => n.toLocaleString("es-CR", { maximumFractionDigits: 2 });

async function pedir(url: string, cuerpo: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
  const d = await r.json().catch(() => ({ error: "El servidor no respondió correctamente." }));
  if (!r.ok) throw new Error(d.error || "Algo falló.");
  return d;
}

export default function Pagina() {
  const [modo, setModo] = useState<Modo>("demo");
  const [sesion, setSesion] = useState<{ sesion: boolean; configurada: boolean; demoLibre: boolean } | null>(null);
  const [clave, setClave] = useState("");
  const [perfil, setPerfil] = useState<{ almacen: boolean; existe: boolean } | null>(null);
  const [vacante, setVacante] = useState("");
  const [paso, setPaso] = useState(0);
  const [error, setError] = useState("");
  const [informe, setInforme] = useState<Informe | null>(null);
  const [decision, setDecision] = useState("");
  const [nota, setNota] = useState("");
  const caja = useRef<HTMLTextAreaElement>(null);
  const resultado = useRef<HTMLDivElement>(null);
  const [verPerfil, setVerPerfil] = useState(false);

  const cargarSesion = useCallback(async () => {
    const s = await fetch("/api/sesion").then((r) => r.json());
    setSesion(s);
    if (s.sesion) {
      const r = await fetch("/api/perfil");
      const d = await r.json();
      if (r.ok) setPerfil(d); else setError(d.error);
    } else setPerfil(null);
  }, []);
  useEffect(() => { cargarSesion(); }, [cargarSesion]);

  const reiniciar = () => { setInforme(null); setDecision(""); setNota(""); setError(""); setPaso(0); };
  const limpiar = () => {
    setVacante(""); reiniciar();
    window.scrollTo({ top: 0, behavior: "smooth" });
    caja.current?.focus({ preventScroll: true });
  };
  // Al terminar la evaluación, baja solo hasta el resultado.
  useEffect(() => {
    if (informe) resultado.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [informe]);

  async function entrar(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try { await pedir("/api/sesion", { contrasena: clave }); setClave(""); await cargarSesion(); }
    catch (x) { setError((x as Error).message); }
  }
  async function salir() {
    await fetch("/api/sesion", { method: "DELETE" }); reiniciar(); setModo("demo"); await cargarSesion();
  }
  async function subir(f: File | undefined) {
    if (!f) return;
    setError("");
    const r = await fetch("/api/perfil", { method: "PUT", body: await f.text() });
    if (!r.ok) return setError((await r.json()).error);
    await cargarSesion();
  }

  async function analizar() {
    reiniciar(); setPaso(1);
    try {
      const x = await pedir("/api/requisitos", { vacante, modo });
      setPaso(2);
      const y = await pedir("/api/evaluar", { modo, requisitos: x.requisitos });
      setInforme({ puesto: x.puesto, empresa: x.empresa, modalidad: x.modalidad, textoVacante: x.textoVacante, ...y });
      setPaso(3);
    } catch (e) { setError((e as Error).message); setPaso(0); }
  }

  function guardarPdf() {
    if (!informe) return;
    setPaso(5);
    // El navegador propone el título de la página como nombre del PDF.
    const empresa = /^no indicad/i.test(informe.empresa.trim()) || !informe.empresa.trim() ? informe.puesto : informe.empresa;
    const antes = document.title;
    document.title = `Afinia · Evaluador de vacantes_${empresa.replace(/[\\/:*?"<>|]+/g, " ").trim()}`;
    window.addEventListener("afterprint", () => { document.title = antes; }, { once: true });
    window.print();
  }

  function descargarParaSkill() {
    if (!informe) return;
    const i = informe;
    const md = [
      `# Evaluación Afinia: ${i.puesto}`, "",
      `- Empresa: ${i.empresa}`, `- Modalidad: ${i.modalidad}`,
      `- Afinidad: ${fmt(i.resultado.afinidad)}%`, `- Resultado: ${TITULOS[i.resultado.veredicto]}`,
      `- Decisión de la persona: ${decision}`, nota ? `- Nota de la persona: ${nota}` : "",
      "", "## Requisitos y evidencia",
      ...i.requisitos.map((r) => `- [${r.puntaje}] ${r.texto}${r.indispensable ? " (indispensable)" : ""}${r.verificacion === "verificada" ? ` | Evidencia: "${r.cita}"` : " | Sin evidencia verificada"}`),
      "", "## Ajustes sugeridos al CV", ...i.recomendaciones.map((r) => `- ${r}`),
      "", "## Vacante original", vacante, ...(i.textoVacante !== vacante ? ["", i.textoVacante] : []),
    ].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
    a.download = "evaluacion-afinia.md";
    a.click();
    URL.revokeObjectURL(a.href);
    setPaso(5);
  }

  const ocupado = paso === 1 || paso === 2;
  const necesitaClave = sesion && !sesion.sesion && (modo === "personal" || !sesion.demoLibre);
  const listo = sesion && !necesitaClave && (modo === "demo" || perfil?.existe);

  return (
    <main>
      <header>
        <div className="marca">
          <img src="/logo.png?v=2" alt="" width={52} height={52} />
          <div>
            <h1>Afinia</h1>
            <p>La IA lee, el código calcula y tú decides.</p>
          </div>
        </div>
        <div className="modos no-print">
          {(["demo", "personal"] as Modo[]).map((m) => (
            <button key={m} className={m === modo ? "activo" : ""} disabled={ocupado}
              onClick={() => { setModo(m); reiniciar(); }}>
              {m === "demo" ? "Demo" : "Personal"}
            </button>
          ))}
        </div>
      </header>

      <div className="pasos no-print">
        {PASOS.map((p, i) => (
          <div key={p} className={`paso ${i < paso ? "hecho" : i === paso ? "ahora" : ""}`}>
            <b>PASO {i + 1}</b>{p}
          </div>
        ))}
      </div>

      {necesitaClave && (
        <form className="card no-print" onSubmit={entrar}>
          <h2>Acceso privado</h2>
          {sesion.configurada ? (
            <>
              <input type="password" placeholder="Contraseña" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" />
              <div className="fila"><button className="principal" disabled={!clave}>Entrar</button></div>
            </>
          ) : (
            <p className="aviso">Para usar esta sección, crea la variable <code>APP_PASSWORD</code> en Vercel (Settings → Environment Variables) y vuelve a desplegar.</p>
          )}
          {error && <div className="error">{error}</div>}
        </form>
      )}

      {sesion && !necesitaClave && modo === "personal" && perfil && (
        <div className="card no-print">
          <h2>Tu perfil</h2>
          {!perfil.almacen ? <p className="aviso">Falta conectar un almacenamiento privado de Vercel Blob a este proyecto.</p> : (
            <>
              <p className="aviso" style={{ marginTop: 0 }}>{perfil.existe ? "Ya hay un perfil guardado en privado. Puedes reemplazarlo:" : "Sube tu archivo de perfil (.md o .txt). Se guarda en privado."}</p>
              <div className="fila">
                <input type="file" accept=".md,.txt,text/markdown,text/plain" onChange={(e) => subir(e.target.files?.[0])} />
                <button onClick={salir}>Cerrar sesión</button>
              </div>
            </>
          )}
        </div>
      )}

      {listo && modo === "demo" && (
        <div className="card no-print">
          <h2>Perfil</h2>
          <p className="aviso" style={{ marginTop: 0 }}>Afinia evalúa contra el perfil de un archivo .md. Cambia ese archivo y la app sirve para otra persona. En la Demo la carga está desactivada y se usa el perfil ficticio de Valeria Rojas.</p>
          <div className="fila">
            <input type="file" disabled aria-label="Cargar perfil (desactivado en la Demo)" />
            <button onClick={() => setVerPerfil(!verPerfil)} aria-expanded={verPerfil}>
              {verPerfil ? "Ocultar perfil" : "Ver perfil de Valeria Rojas (.md)"}
            </button>
          </div>
          {verPerfil && <pre className="md">{PERFIL_DEMO}</pre>}
        </div>
      )}

      {listo && (
        <div className="card no-print">
          <h2>Pega la vacante o su link</h2>
          <textarea ref={caja} value={vacante} disabled={ocupado} onChange={(e) => setVacante(e.target.value)}
            placeholder="Pega el link de la oferta, o su texto: puesto, requisitos, deseables…" />
          <div className="fila">
            <span className="etq">Ejemplos:</span>
            {VACANTES_EJEMPLO.map((v) => (
              <button key={v.nombre} className="chip" disabled={ocupado} onClick={() => { setVacante(v.texto); reiniciar(); }}>{v.nombre}</button>
            ))}
          </div>
          <div className="fila">
            <button className="principal" disabled={ocupado || !vacante.trim()} onClick={analizar}>
              {paso === 1 ? "Leyendo la vacante…" : paso === 2 ? "Comparando con el perfil…" : "Evaluar afinidad"}
            </button>
            <button disabled={ocupado || (!vacante && !informe && !error)} onClick={limpiar}>Limpiar</button>
            {modo === "demo" && <span className="etq">Perfil ficticio: Valeria Rojas Demo</span>}
          </div>
          {error && <div className="error">{error}</div>}
        </div>
      )}

      {informe && (
        <>
          <div className="card" ref={resultado} style={{ scrollMarginTop: 12 }}>
            <h2>{informe.puesto}</h2>
            <p className="aviso" style={{ margin: "-6px 0 14px" }}>{informe.empresa} · {informe.modalidad}</p>
            <div className={`veredicto v-${informe.resultado.veredicto}`}>
              <div className="num">{fmt(informe.resultado.afinidad)}%</div>
              <div>
                <strong>{TITULOS[informe.resultado.veredicto]}</strong>
                {informe.resultado.faltanIndispensables.length > 0 && (
                  <ul>{informe.resultado.faltanIndispensables.map((t, i) => <li key={i}>{t}</li>)}</ul>
                )}
              </div>
            </div>
            {informe.resultado.dimensiones.map((d) => (
              <div className="dim" key={d.id}>
                <span>{d.nombre}</span>
                <div className="barra"><i style={{ width: `${d.promedio ?? 0}%` }} /></div>
                <span>{d.promedio === null ? "no se pide" : `${fmt(d.promedio)} pts · ${fmt(d.pesoAplicado * 100)}%`}</span>
              </div>
            ))}
          </div>

          <div className="card">
            <h2>Requisito por requisito</h2>
            {informe.requisitos.map((r, i) => (
              <div className="req" key={i}>
                <div className={`pts p${r.puntaje}`}>{r.puntaje}</div>
                <div>
                  <h3>{r.texto}<span className="tag">{r.indispensable ? "indispensable" : "deseable"}</span></h3>
                  <p>{r.explicacion}</p>
                  {r.verificacion === "verificada" && <blockquote>✓ Verificado en el perfil: “{r.cita}”</blockquote>}
                  {r.verificacion === "no_verificada" && <blockquote>⚠ Cita no encontrada en el perfil: “{r.cita}”</blockquote>}
                </div>
              </div>
            ))}
          </div>

          {informe.recomendaciones.length > 0 && (
            <div className="card">
              <h2>Ajustes sugeridos al CV</h2>
              <ol className="recs">{informe.recomendaciones.map((r, i) => <li key={i}>{r}</li>)}</ol>
            </div>
          )}

          <div className="card decision no-print">
            <h2>Tu decisión</h2>
            <div className="fila" style={{ marginTop: 0 }}>
              {DECISIONES.map((d) => (
                <button key={d} className={d === decision ? "elegida" : ""} onClick={() => { setDecision(d); setPaso(4); }}>{d}</button>
              ))}
            </div>
            <textarea className="nota" placeholder="Nota opcional: por qué decides esto" value={nota} onChange={(e) => setNota(e.target.value)} />
            <div className="fila">
              <button className="principal" disabled={!decision} onClick={guardarPdf}>Guardar informe en PDF</button>
              <button disabled={!decision || decision === "Descartar"} onClick={descargarParaSkill}>Descargar para la skill de CV y carta</button>
              <button disabled={decision !== "Descartar"} onClick={limpiar}>Nueva evaluación</button>
            </div>
            {!decision && <p className="aviso">La entrega se habilita cuando tomas la decisión.</p>}
            {decision === "Descartar" && <p className="aviso">Descartaste esta vacante, así que no hay CV ni carta que preparar. Puedes guardar el informe en PDF y, cuando quieras, pulsar Nueva evaluación para empezar de nuevo.</p>}
          </div>
          {decision && (
            <div className="card solo-print"><h2>Decisión: {decision}</h2>{nota && <p>{nota}</p>}</div>
          )}
        </>
      )}
    </main>
  );
}
