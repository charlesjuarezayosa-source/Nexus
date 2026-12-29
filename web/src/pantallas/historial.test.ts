import { describe, expect, it } from "vitest";
import { dia, filtrar } from "./Historial.tsx";

const c = (titulo: string, proyectoId: string) => ({ id: titulo, proyectoId, titulo, etapa: null, actualizada: "2026-12-29T10:00:00Z" });

describe("historial de conversaciones", () => {
  it("busca sin fijarse en tildes ni mayúsculas y separa por proyecto", () => {
    const lista = [c("Revisión del plano eléctrico", "p1"), c("Cotizar luminarias", "p2")];
    expect(filtrar(lista, "ELECTRICO", "").map((x) => x.proyectoId)).toEqual(["p1"]);
    expect(filtrar(lista, "", "p2").map((x) => x.proyectoId)).toEqual(["p2"]);
    expect(filtrar(lista, "plano", "p2")).toEqual([]);
  });
  it("nombra el día como Hoy, Ayer o la fecha", () => {
    const hoy = new Date(2027, 0, 1, 9);
    expect(dia(new Date(2027, 0, 1, 0, 5), hoy)).toBe("Hoy");
    expect(dia(new Date(2026, 11, 31, 23, 55), hoy)).toBe("Ayer");
    expect(dia(new Date(2026, 11, 20), hoy)).toMatch(/20.*diciembre.*2026/);
  });
});
