// Chat del asistente: conversa con IA y, si está apagada o falla, con las preguntas guiadas del motor.
import { useEffect, useRef, useState } from "react";
import { Orientador } from "../motor/orientador.ts";
import { aplicarIA, conSueltas, peticionIA } from "../motor/ia.ts";
import type { Antecedentes, Estado, Respuesta } from "../motor/tipos.ts";
import type { Repositorio, TurnoIA } from "../datos/contratos.ts";
import { Icono } from "./Dibujos.tsx";
import { mensajeError } from "./comunes.tsx";
import { Fuentes } from "./Fuentes.tsx";

export interface Catalogo { version: string; antecedentes: Antecedentes }
export type EstadoCatalogo = { fase: "cargando" } | { fase: "error"; error: string } | { fase: "listo"; catalogo: Catalogo | null };

const etapas = Orientador.etapas;
const respuestas: Record<Respuesta, string> = { si: "Sí", no: "No", "?": "Por confirmar" };
const ejemplos = [
  ["Comparar cotizaciones", "costo", "Tengo tres cotizaciones de estudio de suelos. Una no indica si incluye la reposición del pavimento."],
  ["Revisión municipal", "municipio", "Ingresamos el anteproyecto a revisión municipal y estamos esperando una respuesta."],
  ["Coordinar planos", "planos", "Estamos coordinando los planos de estructuras y hay interferencias con las instalaciones."],
] as const;
const vacia = [
  ["Etapa probable", "Ubica el frente actual y corrige la interpretación si hace falta."],
  ["Qué adelantar", "Prepara entregables mientras se resuelve una dependencia."],
  ["Próximo hito", "Identifica qué debe confirmarse antes de avanzar."],
];

// La guía del catálogo solo vale para la etapa con la que se escribió.
const guiaDe = (s: Estado) => s.guia && s.guia.etapa === s.key ? s.guia : null;

export function resumen(s: Estado, catalogo: Catalogo | null) {
  const p = etapas[s.key!];
  const guia = guiaDe(s);
  const refs = catalogo ? Orientador.referencias(s, catalogo.antecedentes) : [];
  const frentes = Object.values(s.fronts).flatMap(f => {
    if (!f.key) return [];
    return [etapas[f.key].nombre + " · " + Orientador.estadoTexto(f),
      "Hito: " + etapas[f.key].pregunta + " " + (f.gate ? respuestas[f.gate] : "Sin respuesta"),
      ...f.restrictions.map(r => "• " + Orientador.restriccionTexto(r)),
      f.validation ? "Validación declarada: " + f.validation : "", ""];
  });
  return ["IpCorp Perú · Orientación preliminar", p.nombre, "", ...s.turns.flatMap(t => [t.q, t.text, ""]),
    "Estado de los frentes", ...frentes,
    ...s.candidates.filter(k => !s.fronts[k]).map(k => etapas[k].nombre + " · Por revisar (hipótesis)"),
    "Qué puedes adelantar", ...(guia?.adelantar.length ? guia.adelantar : Orientador.plan(s)).map(x => "• " + x),
    "Próximo hito", guia?.hito ?? p.siguiente, "Para precisar", s.question,
    catalogo ? "Coincidencias de texto · " + catalogo.version : "", ...refs.map(r => r.id + " · " + r.title),
    "Valida los requisitos, autorizaciones y decisiones con el responsable."].join("\n");
}

