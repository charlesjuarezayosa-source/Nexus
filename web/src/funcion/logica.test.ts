import { describe, expect, it } from "vitest";
import { consultaDeBusqueda, interpretar, manejar, NO_CONSTA, type Entorno } from "../../../supabase/functions/asistente/logica.ts";

const fila = { kind: "record", id: "R1", title: "Reposición", excerpt: "Texto inventado", source_id: "S1", source_title: "Fuente", locator: "p. 1" };

function entorno({ usuario = true, miembro = true, filas = [fila], clave = "clave-de-prueba" as string | null, modelo = {} as object } = {}) {
  const enviados: any[] = [];
  const tabla = (datos: unknown[]) => {
    const q: any = { select: () => q, eq: () => q, in: () => q, limit: () => q, then: (ok: any) => ok({ data: datos, error: null }) };
    return q;
  };
  const e: Entorno = {
    cliente: () => ({
      auth: { getUser: async () => ({ data: { user: usuario ? {} : null }, error: null }) },
      rpc: async (nombre) => ({ data: nombre === "search_catalog" ? filas : "v9999", error: null }),
      from: (t) => tabla(t === "organizations" ? (miembro ? [{ id: "o" }] : []) : []),
    }),
    pedir: async (_url, opciones) => {
      enviados.push(JSON.parse(String(opciones?.body)));
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(modelo) } }] }));
    },
    variable: (n) => (n === "OPENAI_API_KEY" ? clave ?? undefined : undefined),
  };
  return { e, enviados };
}

const preguntar = async (e: Entorno, pregunta = "¿La cotización incluye la reposición del pavimento?") => {
  const r = await manejar(new Request("http://x", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify({ pregunta }) }), e);
  return { status: r.status, cuerpo: await r.json() as any };
};

describe("función asistente", () => {
  it("busca cualquiera de las palabras útiles", () => {
    expect(consultaDeBusqueda("¿La cotización de suelos incluye la reposición?")).toBe("cotización or suelos or reposición");
  });
  it("rechaza sin sesión o sin organización y no llama al modelo", async () => {
    for (const [opciones, status] of [[{ usuario: false }, 401], [{ miembro: false }, 403]] as const) {
      const { e, enviados } = entorno(opciones);
      expect((await preguntar(e)).status).toBe(status);
      expect(enviados).toHaveLength(0);
    }
  });
  it("sin resultados responde que no consta sin llamar al modelo", async () => {
    const { e, enviados } = entorno({ filas: [] });
    expect((await preguntar(e)).cuerpo).toMatchObject({ consta: false, respuesta: NO_CONSTA });
    expect(enviados).toHaveLength(0);
  });
  it("sin clave devuelve los registros encontrados", async () => {
    const { e, enviados } = entorno({ clave: null });
    expect((await preguntar(e)).cuerpo).toMatchObject({ generado: false, citas: [{ id: "R1" }] });
    expect(enviados).toHaveLength(0);
  });
  it("devuelve la respuesta con su registro de origen", async () => {
    const { e, enviados } = entorno({ modelo: { consta: true, respuesta: "Pide precisarlo.", citas: ["R1"] } });
    expect((await preguntar(e)).cuerpo).toMatchObject({ generado: true, consta: true, version: "v9999", citas: [{ id: "R1", localizador: "p. 1" }] });
    expect(enviados[0].store).toBe(false);
  });
  it("descarta respuestas con citas inventadas", () => {
    expect(interpretar(JSON.stringify({ consta: true, respuesta: "Algo", citas: ["R404"] }), [])).toMatchObject({ consta: false, respuesta: NO_CONSTA });
  });
});
