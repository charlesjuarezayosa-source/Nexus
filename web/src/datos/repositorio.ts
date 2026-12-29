// Implementación de Repositorio sobre Supabase. Todo error de Supabase se lanza.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Estado, Frente } from "../motor/tipos.ts";
import type { Repositorio } from "./contratos.ts";

/** Filas por página de `actividades()`. `pagina` empieza en 0. */
export const TAMANO_PAGINA = 50;
const MAXIMO_FILAS = 1000; // límite de PostgREST por respuesta

type Respuesta = { data: unknown; error: { message: string } | null; count?: number | null };

async function pedir(consulta: PromiseLike<Respuesta>): Promise<{ data: any; count: number | null }> {
  const { data, error, count } = await consulta;
  if (error) throw new Error("Supabase: " + error.message, { cause: error });
  return { data, count: count ?? null };
}

// `consulta` debe venir con un orden estable para que las páginas no se solapen.
async function todas(consulta: () => { range(desde: number, hasta: number): PromiseLike<Respuesta> }): Promise<any[]> {
  const filas: any[] = [];
  for (;;) {
    const { data } = await pedir(consulta().range(filas.length, filas.length + MAXIMO_FILAS - 1));
    filas.push(...data);
    if (data.length < MAXIMO_FILAS) return filas;
  }
}

// Listas largas en `.in()` no caben en la URL.
function trozos<T>(lista: T[], n = 200): T[][] {
  return Array.from({ length: Math.ceil(lista.length / n) }, (_, i) => lista.slice(i * n, (i + 1) * n));
}

