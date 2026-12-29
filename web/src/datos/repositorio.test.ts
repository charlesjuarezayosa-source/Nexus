import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import type { Estado } from "../motor/tipos.ts";
import { crearRepositorio } from "./repositorio.ts";

// Motor original, para probar con estados reales.
const motor = createRequire(import.meta.url)("../../../orientador.js") as {
  inicial(): Estado;
  paso(estado: Estado, texto: string, pick?: string): Estado;
};

type Fila = Record<string, any>;

// Cliente en memoria con lo justo de la API de supabase-js. Guarda como jsonb: copias sin orden de claves fiable.
function clienteFalso() {
  const tablas: Record<string, Fila[]> = { conversations: [], messages: [], fronts: [], restrictions: [] };
  const fallos = new Set<string>();
  let serie = 0;
  const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x));

  function from(tabla: string) {
    const filtros: ((f: Fila) => boolean)[] = [];
    const orden: [string, boolean][] = [];
    let accion: () => Fila[] = () => tablas[tabla]!.filter((f) => filtros.every((p) => p(f)));
    let tope: [number, number] | null = null;
    let uno = false;
    const q: any = {
      select: () => q,
      eq: (c: string, v: unknown) => (filtros.push((f) => f[c] === v), q),
      in: (c: string, v: unknown[]) => (filtros.push((f) => v.includes(f[c])), q),
      order: (c: string, o?: { ascending: boolean }) => (orden.push([c, o?.ascending ?? true]), q),
      range: (a: number, b: number) => ((tope = [a, b + 1]), q),
      limit: (n: number) => ((tope = [0, n]), q),
      single: () => ((uno = true), q),
      insert: (nuevas: Fila | Fila[]) => {
        accion = () => [nuevas].flat().map((n) => {
          const fila = { id: ++serie, active_stage: null, engine_state: {}, ...copia(n) };
          tablas[tabla]!.push(fila);
          return fila;
        });
        return q;
      },
      upsert: (nuevas: Fila[], { onConflict }: { onConflict: string }) => {
        const claves = onConflict.split(",");
        accion = () => nuevas.map((n) => {
          const fila = tablas[tabla]!.find((f) => claves.every((c) => f[c] === n[c]));
          if (fila) return Object.assign(fila, copia(n));
          const creada = { id: ++serie, ...copia(n) };
          tablas[tabla]!.push(creada);
          return creada;
        });
        return q;
      },
      update: (cambios: Fila) => {
        const elegidas = accion;
        accion = () => elegidas().map((f) => Object.assign(f, copia(cambios)));
        return q;
      },
      then: (resolver: (r: unknown) => unknown, rechazar: (e: unknown) => unknown) => {
        if (fallos.has(tabla)) return Promise.resolve({ data: null, error: { message: "falló " + tabla } }).then(resolver, rechazar);
        let filas = [...accion()];
        const count = filas.length;
        for (const [c, asc] of [...orden].reverse())
          filas.sort((a, b) => (a[c] < b[c] ? -1 : a[c] > b[c] ? 1 : 0) * (asc ? 1 : -1));
        if (tope) filas = filas.slice(...tope);
        const data = copia(uno ? filas[0] : filas);
        return Promise.resolve({ data, count, error: null }).then(resolver, rechazar);
      },
    };
    return q;
  }
  return { cliente: { from } as any, tablas, fallos };
}

const guion: [string, string?][] = [
  ["Estamos diseñando el anteproyecto y esperamos respuesta del cliente"],
  ["Sí", "si"],
  ["Tercero o aprobación", "b-0"],
  ["Aún no", "pendiente"],
  ["falta un informe técnico de suelos"],
  ["¿Qué más puedo preparar?", "mas"],
  ["Ahora estamos en obra, ya iniciamos la obra"],
  ["no", "no"],
  ["Sin bloqueo", "b-4"],
  ["Revisar cierre del hito", "cerrar"],
  ["Sí, el responsable validó el hito", "validar-cierre"],
];

async function preparar() {
  const falso = clienteFalso();
  const repo = crearRepositorio(falso.cliente);
  const id = await repo.crearConversacion("proyecto");
  return { ...falso, repo, id: id };
}

