import { describe, expect, it } from "vitest";
import { manejarChat, type EntornoChat } from "../../../supabase/functions/chat/logica.ts";
import { consultaDeBusqueda, NO_CONSTA } from "../../../supabase/functions/asistente/logica.ts";

const fila = { kind: "record", id: "R1", title: "Reposición", excerpt: "Texto inventado", source_id: "S1", source_title: "Fuente", locator: "p. 1" };
const final = (d: object) => ({ output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ charla: "", probables: [], adelantar: [], hito: null, respuesta: "", citas: [], pregunta: null, etapa: null, restricciones: [], ...d }) }] }] });
const pide = (name = "buscar_catalogo", args: object = { consulta: "suelos" }) => ({ output: [{ type: "function_call", call_id: "c1", name, arguments: JSON.stringify(args) }] });

function entorno({ usuario = true, miembro = true, usadas = 0, turnos = [final({})] as object[], fallaModelo = false, registros = [] as unknown[], tablas = {} as Record<string, unknown[]> } = {}) {
  const enviados: any[] = [], usos: any[] = [];
  const tabla = (datos: unknown[]) => {
    const q: any = { select: () => q, eq: () => q, in: () => q, limit: () => q, then: (ok: any) => ok({ data: datos, error: null }) };
    return q;
  };
  const e: EntornoChat = {
    cliente: () => ({
      auth: { getUser: async () => ({ data: { user: usuario ? { id: "u1" } : null }, error: null }) },
      rpc: async (nombre) => ({ data: nombre === "search_catalog" ? [fila] : "v9999", error: null }),
      from: (t) => tabla(t === "organizations" ? (miembro ? [{ id: "o" }] : []) : t === "records" ? registros : tablas[t] ?? []),
    }),
    pedir: async (_url, o) => {
      enviados.push(JSON.parse(String(o?.body)));
      if (fallaModelo) return new Response("sin saldo", { status: 429 });
      const turno = turnos[Math.min(enviados.length - 1, turnos.length - 1)];
      return new Response(JSON.stringify({ ...turno, usage: { input_tokens: 100, output_tokens: 20, input_tokens_details: { cached_tokens: 40 } } }));
    },
    variable: (n) => (n === "OPENAI_API_KEY" ? "clave-de-prueba" : undefined),
    registro: {
      usadas: async () => usadas,
      reservar: async () => 7,
      completar: async (id, uso) => { usos.push({ id, ...uso }); },
    },
  };
  return { e, enviados, usos };
}

const base = { mensaje: "Tengo tres cotizaciones de suelos", historial: [], preguntadas: [], etapa: null, restricciones: [], etapas: [{ clave: "ofertas", nombre: "Ofertas" }] };
const hablar = async (e: EntornoChat, extra: object = {}) => {
  const r = await manejarChat(new Request("http://x", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify({ ...base, ...extra }) }), e);
  return { status: r.status, cuerpo: await r.json() as any };
};

