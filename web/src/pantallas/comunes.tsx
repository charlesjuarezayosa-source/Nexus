// Los errores de Supabase son objetos con "message", no siempre instancias de Error.
export function mensajeError(e: unknown): string {
  const m = (e as { message?: unknown } | null)?.message;
  return typeof m === "string" && m ? m.replace(/\.?$/, ".") : "Error desconocido.";
}
