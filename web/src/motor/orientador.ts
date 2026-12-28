// Traducción de orientador.js (raíz). El comportamiento debe ser idéntico: ver paridad.test.ts.
import { etapas } from "./etapas.ts";
import type { Antecedentes, Estado, Frente, Respuesta, Restriccion, Situacion } from "./tipos.ts";

type Vector = Map<string, number>;
type Puntaje = { key: string; score: number };
export type Modelo = { etapa?: string | null; [dato: string]: unknown } | null;

const norm=(s: string)=>s.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replace(/[^a-z0-9]+/g," ").trim();
const vacias=new Set("que hay una uno los las del por con para pero como esta esto este estoy estamos somos tenemos tengo aun todavia sin ellos quiero ahora nos falta proyecto hacer puedo adelantar etapa sobre entre todo muy algo mas soy solo siguiente otra otro nuestro nuestra cuento bien nuevo".split(" "));
const words=(s: string)=>norm(s).split(" ").filter(w=>w.length>=3&&!vacias.has(w));
// k vecinos más cercanos, con palabras y fragmentos para variantes y errores de escritura.
function features(text: string): Vector{
 const f: Vector=new Map();
 for(const w of words(text)){
  f.set(w,1.55);
  if(w.length<4)continue;
  const token="^"+w+"$";
  for(let i=0;i<=token.length-3;i++)f.set(":"+token.slice(i,i+3),1/Math.sqrt(w.length));
 }
 return f;
}
const examples=Object.entries(etapas).flatMap(([key,p])=>p.ejemplos.split("|").map(t=>({key,t,f:features(t)})));
const df=new Map<string,number>();
for(const e of examples)for(const k of e.f.keys())df.set(k,(df.get(k)||0)+1);
function vector(f: Vector){
 let n=0;
 for(const [k,val] of f){
  const w=val*Math.log(1+examples.length/(1+(df.get(k)||0)));
  n+=w*w;f.set(k,w);
 }
 if(n)for(const [k,w] of f)f.set(k,w/Math.sqrt(n));
 return f;
}
for(const e of examples)vector(e.f);
const keys=Object.keys(etapas);
function rank(raw: string): Puntaje[]{
 const t=norm(raw);
 const v=vector(features(t));
 const scores=examples.map(e=>{
  let score=0;
  for(const [k,x] of e.f)score+=x*(v.get(k)||0);
  return {key:e.key,score};
 }).sort((a,b)=>b.score-a.score);
 const list=keys.map(key=>{
  const [a,b,c]=scores.filter(s=>s.key===key);
  return {key,score:a.score+0.24*b.score+0.12*c.score};
 });
 // Una acción presente pesa más que el objeto de un encargo o un hito futuro.
 function boost(key: string,weight: number){list.find(x=>x.key===key)!.score+=weight}
 const active=t.split(/\b(?:ahora|actualmente|pero|en este momento)\b/).at(-1)!;
 if(/disenando|disenar|proyectando/.test(active)&&!/termine|finalizamos/.test(active))boost("diseno",.65);
 if(/(a punto de|por|vamos a) (empezar|iniciar|arrancar) (la )?obra/.test(active))boost("inicio",.67);
 if(/anteproyecto/.test(active)&&!/revisor|municipal|licencia|observacion/.test(active))boost("concepto",.33);
 if(/desarrollando (una |la )?app/.test(active))boost("obra",.45);
 if(/(iniciando|empezando|arrancando) (un|una|el|la) /.test(active)&&!active.includes("obra"))boost("idea",.38);
 if(/(estamos en|etapa de|fase de) diseno$/.test(active))boost("diseno",.22);
 if(/^(no se que hacer|no se|ayuda|necesito ayuda)$/.test(t))return keys.map(key=>({key,score:0}));
 if(/\b(cotiz|licit|ofertas?|propuestas econ|concurso|comparando proveedores)/.test(active)&&!/(no hay|no tengo|sin) (ofertas|cotizaciones)/.test(active))boost("ofertas",.53);
 if(/municipal|revisor(es)? urbano|licencia|permisos? de (obra|construccion)/.test(active)&&!/(ya (hay|tenemos|tengo) (la )?licencia|licencia (aprobada|otorgada))/.test(active))boost("permisos",.47);
 if(/(no|sin|antes de) (hemos |han |se |ha )?(inici|empez|arranc)|no hay obra/.test(t))boost("obra",-1.6);
 if(/(obra (en marcha|paralizada|iniciada)|en plena obra|ejecutando (la )?obra|en obra|ya iniciamos la obra)/.test(active))boost("obra",.46);
 if(/(ahora|actualmente|en este momento)/.test(t)&&active!==t&&words(active).length){
  const recent=rank(active)[0];boost(recent.key,recent.score*1.1);
 }
 return list.sort((a,b)=>b.score-a.score);
}
const bloqueos: [string,RegExp,string][]=[
 ["Tercero o aprobación",/esper|municip|autoriza|aprob|cliente|decisi|permiso|licencia|proveedor|demora|respuest/,"Prepara una solicitud breve con el punto exacto por resolver, las opciones y el entregable que se desbloquea con la respuesta."],
 ["Información técnica",/dato|tecnic|interfer|plano|diseno|informe|detalle|estudio|document|informacion/,"Arma un registro de insumos faltantes y marca qué entregables se pueden preparar sin asumir valores técnicos."],
 ["Costo o recursos",/costo|recurso|dinero|presupuesto|financ|equipo|personal|fondos/,"Separa compromisos ya asumidos de costos por aprobar. Prepara dos secuencias con sus necesidades de recursos."],
 ["Plazo o acceso",/plazo|acceso|tiempo|cronograma|ingreso|atras|fecha/,"Traza la secuencia desde la fecha objetivo hacia atrás y separa los preparativos que no requieren acceso al sitio."],
 ["Sin bloqueo",/sin (bloqueo|restriccion)|ningun|^nada|^no$|todo en orden/,"Define qué evidencia aceptará quien recibe la próxima entrega y prepara el formato para registrar su conformidad."]
];
function obstaculo(raw: string){
 const t=norm(raw);
 if(/^(sin (bloqueo|restriccion(?:es)?)|no hay (bloqueos?|restricciones)|ningun[ao]?|nada|no|todo en orden)$/.test(t))return 4;
 const exact=bloqueos.findIndex(([label])=>norm(label)===t);
 if(exact>=0)return exact;
 const i=bloqueos.slice(0,4).findIndex(([,re])=>re.test(t));return i<0?null:i;
}
const preguntasDependencia=["¿Sabes quién debe responder y qué decisión le vas a pedir?","¿Sabes quién debe entregar el insumo técnico y en qué versión?","¿Está identificado quién puede liberar los recursos y bajo qué condición?","¿Está confirmado quién puede habilitar el acceso o validar la nueva fecha?"];
const statusText: Record<Situacion,string>={en_curso:"En curso",pendiente_validacion:"Pendiente de validación",pausado:"Orientación finalizada por ahora",cerrado:"Hito validado según declaración del usuario"};
function estadoTexto(s: Pick<Frente,"status">){return statusText[s.status]||"Por revisar"}
function restriccionTexto(r: Restriccion){
 const dep={si:"responsable y condición identificados",no:"responsable o condición pendiente","?":"por confirmar"}[r.dependency!]||"dependencia por revisar";
 return (bloqueos[r.kind]?.[0]||"Otra restricción")+(r.detail?" · "+r.detail:"")+" — "+(r.status==="resuelta"?"resuelta según declaración del usuario":dep+" · pendiente")+(r.note?" ("+r.note+")":"");
}
function nuevoFrente(key: string|null,evidence: string,context: string[],confirmed: boolean): Frente{
 return {key,evidence,context,confirmed,gate:null,block:null,dependency:null,restrictions:[],active:null,blockChecked:false,more:false,step:"gate",status:"en_curso",validation:""};
}
function inicial(): Estado{return {...nuevoFrente(null,"",[],false),step:"identify",choices:[],candidates:[],fronts:{},turns:[],question:"",options:[],notice:"",extra:"",extraQuestion:""}}
function respuesta(t: string): Respuesta|null{
 if(/^(no se|no estoy segur|desconozco|por confirmar|tal vez|no recuerdo)/.test(t))return "?";
 if(/^(no\b|aun no|todavia no|falta\b|pendiente|para nada|negativo)|no (?:lo |la |se |nos |me |hemos |han |ha )*(?:ten|teng|lleg|firm|recib|aprob|confirm)|sin confirmar|sin dato|no indica|no precisa|no especifica|excluye|omite/.test(t))return "no";
 if(/^(si\b|claro\b|correcto|afirmativo|asi es|confirmado|aprobado|ya (?:esta[n]? (?:aprobado|validado|firmado|coordinado|confirmado)|tenemos|tengo|recibimos|firmamos))|todos confirmaron|recibimos el acta|tengo el acta/.test(t))return "si";
 return null;
}
function candidatosSimultaneos(text: string){
 const parts=text.split(/[,;\n]|\s+y\s+/i);
 if(parts.length<2)return [];
 return [...new Set(parts.map(part=>rank(part)).filter(r=>r[0].score>=.30&&r[0].score-r[1].score>=.07).map(r=>r[0].key))];
}
function intent(t: string,pick: string){
 if(pick)return pick;
 if(/^(?:revisar|actualizar|corregir) (?:el )?hito$/.test(t))return "revisar";
 const correction=t.match(/^(?:corrijo|corregir|actualizo|actualizar) (?:la respuesta (?:del|de el) |el )?hito (.+)$/);
 if(correction&&respuesta(correction[1]))return "hito-"+respuesta(correction[1]);
 if(/^(?:otra|agregar (?:una )?otra|anadir (?:una )?otra) restriccion$/.test(t))return "otro";
 if(/^(?:que mas|otra (?:tarea|accion)|algo mas|mas ideas)/.test(t))return "mas";
 if(/^(?:finalizar|terminar|pausar|cerrar) (?:la )?(?:orientacion|sesion)|^guardar y salir$/.test(t))return "pausar";
 if(/^(?:reanudar|reabrir)(?: (?:el )?frente)?$/.test(t))return "reabrir";
 if(/^(?:ya )?no (?:quedan|tengo|tenemos) (?:mas )?(?:restricciones|bloqueos)$/.test(t))return "resolver-todas";
 if(!/\b(?:no|aun|todavia|falta|pendiente|por confirmar|sin resolver)\b/.test(t)&&
    /(?:todas (?:las )?restricciones|todos (?:los )?bloqueos).*(?:resuelt|levantad|cerrad|terminad)|(?:termine|terminamos|resolvi|resolvimos|levante|levantamos|cerre|cerramos).*(?:todas|todos).*(?:restricciones|bloqueos)|^(?:ya )?no quedan restricciones$/.test(t))return "resolver-todas";
 if(!/\b(?:no|aun|todavia|falta|pendiente|por confirmar)\b/.test(t)&&
    /^(?:ya )?(?:resolvi|resolvimos|levante|levantamos|cerre|cerramos) (?:la |el |una |un )?(?:restriccion|bloqueo)\b/.test(t))return "resolver-una";
 if(/(?:marcar|marcalo|dar por).*(?:completad|cerrad|terminad)|^(?:revisar (?:el )?cierre|(?:quiero )?cerrar (?:el )?hito|(?:ya )?puedo (?:continuar|avanzar)|(?:ya )?(?:termine|terminamos) (?:el )?hito)/.test(t)&&!/^no\b/.test(t))return "cerrar";
 if(/^(?:sin (?:bloqueos?|restricciones?)|no hay (?:bloqueos?|restricciones)|ningun[ao]?|todo en orden)$/.test(t))return "b-4";
 const exact=bloqueos.findIndex(([label])=>norm(label)===t);
 if(exact>=0)return "b-"+exact;
 return "";
}
const pendiente=(s: Frente)=>s.restrictions.filter(r=>r.status==="pendiente");
const activo=(s: Frente)=>s.restrictions.find(r=>r.id===s.active);
// Estas preguntas no tienen siempre polaridad positiva: NO a observaciones o
// afectación de todos los frentes no equivale a autorización, solo permite revisar cierre.
function gateReady(s: Frente){return s.gate===(["permisos","obra"].includes(s.key!)?"no":"si")}
function canClose(s: Frente){return gateReady(s)&&s.blockChecked&&!pendiente(s).length}
function volver(s: Estado){
 const r=activo(s);
 s.step=s.gate===null?"gate":r?.status==="pendiente"&&r.dependency===null?"dependency":!s.blockChecked?"block":"followup";
}
function reabrir(s: Estado){s.status="en_curso";s.validation=""}
function agregar(s: Estado,kind: number,text: string,pick: boolean){
 reabrir(s);s.blockChecked=true;
 if(kind===4){
  s.active=null;
  s.notice=pendiente(s).length?"Registrado: no hay otra restricción. Las anteriores siguen pendientes hasta que las declares resueltas.":"Registrado: no hay restricciones adicionales declaradas.";
  volver(s);return;
 }
 const detail=pick?"":text;
 let r=s.restrictions.find(r=>r.kind===kind&&norm(r.detail)===norm(detail));
 if(r&&r.status==="pendiente"){
  s.active=r.id;s.notice="Esta restricción ya está registrada; conservé su estado.";
 }else{
  r={id:Math.max(0,...s.restrictions.map(x=>x.id))+1,kind,detail,dependency:null,note:"",status:"pendiente",resolution:""};
  s.restrictions=[...s.restrictions,r];s.active=r.id;s.notice="Restricción registrada. Las anteriores se mantienen.";
 }
 if(kind===-1&&r.dependency===null){r.dependency="?";s.notice="Restricción registrada como otra. Identifica quién puede resolverla."}
 volver(s);
}
function proponerFrentes(s: Estado){
 const list=[...s.candidates,...Object.keys(s.fronts),keys[keys.indexOf(s.key!)+1]].filter(k=>k&&k!==s.key&&s.fronts[k]?.status!=="cerrado");
 return [...new Set(list)].slice(0,4).map((k): [string,string]=>[k,(s.fronts[k]?"Retomar · ":"Revisar · ")+etapas[k].nombre]);
}
function finalizarVista(s: Estado){
 const p=etapas[s.key!],r=activo(s),open=pendiente(s);
 s.block=r?.kind??(s.blockChecked?4:null);s.dependency=r?.dependency??null;
 const salida: [string,string][]=[["pausar","Finalizar orientación por ahora"]];
 const seguimiento: [string,string][]=[["cerrar","Revisar cierre del hito"],["otro","Agregar otra restricción"],["revisar","Actualizar respuesta del hito"],...(!s.more?[["mas","¿Qué más puedo preparar?"] as [string,string]]:[]),...salida];
 if(!p){
  s.question="¿Qué están haciendo hoy? Elige el frente principal o describe el último entregable y lo que falta.";
  s.options=(s.choices.length?s.choices:keys).map(k=>[k,etapas[k].nombre]);return s;
 }
 if(s.step==="gate"){
  s.question=p.pregunta;s.options=[["si","Sí"],["no","No"],["duda","Por confirmar"],...salida];
 }else if(s.step==="block"){
  s.question="¿Qué te impide avanzar en este frente?";s.options=[...bloqueos.map(([label],i): [string,string]=>["b-"+i,i===4&&s.restrictions.length?"Sin otra restricción":label]),...salida];
 }else if(s.step==="dependency"&&r&&preguntasDependencia[r.kind]){
  s.question=preguntasDependencia[r.kind];s.options=[["responsable","Sí"],["pendiente","Aún no"],["duda","Por confirmar"],["otro","Agregar otra restricción"],...salida];
 }else if(s.step==="closure"){
  if(canClose(s)){
   s.question="¿El responsable validó el hito y las evidencias necesarias para su cierre?";
   s.options=[["validar-cierre","Sí, el responsable validó el hito"],["pendiente-cierre","Aún falta la validación"],["otro","Agregar otra restricción"],["revisar","Actualizar respuesta del hito"],...salida];
  }else{
   s.question="Aún no se puede cerrar: "+[!gateReady(s)?"respuesta del hito pendiente o incompatible con el cierre":"",!s.blockChecked?"restricciones por revisar":"",open.length?open.length+(open.length===1?" restricción pendiente":" restricciones pendientes"):""].filter(Boolean).join("; ")+". Elige qué resolver o finaliza la orientación por ahora.";
   s.options=[...(!gateReady(s)?[["revisar","Actualizar respuesta del hito"] as [string,string]]:[]),...(!s.blockChecked?[["otro","Revisar restricciones"] as [string,string]]:[]),...open.map((x): [string,string]=>["resolver-"+x.id,"Declarar resuelta · "+(bloqueos[x.kind]?.[0]||"Otra restricción")+(x.detail?" · "+x.detail.slice(0,45):"")]),...(open.length?[["resolver-todas","Declaro todas las restricciones resueltas"] as [string,string]]:[]),...salida];
  }
 }else if(s.step==="terminal"){
  s.question=s.status==="cerrado"?"Hito registrado como validado por el usuario. Puedes revisar otro frente o descargar el resumen.":s.status==="pendiente_validacion"?"Validación del hito pendiente. Puedes retomar este frente cuando esté disponible o revisar otro.":"Orientación finalizada por ahora. Se conservan las restricciones y validaciones pendientes. Puedes retomar cuando lo necesites.";
  s.options=[...proponerFrentes(s),["reabrir",s.status==="cerrado"?"Reabrir este frente":"Retomar este frente"]];
 }else{
  s.step="followup";
  s.question=open.length?"Hay "+open.length+(open.length===1?" restricción pendiente":" restricciones pendientes")+". ¿Quieres revisar el cierre, registrar otra o finalizar por ahora?":"Puedes revisar el cierre o registrar otra restricción. ¿Cómo deseas continuar?";
  s.options=seguimiento;
 }
 return s;
}
function snapshot(s: Estado): Frente{
 const {key,evidence,context,confirmed,gate,block,dependency,restrictions,active,blockChecked,more,step,status,validation}=s;
 return {key,evidence,context,confirmed,gate,block,dependency,restrictions,active,blockChecked,more,step,status,validation};
}
function paso(prev: Estado,text: string,pick="",model: Modelo=null): Estado{
 const t=norm(text),cmd=intent(t,pick),labels=rank(text),best=labels[0],other=labels[1];
 const s: Estado={...prev,restrictions:prev.restrictions.map(r=>({...r})),context:[...prev.context],fronts:{...prev.fronts},candidates:[...prev.candidates],turns:[...prev.turns,{q:prev.question,text}],notice:"",extra:"",extraQuestion:""};
 const direct=keys.find(k=>norm(etapas[k].nombre)===t);
 const chosen=keys.includes(cmd)?cmd:direct, ans=respuesta(t);
 const change=/^(ahora |pasamos |ya estamos |corrijo|en realidad|cambio de |actualmente|estamos en )/.test(t);
 const vague=/^(el |mi |nuestro )?(cliente|equipo|proveedor) (todavia |aun )?(no (me |nos )?(responde|contesta)|esta esperando)$/.test(t);
 const inferred=!vague&&best.score>=.30&&best.score-other.score>=.07?best.key:null;
 const suggested=keys.includes(model?.etapa!)&&words(text).length&&t!=="no se que hacer"?model!.etapa:null;
 const phase=chosen||(!cmd&&(!prev.key||change||(!ans&&best.score>.76&&best.key!==prev.key&&prev.step==="followup"&&obstaculo(text)===null))?inferred||suggested:null);
 if(!prev.key&&!chosen){
  s.candidates=[...new Set([...s.candidates,...candidatosSimultaneos(text)])];
 }
 if(phase){
  if(phase===prev.key){
   s.confirmed=s.confirmed||!!chosen;s.notice="Este frente ya está registrado; conservé su estado.";
  }else{
   if(!prev.key&&!chosen)s.candidates=[...new Set([...s.candidates,...labels.filter(x=>x.score>.14&&best.score-x.score<.2).slice(0,3).map(x=>x.key)])].filter(k=>k!==phase);
   const saved=s.fronts[phase];
   if(saved){
    Object.assign(s,saved,{restrictions:saved.restrictions.map(r=>({...r})),context:[...saved.context],confirmed:saved.confirmed||!!chosen});
    if(!chosen)s.context.push(text);
    s.notice="Frente retomado con su estado anterior.";
   }else{
    const relato=!prev.key?prev.turns.map(r=>r.text).concat(text):s.candidates.includes(phase)&&!prev.fronts[phase]?[prev.turns[0]?.text,text].filter(Boolean):[text];
    Object.assign(s,nuevoFrente(phase,relato[0],relato,!!chosen));
    if(phase==="ofertas"&&/(no (?:incluy|indica|precisa|especifica|confirma)|sin dato|excluy|omite|no dice|no aclara)/.test(norm(relato.join(" "))))s.gate="no";
    if(phase==="permisos"&&/(recibi|lleg|envi|tengo|levantar|subsan|nos han hecho|levantando).{0,45}observacion/.test(t)&&!/\bno\b|sin observacion|ya subsan|ya levant|esperando/.test(t))s.gate="si";
    volver(s);
   }
  }
 }else if(!s.key){
  s.choices=labels.filter(x=>x.score>.14).slice(0,3).map(x=>x.key);
  s.candidates=[...new Set([...s.candidates,...s.choices])];
 }else if(cmd==="pausar"||cmd==="pendiente-cierre"){
  if(s.status!=="cerrado")s.status=cmd==="pendiente-cierre"?"pendiente_validacion":"pausado";
  s.step="terminal";s.notice="Conservé el estado en esta sesión. Puedes descargarlo o retomar el frente.";
 }else if(cmd==="reabrir"){
  reabrir(s);volver(s);s.notice="Frente reabierto; conservé las respuestas y restricciones.";
 }else if(cmd==="cerrar"){
  if(s.status!=="cerrado"){s.status="pendiente_validacion";s.step="closure";s.notice="El cierre requiere revisar el hito, las restricciones y la conformidad del responsable."}
 }else if(cmd==="resolver-una"){
  const kind=obstaculo(text),matches=pendiente(s).filter(r=>kind===null||kind===4||r.kind===kind);
  if(matches.length===1){
   s.restrictions=s.restrictions.map(r=>r.id===matches[0].id?{...r,status:"resuelta",resolution:text}:r);
   s.notice="Registré tu declaración de resolución. Conservé las demás restricciones.";
  }else s.notice="No puedo identificar una única restricción; elige cuál declarar resuelta.";
  if(s.status!=="cerrado"){s.status="pendiente_validacion";s.step="closure"}
 }else if(cmd==="resolver-todas"||/^resolver-\d+$/.test(cmd)){
  const id=cmd==="resolver-todas"?null:Number(cmd.slice(9));
  s.restrictions=s.restrictions.map(r=>r.status==="pendiente"&&(id===null||r.id===id)?{...r,status:"resuelta",resolution:text}:r);
  if(id===null)s.blockChecked=true;
  if(s.status!=="cerrado"){s.status="pendiente_validacion";s.step="closure";s.notice="Registré tu declaración de resolución. Todavía se requiere revisar la conformidad del hito."}
 }else if(cmd==="validar-cierre"||s.step==="closure"&&canClose(s)&&/^(si|si el responsable (?:valido|ha validado) el hito|el responsable (?:valido|ha validado) el hito(?: y las evidencias)?)$/.test(t)){
  if(s.step==="closure"&&canClose(s)){
   s.status="cerrado";s.step="terminal";s.validation=text;s.notice="Cierre registrado según tu confirmación. No constituye una autorización independiente.";
  }else{s.notice="No se puede cerrar sin revisar las condiciones y la validación del responsable."}
 }else if(s.step==="closure"&&canClose(s)&&["no","?"].includes(ans!)){
  s.status="pendiente_validacion";s.step="terminal";s.notice="La validación del hito sigue pendiente; conservé el estado.";
 }else if(/^hito-(?:si|no|\?)$/.test(cmd)){
  const answer=cmd.slice(5) as Respuesta,old=s.gate;
  s.gate=answer;reabrir(s);volver(s);s.notice=old===answer?"Hito sin cambios.":"Respuesta del hito actualizada; conservé las restricciones.";
 }else if(cmd==="revisar"){
  reabrir(s);s.step="gate";s.notice=s.gate!==null?"Conservé tu respuesta anterior hasta que indiques un cambio.":"Confirma la respuesta del hito.";
 }else if(cmd==="otro"){
  reabrir(s);s.step="block";s.notice="Las restricciones anteriores se conservan.";
 }else if(/^b-[0-4]$/.test(cmd)){
  agregar(s,Number(cmd.slice(2)),text,true);
 }else if(cmd==="mas"){
  s.notice=s.more?"La lista de verificación ya está en el plan. Si tienes un nuevo dato, regístralo; también puedes revisar el cierre.":"Añadí la lista de verificación al plan de preparación. Puedes revisar el cierre o agregar restricciones.";s.more=true;
 }else if(s.step==="terminal"){
  s.notice="El frente mantiene su estado. Retómalo o selecciona otro frente para registrar un cambio.";
 }else if(s.step==="gate"){
  const answer=cmd==="duda"?"?":cmd==="si"?"si":cmd==="no"?"no":ans||"?";
  const old=s.gate;s.gate=answer;reabrir(s);
  if(old===answer)s.notice="Hito sin cambios. Conservé la respuesta y las restricciones; puedes revisar el cierre.";
  else if(answer==="?")s.notice="Respuesta por confirmar. No se ha dado por válido el hito.";
  if(!pick)s.context.push(text);
  volver(s);
 }else if(s.step==="dependency"){
  const r=activo(s);
  if(r){
   r.dependency=cmd==="responsable"?"si":cmd==="pendiente"?"no":cmd==="duda"?"?":ans||"?";
   r.note=!pick&&!/^(si|no|aun no|por confirmar)$/.test(t)?text:"";
   if(!pick)s.context.push(text);
   s.notice="Dependencia registrada; identificar al responsable no significa que la restricción esté resuelta.";
  }
  volver(s);
 }else if(s.step==="block"){
  agregar(s,obstaculo(text)??-1,text,false);s.context.push(text);
 }else if(s.step==="followup"&&obstaculo(text)!==null&&obstaculo(text)!==4){
  agregar(s,obstaculo(text)!,text,false);s.context.push(text);
 }else{
  if(!pick)s.context.push(text);
  s.notice=s.step==="closure"?"Para cerrar, utiliza las opciones de validación o actualiza las condiciones pendientes.":"Contexto anotado. Elige la acción que corresponde; no cambié ninguna respuesta sin confirmación.";
 }
 finalizarVista(s);
 if(s.key)s.fronts[s.key]=snapshot(s);
 return s;
}
function plan(s: Frente): string[]{
 const p=etapas[s.key!];
 if(!p)return [];
 if(s.status==="cerrado")return ["Conserva las evidencias del cierre declarado y revisa las dependencias del próximo frente antes de avanzar."];
 const tasks=[s.gate==="si"?p.si:s.gate==="no"?p.no:p.paralelo];
 if(s.gate==="si"||s.gate==="no")tasks.push(p.paralelo);
 if(s.gate==="?")tasks.push("Deja el hito como pendiente y pide la última evidencia fechada a quien debe validarlo.");
 const all=norm(s.context.join(" "));
 if(s.key==="ofertas"&&/reposicion|pavimento|calicata|suelos/.test(all))
  tasks.push("Distingue excavación, relleno y reposición del acabado. Compara precio por punto y total sin dar valor cero a una omisión.");
 if(s.key==="ofertas"&&/estructur|calculo/.test(all))
  tasks.push("Separa memoria de cálculo, planos, modelo editable y rondas de corrección. Identifica quién cubre los cambios de arquitectura.");
 if(s.key==="permisos"&&s.gate==="si"&&/revisor|anteproyecto/.test(all))
  tasks.push("Prepara un borrador del acta de levantamiento y una relación de láminas modificadas. Verifica la revisión antes de reunir firmas.");
 for(const r of pendiente(s)){
  tasks.push(bloqueos[r.kind]?.[2]||"Anota qué entrega depende de la restricción y quién puede confirmar que quedó resuelta.");
  if(r.dependency==="si")tasks.push("Deja preparado un borrador para esa persona con el entregable pendiente, el criterio de aceptación y la fecha de respuesta que necesitas.");
  else if(r.dependency==="no"||r.dependency==="?")tasks.push("Revisa el último acuerdo o encargo. Distingue a quien prepara el insumo de quien puede aprobarlo y marca los roles por confirmar.");
 }
 if(s.blockChecked&&!pendiente(s).length)tasks.push(bloqueos[4][2]);
 if(s.more)tasks.push("Arma una lista de verificación para el próximo hito. Asigna a cada requisito una evidencia, un responsable y la decisión que habilita.");
 return [...new Set(tasks)];
}
// Recuperación local de antecedentes. Los textos del Excel nunca forman parte del prompt generativo.
function referencias(s: Frente,db: Antecedentes|null|undefined){
 if(!db||!s.key)return [];
 const q=new Set(words(s.context.join(" ")).filter(w=>w.length>=4));
 const hits: {id:string;title:string;score:number}[]=[];
 for(const {a} of db.entries){
  const w=new Set(words([a[2],a[3],a[4]].join(" ")));
  const shared=[...w].filter(k=>q.has(k));
  const score=shared.reduce((v,k)=>v+k.length,0)/Math.sqrt(5+w.size);
  if(shared.some(k=>k.length>=6)||shared.length>1)hits.push({id:a[1],title:a[2],score});
 }
 return hits.sort((a,b)=>b.score-a.score).slice(0,3);
}
export const Orientador={inicial,paso,plan,referencias,rank,etapas,estadoTexto,restriccionTexto};