describe("guardarTurno y cargarConversacion", () => {
  it("una conversación nueva es el estado inicial del motor", async () => {
    const { repo, id } = await preparar();
    expect(await repo.cargarConversacion(id)).toStrictEqual(motor.inicial());
  });

  it("reconstruye el mismo estado después de cada turno", async () => {
    const { repo, id, tablas } = await preparar();
    let estado = motor.inicial();
    for (const [texto, pick] of guion) {
      const nuevo = motor.paso(estado, texto, pick);
      await repo.guardarTurno(id, estado, nuevo);
      const cargado = await repo.cargarConversacion(id);
      expect(cargado).toStrictEqual(nuevo);
      expect(Object.keys(cargado.fronts)).toStrictEqual(Object.keys(nuevo.fronts));
      estado = cargado;
    }
    expect(Object.keys(estado.fronts).length).toBeGreaterThan(1);
    expect(tablas.restrictions!.length).toBeGreaterThan(1);
  });

  it("repetir un guardado no duplica nada", async () => {
    const { repo, id, tablas } = await preparar();
    let anterior = motor.inicial();
    let estado = anterior;
    for (const [texto, pick] of guion.slice(0, 4)) [anterior, estado] = [estado, motor.paso(estado, texto, pick)];
    await repo.guardarTurno(id, motor.inicial(), estado);
    const antes = JSON.stringify([tablas.messages, tablas.fronts!.length, tablas.restrictions!.length]);
    await repo.guardarTurno(id, anterior, estado);
    await repo.guardarTurno(id, motor.inicial(), estado);
    expect(JSON.stringify([tablas.messages, tablas.fronts!.length, tablas.restrictions!.length])).toBe(antes);
  });

  it("lanza el error y el reintento completa el turno", async () => {
    const { repo, id, fallos } = await preparar();
    const inicio = motor.inicial();
    const estado = motor.paso(inicio, guion[0]![0]);
    fallos.add("fronts");
    await expect(repo.guardarTurno(id, inicio, estado)).rejects.toThrow("falló fronts");
    fallos.clear();
    await repo.guardarTurno(id, inicio, estado);
    expect(await repo.cargarConversacion(id)).toStrictEqual(estado);
  });

  it("no pisa una conversación que avanzó en otra ventana", async () => {
    const { repo, id } = await preparar();
    const inicio = motor.inicial();
    const unaVentana = motor.paso(inicio, guion[0]![0]);
    await repo.guardarTurno(id, inicio, unaVentana);
    const otraVentana = motor.paso(inicio, "Tenemos ofertas y no sé compararlas");
    await expect(repo.guardarTurno(id, inicio, otraVentana)).rejects.toThrow("otra ventana");
  });
});

describe("IA sin conexión", () => {
  it("avisa con palabras para quien usa la página", async () => {
    const cliente = { functions: { invoke: async () => ({ data: null, error: new Error("Failed to fetch") }) } };
    await expect(crearRepositorio(cliente as any).conversar({} as any))
      .rejects.toThrow("No se pudo conectar con el asistente. Revisa tu conexión e inténtalo de nuevo.");
  });
});

describe("historial", () => {
  it("sin proyecto trae las conversaciones de todos, con su proyecto y etapa", async () => {
    const { cliente, tablas } = clienteFalso();
    tablas.conversations!.push(
      { id: "c1", project_id: "p1", active_stage: "permisos", updated_at: "2026-12-29T10:00:00Z", engine_state: { title: "Uno" } },
      { id: "c2", project_id: "p2", active_stage: null, updated_at: "2026-12-28T10:00:00Z", engine_state: {} });
    const repo = crearRepositorio(cliente);
    expect(await repo.conversaciones()).toEqual(expect.arrayContaining([
      { id: "c1", proyectoId: "p1", etapa: "permisos", titulo: "Uno", actualizada: "2026-12-29T10:00:00Z" },
      { id: "c2", proyectoId: "p2", etapa: null, titulo: "Conversación sin título", actualizada: "2026-12-28T10:00:00Z" },
    ]));
    expect((await repo.conversaciones("p2")).map((c) => c.id)).toEqual(["c2"]);
  });
});
