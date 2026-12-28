// Cliente de Supabase con la clave pública (anon). La seguridad la ponen las políticas de fila.
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const clave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const cliente = url && clave ? createClient(url, clave) : null;
