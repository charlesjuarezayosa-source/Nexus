import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Acceso } from "./acceso/Acceso.tsx";
import type { Conversacion, Organizacion, Proyecto, Repositorio } from "./datos/contratos.ts";
import { Asistente, type EstadoCatalogo } from "./pantallas/Asistente.tsx";
import { Consulta } from "./pantallas/Consulta.tsx";
import { Historial } from "./pantallas/Historial.tsx";
import { Simbolos } from "./pantallas/Dibujos.tsx";
import { mensajeError } from "./pantallas/comunes.tsx";

export function App() {
  return <Acceso>{(repo, salir) => <Principal repo={repo} salir={salir} />}</Acceso>;
}

function Marco({ estado, salir, children }: { estado: string; salir(): void; children: ReactNode }) {
  return <>
    <Simbolos />
    <header><div className="bar">
      <strong className="brand"><svg viewBox="0 0 34 36" width="34" height="36" aria-hidden="true"><path fill="currentColor" d="m17 1 16 8-16 8L1 9zM1 13l14 7v15L1 27z" /><path fill="#2996ad" d="M19 20l14-7v14l-14 8z" /></svg>IpCorp Perú</strong>
      <span className="product">Asistente de proyectos</span>
      <span id="estado">{estado}</span>
      <button type="button" id="cambiar" onClick={() => salir()}>Salir</button>
    </div></header>
    <main>{children}</main>
    <footer><span>IpCorp Perú</span><span>Orientación preliminar. Valida las decisiones con los responsables del proyecto.</span></footer>
  </>;
}

type Vista = "asistente" | "historial" | "consulta";

interface Base { organizaciones: Organizacion[]; proyectos: Proyecto[] }

