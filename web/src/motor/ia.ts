// Aplica un turno de la IA sobre el estado del motor, para guardar y retomar igual que siempre.
import { Orientador } from "./orientador.ts";
import type { Estado } from "./tipos.ts";
import type { PeticionIA, TurnoIA } from "../datos/contratos.ts";

// Compara bloqueos sin tildes ni puntuación y sin el formato con que se muestran en pantalla.
const plano = (s: string) => s.replace(/^(Otra restricción · )+/, "").split(" — ")[0]!
  .normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();
// Todos los bloqueos sin resolver, sean del frente actual o de otro.
const pendientes = (s: Estado) => [...new Set([s, ...Object.values(s.fronts)]
  .flatMap((f) => f.restrictions.filter((r) => r.status === "pendiente").map((r) => r.detail)))];

// Ejemplos solo para la IA, en los casos que confunde; los del motor no se tocan.
const pistas: Record<string, string> = {
  inicio: "que dejen entrar al personal al centro comercial, ingreso de equipos y materiales al local",
  entrega: "qué falta para facturar, observaciones de la tienda a lo ya instalado",
  contrato: "el cliente aprobó nuestra propuesta o cotización",
  idea: "un cliente nos pidió instalar o poner algo en su local",
};

// Un saludo no describe ningún trabajo: no basta para asignar una etapa.
const soloSaludo = (s: string) =>
  /^((hola|buenas|buenos dias|buen dia|buenas tardes|buenas noches|saludos|que tal|como estas)( |$))+$/.test(
    s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z]+/g, " ").trim());

// La pregunta es lo último de cada mensaje del asistente.
const ultimaPregunta = (texto: string) => texto.split("\n\n").at(-1)!;

export function peticionIA(s: Estado, mensaje: string): PeticionIA {
  const historial: PeticionIA["historial"] = [];
  for (const t of s.turns) {
    if (t.q) historial.push({ rol: "assistant", texto: t.q });
    historial.push({ rol: "user", texto: t.text });
  }
  if (s.question) historial.push({ rol: "assistant", texto: s.question });
  return {
    mensaje, historial: historial.slice(-20),
    preguntadas: [...s.turns.map((t) => t.q), s.question].filter(Boolean).map(ultimaPregunta).slice(-30),
    etapa: s.key,
    restricciones: pendientes(s),
    etapas: Object.entries(Orientador.etapas).map(([clave, p]) =>
      ({ clave, nombre: p.nombre, ejemplos: [pistas[clave], ...p.ejemplos.split("|").slice(0, 5)].filter(Boolean).join(", ") })),
  };
}

// Los bloqueos anotados sin etapa pasan al primer frente que se defina, venga de la IA o de un botón.
export function conSueltas(anterior: Estado, s: Estado, nuevos: string[] = []): Estado {
  const restricciones = [...s.restrictions];
  const sueltas = anterior.key ? [] : anterior.restrictions.map((r) => r.detail);
  for (const detail of [...sueltas, ...nuevos])
    if (!restricciones.some((x) => plano(x.detail) === plano(detail)))
      restricciones.push({
        id: Math.max(0, ...restricciones.map((x) => x.id)) + 1, kind: -1, detail,
        dependency: null, note: "", status: "pendiente", resolution: "",
      });
  const fronts = s.key && s.fronts[s.key]
    ? { ...s.fronts, [s.key]: { ...s.fronts[s.key]!, restrictions: restricciones } } : s.fronts;
  return { ...s, restrictions: restricciones, fronts };
}

function resolver(s: Estado, resueltas: string[], resolution: string): Estado {
  if (!resueltas.length) return s;
  const claves = new Set(resueltas.map(plano));
  const marcar = <T extends Pick<Estado, "restrictions">>(f: T): T => ({ ...f, restrictions: f.restrictions.map((r) =>
    r.status === "pendiente" && claves.has(plano(r.detail)) ? { ...r, status: "resuelta", resolution } : r) });
  return { ...marcar(s), fronts: Object.fromEntries(Object.entries(s.fronts).map(([k, f]) => [k, marcar(f)])) };
}

export function aplicarIA(anterior: Estado, mensaje: string, r: TurnoIA): Estado {
  // La IA decide la etapa; el motor solo arma el frente. Sin etapa nueva, el turno no mueve nada.
  const nueva = r.etapa && r.etapa !== anterior.key && !soloSaludo(mensaje) ? r.etapa : "";
  const s: Estado = nueva ? Orientador.paso(anterior, mensaje, nueva)
    : { ...anterior, turns: [...anterior.turns, { q: anterior.question, text: mensaje }] };
  if (nueva && s.key === nueva) {
    s.confirmed = false;
    s.evidence = mensaje;
    if (s.fronts[nueva]) s.fronts[nueva] = { ...s.fronts[nueva]!, confirmed: false, evidence: mensaje };
  }
  s.candidates = r.probables;
  const conId = (g: { texto: string; cita: string }) => `${g.texto} (${g.cita})`;
  if (s.key && (r.adelantar.length || r.hito))
    s.guia = { etapa: s.key, adelantar: r.adelantar.map(conId), hito: r.hito && conId(r.hito) };
  const fuentes = r.citas.map((c) => [c.id, c.titulo.length > 60 ? c.titulo.slice(0, 57).trimEnd() + "…" : c.titulo, c.localizador].filter(Boolean).join(" · "));
  s.question = [r.charla.replace(/\*\*/g, ""), r.respuesta.replace(/\*\*/g, ""), fuentes.length ? "Fuentes: " + fuentes.join("; ") : "", r.pregunta ?? ""]
    .filter(Boolean).join("\n\n");
  s.options = [];
  s.notice = "";
  return resolver(conSueltas(anterior, s, r.restricciones), r.resueltas ?? [], mensaje);
}
