// Consulta a las fuentes del catálogo. Solo se envía algo cuando la persona pulsa el botón.
import { useState } from "react";
import type { Consulta, Repositorio } from "../datos/contratos.ts";
import { mensajeError } from "./comunes.tsx";

export function Fuentes({ repo, pregunta, onVer }: { repo: Repositorio; pregunta: string; onVer(actividadId: string): void }) {
  const [resultado, setResultado] = useState<{ pregunta: string; consulta: Consulta } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  async function consultar() {
    const enviada = pregunta.trim().slice(0, 1000);
    if (!enviada || ocupado) return;
    setOcupado(true);
    setError("");
    try {
      setResultado({ pregunta: enviada, consulta: await repo.consultar(enviada) });
    } catch (e) {
      setError("No se pudo consultar las fuentes. " + mensajeError(e));
    } finally {
      setOcupado(false);
    }
  }
  const r = resultado?.consulta;
  return (
    <div className="fuentes" aria-live="polite">
      <button type="button" disabled={ocupado || !pregunta.trim()} onClick={() => void consultar()}>
        {ocupado ? "Consultando…" : "Consultar las fuentes"}
      </button>
      <p className="muted">Busca en el catálogo. Si la respuesta con IA está activa, tu texto y los fragmentos encontrados se envían a OpenAI.</p>
      {error && <p className="aviso" role="alert">{error}</p>}
      {r && resultado && <>
        <p className="muted">Sobre: «{resultado.pregunta.slice(0, 160)}{resultado.pregunta.length > 160 ? "…" : ""}»</p>
        <p className="consultaIA">{r.respuesta.replace(/\*\*/g, "")}</p>
        {r.citas.length > 0 && <ul>
          {r.citas.map(c => <li key={c.tipo + c.id}>
            {c.tipo === "activity"
              ? <button type="button" className="ref" onClick={() => onVer(c.id)}>{c.id + " · " + c.titulo}</button>
              : <strong>{c.id + " · " + c.titulo}</strong>}
            <div className="muted">{[c.fuenteId, c.fuente, c.localizador, r.version && "Catálogo " + r.version].filter(Boolean).join(" · ")}</div>
          </li>)}
        </ul>}
        {r.generado && r.consta && <p className="muted">Redactado con IA. Verifica el documento citado antes de decidir.</p>}
      </>}
    </div>
  );
}
