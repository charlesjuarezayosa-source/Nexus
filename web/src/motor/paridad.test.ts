// Paridad del motor TS con orientador.js: mismas entradas, mismas salidas en cada paso.
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { Orientador, type Modelo } from "./orientador.ts";
import type { Antecedentes, Estado } from "./tipos.ts";

const Original = createRequire(import.meta.url)("../../../orientador.js") as typeof Orientador;

type Entrada = [text: string, pick?: string, model?: Modelo];

const claves = Object.keys(Original.etapas);
const ejemplos = Object.values(Original.etapas).flatMap(p => p.ejemplos.split("|"));
const nombres = Object.values(Original.etapas).map(p => p.nombre);
const frases = [
 "Ayuda", "No sé qué hacer", "No sé", "El cliente aún no responde", "Mi proyecto está paralizado",
 "Quiero construir una clínica y estoy esperando cotizaciones de estructuras", "Estoy cotizando un estudio de suelos",
 "Me aprobaron el anteproyecto y estoy esperando la licencia", "Ya tenemos la licencia y ahora estamos comparando ofertas",
 "Estamos coordinando los planos de estructuras y hay interferencias con las instalaciones.",
 "Ya firmamos el contrato y vamos a empezar la obra", "La obra ya arrancó, pero no tenemos equipos", "Estamos en pruebas",
 "Ingresamos el anteproyecto a revisión municipal y estamos esperando una respuesta.", "No, aún no nos responden",
 "Tengo tres cotizaciones de suelos y una no indica si incluye la reposición", "Ahora estamos coordinando los planos de estructuras",
 "Planos de estructuras y memoria de cimentación", "Tenemos la licencia pendiente, comparamos ofertas y coordinamos planos.",
 "Recibimos el acta de observaciones del revisor sobre el anteproyecto", "Estamos en etapa de diseño", "Estamos desarrollando una app",
 "Estamos iniciando un proyecto", "Aún no iniciamos la obra", "Terminé el diseño, ahora estamos en obra",
 "Sí", "No", "Aún no", "Por confirmar", "Tal vez", "claro", "ya tenemos", "todos confirmaron", "no lo hemos firmado",
 "Tercero o aprobación", "Información técnica", "Costo o recursos", "Plazo o acceso", "Sin bloqueo", "nada", "ninguno", "todo en orden",
 "Falta presupuesto para estructuras", "Falta presupuesto para instalaciones", "Falta presupuesto", "x", "", "   ", "lluvia intensa",
 "Revisar el hito", "Corrijo el hito: No", "Corrijo el hito: Sí", "actualizo el hito por confirmar", "Otra restricción",
 "agregar otra restricción", "¿Qué más puedo preparar?", "más ideas", "Finalizar orientación por ahora", "Finalizar orientación",
 "guardar y salir", "Retomar este frente", "reabrir", "ya no tengo más restricciones", "ya termine con todas las restricciones",
 "No he resuelto todas las restricciones", "ya resolví la restricción", "resolvimos el bloqueo de presupuesto",
 "ya puedo continuar y marcar como completado", "Revisar cierre", "Confirmo cierre", "Sí, el responsable validó el hito",
 "el responsable ha validado el hito y las evidencias", "Aún falta la validación", "Declaro resuelta una restricción",
];
const opciones = [
 ...claves, "si", "no", "duda", "pausar", "cerrar", "otro", "revisar", "mas", "reabrir", "responsable", "pendiente",
 "b-0", "b-1", "b-2", "b-3", "b-4", "validar-cierre", "pendiente-cierre", "resolver-todas", "resolver-una",
 "resolver-1", "resolver-2", "resolver-99", "hito-si", "hito-no", "hito-?",
];
const antecedentes: Antecedentes = {
 entries: [...ejemplos.slice(0, 60), ...frases.slice(0, 30)].map((t, i, all) => ({
  a: ["", "A" + i, t, all[(i + 7) % all.length], all[(i + 13) % all.length]],
 })),
};

let pasos = 0, secuencias = 0;
const alcanzados = new Set<string>();

