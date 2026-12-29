// Forma del estado que maneja orientador.js. El motor portado debe respetarla tal cual.
export type Respuesta = "si" | "no" | "?";
export type Paso = "identify" | "gate" | "block" | "dependency" | "followup" | "closure" | "terminal";
export type Situacion = "en_curso" | "pendiente_validacion" | "pausado" | "cerrado";

export interface Restriccion {
  id: number; kind: number; detail: string; dependency: Respuesta | null;
  note: string; status: "pendiente" | "resuelta"; resolution: string;
}
export interface Frente {
  key: string | null; evidence: string; context: string[]; confirmed: boolean;
  gate: Respuesta | null; block: number | null; dependency: Respuesta | null;
  restrictions: Restriccion[]; active: number | null; blockChecked: boolean; more: boolean;
  step: Paso; status: Situacion; validation: string;
}
export interface Estado extends Frente {
  // Guía del último turno con IA, sacada del catálogo para esa etapa.
  guia?: { etapa: string; adelantar: string[]; hito: string | null };
  choices: string[]; candidates: string[]; fronts: Record<string, Frente>;
  turns: { q: string; text: string }[];
  question: string; options: [string, string][]; notice: string; extra: string; extraQuestion: string;
}
// Actividades del catálogo para buscar antecedentes: a[1]=ID, a[2]=nombre, a[3]=producto, a[4]=grupo.
export interface Antecedentes { entries: { a: string[] }[] }