describe("función chat", () => {
  it("rechaza sin sesión, sin organización, sin cuota o con mensaje inválido, sin llamar al modelo", async () => {
    for (const [opciones, extra, status] of [[{ usuario: false }, {}, 401], [{ miembro: false }, {}, 403], [{ usadas: 30 }, {}, 429], [{}, { mensaje: " " }, 400]] as const) {
      const { e, enviados } = entorno(opciones);
      expect((await hablar(e, extra)).status).toBe(status);
      expect(enviados).toHaveLength(0);
    }
  });
  it("busca cuando el modelo lo pide, cita lo encontrado y registra el gasto", async () => {
    const { e, enviados, usos } = entorno({ turnos: [pide(), final({ respuesta: "Comparar alcances.", citas: ["R1", "inventada"], pregunta: "¿Qué excluyen?", etapa: "ofertas" })] });
    const { cuerpo } = await hablar(e);
    expect(cuerpo).toMatchObject({ respuesta: "Comparar alcances.", pregunta: "¿Qué excluyen?", etapa: "ofertas", version: "v9999", restantes: 29 });
    expect(cuerpo.citas.map((c: any) => c.id)).toEqual(["R1"]);
    expect(enviados[1].input.at(-1)).toMatchObject({ type: "function_call_output", call_id: "c1" });
    expect(enviados[0].store).toBe(false);
    expect(usos).toEqual([{ id: 7, entrada: 200, cache: 80, salida: 40, llamadas: 2 }]);
  });
  it("entrega al modelo el tipo y la nota de uso de cada registro", async () => {
    const { e, enviados } = entorno({ turnos: [pide(), final({})], registros: [{ id: "R1", record_class: "Cotización · plazo", usage_note: "No es una norma." }] });
    await hablar(e);
    expect(enviados[1].input.at(-1).output).toContain("[Cotización · plazo] No es una norma.");
  });
  it("al ver una actividad entrega fase, proceso y vínculos", async () => {
    const { e, enviados } = entorno({ turnos: [pide("ver_actividad", { id: "A1" }), final({})], tablas: {
      activities: [{ id: "A1", name: "Actividad", deliverable: "Producto", base_source_id: "S1", phase_name: "Anteproyecto", process_name: "Revisión" }],
      links: [{ record_id: "R9", source_id: "S9", locator: "p. 3", link_type: "Procedencia" }],
    } });
    await hablar(e);
    const salida = enviados[1].input.at(-1).output;
    expect(salida).toContain("Anteproyecto Revisión Producto");
    expect(salida).toContain("Vínculos: Procedencia · R9 · S9 · p. 3");
  });
  it("corta las herramientas a las 3 rondas", async () => {
    const { e, enviados } = entorno({ turnos: [pide(), pide(), pide(), final({ pregunta: "¿Algo más?" })] });
    expect((await hablar(e)).status).toBe(200);
    expect(enviados).toHaveLength(4);
    expect(enviados[3].tool_choice).toBe("none");
  });
  it("no muestra texto sin cita ni etapas inventadas", async () => {
    const { e } = entorno({ turnos: [final({ respuesta: "Cuesta 500 soles.", etapa: "otra" })] });
    const { cuerpo } = await hablar(e);
    expect(cuerpo.respuesta).toBe(NO_CONSTA);
    expect(cuerpo.etapa).toBeNull();
  });
  it("conversa sin citas, pero la guía solo pasa con fuente vista", async () => {
    const { e } = entorno({ turnos: [pide(), final({
      charla: "¡Hola! ¿Cómo va todo?", etapa: "ofertas", probables: ["ofertas", "inventada"],
      adelantar: [{ texto: "Comparar alcances", cita: "R1" }, { texto: "Sin fuente", cita: "X9" }], hito: { texto: "Inventado", cita: "X9" },
    })] });
    const { cuerpo } = await hablar(e);
    expect(cuerpo).toMatchObject({ charla: "¡Hola! ¿Cómo va todo?", respuesta: "", probables: [], hito: null });
    expect(cuerpo.adelantar).toEqual([{ texto: "Comparar alcances", cita: "R1" }]);
  });
  it("con charla, un dato sin fuente se omite y la guía no muestra IDs", async () => {
    const { e } = entorno({ turnos: [pide(), final({ charla: "Vamos viendo.", respuesta: "Cuesta 500 soles.", adelantar: [{ texto: "Comparar alcances (R1)", cita: "R1" }] })] });
    const { cuerpo } = await hablar(e);
    expect([cuerpo.respuesta, cuerpo.adelantar[0].texto]).toEqual(["", "Comparar alcances"]);
  });
  it("busca en el catálogo antes de llamar al modelo cuando cuentan algo, no en un saludo", async () => {
    const largo = entorno();
    await hablar(largo.e, { mensaje: "¿Qué necesito para que entre mi personal?" });
    expect(largo.enviados[0].input.at(-1)).toMatchObject({ type: "function_call_output", call_id: "previa" });
    expect(largo.enviados[0].input.at(-1).output).toContain("R1");
    const corto = entorno();
    await hablar(corto.e, { mensaje: "hola" });
    expect(corto.enviados[0].input).toHaveLength(1);
  });
  it("quita los códigos internos de la respuesta", async () => {
    const { e } = entorno({ turnos: [pide(), final({ respuesta: "Pide el estudio (ID P03739) y envíalo (RU-002 o E002).", citas: ["R1"] })] });
    expect((await hablar(e)).cuerpo.respuesta).toBe("Pide el estudio y envíalo.");
  });
  it("acepta una cita que trae el ID junto a más texto", async () => {
    const { e } = entorno({ turnos: [pide(), final({
      respuesta: "Comparar alcances.", citas: ["R1 · Reposición"], adelantar: [{ texto: "Comparar", cita: "R1, X9" }],
    })] });
    const { cuerpo } = await hablar(e);
    expect([cuerpo.adelantar, cuerpo.citas.map((c: any) => c.id)]).toEqual([[{ texto: "Comparar", cita: "R1" }], ["R1"]]);
  });
  it("«poder facturar» no busca cartas de poder, pero «carta poder» sí", () => {
    expect(consultaDeBusqueda("¿Qué me falta para poder facturar?")).toBe("facturar");
    expect(consultaDeBusqueda("Necesito la carta poder")).toBe("carta or poder");
  });
  it("una pregunta que queda sin contestar dice que no consta", async () => {
    const { e } = entorno({ turnos: [final({ pregunta: "¿Cuál software?" })] });
    expect((await hablar(e, { mensaje: "¿Cuánto cuesta el software?" })).cuerpo.respuesta).toBe(NO_CONSTA);
  });
  it("quita de la charla lo que generaliza sin fuente, no lo que dice que falta", async () => {
    const { e } = entorno({ turnos: [final({ charla: "Entiendo el apuro. El centro comercial suele pedir una póliza. No aparece el precio, que normalmente depende de la licencia." })] });
    expect((await hablar(e, { mensaje: "no dejan entrar a mi gente" })).cuerpo.charla)
      .toBe("Entiendo el apuro. No aparece el precio, que normalmente depende de la licencia.");
  });
  it("no deja el mensaje en blanco si todo lo dicho era generalización", async () => {
    const { e } = entorno({ turnos: [final({ charla: "Normalmente piden un seguro." })] });
    expect((await hablar(e, { mensaje: "ya casi entramos" })).cuerpo.charla).toBe("Entendido.");
  });
  it("solo resuelve bloqueos que ya estaban y no los anota otra vez", async () => {
    const { e } = entorno({ turnos: [final({ resueltas: ["no dejan entrar.", "inventada"], restricciones: ["No dejan entrar", "Falta el adelanto"] })] });
    const { cuerpo } = await hablar(e, { mensaje: "ya podemos entrar, pero falta el adelanto", restricciones: ["No dejan entrar"] });
    expect([cuerpo.resueltas, cuerpo.restricciones]).toEqual([["No dejan entrar"], ["Falta el adelanto"]]);
  });
  it("no anota como bloqueo lo que la persona no dijo", async () => {
    const real = "El cliente todavía no paga el adelanto.";
    const { e } = entorno({ turnos: [final({ restricciones: [real, "No han indicado si hay contrato u orden firmada.", "Falta alinear el registro del adelanto con el estado por hito."] })] });
    expect((await hablar(e, { mensaje: "Estamos instalando pero el cliente todavía no paga el adelanto." })).cuerpo.restricciones).toEqual([real]);
    expect((await hablar(e, { mensaje: "seguimos igual, ¿qué hago?" })).cuerpo.restricciones).toEqual([]);
  });
  it("cierra el bloqueo aunque el modelo lo copie abreviado, y no lo anota como nuevo", async () => {
    const pago = "Están instalando los kioscos, pero el cliente todavía no paga el adelanto.";
    const plano = "Sin corregir el plano eléctrico no les dejan entrar.";
    const { e } = entorno({ turnos: [final({
      resueltas: ["El cliente no paga el adelanto."],
      restricciones: ["Bloqueo resuelto: el cliente ya pagó el adelanto.", "Falta el plano sanitario."],
    })] });
    const { cuerpo } = await hablar(e, { mensaje: "ya nos pagó el adelanto el cliente, pero falta el plano sanitario", restricciones: [plano, pago] });
    expect([cuerpo.resueltas, cuerpo.restricciones]).toEqual([[pago], ["Falta el plano sanitario."]]);
  });
  it("no repite una pregunta ya hecha", async () => {
    const { e } = entorno({ turnos: [final({ pregunta: "¿Qué excluyen?" })] });
    expect((await hablar(e, { preguntadas: ["Que excluyen"] })).cuerpo.pregunta).toBeNull();
  });
  it("recorta un historial largo", async () => {
    const { e, enviados } = entorno();
    await hablar(e, { mensaje: "hola", historial: Array.from({ length: 60 }, (_, i) => ({ rol: "user", texto: "m" + i + "x".repeat(5000) })) });
    expect(enviados[0].input).toHaveLength(21);
    expect(enviados[0].input[0].content.length).toBeLessThanOrEqual(1500);
  });
  it("si el modelo falla responde 502 y registra el intento", async () => {
    const { e, usos } = entorno({ fallaModelo: true });
    expect((await hablar(e)).status).toBe(502);
    expect(usos).toHaveLength(1);
  });
});
