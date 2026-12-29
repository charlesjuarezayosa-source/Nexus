// Consulta del catálogo publicado: actividades, ficha con sus fuentes y búsqueda citada.
import { useEffect, useRef, useState, type DependencyList, type FormEvent } from "react";
import type { Actividad, Repositorio, Resultado } from "../datos/contratos.ts";
import { mensajeError } from "./comunes.tsx";
import { Icono } from "./Dibujos.tsx";

type Carga<T> = { datos?: T; error?: string; reintentar(): void };

// Carga con reintento; descarta respuestas de una petición anterior.
export function useCarga<T>(pedir: () => Promise<T>, deps: DependencyList): Carga<T> {
  const [intento, setIntento] = useState(0);
  const [r, setR] = useState<{ datos?: T; error?: string }>({});
  useEffect(() => {
    let vigente = true;
    setR({});
    pedir().then(
      datos => { if (vigente) setR({ datos }); },
      e => { if (vigente) setR({ error: mensajeError(e) }); });
    return () => { vigente = false; };
  }, [...deps, intento]);
  return { ...r, reintentar: () => setIntento(n => n + 1) };
}

export const Fallo = ({ texto, carga }: { texto: string; carga: Carga<unknown> }) => (
  <div className="aviso" role="alert"><p>{texto} {carga.error}</p><button type="button" onClick={carga.reintentar}>Reintentar</button></div>
);

function Ficha({ repo, actividad: a }: { repo: Repositorio; actividad: Actividad }) {
  const vinculos = useCarga(() => repo.vinculos(a.id), [repo, a.id]);
  return <>
    <span className="badge">{a.id}</span><small>{a.faseId + "   " + a.fase}</small>
    <h2>{a.nombre}</h2>
    <h3>Entregable</h3><p>{a.producto}</p>
    {a.explicacion && <div className="note">{a.explicacion}</div>}
    <p className="muted">{[a.grupo, a.proceso, "Fuente principal " + a.fuenteId].filter(Boolean).join(" · ")}</p>
    <h3>{"Fuentes vinculadas" + (vinculos.datos ? " (" + vinculos.datos.length + ")" : "")}</h3>
    {vinculos.error ? <Fallo texto="No se pudieron cargar las fuentes." carga={vinculos} />
      : !vinculos.datos ? <p role="status">Cargando fuentes…</p>
      : !vinculos.datos.length ? <p className="muted">Esta actividad no tiene fuentes vinculadas.</p>
      : vinculos.datos.map((v, i) => (
        <details key={v.registroId + v.fuenteId + i} open={i === 0}>
          <summary>{v.registroId + " · " + v.concepto}</summary>
          <p className="muted">{v.fuente + " / " + v.localizador}</p>
          <p>{v.fuenteId + " · " + v.tipo}</p>
        </details>
      ))}
  </>;
}

function Busqueda({ repo, onVer }: { repo: Repositorio; onVer(id: string): void }) {
  const [texto, setTexto] = useState("");
  const [pedido, setPedido] = useState({ texto: "", n: 0 });
  const r = useCarga<Resultado[]>(() => pedido.texto ? repo.buscar(pedido.texto, 20) : Promise.resolve([]), [repo, pedido]);
  function buscar(e: FormEvent) {
    e.preventDefault();
    setPedido(p => ({ texto: texto.trim(), n: p.n + 1 }));
  }
  return (
    <details className="busqueda">
      <summary><Icono nombre="lupa" />Buscar en las fuentes, con cita</summary>
      <form className="filters" role="search" onSubmit={buscar}>
        <input type="search" aria-label="Texto a buscar en las fuentes" placeholder="Buscar cláusula, concepto o entregable…" value={texto} onChange={e => setTexto(e.target.value)} />
        <button className="main">Buscar</button>
      </form>
      <div aria-live="polite">
        {!pedido.texto ? null
          : r.error ? <Fallo texto="No se pudo buscar." carga={r} />
          : !r.datos ? <p>Buscando…</p>
          : !r.datos.length ? <p>Sin coincidencias para «{pedido.texto}».</p>
          : <ul>{r.datos.map(x => (
            <li key={x.tipo + x.id + x.version}>
              <strong>{x.id + " · " + x.titulo}</strong>
              <p>{x.detalle}</p>
              <p className="muted">{"Fuente: " + ([x.fuenteId, x.fuente, x.localizador].filter(Boolean).join(" · ") || "sin fuente registrada") + " · Catálogo " + x.version}</p>
              {x.tipo === "activity" && <button type="button" onClick={() => onVer(x.id)}>Ver actividad</button>}
            </li>
          ))}</ul>}
      </div>
    </details>
  );
}

