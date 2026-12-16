import { test } from "node:test";
import assert from "node:assert/strict";
import { calcular, type Calificado, type DimensionId } from "../lib/scoring.ts";
import { citaExiste, quitarContacto } from "../lib/verify.ts";

const r = (dimension: DimensionId, puntaje: number, indispensable = false): Calificado =>
  ({ texto: `${dimension}-${puntaje}`, dimension, puntaje, indispensable });

test("ejemplo del documento de Mau: 96,25", () => {
  const x = calcular([r("tecnico",100), r("experiencia",100), r("formacion",80), r("blandas",95), r("contexto",100)]);
  assert.equal(x.afinidad, 96.25);
  assert.equal(x.veredicto, "aplicar");
});
test("inglés C1 indispensable en 0: 91,75 pero va a revisión", () => {
  const x = calcular([r("tecnico",100), r("experiencia",100), r("formacion",100), r("formacion",0,true), r("blandas",95), r("contexto",100)]);
  assert.equal(x.afinidad, 91.75);
  assert.equal(x.veredicto, "revisar");
});
test("bandas", () => {
  assert.equal(calcular([r("tecnico",75)]).veredicto, "ajustar");
  assert.equal(calcular([r("tecnico",50)]).veredicto, "no_recomendado");
  assert.equal(calcular([r("tecnico",0)]).afinidad, 0);
});
test("dimensión ausente redistribuye el peso", () => {
  assert.equal(calcular([r("tecnico",100), r("experiencia",50)]).afinidad, 75);
});
test("afinidad baja con indispensables faltantes: no recomendado", () => {
  assert.equal(calcular([r("tecnico",0,true), r("experiencia",50)]).veredicto, "no_recomendado");
});
test("sin requisitos no inventa un puntaje", () => {
  assert.throws(() => calcular([]));
});
test("citas", () => {
  const p = "Perfil\n- Desarrollé tableros en Power BI (DAX) para RR. HH.\n- Inglés (B2).";
  assert.ok(citaExiste("desarrolle tableros en Power BI (DAX)", p));
  assert.ok(citaExiste("Inglés (B2)", p));
  assert.ok(!citaExiste("Inglés (C1)", p));
  assert.ok(!citaExiste("Certificación PMP vigente", p));
  assert.ok(!citaExiste("", p));
});
test("oculta contacto sin dañar fechas", () => {
  const s = quitarContacto("Tel +506 8888 1234 | ana.perez@correo.com | 2007-2009");
  assert.ok(!s.includes("8888") && !s.includes("@"));
  assert.ok(s.includes("2007-2009"));
});
