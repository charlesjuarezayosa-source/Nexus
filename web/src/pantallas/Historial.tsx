// Todas las conversaciones guardadas, para volver a cualquiera y continuarla.
import { useState } from "react";
import { Orientador } from "../motor/orientador.ts";
import type { Conversacion, Proyecto, Repositorio } from "../datos/contratos.ts";
import { Fallo, useCarga } from "./Consulta.tsx";

const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function filtrar(lista: Conversacion[], texto: string, proyectoId: string) {
  const buscado = sinTildes(texto.trim());
  return lista.filter((c) => (!proyectoId || c.proyectoId === proyectoId) && sinTildes(c.titulo).includes(buscado));
}

export function dia(fecha: Date, hoy = new Date()) {
  const ayer = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1);
  if (fecha.toDateString() === hoy.toDateString()) return "Hoy";
  if (fecha.toDateString() === ayer.toDateString()) return "Ayer";
  return fecha.toLocaleDateString("es-PE", { day: "numeric", month: "long", year: "numeric" });
}

interface Props {
  repo: Repositorio;
  proyectos: Proyecto[];
  version: number;
  abierta: string | null;
  onAbrir(c: Conversacion): void;
  onNueva(): void;
}

// Una etapa lleva siempre el mismo color.
const tono = (etapa: string | null) => {
  const i = Object.keys(Orientador.etapas).indexOf(etapa ?? "");
  return i < 0 ? undefined : i % 4;
};

export function Historial({ repo, proyectos, version, abierta, onAbrir, onNueva }: Props) {
  const [texto, setTexto] = useState("");
  const [proyectoId, setProyectoId] = useState("");
  const lista = useCarga(() => repo.conversaciones(), [repo, version]);
  const visibles = filtrar(lista.datos ?? [], texto, proyectoId);
  const dias = new Map<string, Conversacion[]>();
  for (const c of visibles) {
    const etiqueta = dia(new Date(c.actualizada));
    dias.set(etiqueta, [...(dias.get(etiqueta) ?? []), c]);
  }
  const nombre = new Map(proyectos.map((p) => [p.id, p.nombre]));

  return (
    <section id="historial">
      <div className="title">
        <h1>Historial de conversaciones</h1>
        <button type="button" className="main" onClick={onNueva}>Nueva conversación</button>
      </div>
      <div className="filters">
        <input type="search" aria-label="Buscar conversación" placeholder="Buscar por el inicio de la conversación…"
          value={texto} onChange={(e) => setTexto(e.target.value)} />
        {proyectos.length > 1 && (
          <select aria-label="Proyecto" value={proyectoId} onChange={(e) => setProyectoId(e.target.value)}>
            <option value="">Todos los proyectos</option>
            {proyectos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        )}
      </div>
      {lista.error ? <Fallo texto="No se pudo cargar el historial." carga={lista} />
        : !lista.datos ? <p role="status">Cargando conversaciones…</p>
        : !visibles.length ? <p className="muted">{lista.datos.length ? "Ninguna conversación coincide con la búsqueda." : "Todavía no hay conversaciones guardadas."}</p>
        : <>
          <p className="muted" aria-live="polite">{visibles.length + (visibles.length === 1 ? " conversación" : " conversaciones")}</p>
          {[...dias].map(([etiqueta, grupo]) => (
            <div key={etiqueta}>
              <h3>{etiqueta}</h3>
              <ul>
                {grupo.map((c) => (
                  <li key={c.id}>
                    <button type="button" aria-current={c.id === abierta ? "true" : undefined} onClick={() => onAbrir(c)}>
                      <span>{c.titulo}</span>
                      <span className="muted">
                        <span className="chip" data-tono={tono(c.etapa)}>{Orientador.etapas[c.etapa ?? ""]?.nombre ?? "Sin etapa"}</span>
                        {[
                        nombre.get(c.proyectoId),
                        new Date(c.actualizada).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" }),
                        c.id === abierta && "Abierta",
                      ].filter(Boolean).join(" · ")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>}
    </section>
  );
}
