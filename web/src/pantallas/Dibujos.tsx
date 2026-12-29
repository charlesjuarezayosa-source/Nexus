// Ilustraciones copiadas de index.html.
export const Simbolos = () => (
<svg xmlns="http://www.w3.org/2000/svg" className="symbols" aria-hidden="true">
 <symbol id="microfono" viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></symbol>
 <symbol id="hoja" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 12h8v6H8zM8 15h8m-4-3v6"/></symbol>
 <symbol id="costo" viewBox="0 0 24 24"><path d="M5 4h13v16l-3-2-3.5 2L8 18l-3 2zM8 8h7m-7 4h3M14 12h1"/></symbol>
 <symbol id="municipio" viewBox="0 0 24 24"><path d="m2 8 10-5 10 5v1H2zM5 12v6m5-6v6m4-6v6m5-6v6M2 21h20"/></symbol>
 <symbol id="planos" viewBox="0 0 24 24"><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16"/></symbol>
 <symbol id="enviarIcono" viewBox="0 0 24 24"><path d="M21 3 3 10l8 3 3 8zM11 13 21 3"/></symbol>
 <symbol id="escudo" viewBox="0 0 24 24"><path d="M12 2 4 5v6q0 6 8 11 8-5 8-11V5zM8 12l3 3 5-6"/></symbol>
 <symbol id="pulso" viewBox="0 0 24 24"><path d="M2 10v4m5-8v12m5-16v20m5-15v10m5-7v4"/></symbol>
 <symbol id="lupa" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></symbol>
 <symbol id="subir" viewBox="0 0 24 24"><path d="M5 19 19 5M6 5h13v13"/></symbol>
</svg>
);

export const Icono = ({ nombre }: { nombre: string }) => (
 <svg className="icon" aria-hidden="true"><use href={"#" + nombre} /></svg>
);
