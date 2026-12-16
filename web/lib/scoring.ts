// El porcentaje lo calcula este código, nunca la IA.
export const DIMENSIONES = {
  tecnico: { nombre: "Requisitos técnicos y herramientas", peso: 0.3 },
  experiencia: { nombre: "Experiencia funcional y dominio", peso: 0.3 },
  formacion: { nombre: "Formación académica e idiomas", peso: 0.15 },
  blandas: { nombre: "Competencias y habilidades blandas", peso: 0.15 },
  contexto: { nombre: "Contexto / deseables", peso: 0.1 },
} as const;

export type DimensionId = keyof typeof DIMENSIONES;
export const IDS = Object.keys(DIMENSIONES) as DimensionId[];
export const ESCALA = [0, 50, 75, 100] as const;

export type Calificado = {
  texto: string;
  dimension: DimensionId;
  indispensable: boolean;
  puntaje: number;
};

export type Veredicto = "aplicar" | "ajustar" | "no_recomendado" | "revisar";

export type Resultado = {
  afinidad: number;
  veredicto: Veredicto;
  faltanIndispensables: string[];
  dimensiones: {
    id: DimensionId;
    nombre: string;
    pesoBase: number;
    pesoAplicado: number;
    promedio: number | null;
  }[];
};

export function calcular(reqs: Calificado[]): Resultado {
  if (reqs.length === 0) throw new Error("No hay requisitos para calcular");

  const promedios = IDS.map((id) => {
    const de = reqs.filter((r) => r.dimension === id);
    return de.length ? de.reduce((s, r) => s + r.puntaje, 0) / de.length : null;
  });
  // Si la vacante no menciona una dimensión, su peso se reparte entre las demás.
  const pesoPresente = IDS.reduce(
    (s, id, i) => s + (promedios[i] === null ? 0 : DIMENSIONES[id].peso), 0);

  const dimensiones = IDS.map((id, i) => ({
    id,
    nombre: DIMENSIONES[id].nombre,
    pesoBase: DIMENSIONES[id].peso,
    pesoAplicado: promedios[i] === null ? 0 : DIMENSIONES[id].peso / pesoPresente,
    promedio: promedios[i],
  }));

  const bruto = dimensiones.reduce((s, d) => s + d.pesoAplicado * (d.promedio ?? 0), 0);
  const afinidad = Math.round((bruto + Number.EPSILON) * 100) / 100;
  const faltanIndispensables = reqs
    .filter((r) => r.indispensable && r.puntaje === 0)
    .map((r) => r.texto);

  let veredicto: Veredicto;
  // Menos de 70 es "no recomendado". La regla de descarte frena los puntajes que sí pasarían.
  if (afinidad < 70) veredicto = "no_recomendado";
  else if (faltanIndispensables.length) veredicto = "revisar";
  else if (afinidad >= 85) veredicto = "aplicar";
  else veredicto = "ajustar";

  return { afinidad, veredicto, faltanIndispensables, dimensiones };
}
