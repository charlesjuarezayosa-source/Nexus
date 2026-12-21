"use strict";
// El navegador controla el micrófono. La aplicación solo recibe texto.
function prepararVoz(input) {
 const Reconocimiento=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
 const micro=$("dictar"),leer=$("escuchar"),sintesis=globalThis.speechSynthesis;
 let sesion=null,lectura=null,respuesta="",ocupado=false;
 function avisar(t){txt("estadoVoz",t)}
 function actualizar(){
  const activa=!!sesion;
  input.readOnly=activa;
  $("enviar").disabled=activa||ocupado;
  micro.disabled=ocupado||!!sesion?.cerrando;
  micro.setAttribute("aria-pressed",String(activa));
  txt("accionVoz",activa?"Detener":"Dictar");
  leer.disabled=activa;
  leer.hidden=!respuesta||!vozLocal();
  leer.textContent=lectura?"Detener lectura":"Escuchar respuesta";
  for(const n of document.querySelectorAll("#opciones button, #ejemplos button, #ruta select"))n.disabled=activa||ocupado;
 }
 function terminar(s,mensaje){
  if(s!==sesion)return;
  clearTimeout(s.timer);
  sesion=null;
  actualizar();
  avisar(mensaje||(s.exceso?"Se alcanzó el límite de texto. Revisa el final antes de enviar.":input.value!==s.base?"Revisa el texto y pulsa Enviar.":"No se detectó voz. Intenta de nuevo o escribe."));
 }
 function cancelar(){
  if(lectura){lectura=null;sintesis.cancel()}
  if(sesion){
   const s=sesion;
   terminar(s,"");
   try{s.rec.abort()}catch{}
  }
  avisar("");actualizar();
 }
 const errores={
  "not-allowed":"Habilita el micrófono en los permisos del sitio o escribe tu consulta.",
  "service-not-allowed":"El navegador bloqueó el dictado. Puedes usar el micrófono del teclado.",
  "audio-capture":"Comprueba que el micrófono esté conectado y disponible.",
  "no-speech":"No se detectó voz. Pulsa Dictar para volver a intentarlo.",
  "network":"No hay conexión con el servicio de dictado. Escribe o usa el micrófono del teclado.",
  "language-not-supported":"Este equipo no admite el dictado en español de Perú. Prueba el micrófono del teclado."
 };
 function detener(){
  const s=sesion;
  if(!s||s.cerrando)return;
  s.cerrando=true;
  actualizar();avisar("Terminando el dictado…");
  clearTimeout(s.timer);
  s.timer=setTimeout(()=>{if(s===sesion){cancelar();avisar("Dictado detenido. Revisa el texto antes de enviarlo.")}},3500);
  try{s.rec.stop()}catch{cancelar()}
 }
 micro.onclick=()=>{
  if(sesion)return detener();
  cancelar();
  if(!Reconocimiento||!globalThis.isSecureContext){
   avisar("Dictado no disponible en este navegador. Escribe o usa el micrófono del teclado.");
   input.focus();return;
  }
  if(input.value.length>=input.maxLength)return avisar("El campo está lleno. Acorta el texto antes de dictar.");
  try{
   const rec=new Reconocimiento(),s=sesion={rec,base:input.value};
   rec.lang="es-PE";rec.continuous=true;rec.interimResults=true;
   rec.onstart=()=>{if(s===sesion&&!s.cerrando)avisar("Escuchando… Pulsa Detener al terminar.")};
   rec.onresult=e=>{
    if(s!==sesion)return;
    // El evento contiene también las frases anteriores y las hipótesis corregidas.
    const frase=Array.from(e.results,r=>r[0].transcript.trim()).filter(Boolean).join(" ");
    if(!frase)return;
    const valor=s.base+(/\S$/.test(s.base)?" ":"")+frase;
    s.exceso=valor.length>input.maxLength;
    input.value=valor.slice(0,input.maxLength);
    input.scrollTop=input.scrollHeight;
    if(s.exceso)detener();
   };
   rec.onerror=e=>terminar(s,errores[e.error]||"Se interrumpió el dictado. Revisa el texto o continúa escribiendo.");
   rec.onend=()=>terminar(s);
   actualizar();avisar("Activando el micrófono… Si se solicita, permite su uso.");
   s.timer=setTimeout(detener,90000);
   rec.start();
  }catch{cancelar();avisar("No se pudo iniciar el dictado. Revisa los permisos o usa el teclado.")}
 };
 function vozLocal(){
  if(!sintesis||!globalThis.SpeechSynthesisUtterance)return;
  const voces=sintesis.getVoices().filter(v=>v.localService&&/^es([-_]|$)/i.test(v.lang));
  return voces.find(v=>/^es[-_]PE$/i.test(v.lang))||voces[0];
 }
 leer.onclick=()=>{
  if(lectura)return cancelar();
  const voz=vozLocal();
  if(!voz||!respuesta||sesion)return actualizar();
  const u=lectura=new SpeechSynthesisUtterance(respuesta);
  u.voice=voz;u.lang=voz.lang;
  u.onend=u.onerror=e=>{
   if(lectura!==u)return;
   lectura=null;actualizar();
   if(e.type==="error")avisar("No se pudo leer la respuesta en este equipo.");
  };
  actualizar();
  try{sintesis.speak(u)}catch{cancelar();avisar("No se pudo iniciar la lectura.")}
 };
 sintesis?.addEventListener("voiceschanged",actualizar);
 document.addEventListener("visibilitychange",()=>{if(document.hidden)cancelar()});
 window.addEventListener("pagehide",cancelar);
 input.addEventListener("input",()=>avisar(""));
 return {cancelar,dictando:()=>!!sesion,mostrar(texto,cargando){
  respuesta=texto;ocupado=cargando;actualizar();
 }};
}
