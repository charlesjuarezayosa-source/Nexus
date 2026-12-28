import { createClient } from "npm:@supabase/supabase-js@2";
import { manejar } from "./logica.ts";

// Cada consulta usa la sesión del usuario: las políticas de fila deciden qué puede leer. Nunca service_role.
Deno.serve((peticion) => manejar(peticion, {
  cliente: (autorizacion, clave) => createClient(Deno.env.get("SUPABASE_URL")!, clave ?? Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: autorizacion } },
    auth: { persistSession: false },
  }),
  pedir: fetch,
  variable: (nombre) => Deno.env.get(nombre),
}));
