// Si lo pegado es solo un link, se descarga la página y se saca el texto de la oferta.
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export class ErrorEnlace extends Error {}
const AYUDA = "Abre la oferta, copia la descripción y los requisitos, y pega ese texto aquí.";

const LINKEDIN = "LinkedIn no permite que las apps lean sus ofertas. Ábrela, dale a “… más”, selecciona todo (Ctrl+A), copia (Ctrl+C) y pégalo aquí: yo saco la sección “Acerca del empleo”.";

export function esLinkedIn(host: string) {
  return /(^|\.)(linkedin\.com|lnkd\.in)$/i.test(host);
}

// Si se pegó la página entera de LinkedIn, deja el encabezado cercano y la sección del empleo.
export function recortarLinkedIn(t: string) {
  const inicio = t.search(/Acerca del empleo|About the job/i);
  if (inicio < 0) return t;
  const resto = t.slice(inicio);
  const fin = resto.search(/Acerca de la empresa|About the company|Crear alerta de empleo|Set alert for similar jobs|Más empleos|More jobs/i);
  return t.slice(Math.max(0, inicio - 500), inicio) + (fin < 0 ? resto : resto.slice(0, fin));
}

export function esEnlace(t: string) {
  return /^https?:\/\/\S+$/i.test(t.trim());
}

export function ipPrivada(ip: string) {
  if (isIP(ip) === 6) return !/^[23]/.test(ip); // solo IPv6 global unicast
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19));
}

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", uuml: "ü", Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ" };

export function htmlATexto(html: string) {
  return html
    .replace(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi, (_, j) => (/JobPosting/.test(j) ? `\n${j}\n` : " "))
    .replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(x?)([0-9a-f]+);/gi, (m, x, n) => { const c = parseInt(n, x ? 16 : 10); return c <= 0x10ffff ? String.fromCodePoint(c) : m; })
    .replace(/&(\w+);/g, (m, e) => ENTIDADES[e] ?? m)
    .replace(/[^\S\n]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

export async function leerEnlace(enlace: string) {
  let url = new URL(enlace.trim());
  for (let salto = 0; salto < 5; salto++) {
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port) throw new ErrorEnlace(`Ese link no es válido. ${AYUDA}`);
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (esLinkedIn(host)) throw new ErrorEnlace(LINKEDIN);
    const ips = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
    if (!ips.length || ips.some((x) => ipPrivada(x.address))) throw new ErrorEnlace(`No pude abrir ese link. ${AYUDA}`);
    const r = await fetch(url, {
      redirect: "manual", signal: AbortSignal.timeout(15_000),
      headers: { "user-agent": "Mozilla/5.0 (compatible; Afinia/1.0)", accept: "text/html", "accept-language": "es-CR,es;q=0.9,en;q=0.8" },
    }).catch(() => null);
    if (!r) throw new ErrorEnlace(`El sitio no respondió. ${AYUDA}`);
    const destino = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && destino) { url = new URL(destino, url); continue; }
    if (!r.ok || !/text\/(html|plain)/i.test(r.headers.get("content-type") ?? "") || !r.body) throw new ErrorEnlace(`Ese sitio no me dejó leer la oferta (${r.status}). ${AYUDA}`);
    const partes: Uint8Array[] = []; let total = 0;
    for await (const p of r.body as unknown as AsyncIterable<Uint8Array>) {
      partes.push(p); total += p.length;
      if (total > 3_000_000) throw new ErrorEnlace(`Esa página es demasiado grande. ${AYUDA}`);
    }
    const texto = htmlATexto(Buffer.concat(partes).toString("utf8")).slice(0, 40_000);
    if (texto.length < 200) throw new ErrorEnlace(`Esa página no trae el texto de la oferta. ${AYUDA}`);
    return texto;
  }
  throw new ErrorEnlace(`Ese link redirige demasiadas veces. ${AYUDA}`);
}