function igual(a: Estado, b: Estado) {
 // toStrictEqual más el JSON: también se comprueba el orden de claves y elementos.
 expect(b).toStrictEqual(a);
 expect(JSON.stringify(b)).toBe(JSON.stringify(a));
 expect(Orientador.plan(b)).toStrictEqual(Original.plan(a));
 expect(Orientador.referencias(b, antecedentes)).toStrictEqual(Original.referencias(a, antecedentes));
 expect(Orientador.referencias(b, null)).toStrictEqual(Original.referencias(a, null));
 expect(Orientador.estadoTexto(b)).toBe(Original.estadoTexto(a));
 expect(b.restrictions.map(Orientador.restriccionTexto)).toStrictEqual(a.restrictions.map(Original.restriccionTexto));
}

// Cada motor avanza sobre su propio estado. `siguiente` puede elegir según las opciones ofrecidas.
function recorrer(largo: number, siguiente: (i: number, s: Estado) => Entrada) {
 let a = Original.inicial(), b = Orientador.inicial();
 igual(a, b);
 secuencias++;
 for (let i = 0; i < largo; i++) {
  const [text, pick, model] = siguiente(i, a);
  a = Original.paso(a, text, pick, model);
  b = Orientador.paso(b, text, pick, model);
  igual(a, b);
  pasos++;
  alcanzados.add(a.step).add(a.status);
 }
}
const guion = (...entradas: Entrada[]) => recorrer(entradas.length, i => entradas[i]);

function azar(semilla: number) {
 return () => {
  semilla = (semilla + 0x6d2b79f5) | 0;
  let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
 };
}

const diseno: Entrada[] = [["Tenemos la licencia pendiente, comparamos ofertas y coordinamos planos."], ["Diseño y coordinación técnica", "diseno"], ["Sí", "si"]];
const recorrido: Entrada[] = [["Costo o recursos", "b-2"], ["Sí", "responsable"], ["Revisar el hito", "revisar"], ["Sí", "si"], ["¿Qué más puedo preparar?", "mas"], ["Otra restricción", "otro"], ["Tercero o aprobación", "b-0"], ["Aún no", "pendiente"]];
const cierre: Entrada[] = [["Sin bloqueo", "b-4"], ["Revisar cierre", "cerrar"], ["Sí, el responsable validó el hito", "validar-cierre"]];

