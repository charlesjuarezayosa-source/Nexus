// Puerta de entrada: sesión con correo y contraseña y pertenencia a una organización.
import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { cliente } from "../datos/cliente.ts";
import { crearRepositorio } from "../datos/repositorio.ts";
import type { Repositorio } from "../datos/contratos.ts";

const repo = cliente ? crearRepositorio(cliente) : null;
const Logo = () => <img className="logo-acceso" src="/logo.webp" width="480" height="340" alt="IpCorp Perú" />;

export function Acceso({ children }: { children: (repo: Repositorio, salir: () => void) => ReactNode }) {
  // undefined: todavía se está comprobando; null: sin sesión.
  const [usuario, setUsuario] = useState<string | null | undefined>(undefined);
  const [permiso, setPermiso] = useState<{ usuario: string; tiene: boolean } | null>(null);
  const [error, setError] = useState("");
  const [intento, setIntento] = useState(0);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!cliente) return;
    // Emite la sesión inicial y los cambios. No se llama a Supabase dentro del aviso (bloquea el cliente).
    const { data } = cliente.auth.onAuthStateChange((_evento, sesion) => {
      setUsuario(sesion?.user.id ?? null);
      if (!sesion) setPermiso(null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!repo || !usuario) return;
    let vigente = true;
    setError("");
    repo.organizaciones().then(
      (lista) => { if (vigente) setPermiso({ usuario, tiene: lista.length > 0 }); },
      () => { if (vigente) setError("No se pudo comprobar tu acceso. Revisa la conexión y vuelve a intentarlo."); },
    );
    return () => { vigente = false; };
  }, [usuario, intento]);

  async function salir() {
    setError("");
    const resultado = await cliente!.auth.signOut({ scope: "local" });
    if (resultado.error) setError("No se pudo cerrar la sesión. Vuelve a intentarlo.");
  }

  async function entrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    setEnviando(true);
    setError("");
    const resultado = await cliente!.auth.signInWithPassword({
      email: String(datos.get("correo")),
      password: String(datos.get("contrasena")),
    });
    setEnviando(false);
    if (resultado.error)
      setError(resultado.error.code === "invalid_credentials"
        ? "Correo o contraseña incorrectos."
        : "No se pudo iniciar sesión. Revisa la conexión y vuelve a intentarlo.");
  }

  const aviso = error && <p id="mensaje" role="alert">{error}</p>;

  if (!repo)
    return (
      <main>
        <h1>Falta configurar la conexión</h1>
        <p>
          Copia <code>web/.env.example</code> como <code>web/.env</code> y completa <code>VITE_SUPABASE_URL</code> y{" "}
          <code>VITE_SUPABASE_ANON_KEY</code> con la dirección del proyecto y su clave pública (anon). No uses nunca
          la clave <code>service_role</code>.
        </p>
        <p>Después, reinicia el servidor de desarrollo o vuelve a compilar.</p>
      </main>
    );

  if (usuario === undefined)
    return <main><p role="status">Comprobando la sesión…</p></main>;

  if (usuario === null)
    return (
      <main style={{ maxWidth: 420 }}>
        <Logo />
        <h1>Iniciar sesión</h1>
        {aviso}
        <form onSubmit={entrar}>
          <label>Correo<input name="correo" type="email" autoComplete="username" required /></label>
          <label>Contraseña<input name="contrasena" type="password" autoComplete="current-password" required /></label>
          <button className="main" type="submit" disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
        </form>
        <p className="muted">Las cuentas las crea el administrador de tu organización.</p>
      </main>
    );

  if (permiso?.usuario !== usuario)
    return (
      <main>
        {aviso || <p role="status">Comprobando tu acceso…</p>}
        {error && <button type="button" onClick={() => setIntento((n) => n + 1)}>Reintentar</button>}{" "}
        <button type="button" onClick={salir}>Salir</button>
      </main>
    );

  if (!permiso.tiene)
    return (
      <main>
        <h1>Sin acceso</h1>
        {aviso}
        <p>Tu cuenta no pertenece a ninguna organización. Pide al administrador que te agregue.</p>
        <button type="button" onClick={salir}>Salir</button>
      </main>
    );

  return <>{aviso}{children(repo, salir)}</>;
}