// Patrón "contiene" para un filtro or() de PostgREST: escapa comodines y luego las comillas.
function patron(texto: string): string {
  const like = texto.replace(/\*/g, " ").replace(/[\\%_]/g, "\\$&");
  return '"%' + like.replace(/[\\"]/g, "\\$&") + '%"';
}

function frenteVacio(): Frente {
  return {
    key: null, evidence: "", context: [], confirmed: false, gate: null, block: null, dependency: null,
    restrictions: [], active: null, blockChecked: false, more: false, step: "identify", status: "en_curso", validation: "",
  };
}

function soloFrente(s: Estado | Frente): Frente {
  const { key, evidence, context, confirmed, gate, block, dependency, restrictions, active, blockChecked, more, step, status, validation } = s;
  return { key, evidence, context, confirmed, gate, block, dependency, restrictions, active, blockChecked, more, step, status, validation };
}

// Lo que no tiene columna propia va en conversations.engine_state.
function estadoMotor(s: Estado) {
  const claves = Object.keys(s.fronts);
  const actual = soloFrente(s);
  const guardado = s.key ? s.fronts[s.key] : undefined;
  return {
    title: s.turns[0]?.text.slice(0, 80) ?? "",
    choices: s.choices, candidates: s.candidates, question: s.question, options: s.options,
    notice: s.notice, extra: s.extra, extraQuestion: s.extraQuestion, guia: s.guia,
    // jsonb no conserva el orden de las claves y el motor sí depende del orden de los frentes.
    fronts: claves.map((key) => ({ key, block: s.fronts[key]!.block, dependency: s.fronts[key]!.dependency })),
    // El frente activo solo se copia aquí si no está ya, idéntico, entre los frentes.
    current: guardado && JSON.stringify(soloFrente(guardado)) === JSON.stringify(actual) ? null : actual,
  };
}

export function crearRepositorio(cliente: SupabaseClient): Repositorio {
  const versionCatalogo = async (): Promise<string | null> =>
    (await pedir(cliente.rpc("current_catalog_version"))).data ?? null;

  async function guardarTurno(id: string, anterior: Estado, nuevo: Estado): Promise<void> {
    // Los mensajes son inmutables: se cuenta lo que ya está guardado para que reintentar no duplique.
    const { data: ultimo, count } = await pedir(
      cliente.from("messages").select("content", { count: "exact" })
        .eq("conversation_id", id).eq("role", "user").order("id", { ascending: false }).limit(1),
    );
    const guardados = count ?? 0;
    if (guardados > nuevo.turns.length ||
        (guardados > anterior.turns.length && ultimo[0]?.content !== nuevo.turns[guardados - 1]?.text))
      throw new Error("La conversación cambió en otra ventana. Vuelve a abrirla antes de continuar.");

    // Se envían todos los frentes (son pocos): así un guardado fallido se completa en el siguiente.
    const ahora = new Date().toISOString();
    const frentes = Object.entries(nuevo.fronts).map(([stage_key, f]) => ({
      conversation_id: id, stage_key, confirmed: f.confirmed, evidence: f.evidence, context: f.context,
      gate: f.gate, step: f.step, status: f.status, validation: f.validation, active_restriction: f.active,
      block_checked: f.blockChecked, more_requested: f.more, updated_at: ahora,
    }));
    if (frentes.length) {
      const { data } = await pedir(
        cliente.from("fronts").upsert(frentes, { onConflict: "conversation_id,stage_key" }).select("id, stage_key"),
      );
      const restricciones = (data as { id: string; stage_key: string }[]).flatMap((fila) =>
        nuevo.fronts[fila.stage_key]!.restrictions.map(({ id: number, ...r }) => ({
          front_id: fila.id, number, kind: r.kind, detail: r.detail, dependency: r.dependency,
          note: r.note, status: r.status, resolution: r.resolution,
        })));
      if (restricciones.length)
        await pedir(cliente.from("restrictions").upsert(restricciones, { onConflict: "front_id,number" }));
    }

    const { data: actualizada } = await pedir(
      cliente.from("conversations")
        .update({ active_stage: nuevo.key, engine_state: estadoMotor(nuevo), updated_at: ahora })
        .eq("id", id).select("id"),
    );
    if (!actualizada.length) throw new Error("No se encontró la conversación o no tienes acceso.");

    // Al final y en una sola inserción: o entran todos los turnos nuevos o ninguno.
    const mensajes = nuevo.turns.slice(guardados).flatMap((t) => [
      ...(t.q ? [{ conversation_id: id, role: "assistant", content: t.q }] : []),
      { conversation_id: id, role: "user", content: t.text },
    ]);
    if (mensajes.length) await pedir(cliente.from("messages").insert(mensajes));
  }

  async function cargarConversacion(id: string): Promise<Estado> {
    const { data: conversacion } = await pedir(
      cliente.from("conversations").select("active_stage, engine_state").eq("id", id).single(),
    );
    const motor = conversacion.engine_state as Partial<ReturnType<typeof estadoMotor>>;

    const filas = await todas(() => cliente.from("fronts").select("*").eq("conversation_id", id).order("stage_key"));
    const restricciones = filas.length
      ? await todas(() => cliente.from("restrictions").select("*")
          .in("front_id", filas.map((f) => f.id)).order("front_id").order("number"))
      : [];
    const mensajes = await todas(() =>
      cliente.from("messages").select("role, content").eq("conversation_id", id).order("id"));

    const orden = motor.fronts ?? [];
    const posicion = (key: string) => {
      const i = orden.findIndex((o) => o.key === key);
      return i < 0 ? orden.length : i;
    };
    const fronts: Record<string, Frente> = {};
    for (const f of [...filas].sort((a, b) => posicion(a.stage_key) - posicion(b.stage_key))) {
      const derivado = orden[posicion(f.stage_key)];
      fronts[f.stage_key] = {
        key: f.stage_key, evidence: f.evidence, context: f.context, confirmed: f.confirmed, gate: f.gate,
        block: derivado?.block ?? null, dependency: derivado?.dependency ?? null,
        restrictions: restricciones.filter((r) => r.front_id === f.id).map((r) => ({
          id: r.number, kind: r.kind, detail: r.detail, dependency: r.dependency,
          note: r.note, status: r.status, resolution: r.resolution,
        })),
        active: f.active_restriction, blockChecked: f.block_checked, more: f.more_requested,
        step: f.step, status: f.status, validation: f.validation,
      };
    }

    const turns: Estado["turns"] = [];
    let q = "";
    for (const m of mensajes) {
      if (m.role === "assistant") q = m.content;
      else {
        turns.push({ q, text: m.content });
        q = "";
      }
    }

    const activo = conversacion.active_stage ? fronts[conversacion.active_stage] : undefined;
    return {
      ...structuredClone(motor.current ?? activo ?? frenteVacio()),
      choices: motor.choices ?? [], candidates: motor.candidates ?? [], fronts, turns,
      question: motor.question ?? "", options: motor.options ?? [], notice: motor.notice ?? "",
      extra: motor.extra ?? "", extraQuestion: motor.extraQuestion ?? "",
      ...(motor.guia && { guia: motor.guia }),
    };
  }

  async function invocar(funcion: string, body: object): Promise<any> {
    const { data, error } = await cliente.functions.invoke(funcion, { body });
    if (error) {
      // El mensaje útil viene en el cuerpo; sin función publicada no hay cuerpo JSON.
      const cuerpo = await (error as { context?: Response }).context?.json?.().catch(() => null);
      throw new Error(cuerpo?.error ?? "No se pudo conectar con el asistente. Revisa tu conexión e inténtalo de nuevo.");
    }
    return data;
  }

  return {
    async organizaciones() {
      const filas = await todas(() => cliente.from("organizations").select("id, name").order("name").order("id"));
      return filas.map((o) => ({ id: o.id, nombre: o.name }));
    },

    async proyectos() {
      const filas = await todas(() => cliente.from("projects").select("id, name").order("name").order("id"));
      return filas.map((p) => ({ id: p.id, nombre: p.name }));
    },

    async crearProyecto(organizacionId, nombre) {
      const { data } = await pedir(
        cliente.from("projects").insert({ organization_id: organizacionId, name: nombre }).select("id, name").single(),
      );
      return { id: data.id, nombre: data.name };
    },

    async conversaciones(proyectoId) {
      const filas = await todas(() => {
        const consulta = cliente.from("conversations").select("id, project_id, active_stage, updated_at, engine_state");
        return (proyectoId ? consulta.eq("project_id", proyectoId) : consulta)
          .order("updated_at", { ascending: false }).order("id");
      });
      return filas.map((c) => ({
        id: c.id, proyectoId: c.project_id, etapa: c.active_stage,
        titulo: c.engine_state?.title || "Conversación sin título", actualizada: c.updated_at,
      }));
    },

    async crearConversacion(proyectoId) {
      const { data } = await pedir(
        cliente.from("conversations").insert({ project_id: proyectoId }).select("id").single(),
      );
      return data.id;
    },

    cargarConversacion,
    guardarTurno,
    versionCatalogo,

    async antecedentes() {
      const version = await versionCatalogo();
      if (!version) return { entries: [] };
      const filas = await todas(() => cliente.from("activities")
        .select("id, name, deliverable, work_group").eq("version_id", version).order("id"));
      return { entries: filas.map((f) => ({ a: ["", f.id, f.name ?? "", f.deliverable ?? "", f.work_group ?? ""] })) };
    },

    consultar: (pregunta) => invocar("asistente", { pregunta }),
    conversar: (peticion) => invocar("chat", peticion),

    async buscar(texto, maximo = 10) {
      if (!texto.trim()) return [];
      const version = await versionCatalogo();
      if (!version) return [];
      const { data } = await pedir(cliente.rpc("search_catalog", { query: texto, max_results: maximo, version }));
      return (data as any[]).map((r) => ({
        version: r.version_id, tipo: r.kind, id: r.id, titulo: r.title ?? "", detalle: r.excerpt ?? "",
        fuenteId: r.source_id, fuente: r.source_title, localizador: r.locator,
      }));
    },

    async actividades({ texto, faseId, pagina }) {
      const version = await versionCatalogo();
      if (!version) return { filas: [], total: 0 };
      let consulta = cliente.from("activities")
        .select("id, name, deliverable, work_group, phase_id, phase_name, process_name, base_source_id", { count: "exact" })
        .eq("version_id", version);
      if (faseId) consulta = consulta.eq("phase_id", faseId);
      if (texto?.trim()) {
        const p = patron(texto.trim());
        consulta = consulta.or(["id", "name", "deliverable", "work_group"].map((c) => `${c}.ilike.${p}`).join(","));
      }
      const desde = pagina * TAMANO_PAGINA;
      const { data, count } = await pedir(consulta.order("id").range(desde, desde + TAMANO_PAGINA - 1));
      const ids = (data as any[]).map((a) => a.id);
      // La vista puede dar varias filas por actividad (una por cada uso de su grupo).
      const contexto = ids.length
        ? await todas(() => cliente.from("activity_context").select("id, explanation")
            .eq("version_id", version).in("id", ids).order("id").order("explanation"))
        : [];
      return {
        total: count ?? 0,
        filas: (data as any[]).map((a) => ({
          id: a.id, nombre: a.name ?? "", producto: a.deliverable ?? "", grupo: a.work_group ?? "",
          faseId: a.phase_id ?? "", fase: a.phase_name ?? "", proceso: a.process_name ?? "",
          fuenteId: a.base_source_id ?? "",
          explicacion: [...new Set(contexto.filter((c) => c.id === a.id && c.explanation).map((c) => c.explanation))].join(" "),
        })),
      };
    },

    async fases() {
      const version = await versionCatalogo();
      if (!version) return [];
      const filas = await todas(() => cliente.from("phases").select("id, name").eq("version_id", version).order("id"));
      return filas.map((f) => ({ id: f.id, nombre: f.name ?? f.id }));
    },

    async vinculos(actividadId) {
      const version = await versionCatalogo();
      if (!version) return [];
      const enlaces = await todas(() => cliente.from("links")
        .select("record_id, source_id, locator, link_type")
        .eq("version_id", version).eq("activity_id", actividadId).order("record_id"));
      const buscarPorId = async (tabla: string, columnas: string, ids: string[]) => {
        const filas = new Map<string, any>();
        for (const grupo of trozos([...new Set(ids.filter(Boolean))])) {
          const { data } = await pedir(cliente.from(tabla).select(columnas).eq("version_id", version).in("id", grupo));
          for (const fila of data) filas.set(fila.id, fila);
        }
        return filas;
      };
      const registros = await buscarPorId("records", "id, concept, subject", enlaces.map((v) => v.record_id));
      const fuentes = await buscarPorId("sources", "id, title", enlaces.map((v) => v.source_id));
      return enlaces.map((v) => ({
        registroId: v.record_id, fuenteId: v.source_id ?? "", fuente: fuentes.get(v.source_id)?.title ?? "",
        localizador: v.locator ?? "", tipo: v.link_type ?? "",
        concepto: registros.get(v.record_id)?.concept ?? registros.get(v.record_id)?.subject ?? "",
      }));
    },
  };
}