function descargar(s: Estado, catalogo: Catalogo | null) {
  if (!s.key) return;
  const data = resumen(s, catalogo);
  const a = document.createElement("a");
  a.download = "Orientacion_IpCorp_Peru.txt";
  a.href = URL.createObjectURL(new Blob([data], { type: "text/plain;charset=utf-8" }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

interface Props {
  repo: Repositorio;
  proyectoId: string;
  conversacionId: string | null;
  catalogo: EstadoCatalogo;
  reintentarCatalogo(): void;
  onGuardado(conversacionId: string): void;
  onGuardadoFuera(): void;
  onNueva(): void;
  onVer(actividadId: string): void;
  enfocar: boolean;
}

export function Asistente({ repo, proyectoId, conversacionId, catalogo, reintentarCatalogo, onGuardado, onGuardadoFuera, onNueva, onVer, enfocar }: Props) {
  // El id se fija al montar; la conversación nueva se crea con el primer mensaje.
  const [inicialId] = useState(conversacionId);
  const id = useRef(inicialId);
  const [estado, setEstado] = useState<Estado | null>(() => inicialId ? null : Orientador.inicial());
  const [errorCarga, setErrorCarga] = useState("");
  const [intento, setIntento] = useState(0);
  const [texto, setTexto] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [conIA, setConIA] = useState(() => localStorage.getItem("conIA") !== "no");
  const [citas, setCitas] = useState<TurnoIA["citas"]>([]);
  const [aviso, setAviso] = useState("");
  const ocupado = useRef(false);
  const montado = useRef(true);
  const entrada = useRef<HTMLTextAreaElement>(null);
  const historia = useRef<HTMLDivElement>(null);
  const preguntas = useRef<HTMLDivElement>(null);
  const ruta = useRef<HTMLElement>(null);

  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; };
  }, []);
  useEffect(() => { if (enfocar) entrada.current?.focus(); }, [enfocar]);
  useEffect(() => {
    if (!inicialId) return;
    let vigente = true;
    setErrorCarga("");
    repo.cargarConversacion(inicialId).then(
      s => { if (vigente) setEstado(s); },
      e => { if (vigente) setErrorCarga(mensajeError(e)); });
    return () => { vigente = false; };
  }, [repo, inicialId, intento]);
  const turnos = estado?.turns.length ?? 0;
  useEffect(() => {
    if (historia.current) historia.current.scrollTop = historia.current.scrollHeight;
    if (turnos) preguntas.current?.scrollIntoView({ block: "nearest" });
  }, [turnos]);

  async function enviar(mensaje: string, pick = "", delCampo = false) {
    const limpio = mensaje.trim();
    if (!estado || ocupado.current || !limpio) return;
    ocupado.current = true;
    setGuardando(true);
    setError("");
    try {
      // Los botones del motor no pasan por la IA.
      let turno: TurnoIA | null = null;
      let fallo = "";
      if (conIA && !pick) {
        try { turno = await repo.conversar(peticionIA(estado, limpio)); }
        catch (e) { fallo = "Sin IA en este mensaje: " + mensajeError(e) + " Respondí con las preguntas guiadas."; }
      }
      const siguiente = turno ? aplicarIA(estado, limpio, turno) : conSueltas(estado, Orientador.paso(estado, limpio, pick));
      if (!id.current) id.current = await repo.crearConversacion(proyectoId);
      await repo.guardarTurno(id.current, estado, siguiente);
      // Ya se abrió otra conversación: solo falta que esta aparezca en la lista.
      if (!montado.current) return onGuardadoFuera();
      setEstado(siguiente);
      setCitas(turno?.citas ?? []);
      setAviso(fallo);
      if (delCampo) setTexto("");
      onGuardado(id.current);
    } catch (e) {
      // Si otra ventana avanzó, se carga lo guardado y lo escrito se conserva para reenviarlo.
      const actual = id.current && mensajeError(e).includes("cambió en otra ventana")
        ? await repo.cargarConversacion(id.current).catch(() => null) : null;
      if (!montado.current) return;
      if (actual) {
        setEstado(actual);
        setCitas([]);
        setError("La conversación cambió en otra ventana y ya la actualicé. Revísala y vuelve a enviar.");
      } else setError("No se pudo guardar tu mensaje. " + mensajeError(e) + " Inténtalo otra vez.");
    } finally {
      ocupado.current = false;
      if (montado.current) setGuardando(false);
    }
  }

  if (!estado) {
    return errorCarga
      ? <div className="aviso" role="alert"><p>No se pudo abrir la conversación. {errorCarga}</p>
          <button type="button" onClick={() => setIntento(n => n + 1)}>Reintentar</button>{" "}
          <button type="button" onClick={onNueva}>Nueva conversación</button></div>
      : <p role="status">Cargando conversación…</p>;
  }

  const s = estado;
  const empezado = s.turns.length > 0;
  const etapa = s.key ? etapas[s.key] : null;
  const datos = catalogo.fase === "listo" ? catalogo.catalogo : null;
  const otros = [...new Set([...Object.keys(s.fronts), ...s.candidates])].filter(k => k !== s.key);
  const guia = guiaDe(s);
  const tareas = !etapa ? [] : guia?.adelantar.length ? guia.adelantar : Orientador.plan(s);
  const refs = etapa && datos ? Orientador.referencias(s, datos.antecedentes) : [];
  const pendientes = s.restrictions.filter(r => r.status === "pendiente").length;

  const selector = (
    <label className="muted">Ajustar el frente
      <select value={s.key ?? ""} disabled={guardando}
        onChange={e => { const k = e.target.value; if (k) void enviar(etapas[k].nombre, k); }}>
        <option value="">Elegir otra etapa…</option>
        {Object.entries(etapas).map(([k, p]) => <option key={k} value={k}>{p.nombre}</option>)}
      </select>
    </label>
  );

  return (
    <section id="asistente" className={empezado ? undefined : "portada"}>
      <div className="title">
        <h1 className="sr">Asistente de proyectos</h1>
        {empezado && <button type="button" id="nuevo" onClick={onNueva}>Nueva conversación</button>}
      </div>
      {!empezado && (
        <div id="saludo">
          <h1>¿Qué está pasando en tu proyecto?</h1>
          <p>Cuéntame dónde estás y qué te falta. Te ayudaré a identificar la etapa, qué puedes adelantar y el próximo hito.</p>
        </div>
      )}
      <div className="workspace">
        <article id="charla">
          <div id="historia" ref={historia} role="log" aria-label="Conversación">
            {s.turns.map((t, i) => [
              t.q ? <p key={"q" + i} className="consultaIA">{t.q}</p> : null,
              <div key={"t" + i} className="burbuja">{t.text}</div>,
            ])}
          </div>
          <div id="preguntas" ref={preguntas} aria-live="polite">
            <div id="orientacion">
              {empezado && etapa && <>
                <strong>{etapa.nombre + " · " + Orientador.estadoTexto(s)}</strong>
                {s.notice && <div>{s.notice}</div>}
                {s.step !== "terminal" && tareas.length > 0 && <div>{tareas[tareas.length - 1]}</div>}
              </>}
            </div>
            <p id="pregunta" className={s.question.includes("\n\n") ? "larga" : undefined}>{s.question}</p>
            {citas.filter(c => c.tipo === "activity").map(c =>
              <button type="button" className="ref" key={c.id} onClick={() => onVer(c.id)}>{c.id + " · " + c.titulo}</button>)}
            <div id="opciones">
              {s.options.map(([k, etiqueta]) => (
                <button type="button" key={k} disabled={guardando} onClick={() => void enviar(etiqueta, k)}>{etiqueta}</button>
              ))}
              {empezado && etapa && (
                <button type="button" className="salto movil" onClick={() => ruta.current?.scrollIntoView({ block: "start" })}>Ver qué adelantar ↓</button>
              )}
            </div>
          </div>
          {aviso && <p className="aviso" role="status">{aviso}</p>}
          {empezado && !conIA && <Fuentes repo={repo} pregunta={texto.trim() || s.turns[0].text} onVer={onVer} />}
          {error && <p className="aviso" role="alert">{error}</p>}
          <form id="dialogo" onSubmit={e => { e.preventDefault(); void enviar(texto, "", true); }}>
            <label htmlFor="relato" className="sr">{empezado ? "Tu respuesta" : "Tu situación"}</label>
            <textarea id="relato" ref={entrada} rows={3} maxLength={3000} required value={texto} readOnly={guardando}
              placeholder={empezado ? "Escribe tu respuesta o añade un cambio…" : "Estamos comparando tres ofertas y una no detalla las exclusiones…"}
              onChange={e => setTexto(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void enviar(texto, "", true); }
              }} />
            <div className="head">
              <details id="modo">
                <summary><Icono nombre="pulso" /><span>{conIA ? "IA conversacional" : "IA local · Clasificador"}</span><span className="info" aria-hidden="true">i</span></summary>
                <label><input type="checkbox" checked={conIA} disabled={guardando}
                  onChange={e => { setConIA(e.target.checked); localStorage.setItem("conIA", e.target.checked ? "si" : "no"); }} /> Conversar con IA</label>
                <p className="muted">{conIA
                  ? "Tu mensaje, la conversación reciente y lo encontrado en el catálogo se envían a OpenAI."
                  : "Preguntas guiadas y sugerencias calculadas en tu equipo."} La conversación se guarda en tu proyecto.</p>
              </details>
              <div className="accionesVoz">
                <button className="main" id="enviar" disabled={guardando}>{guardando ? (conIA ? "Pensando…" : "Guardando…") : "Enviar"}<Icono nombre="enviarIcono" /></button>
              </div>
            </div>
          </form>
          <div className="sugerencias">
            <h2>Prueba con un ejemplo</h2>
            <div id="ejemplos">
              {ejemplos.map(([etiqueta, icono, valor]) => (
                <button type="button" key={etiqueta} onClick={() => { setTexto(valor); entrada.current?.focus(); }}>
                  <Icono nombre={icono} />{etiqueta}<Icono nombre="subir" />
                </button>
              ))}
            </div>
          </div>
          <p className="privacidad"><Icono nombre="escudo" />{conIA ? "Con IA, tu texto se envía a OpenAI." : "El asistente analiza el texto en tu equipo."} La conversación se guarda en tu proyecto.</p>
        </article>
        <aside id="ruta" ref={ruta} aria-label="Orientación del proyecto" aria-live="polite">
          {!etapa ? <>
            <h2>{empezado ? "Aún falta contexto" : "Qué vas a obtener"}</h2>
            {empezado && <p>Necesito identificar el trabajo en curso antes de sugerir una etapa.</p>}
            {empezado && s.candidates.length > 0 && <>
              <h3>Etapas probables</h3>
              {s.candidates.filter(k => etapas[k]).map(k => (
                <button type="button" key={k} className="ref" disabled={guardando} onClick={() => void enviar(etapas[k].nombre, k)}>{etapas[k].nombre}</button>
              ))}
            </>}
            {vacia.map(([titulo, detalle]) => <div key={titulo}><h3>{titulo}</h3><p>{detalle}</p></div>)}
            {empezado && selector}
          </> : <>
            <div className="etapa">
            <small>{s.confirmed ? "Frente seleccionado" : "Etapa probable"}</small>
            <h2>{etapa.nombre}</h2>
            <p className="muted">{"Según tu descripción · «" + s.evidence.slice(0, 220) + (s.evidence.length > 220 ? "…" : "") + "»"}</p>
            {selector}
            <p className="note">{Orientador.estadoTexto(s)}</p>
            {s.gate !== null && <p className="muted">{etapa.pregunta + " " + respuestas[s.gate] + "."}</p>}
            </div>
            {s.restrictions.length > 0 ? <div className="bloque restricciones">
              <h3>{"Restricciones · " + pendientes + (pendientes === 1 ? " pendiente" : " pendientes")}</h3>
              <ul>{s.restrictions.map(r => <li key={r.id}>{Orientador.restriccionTexto(r)}</li>)}</ul>
            </div> : s.blockChecked && <p className="muted">No se han declarado restricciones pendientes.</p>}
            {s.validation && <p className="muted">{"Validación declarada: " + s.validation + ". Verifica el respaldo documental."}</p>}
            {otros.length > 0 && <>
              <h3>Otros frentes</h3>
              {otros.map(k => (
                <button type="button" key={k} className="ref" disabled={guardando} onClick={() => void enviar(etapas[k].nombre, k)}>
                  {etapas[k].nombre + " · " + (s.fronts[k] ? Orientador.estadoTexto(s.fronts[k]) : "Por revisar (hipótesis)")}
                </button>
              ))}
            </>}
            <div className="bloque adelantar">
            <h3>{guia?.adelantar.length ? "Qué puedes adelantar · según el catálogo" : "Qué puedes adelantar"}</h3>
            <ul>{tareas.map(t => <li key={t}>{t}</li>)}</ul>
            </div>
            <div className="bloque hito">
            <h3>{s.status === "cerrado" ? "Hito revisado" : "Próximo hito"}</h3>
            <p>{guia?.hito ?? etapa.siguiente}</p>
            </div>
            {datos ? <>
              <h3>{"Antecedentes del catálogo · " + datos.version}</h3>
              <p className="muted">{refs.length ? "Coincidencias de texto. Revisa la evidencia antes de aplicarla al caso." : "Sin coincidencias suficientes para este relato."}</p>
              {refs.map(r => <button type="button" key={r.id} className="ref" onClick={() => onVer(r.id)}>{r.id + " · " + r.title}</button>)}
            </> : catalogo.fase === "cargando" ? <p className="muted" role="status">Cargando antecedentes del catálogo…</p>
              : catalogo.fase === "error" ? <>
                <p className="muted">No se pudieron cargar los antecedentes. {catalogo.error}</p>
                <button type="button" className="ref" onClick={reintentarCatalogo}>Reintentar antecedentes</button>
              </> : <p className="muted">No hay un catálogo publicado para buscar antecedentes.</p>}
            <button type="button" onClick={() => descargar(s, datos)}>Descargar resumen</button>
          </>}
        </aside>
      </div>
    </section>
  );
}
