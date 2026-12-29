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

export const Edificio = () => (
<svg className="edificio" viewBox="0 0 600 346" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <defs>
   <pattern id="malla" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0v32" stroke="#47d4ec" strokeWidth=".6" opacity=".36"/><circle r="1" fill="#47d4ec" opacity=".55"/></pattern>
   <linearGradient id="cristal" x2=".85" y2="1"><stop stopColor="#136779"/><stop offset=".65" stopColor="#0a2938"/><stop offset="1" stopColor="#0a121e"/></linearGradient>
   <linearGradient id="sombra"><stop stopColor="#0e3b49"/><stop offset="1" stopColor="#08111a"/></linearGradient>
   <radialGradient id="luz"><stop stopColor="#1995b3" stopOpacity=".24"/><stop offset="1" stopColor="#1291a9" stopOpacity="0"/></radialGradient>
   <linearGradient id="fade" x2="0" y2="1"><stop stopColor="white"/><stop offset=".75" stopColor="white"/><stop offset="1"/></linearGradient>
   <mask id="base"><path fill="url(#fade)" d="M0 0h600v346H0z"/></mask>
   <g id="linea" stroke="#6ee9fd"><path d="M114 107 307 35 444 82" strokeWidth="1.4"/><path d="M114 112 307 42 444 88" opacity=".85"/><path d="M119 116 307 49 440 93" opacity=".4"/></g>
   <g id="punto"><circle r="7" fill="#47d4ec" fillOpacity=".14"/><circle r="3.2" fill="#bafaff" stroke="#47d4ec"/></g>
   <path id="marca" d="M-5 0H5M0-5V5" stroke="currentColor" strokeWidth="1.2"/>
   <path id="planta" d="M16 242 182 188 394 229M16 248 182 196 394 235" stroke="#60ddf2" strokeWidth="1.5"/>
  </defs>
  <g mask="url(#base)">
   <ellipse cx="315" cy="179" rx="288" ry="186" fill="url(#luz)"/>
   <path fill="url(#malla)" d="M18 14h572v318H18z" opacity=".52"/>
   <g stroke="#47d4ec" strokeWidth=".8" opacity=".56">
    <path d="M83 45v272m31-249v233m193-295v326M444 33v294M482 60v274M13 107h264M75 35h387M372 82h177M7 290h570M5 197h593M40 270h519" strokeDasharray="5 5"/>
    <path d="m14 144 376-140M225 7l340 116M7 281l543-119M110 81l201-75m-200 70 6 9m187-84 6 10M66 111v164m-6-164h12m-12 164h12M470 82h24m-12 0v208m-12 0h24"/>
    <path d="m28 299 236-33 326 43M5 319l225-22 328 28M98 314l26-130 35-18M456 232l55-44h57M43 56h104l32 25"/>
   </g>
   <g stroke="#3e9bb1" strokeWidth=".9" opacity=".6">
    <path d="M402 205l115-62 58 17v148H402zM517 143v183m-115-112 115-59 58 17m-173 54 115-54 58 15m-173 51 115-49 58 13m-173 48 115-44 58 11m-173 45 115-39 58 9m-173 42 115-34 58 7m-173 39 115-29 58 5M499 154v156m-14-150v150m49-161v161m20-156v156"/>
   </g>
   <path fill="url(#cristal)" d="M118 108 307 35v290l-189-6z"/>
   <path fill="url(#sombra)" d="M307 35 442 82v232l-135 11z"/>
   <g stroke="#68dcee" strokeWidth=".85" opacity=".74">
    <path d="M120 108v190m13-196v196m14-201v201m14-207v207m15-213v213m16-219v220m17-226v228m18-235v245m19-252v258m19-265v268m20-275v278M307 35v290m20-283v274m18-268v267m17-261v260m16-255v254m14-249v248m14-243v242m13-237v236m12-232v232m10-228v228"/>
    <path d="M127 106v200m26-210v216m29-226v219m34-229v223m37-242v261m40-275v277m41-267v264m34-253v257m30-246v241m26-232v230" opacity=".45"/>
   </g>
   <g fill="#54d5eb" fillOpacity=".18"><path d="m133 118 28-11v28l-28 10zM209 104l18-6v22l-18 6zM246 69l39-14v28l-39 13zM265 159l20-4v22l-20 4zM327 78l35 11v24l-35-11zM392 149l27 6v21l-27-6zM362 184l16 3v27l-16-3z"/></g>
   <use href="#linea"/><use href="#linea" transform="translate(0 36) scale(1 .885)"/><use href="#linea" transform="translate(0 72) scale(1 .77)"/>
   <use href="#linea" transform="translate(0 108) scale(1 .655)"/><use href="#linea" transform="translate(0 144) scale(1 .54)"/>
   <use href="#linea" transform="translate(0 180) scale(1 .425)"/><use href="#linea" transform="translate(0 216) scale(1 .31)"/>
   <use href="#linea" transform="translate(0 252) scale(1 .195)"/>
   <path d="M114 107v195M307 35v269M444 82v220M301 38v270M312 38v270" stroke="#76eaff" strokeWidth="1.5"/>
   <path d="M17 242 182 188v141H17z" fill="url(#sombra)"/><path d="M182 188 392 229v100H182z" fill="url(#cristal)"/>
   <g stroke="#5cc8de" opacity=".8">
    <path d="M24 242v80m17-87v87m18-93v93m21-100v100m23-107v107m25-115v115m26-123v123m28-134v134m25-128v128m23-124v124m23-119v119m22-115v115m22-111v111m21-106v106m20-103v103m19-99v99m17-96v96m17-93v93"/>
    <path d="m19 254 163-51 209 38M19 273l163-31 209 24M19 295l163-14 209 11"/>
   </g>
   <use href="#planta"/><use href="#planta" transform="translate(0 100) scale(1 .68)"/><use href="#planta" transform="translate(0 200) scale(1 .36)"/>
   <path d="M182 188v133M188 190v132m206-93v102" stroke="#98f2ff" strokeWidth="1.8"/>
   <g color="#47d4ec"><use href="#marca" x="83" y="107"/><use href="#marca" x="114" y="35"/><use href="#marca" x="444" y="35"/><use href="#marca" x="482" y="82"/><use href="#marca" x="518" y="107"/><use href="#marca" x="54" y="197"/></g>
   <use href="#punto" x="307" y="35"/><use href="#punto" x="114" y="107"/><use href="#punto" x="444" y="82"/><use href="#punto" x="182" y="188"/><use href="#punto" x="394" y="229"/>
  </g>
 </svg>
);

export const Icono = ({ nombre }: { nombre: string }) => (
 <svg className="icon" aria-hidden="true"><use href={"#" + nombre} /></svg>
);