export function Consulta({ repo, abrir, onVer }: { repo: Repositorio; abrir: { id: string; n: number } | null; onVer(id: string): void }) {
  const [texto, setTexto] = useState("");
  const [filtro, setFiltro] = useState({ texto: "", faseId: "", pagina: 0 });
  const [elegida, setElegida] = useState("");
  const tamano = useRef(0);
  const ficha = useRef<HTMLElement>(null);
  const fases = useCarga(() => repo.fases(), [repo]);
  const lista = useCarga(() => repo.actividades({
    texto: filtro.texto || undefined, faseId: filtro.faseId || undefined, pagina: filtro.pagina,
  }), [repo, filtro]);

  function filtrar(cambio: { texto?: string; faseId?: string }) {
    tamano.current = 0;
    setFiltro(f => ({ ...f, ...cambio, pagina: 0 }));
  }
  // Se espera a que termine de escribir antes de consultar.
  useEffect(() => {
    if (texto.trim() === filtro.texto) return;
    const t = setTimeout(() => filtrar({ texto: texto.trim() }), 300);
    return () => clearTimeout(t);
  }, [texto, filtro.texto]);
  useEffect(() => {
    if (!abrir) return;
    setTexto(abrir.id);
    filtrar({ texto: abrir.id, faseId: "" });
    setElegida(abrir.id);
    ficha.current?.focus();
  }, [abrir]);

  const filas = lista.datos?.filas ?? [];
  const total = lista.datos?.total ?? 0;
  tamano.current = Math.max(tamano.current, filas.length);
  const actual = filas.find(a => a.id === elegida) ?? filas[0];
  const paginas = tamano.current ? Math.ceil(total / tamano.current) : 0;

  return (
    <section id="consulta">
      <div className="title">
        <h1>Catálogo de preconstrucción</h1>
        <button type="button" onClick={() => { setTexto(""); setElegida(""); filtrar({ texto: "", faseId: "" }); }}>Limpiar filtros</button>
      </div>
      <div className="filters">
        <input id="q" type="search" aria-label="Filtrar actividades" placeholder="Filtrar actividad, entregable o ID…" value={texto} onChange={e => setTexto(e.target.value)} />
        <select id="fase" aria-label="Fase" value={filtro.faseId} disabled={!fases.datos} onChange={e => filtrar({ faseId: e.target.value })}>
          <option value="">Todas las fases</option>
          {fases.datos?.map(f => <option key={f.id} value={f.id}>{f.id + "  " + f.nombre}</option>)}
        </select>
      </div>
      {fases.error && <Fallo texto="No se pudieron cargar las fases." carga={fases} />}
      <Busqueda repo={repo} onVer={onVer} />
      {lista.error ? <Fallo texto="No se pudo consultar el catálogo." carga={lista} />
        : <div className="layout">
          <aside aria-label="Actividades">
            <div className="head">
              <b aria-live="polite">{lista.datos ? total.toLocaleString("es-PE") + (total === 1 ? " actividad" : " actividades") : "Cargando…"}</b>
            </div>
            <div id="resultados" key={filtro.pagina}>
              {filas.map(a => (
                <button type="button" key={a.id} className={a === actual ? "item selected" : "item"} aria-pressed={a === actual}
                  onClick={() => { setElegida(a.id); if (innerWidth <= 780) ficha.current?.scrollIntoView(); }}>
                  <small>{a.id + "  /  " + a.faseId}</small><span>{a.nombre}</span><span className="muted">{a.grupo}</span>
                </button>
              ))}
            </div>
            <div className="head">
              <button type="button" disabled={!filtro.pagina} onClick={() => setFiltro(f => ({ ...f, pagina: f.pagina - 1 }))}>Anterior</button>
              <span>{paginas ? filtro.pagina + 1 + " / " + paginas : "—"}</span>
              <button type="button" disabled={filtro.pagina + 1 >= paginas} onClick={() => setFiltro(f => ({ ...f, pagina: f.pagina + 1 }))}>Siguiente</button>
            </div>
          </aside>
          <article id="ficha" ref={ficha} tabIndex={-1}>
            {!lista.datos ? <p role="status">Cargando actividades…</p>
              : actual ? <Ficha key={actual.id} repo={repo} actividad={actual} />
              : <p>{filtro.texto || filtro.faseId ? "No hay coincidencias. Prueba con menos palabras o limpia los filtros." : "Todavía no hay actividades publicadas en el catálogo."}</p>}
          </article>
        </div>}
    </section>
  );
}