function Principal({ repo, salir }: { repo: Repositorio; salir(): void }) {
  const [base, setBase] = useState<Base | null>(null);
  const [errorBase, setErrorBase] = useState("");
  const [intentoBase, setIntentoBase] = useState(0);
  const [catalogo, setCatalogo] = useState<EstadoCatalogo>({ fase: "cargando" });
  const [intentoCatalogo, setIntentoCatalogo] = useState(0);
  const [proyectoId, setProyectoId] = useState("");
  const [conversaciones, setConversaciones] = useState<Conversacion[] | null>(null);
  const [errorLista, setErrorLista] = useState("");
  const [version, setVersion] = useState(0);
  // "clave" cambia solo cuando el usuario elige otra conversación: así el chat no se reinicia al guardar.
  const [charla, setCharla] = useState<{ id: string | null; clave: number }>({ id: null, clave: 0 });
  const [vista, setVista] = useState<Vista>("asistente");
  const [abrir, setAbrir] = useState<{ id: string; n: number } | null>(null);
  const [consultada, setConsultada] = useState(false);
  const [creando, setCreando] = useState(false);

  useEffect(() => {
    let vigente = true;
    setErrorBase("");
    Promise.all([repo.organizaciones(), repo.proyectos()]).then(
      ([organizaciones, proyectos]) => {
        if (!vigente) return;
        setBase({ organizaciones, proyectos });
        setProyectoId(proyectos[0]?.id ?? "");
      },
      e => { if (vigente) setErrorBase(mensajeError(e)); });
    return () => { vigente = false; };
  }, [repo, intentoBase]);

  useEffect(() => {
    let vigente = true;
    setCatalogo({ fase: "cargando" });
    (async () => {
      const v = await repo.versionCatalogo();
      return v ? { version: v, antecedentes: await repo.antecedentes() } : null;
    })().then(
      c => { if (vigente) setCatalogo({ fase: "listo", catalogo: c }); },
      e => { if (vigente) setCatalogo({ fase: "error", error: mensajeError(e) }); });
    return () => { vigente = false; };
  }, [repo, intentoCatalogo]);

  useEffect(() => {
    if (!proyectoId) return;
    let vigente = true;
    setErrorLista("");
    repo.conversaciones(proyectoId).then(
      lista => { if (vigente) setConversaciones(lista); },
      e => { if (vigente) setErrorLista(mensajeError(e)); });
    return () => { vigente = false; };
  }, [repo, proyectoId, version]);

  const elegir = useCallback((id: string | null) => setCharla(c => ({ id, clave: c.clave + 1 })), []);
  function cambiarProyecto(id: string) {
    setProyectoId(id);
    setConversaciones(null);
    elegir(null);
  }
  function agregarProyecto(p: Proyecto) {
    setBase(b => b && { ...b, proyectos: [...b.proyectos, p].sort((x, y) => x.nombre.localeCompare(y.nombre, "es")) });
    setCreando(false);
    cambiarProyecto(p.id);
  }
  function ir(destino: Vista) {
    setVista(destino);
    if (destino === "consulta") setConsultada(true);
    window.scrollTo(0, 0);
  }
  function continuar(c: Conversacion) {
    if (c.proyectoId !== proyectoId) {
      setProyectoId(c.proyectoId);
      setConversaciones(null);
    }
    elegir(c.id);
    ir("asistente");
  }
  function ver(id: string) {
    setAbrir(a => ({ id, n: (a?.n ?? 0) + 1 }));
    ir("consulta");
  }

  if (!base) {
    return <Marco estado="Conectando" salir={salir}>
      {errorBase
        ? <div className="aviso" role="alert"><p>No se pudieron cargar tus proyectos. {errorBase}</p><button type="button" onClick={() => setIntentoBase(n => n + 1)}>Reintentar</button></div>
        : <p role="status">Cargando tus proyectos…</p>}
    </Marco>;
  }
  const { organizaciones, proyectos } = base;
  if (!organizaciones.length) {
    return <Marco estado="Sin acceso" salir={salir}>
      <p className="aviso" role="alert">Tu usuario todavía no pertenece a ninguna organización. Pide acceso al administrador.</p>
    </Marco>;
  }
  const prefijo = catalogo.fase === "listo" && catalogo.catalogo ? catalogo.catalogo.version + " · " : "";
  const organizacion = organizaciones.length === 1 ? organizaciones[0].nombre : "En línea";

  return (
    <Marco estado={prefijo + organizacion} salir={salir}>
      <nav aria-label="Secciones">
        <button type="button" className={vista === "asistente" ? "on" : ""} aria-pressed={vista === "asistente"} onClick={() => ir("asistente")}>Asistente</button>
        <button type="button" className={vista === "historial" ? "on" : ""} aria-pressed={vista === "historial"} onClick={() => ir("historial")}>Historial</button>
        <button type="button" className={vista === "consulta" ? "on" : ""} aria-pressed={vista === "consulta"} onClick={() => ir("consulta")}>Actividades</button>
      </nav>
      {!proyectos.length ? (
        <NuevoProyecto titulo={<h1>Crea tu primer proyecto</h1>} repo={repo} organizaciones={organizaciones} visible={vista === "asistente"}
          onCreado={agregarProyecto} />
      ) : (
        <div hidden={vista !== "asistente"}>
          <div className="filters seleccion">
            <label>Proyecto
              <select value={proyectoId} onChange={e => cambiarProyecto(e.target.value)}>
                {proyectos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </label>
            <label>Conversación
              <select value={charla.id ?? ""} disabled={!conversaciones} onChange={e => elegir(e.target.value || null)}>
                <option value="">{conversaciones || errorLista ? "Nueva conversación" : "Cargando…"}</option>
                {charla.id && !conversaciones?.some(c => c.id === charla.id) && <option value={charla.id}>Conversación actual</option>}
                {conversaciones?.map(c => <option key={c.id} value={c.id}>{c.titulo + " · " + new Date(c.actualizada).toLocaleDateString("es-PE")}</option>)}
              </select>
            </label>
            <button type="button" aria-expanded={creando} onClick={() => setCreando(c => !c)}>{creando ? "Cancelar" : "Nuevo proyecto"}</button>
          </div>
          {creando && <NuevoProyecto titulo={<h2>Nuevo proyecto</h2>} repo={repo} organizaciones={organizaciones} visible onCreado={agregarProyecto} />}
          {errorLista && <div className="aviso" role="alert"><p>No se pudieron cargar las conversaciones. {errorLista}</p><button type="button" onClick={() => setVersion(n => n + 1)}>Reintentar</button></div>}
          <Asistente key={proyectoId + ":" + charla.clave} repo={repo} proyectoId={proyectoId} conversacionId={charla.id}
            enfocar={charla.clave > 0 && !charla.id} catalogo={catalogo} reintentarCatalogo={() => setIntentoCatalogo(n => n + 1)}
            onGuardado={id => { setCharla(c => ({ ...c, id })); setVersion(n => n + 1); }}
            onGuardadoFuera={() => setVersion(n => n + 1)}
            onNueva={() => elegir(null)} onVer={ver} />
        </div>
      )}
      {/* Se monta al entrar: así la lista siempre está al día. */}
      {vista === "historial" && <Historial repo={repo} proyectos={proyectos} version={version} abierta={charla.id}
        onAbrir={continuar} onNueva={() => { elegir(null); ir("asistente"); }} />}
      {consultada && <div hidden={vista !== "consulta"}><Consulta repo={repo} abrir={abrir} onVer={ver} /></div>}
    </Marco>
  );
}

function NuevoProyecto({ titulo, repo, organizaciones, visible, onCreado }: { titulo: ReactNode; repo: Repositorio; organizaciones: Organizacion[]; visible: boolean; onCreado(p: Proyecto): void }) {
  const [nombre, setNombre] = useState("");
  const [organizacionId, setOrganizacionId] = useState(organizaciones[0].id);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  async function crear(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim() || guardando) return;
    setGuardando(true);
    setError("");
    try {
      onCreado(await repo.crearProyecto(organizacionId, nombre.trim()));
    } catch (err) {
      setError("No se pudo crear el proyecto. " + mensajeError(err));
      setGuardando(false);
    }
  }
  return (
    <section hidden={!visible}>
      {titulo}
      <form onSubmit={crear}>
        <label>Nombre del proyecto<input required autoFocus maxLength={120} value={nombre} onChange={e => setNombre(e.target.value)} /></label>
        {organizaciones.length > 1 && (
          <label>Organización
            <select value={organizacionId} onChange={e => setOrganizacionId(e.target.value)}>
              {organizaciones.map(o => <option key={o.id} value={o.id}>{o.nombre}</option>)}
            </select>
          </label>
        )}
        <button className="main" disabled={guardando}>{guardando ? "Creando…" : "Crear proyecto"}</button>
        {error && <p className="aviso" role="alert">{error}</p>}
      </form>
    </section>
  );
}
