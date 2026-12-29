// Aplica un turno de la IA sobre el estado del motor, para guardar y retomar igual que siempre.
import { Orientador } from "./orientador.ts";
import type { Estado } from "./tipos.ts";
import type { PeticionIA, TurnoIA } from "../datos/contratos.ts";

const plano = (s: string) => s.trim().toLowerCase();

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
    restricciones: s.restrictions.filter((r) => r.status === "pendiente").map(Orientador.restriccionTexto),
    etapas: Object.entries(Orientador.etapas).map(([clave, p]) =>
      ({ clave, nombre: p.nombre, ejemplos: p.ejemplos.split("|").slice(0, 5).join(", ") })),
  };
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
  if (s.key) {
    const restricciones = [...s.restrictions];
    for (const detail of r.restricciones)
      if (!restricciones.some((x) => plano(x.detail) === plano(detail)))
        restricciones.push({
          id: Math.max(0, ...restricciones.map((x) => x.id)) + 1, kind: 4, detail,
          dependency: null, note: "", status: "pendiente", resolution: "",
        });
    s.restrictions = restricciones;
    if (s.fronts[s.key]) s.fronts[s.key] = { ...s.fronts[s.key]!, restrictions: restricciones };
  }
  const fuentes = r.citas.map((c) => [c.id, c.titulo.length > 60 ? c.titulo.slice(0, 57).trimEnd() + "…" : c.titulo, c.localizador].filter(Boolean).join(" · "));
  s.question = [r.charla.replace(/\*\*/g, ""), r.respuesta.replace(/\*\*/g, ""), fuentes.length ? "Fuentes: " + fuentes.join("; ") : "", r.pregunta ?? ""]
    .filter(Boolean).join("\n\n");
  s.options = [];
  s.notice = "";
  return s;
}
