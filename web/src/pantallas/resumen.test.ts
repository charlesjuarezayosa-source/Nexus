import { describe, expect, it } from "vitest";
import { aplicarIA } from "../motor/ia.ts";
import { Orientador } from "../motor/orientador.ts";
import { resumen } from "./Asistente.tsx";

describe("resumen descargable", () => {
  it("lleva la misma guía del catálogo que se ve en pantalla", () => {
    const s = aplicarIA(Orientador.inicial(), "ya instalamos", {
      charla: "Bien.", respuesta: "", citas: [], pregunta: null, etapa: "entrega", probables: [],
      adelantar: [{ texto: "Levantar las observaciones", cita: "OD1" }], hito: { texto: "Acta firmada", cita: "P1" },
      restricciones: [], version: "v1", restantes: 10,
    });
    const texto = resumen(s, null);
    expect(texto).toContain("• Levantar las observaciones (OD1)");
    expect(texto).toContain("Próximo hito\nActa firmada (P1)");
  });
});
