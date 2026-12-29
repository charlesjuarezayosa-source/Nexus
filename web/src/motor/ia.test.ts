import { describe, expect, it } from "vitest";
import { Orientador } from "./orientador.ts";
import { aplicarIA, conSueltas, peticionIA } from "./ia.ts";
import type { TurnoIA } from "../datos/contratos.ts";

const turno = (t: Partial<TurnoIA> = {}): TurnoIA => ({
  charla: "", probables: [], adelantar: [], hito: null, respuesta: "", citas: [], pregunta: "¿Qué excluyen?", etapa: null, restricciones: [], version: "v1", restantes: 29, ...t,
});

describe("turno con IA", () => {
  it("guarda respuesta con fuentes y la pregunta, sin opciones del motor", () => {
    const s = aplicarIA(Orientador.inicial(), "Tengo tres cotizaciones", turno({
      respuesta: "Compara alcances.", citas: [{ tipo: "record", id: "R1", titulo: "Reposición", fuenteId: "S1", fuente: "Fuente", localizador: "p. 1" }],
    }));
    expect(s.turns).toHaveLength(1);
    expect(s.question).toBe("Compara alcances.\n\nFuentes: R1 · Reposición · p. 1\n\n¿Qué excluyen?");
    expect(s.options).toEqual([]);
  });
  it("abre la etapa que propone la IA sin darla por confirmada y anota restricciones una sola vez", () => {
    const uno = aplicarIA(Orientador.inicial(), "consulta", turno({ etapa: "permisos", restricciones: ["Falta el plano"] }));
    expect([uno.key, uno.confirmed, uno.fronts.permisos!.confirmed]).toEqual(["permisos", false, false]);
    const dos = aplicarIA(uno, "sigue igual", turno({ restricciones: ["falta el plano"] }));
    expect(dos.fronts.permisos!.restrictions.filter((r) => /plano/i.test(r.detail))).toHaveLength(1);
  });
  it("un saludo no abre ninguna etapa aunque la IA la proponga", () => {
    for (const saludo of ["hola}", "¡Buenos días!", "hola, ¿qué tal?"]) {
      const s = aplicarIA(Orientador.inicial(), saludo, turno({ etapa: "idea" }));
      expect([s.key, s.fronts]).toEqual([null, {}]);
    }
    expect(aplicarIA(Orientador.inicial(), "hola, quiero definir un proyecto", turno({ etapa: "idea" })).key).toBe("idea");
  });
  it("la charla no mueve la etapa y la guía del catálogo se conserva", () => {
    const uno = aplicarIA(Orientador.inicial(), "estamos cotizando", turno({
      etapa: "ofertas", adelantar: [{ texto: "Comparar alcances", cita: "R1" }], hito: { texto: "Cuadro aprobado", cita: "A1" },
    }));
    const dos = aplicarIA(uno, "jaja gracias, qué día tan largo", turno({ charla: "Sí que lo fue.", pregunta: null }));
    expect([dos.key, dos.question]).toEqual(["ofertas", "Sí que lo fue."]);
    expect(dos.guia).toEqual({ etapa: "ofertas", adelantar: ["Comparar alcances (R1)"], hito: "Cuadro aprobado (A1)" });
  });
  it("un bloqueo anotado por la IA no se muestra como «Sin bloqueo»", () => {
    const s = aplicarIA(Orientador.inicial(), "falta el plano del estructural", turno({ etapa: "diseno", restricciones: ["Falta el plano estructural"] }));
    expect(Orientador.restriccionTexto(s.restrictions[0]!)).toContain("Otra restricción · Falta el plano estructural");
  });
  it("un bloqueo dicho antes de saber la etapa no se pierde", () => {
    const dudoso = aplicarIA(Orientador.inicial(), "la instalación está detenida", turno({ etapa: null, restricciones: ["Falta el plano"] }));
    expect(dudoso.restrictions.map((r) => r.detail)).toEqual(["Falta el plano"]);
    const conIA = aplicarIA(dudoso, "son los planos", turno({ etapa: "diseno" }));
    expect(conIA.fronts.diseno!.restrictions.map((r) => r.detail)).toEqual(["Falta el plano"]);
    // El botón de etapa probable no pasa por la IA.
    const conBoton = conSueltas(dudoso, Orientador.paso(dudoso, "Diseño", "diseno"));
    expect(conBoton.fronts.diseno!.restrictions.map((r) => r.detail)).toEqual(["Falta el plano"]);
  });
  it("explica a la IA que el ingreso al local y la facturación no son permisos", () => {
    const etapas = peticionIA(Orientador.inicial(), "hola").etapas;
    const de = (clave: string) => etapas.find((e) => e.clave === clave)!.ejemplos;
    expect(de("inicio")).toContain("que dejen entrar al personal");
    expect(de("entrega")).toContain("facturar");
  });
  it("un bloqueo que vuelve con el formato de la pantalla no se duplica", () => {
    const uno = aplicarIA(Orientador.inicial(), "x", turno({ etapa: "permisos", restricciones: ["No dejan entrar"] }));
    expect(peticionIA(uno, "y").restricciones).toEqual(["No dejan entrar"]);
    const dos = aplicarIA(uno, "y", turno({
      restricciones: ["Otra restricción · No dejan entrar. — dependencia por revisar · pendiente"],
    }));
    expect(dos.restrictions).toHaveLength(1);
  });
  it("lo que la persona da por resuelto queda resuelto, aunque sea de otro frente", () => {
    const uno = aplicarIA(Orientador.inicial(), "x", turno({ etapa: "permisos", restricciones: ["No dejan entrar"] }));
    const dos = aplicarIA(uno, "y", turno({ etapa: "inicio" }));
    expect(peticionIA(dos, "z").restricciones).toEqual(["No dejan entrar"]);
    const tres = aplicarIA(dos, "ya podemos entrar", turno({ resueltas: ["No dejan entrar"] }));
    expect(tres.fronts.permisos!.restrictions[0]).toMatchObject({ status: "resuelta", resolution: "ya podemos entrar" });
    expect(peticionIA(tres, "w").restricciones).toEqual([]);
  });
  it("sin etapa clara guarda las probables", () => {
    const s = aplicarIA(Orientador.inicial(), "algo pasa con los planos", turno({ probables: ["diseno", "permisos"] }));
    expect([s.key, s.candidates]).toEqual([null, ["diseno", "permisos"]]);
  });
  it("envía historial alternado, preguntas hechas y etapa", () => {
    const uno = aplicarIA(Orientador.inicial(), "consulta", turno({ etapa: "permisos" }));
    const p = peticionIA(uno, "nuevo");
    expect(p.historial).toEqual([{ rol: "user", texto: "consulta" }, { rol: "assistant", texto: "¿Qué excluyen?" }]);
    expect(p).toMatchObject({ mensaje: "nuevo", etapa: "permisos", preguntadas: ["¿Qué excluyen?"] });
    expect(p.etapas).toContainEqual(expect.objectContaining({ clave: "permisos", nombre: Orientador.etapas.permisos!.nombre }));
  });
});
