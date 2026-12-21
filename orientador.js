"use strict";
const Orientador=((etapas)=>{
 const norm=s=>s.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replace(/[^a-z0-9]+/g," ").trim();
 const vacias=new Set("que hay una uno los las del por con para pero como esta esto este estoy estamos somos tenemos tengo aun todavia sin ellos quiero ahora nos falta proyecto hacer puedo adelantar etapa sobre entre todo muy algo mas soy solo siguiente otra otro nuestro nuestra cuento bien nuevo".split(" "));
 const words=s=>norm(s).split(" ").filter(w=>w.length>=3&&!vacias.has(w));
 // k vecinos más cercanos, con palabras y fragmentos para variantes y errores de escritura.
 function features(text){
  const f=new Map();
  for(const w of words(text)){
   f.set(w,1.55);
   if(w.length<4)continue;
   const token="^"+w+"$";
   for(let i=0;i<=token.length-3;i++)f.set(":"+token.slice(i,i+3),1/Math.sqrt(w.length));
  }
  return f;
 }
 const examples=Object.entries(etapas).flatMap(([key,p])=>p.ejemplos.split("|").map(t=>({key,t,f:features(t)})));
 const df=new Map();
 for(const e of examples)for(const k of e.f.keys())df.set(k,(df.get(k)||0)+1);
 function vector(f){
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
 function rank(raw){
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
  function boost(key,weight){list.find(x=>x.key===key).score+=weight}
  const active=t.split(/\b(?:ahora|actualmente|pero|en este momento)\b/).at(-1);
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
 const bloqueos=[
  ["Tercero o aprobación",/esper|municip|autoriza|aprob|cliente|decisi|permiso|licencia|proveedor|demora|respuest/,"Prepara una solicitud breve con el punto exacto por resolver, las opciones y el entregable que se desbloquea con la respuesta."],
  ["Información técnica",/dato|tecnic|interfer|plano|diseno|informe|detalle|estudio|document|informacion/,"Arma un registro de insumos faltantes y marca qué entregables se pueden preparar sin asumir valores técnicos."],
  ["Costo o recursos",/costo|recurso|dinero|presupuesto|financ|equipo|personal|fondos/,"Separa compromisos ya asumidos de costos por aprobar. Prepara dos secuencias con sus necesidades de recursos."],
  ["Plazo o acceso",/plazo|acceso|tiempo|cronograma|ingreso|atras|fecha/,"Traza la secuencia desde la fecha objetivo hacia atrás y separa los preparativos que no requieren acceso al sitio."],
  ["Sin bloqueo",/sin (bloqueo|restriccion)|ningun|^nada|^no$|todo en orden/,"Define qué evidencia aceptará quien recibe la próxima entrega y prepara el formato para registrar su conformidad."]
 ];
 function obstaculo(s){const i=bloqueos.findIndex(([,re])=>re.test(norm(s)));return i<0?null:i}
 function inicial(){return {key:null,choices:[],gate:null,block:null,turns:[],question:"",evidence:"",confirmed:false}}
 function respuesta(t){
  if(/^(no se|no estoy segur|desconozco|por confirmar|tal vez|no recuerdo)/.test(t))return "?";
  if(/^(no\b|aun no|todavia no|falta\b|pendiente|para nada|negativo)|no (?:lo |la |se |nos |me |hemos |han |ha )*(?:ten|teng|lleg|firm|recib|aprob|confirm)|sin confirmar|sin dato|no indica|no precisa|no especifica|excluye|omite/.test(t))return "no";
  if(/^(si\b|claro\b|correcto|afirmativo|ya\b|asi es|confirmado|aprobado)|todos confirmaron|recibimos el acta|tengo el acta/.test(t))return "si";
  return null;
 }
 function paso(prev,text,pick="",model=null){
  const s={...prev,turns:[...prev.turns,{q:prev.question,text}]}, t=norm(text), labels=rank(text);
  const best=labels[0],other=labels[1];
  const direct=keys.find(k=>norm(etapas[k].nombre)===t);
  const chosen=keys.includes(pick)?pick:direct;
  const ans=respuesta(t);
  const change=/^(ahora |pasamos |ya estamos |corrijo|en realidad|cambio de |actualmente|estamos en )/.test(t);
  const vague=/^(el |mi |nuestro )?(cliente|equipo|proveedor) (todavia |aun )?(no (me |nos )?(responde|contesta)|esta esperando)$/.test(t);
  const inferred=!vague&&best.score>=.30&&best.score-other.score>=.07?best.key:null;
  const suggested=keys.includes(model?.etapa)&&words(text).length&&t!=="no se que hacer"?model.etapa:null;
  const phase=chosen||(!prev.key||change||(!ans&&best.score>.76&&best.key!==prev.key&&!pick&&prev.gate!==null)?inferred||suggested:null);
  if(phase&&(phase!==prev.key||chosen||change)){
   Object.assign(s,{key:phase,choices:[],gate:null,block:null,evidence:text,confirmed:!!chosen,start:prev.key?s.turns.length-1:0,more:false,dependency:null});
   if(phase==="ofertas"&&/(no (?:incluy|indica|precisa|especifica|confirma)|sin dato|excluy|omite|no dice|no aclara)/.test(t))s.gate="no";
   if(phase==="permisos"&&/(recibi|lleg|envi|tengo|levantar|subsan|nos han hecho|levantando).{0,45}observacion/.test(t)&&!/\bno\b|sin observacion|ya subsan|ya levant|esperando/.test(t))s.gate="si";
  }else if(!s.key){
   s.choices=labels.filter(x=>x.score>.14).slice(0,3).map(x=>x.key);
  }else if(pick==="mas"||/que mas|otra (tarea|accion)|algo mas|mas ideas/.test(t)){
   s.more=true;
  }else if(pick==="revisar"){
   s.gate=null;
  }else if(s.gate===null){
   s.gate=pick==="duda"?"?":ans||(!pick&&["si","no"].includes(model?.hito)?model.hito:"?");
  }else if(s.block===null||pick.startsWith("b-")){
   s.block=pick.startsWith("b-")?Number(pick.slice(2)):obstaculo(text)??-1;
   s.dependency=null;
  }else if(pick==="responsable"||pick==="pendiente"||([0,1,2,3].includes(s.block)&&s.dependency===null&&ans)){
   s.dependency=pick==="responsable"||ans==="si"?"si":"no";
  }else if(ans&&/(^si$|^no$|hito|aprob|confirm|recib|firm|entreg|pendiente|acta)/.test(t)){
   s.gate=ans;
  }else if(obstaculo(text)!==null)s.block=obstaculo(text);
  if(pick==="otro"){s.block=null;s.dependency=null}
  const p=etapas[s.key];
  s.question=!p?"¿Qué están haciendo hoy? Elige el frente principal o describe el último entregable y lo que falta.":s.gate===null?p.pregunta:s.block===null?"¿Qué te impide avanzar en este frente?":"¿Qué cambió desde entonces o qué otra restricción quieres revisar?";
  if(s.gate===null&&p)s.options=[["si","Sí"],["no","No"],["duda","Por confirmar"]];
  else if(!p)s.options=(s.choices.length?s.choices:keys).map(k=>[k,etapas[k].nombre]);
  else if(s.block===null)s.options=bloqueos.map(([label],i)=>["b-"+i,label]);
  else if([0,1,2,3].includes(s.block)&&s.dependency===null&&!s.more){
   s.question=["¿Sabes quién debe responder y qué decisión le vas a pedir?","¿Sabes quién debe entregar el insumo técnico y en qué versión?","¿Está identificado quién puede liberar los recursos y bajo qué condición?","¿Está confirmado quién puede habilitar el acceso o validar la nueva fecha?"][s.block];
   s.options=[["responsable","Sí"],["pendiente","Aún no"],["otro","Otra restricción"]];
  }else s.options=[...(!s.more?[["mas","¿Qué más puedo preparar?"]]:[]),["otro","Otra restricción"],["revisar","Revisar el hito"]];
  return s;
 }
 function plan(s){
  const p=etapas[s.key];
  if(!p)return [];
  const tasks=[s.gate==="si"?p.si:s.gate==="no"?p.no:p.paralelo];
  if(s.gate==="si"||s.gate==="no")tasks.push(p.paralelo);
  if(s.gate==="?")tasks.push("Deja el hito como pendiente y pide la última evidencia fechada a quien debe validarlo.");
  const all=norm(s.turns.slice(s.start).map(r=>r.text).join(" "));
  if(s.key==="ofertas"&&/reposicion|pavimento|calicata|suelos/.test(all))
   tasks.push("Distingue excavación, relleno y reposición del acabado. Compara precio por punto y total sin dar valor cero a una omisión.");
  if(s.key==="ofertas"&&/estructur|calculo/.test(all))
   tasks.push("Separa memoria de cálculo, planos, modelo editable y rondas de corrección. Identifica quién cubre los cambios de arquitectura.");
  if(s.key==="permisos"&&s.gate==="si"&&/revisor|anteproyecto/.test(all))
   tasks.push("Prepara un borrador del acta de levantamiento y una relación de láminas modificadas. Verifica la revisión antes de reunir firmas.");
  if(s.block!==null)tasks.push(bloqueos[s.block]?.[2]||"Anota qué entrega depende de la restricción y quién puede confirmar que quedó resuelta.");
  if(s.dependency==="si")tasks.push("Deja preparado un borrador para esa persona con el entregable pendiente, el criterio de aceptación y la fecha de respuesta que necesitas.");
  if(s.dependency==="no")tasks.push("Revisa el último acuerdo o encargo. Distingue a quien prepara el insumo de quien puede aprobarlo y marca los roles por confirmar.");
  if(s.more)tasks.push("Arma una lista de verificación para el próximo hito. Asigna a cada requisito una evidencia, un responsable y la decisión que habilita.");
  return tasks;
 }
 // Recuperación local de antecedentes. Los textos del Excel nunca forman parte del prompt generativo.
 function referencias(s,db){
  if(!db||!s.key)return [];
  const q=new Set(words(s.turns.slice(s.start).map(r=>r.text).join(" ")).filter(w=>w.length>=4));
  const hits=[];
  for(const {a} of db.entries){
   const w=new Set(words([a[2],a[3],a[4]].join(" ")));
   const shared=[...w].filter(k=>q.has(k));
   const score=shared.reduce((v,k)=>v+k.length,0)/Math.sqrt(5+w.size);
   if(shared.some(k=>k.length>=6)||shared.length>1)hits.push({id:a[1],title:a[2],score});
  }
  return hits.sort((a,b)=>b.score-a.score).slice(0,3);
 }
 return {inicial,paso,plan,referencias,rank,etapas};
})(typeof module!=="undefined"?require("./etapas.js"):Etapas);
if(typeof module!=="undefined")module.exports=Orientador;