describe("paridad con orientador.js", () => {
 it("etapas y ranking", () => {
  expect(JSON.stringify(Orientador.etapas)).toBe(JSON.stringify(Original.etapas));
  for (const t of [...ejemplos, ...frases, ...nombres]) {
   for (const v of [t, "ahora " + t, "Estamos " + t + " pero " + frases[t.length % frases.length]]) {
    expect(Orientador.rank(v)).toStrictEqual(Original.rank(v));
   }
  }
 });

 it("cada ejemplo, frase y nombre como primer turno y seguido de respuestas", () => {
  for (const t of [...ejemplos, ...frases, ...nombres]) {
   guion([t], ["Sí"], ["Falta información técnica"], ["Por confirmar"], ["Revisar cierre"]);
  }
 }, 120000);

 it("diálogos de test.mjs", () => {
  guion(["Ingresamos el anteproyecto a revisión municipal y estamos esperando una respuesta."], ["No, aún no nos responden"], ["Tercero o aprobación", "b-0"], ["Aún no", "pendiente"]);
  guion(["Ingresamos el anteproyecto a revisión municipal y estamos esperando una respuesta."], ["Sí"]);
  guion(["Tengo tres cotizaciones de suelos y una no indica si incluye la reposición"], ["Ahora estamos coordinando los planos de estructuras"], ["Presupuesto y planificación", "costos"]);
  guion(["Estudios y levantamientos", "estudios", { etapa: "ofertas" }], ["No sé"], ["Por confirmar", "duda", { hito: "si" }]);
  guion(...diseno, ...recorrido, ["ya termine con todas las restricciones"], ["ya puedo continuar y marcar como completado"], ["Sí, el responsable validó el hito", "validar-cierre"]);
  guion(...diseno, ...[[2, "responsable"], [0, "pendiente"], [1, "responsable"]].flatMap(([k, ans]): Entrada[] => [["Otra restricción", "otro"], ["x", "b-" + k], [ans === "responsable" ? "Sí" : "Aún no", String(ans)]]), ["Sin bloqueo", "b-4"], ["Revisar cierre", "cerrar"]);
  for (const r of ["no", "duda"]) guion(["Diseño y coordinación técnica", "diseno"], [r === "no" ? "No" : "Por confirmar", r], ["Sin bloqueo", "b-4"], ["Revisar cierre", "cerrar"], ["Confirmo cierre", "validar-cierre"], ["Finalizar orientación", "pausar"]);
  guion(["Diseño y coordinación técnica", "diseno"], ["ya termine con todas las restricciones"], ["ya puedo continuar y marcar como completado"]);
  guion(...diseno, ["Costo o recursos", "b-2"], ["Sí", "responsable"], ["Licitación y comparación de ofertas", "ofertas"], ["No", "no"], ["Sin bloqueo", "b-4"], ["Diseño y coordinación técnica", "diseno"]);
  guion(...diseno, ["Sin bloqueo", "b-4"], ...Array.from({ length: 12 }, (): Entrada[] => [["Revisar el hito", "revisar"], ["Sí", "si"]]).flat(), ["Revisar el hito", "revisar"], ["No", "no"]);
  guion(...diseno, ...cierre, ["Otra restricción", "otro"], ["Falta presupuesto", "b-2"]);
  guion(...diseno, ["Sin bloqueo", "b-4"], ["Revisar cierre", "cerrar"], ["No", "", { hito: "si", etapa: "obra", tarea: "Iniciar obra", pregunta: "¿Comenzamos?" }]);
  guion(...diseno, ["Falta presupuesto para estructuras"], ["Sí", "responsable"], ["Falta presupuesto para instalaciones"], ["Por confirmar", "duda"], ["Revisar cierre", "cerrar"], ["Declaro resuelta una restricción", "resolver-1"]);
  guion(...diseno, ["Costo o recursos", "b-2"], ["Sí", "responsable"], ["No he resuelto todas las restricciones"], ["Corrijo el hito: No"]);
  guion(["Permisos y revisión del expediente", "permisos"], ["No", "no"], ["Sin bloqueo", "b-4"], ["Revisar cierre", "cerrar"], ["Aún falta la validación", "pendiente-cierre"]);
  guion(...diseno, ["Costo o recursos", "b-2"], ["Finalizar orientación por ahora", "pausar"], ["Retomar este frente", "reabrir"]);
  guion(...diseno, ["Sin bloqueo", "b-4"], ["¿Qué más puedo preparar?", "mas"], ["¿Qué más puedo preparar?"]);
  for (const [key, p] of Object.entries(Original.etapas)) {
   const gate = ["permisos", "obra"].includes(key) ? "no" : "si";
   guion([p.nombre, key], [gate === "si" ? "Sí" : "No", gate], ...cierre, ["Reabrir este frente", "reabrir"]);
  }
  guion(...diseno, ...recorrido, ...["si", "si", "si", "no", "duda"].flatMap((r): Entrada[] => [["Revisar el hito", "revisar"], [r === "si" ? "Sí" : r === "no" ? "No" : "Por confirmar", r]]), ["Revisar el hito", "revisar"], ["ya termine con todas las restricciones"], ["ya puedo continuar y marcar como completado"], ["Revisar el hito", "revisar"], ["Sí", "si"], ...cierre.slice(1));
 }, 120000);

 it("secuencias pseudoaleatorias con semilla fija", () => {
  const r = azar(20261223);
  const uno = <T>(lista: T[]) => lista[Math.floor(r() * lista.length)];
  const todo = [...ejemplos, ...frases, ...nombres];
  for (let n = 0; n < 600; n++) {
   recorrer(25, (_, s): Entrada => {
    const x = r();
    // Pulsar una opción ofrecida permite llegar a cierres y restricciones.
    if (x < 0.4 && s.options.length) { const [pick, label] = uno(s.options); return [label, pick]; }
    if (x < 0.5) return [uno(todo), uno(opciones)];
    if (x < 0.57) return [uno(todo), "", { etapa: uno([...claves, "inventada", ""]) }];
    if (x < 0.64) return [uno(todo) + uno([", ", " y ", "; ", " pero ahora "]) + uno(todo)];
    if (x < 0.82) return [uno(frases)];
    return [uno(todo)];
   });
  }
 }, 600000);

 it("resumen", () => {
  expect(secuencias).toBeGreaterThan(850);
  // La comparación solo vale si las secuencias recorren todos los pasos y situaciones.
  for (const v of ["gate", "block", "dependency", "followup", "closure", "terminal", "identify", "en_curso", "pendiente_validacion", "pausado", "cerrado"]) {
   expect(alcanzados).toContain(v);
  }
  console.log(`Paridad: ${secuencias} secuencias, ${pasos} pasos comparados.`);
 });
});
