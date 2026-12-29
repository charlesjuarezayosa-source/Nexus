import { createClient } from "npm:@supabase/supabase-js@2";
import { manejarChat, type EntornoChat } from "./logica.ts";

const url = Deno.env.get("SUPABASE_URL")!;
// Solo para anotar el gasto: el catálogo se lee siempre con los permisos de quien escribe.
const servidor = () => createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const exigir = <T>({ data, error }: { data: T; error: { message: string } | null }) => {
  if (error) throw new Error(error.message);
  return data;
};

const entorno: EntornoChat = {
  cliente: (autorizacion, apikey) => createClient(url, apikey ?? Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: autorizacion } }, auth: { persistSession: false },
  }),
  pedir: fetch,
  variable: (n) => Deno.env.get(n),
  registro: {
    async usadas(usuario) {
      const desde = new Date(Date.now() - 86_400_000).toISOString();
      const { count, error } = await servidor().from("ai_usage").select("id", { count: "exact", head: true })
        .eq("user_id", usuario).gte("created_at", desde);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
    async reservar(usuario, modelo) {
      return (exigir(await servidor().from("ai_usage").insert({ user_id: usuario, model: modelo }).select("id").single()) as { id: number }).id;
    },
    async completar(id, uso) {
      exigir(await servidor().from("ai_usage").update({
        input_tokens: uso.entrada, cached_tokens: uso.cache, output_tokens: uso.salida, calls: uso.llamadas,
      }).eq("id", id));
    },
  },
};

Deno.serve((peticion) => manejarChat(peticion, entorno));
