// Lo que las pantallas pueden pedir a Supabase. Las pantallas no usan el cliente directamente.
import type { Antecedentes, Estado } from "../motor/tipos.ts";

export interface Proyecto { id: string; nombre: string }
export interface Organizacion { id: string; nombre: string }
export interface Conversacion { id: string; titulo: string; actualizada: string }
export interface Resultado {
  version: string; tipo: "activity" | "record"; id: string; titulo: string; detalle: string;
  fuenteId: string | null; fuente: string | null; localizador: string | null;
}
export interface Actividad {
  id: string; nombre: string; producto: string; grupo: string; faseId: string; fase: string;
  proceso: string; fuenteId: string; explicacion: string;
}
export interface Vinculo { registroId: string; fuenteId: string; fuente: string; localizador: string; tipo: string; concepto: string }

export interface Consulta {
  generado: boolean; consta: boolean; respuesta: string; version: string | null;
  citas: { tipo: "activity" | "record"; id: string; titulo: string; fuenteId: string | null; fuente: string | null; localizador: string | null }[];
}

export interface Repositorio {
  // Pregunta a la función "asistente": busca con los permisos del usuario y cita lo que responde.
  consultar(pregunta: string): Promise<Consulta>;
  organizaciones(): Promise<Organizacion[]>;            // vacío = usuario sin acceso
  proyectos(): Promise<Proyecto[]>;
  crearProyecto(organizacionId: string, nombre: string): Promise<Proyecto>;
  conversaciones(proyectoId: string): Promise<Conversacion[]>;
  crearConversacion(proyectoId: string): Promise<string>;
  cargarConversacion(id: string): Promise<Estado>;
  // Guarda lo que cambió entre el estado anterior y el nuevo (mensajes, frentes, restricciones).
  guardarTurno(id: string, anterior: Estado, nuevo: Estado): Promise<void>;
  versionCatalogo(): Promise<string | null>;
  antecedentes(): Promise<Antecedentes>;
  buscar(texto: string, maximo?: number): Promise<Resultado[]>;
  actividades(filtro: { texto?: string; faseId?: string; pagina: number }): Promise<{ filas: Actividad[]; total: number }>;
  fases(): Promise<{ id: string; nombre: string }[]>;
  vinculos(actividadId: string): Promise<Vinculo[]>;
}
