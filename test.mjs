import test from "node:test";
import assert from "node:assert/strict";
import C from "./catalogo.js";
import M from "./orientador.js";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
test("cada recurso publicado lleva su versión de contenido",()=>{
 const read=path=>readFileSync(new URL(path,import.meta.url));
 const assets=[...read("index.html").toString().matchAll(/(?:src|href)="([^"?]+)\?v=([a-f0-9]+)"/g)];
 assert.equal(assets.length,10);
 for(const [,path,ver] of assets){
  const buffer=read(path);
  const sha=createHash("sha1").update("blob "+buffer.length+"\0").update(buffer).digest("hex");
  assert.equal(ver,sha.slice(0,8),path);
 }
});
const contar=text=>M.paso(M.inicial(),text);
test("pide contexto sin inventar una etapa",()=>{
 for(const text of ["Ayuda","No sé qué hacer","El cliente aún no responde","Mi proyecto está paralizado"]){
  assert.equal(contar(text).key,null);
  assert.deepEqual(M.plan(contar(text)),[]);
 }
});
test("identifica el frente actual y distingue compra de ejecución de un estudio",()=>{
 for(const [text,key] of [
  ["Quiero construir una clínica y estoy esperando cotizaciones de estructuras","ofertas"],
  ["Estoy cotizando un estudio de suelos","ofertas"],
  ["Estamos haciendo un levantamiento topográfico","estudios"],
  ["Me aprobaron el anteproyecto y estoy esperando la licencia","permisos"],
  ["Ya tenemos la licencia y ahora estamos comparando ofertas","ofertas"],
  ["Estamos coordinando los planos de estructuras y hay interferencias con las instalaciones.","diseno"],
  ["Ya firmamos el contrato y vamos a empezar la obra","inicio"],
  ["La obra ya arrancó, pero no tenemos equipos","obra"],
  ["Estamos en pruebas","entrega"]
 ])assert.equal(contar(text).key,key,text);
});
test("no propone subsanar un acta ausente y conserva el contexto",()=>{
 const s=contar("Ingresamos el anteproyecto a revisión municipal y estamos esperando una respuesta.");
 assert.equal(s.gate,null);
 const a=M.paso(s,"No, aún no nos responden"),b=M.paso(s,"Sí");
 assert.doesNotMatch(M.plan(a).join(" "),/levantamiento/);
 assert.match(M.plan(b).join(" "),/levantamiento/);
 const r=M.paso(a,"Tercero o aprobación","b-0");
 assert.match(r.question,/quién debe responder/);
 const c=M.paso(r,"Aún no","pendiente");
 assert.equal(c.dependency,"no");
 assert.equal(c.key,"permisos");
 assert.equal(c.turns.length,4);
});
test("acepta correcciones y mantiene las recomendaciones de cada frente por separado",()=>{
 const s=contar("Tengo tres cotizaciones de suelos y una no indica si incluye la reposición");
 assert.equal(s.gate,"no");
 assert.match(M.plan(s).join(" "),/valor cero/);
 const t=M.paso(s,"Ahora estamos coordinando los planos de estructuras");
 assert.equal(t.key,"diseno");
 assert.equal(t.gate,null);
 assert.doesNotMatch(M.plan(t).join(" "),/reposici/);
 const chosen=M.paso(t,"Presupuesto y planificación","costos");
 assert.equal(chosen.key,"costos");
 assert.ok(chosen.confirmed);
});
test("un hito incierto queda pendiente y la clasificación manual prevalece",()=>{
 const s=M.paso(M.inicial(),"Estudios y levantamientos","estudios",{etapa:"ofertas"});
 assert.equal(s.key,"estudios");
 assert.equal(M.paso(s,"No sé").gate,"?");
 assert.equal(M.paso(s,"Por confirmar","duda",{hito:"si"}).gate,"?");
});
test("los antecedentes provienen del libro cargado",()=>{
 const s=contar("Planos de estructuras y memoria de cimentación");
 assert.deepEqual(M.referencias(s,null),[]);
 assert.equal(M.referencias(s,C.prepare(C.build(fixture())))[0].id,"A");
});
function fixture(){
 return {avisos:[],Actividades:[["","A","Revisar cimentación","Memoria","Diseño","F1","Ingeniería","Alcance","P","","","S","R","1","Uso"]],
 Registros:[["","R","S","Anexo 1 / 14","Guía","Suelos","Informe","Revisión","","","Alcance"]],
 Fuentes:[["","S","Guía","Ejemplo"]],Alcances:[["","R","Prueba","Profundidad","3 m","Campo","F1","S","","","3","m","","","A","","Nota"]],
 Procesos:[["","PM","P"]],Versiones:[["","v0001","",1]],Lecturas:[],Usos:[],
 "Vínculos":[["","A","R","S","Anexo","Procedencia"],["","A","R","S","p.1","Afinidad propuesta"]]};
}
test("omite afinidades y busca por localizador completo",()=>{
 const d=C.prepare(C.build(fixture()));
 assert.equal(d.origins.size,1);
 assert.equal(C.search(d,{query:"cimentacion 14"})[0].a[1],"A");
 assert.equal(d.notas.get("R"),"Nota");
});
test("solo recupera textos de la misma evidencia",()=>{
 const v=fixture(),w=fixture();v.Actividades[0][17]="Evaluar el informe";
 w.Versiones[0][1]="v0002";
 assert.equal(C.prepare(C.build(w),C.build(v)).recuperados,1);
 w.Actividades[0][3]="Otro producto";
 assert.equal(C.prepare(C.build(w),C.build(v)).recuperados,0);
});
test("cuenta una sola vez la actividad con dos nuevas evidencias",()=>{
 const w=fixture();w.Versiones[0][1]="v0002";
 for(const id of ["R2","R3"]){
   w.Registros.push(["",id,"S","Anexo"]);
   w["Vínculos"].push(["","A",id,"S","p.","Procedencia"]);
 }
 const d=C.prepare(C.build(w),C.build(fixture()));
 assert.deepEqual(d.diff.reuso,["A"]);assert.equal(d.diff.tabla[3][5],2);
});
test("rechaza ID repetido y procedencia huérfana",()=>{
 const w=fixture();w.Actividades.push(w.Actividades[0]);
 assert.throws(()=>C.build(w),/duplicado/);
 const v=fixture();v["Vínculos"][0][2]="otro";
 assert.throws(()=>C.build(v),/incompleto/);
});
test("mantiene separados casos y bases de medida",()=>{
 const d=fixture();d.Alcances.push(["","X","Prueba","Profundidad","300 cm","Campo","F1","T","","","300","cm"]);
 const rows=C.matriz({scopes:new Map(d.Alcances.map(s=>[s[1],s]))},"Prueba",["S","T","U"]);
 assert.equal(rows.length,2);assert.equal(rows[0].values[1].length,0);
 assert.equal(C.matriz(C.build(fixture()),"Otro",["S"]).length,0);
});

import {runInNewContext} from "node:vm";
function probarVoz(){
 const nodos={},$=id=>nodos[id]??={setAttribute(){},addEventListener(){}};
 const entorno={$,txt:(id,v)=>$(id).textContent=v,document:{addEventListener(){},querySelectorAll:()=>[]},
  window:{addEventListener(){}},isSecureContext:true,setTimeout,clearTimeout,
  SpeechRecognition:class{
   start(){entorno.micro=this;this.onstart()}
   stop(){this.onend()}
   abort(){this.abortado=true}
   dictar(transcript){this.onresult({results:[[{transcript}]]})}
  }
 };
 const input=Object.assign($("relato"),{maxLength:3000,value:"Expediente"});
 const voz=runInNewContext(readFileSync(new URL("voz.js",import.meta.url),"utf8")+'\nprepararVoz($("relato"))',entorno);
 return {voz,$,entorno,input};
}
test("el dictado corrige hipótesis sin repetirlas y deja un borrador editable",()=>{
 const {voz,$,entorno,input}=probarVoz();
 $("dictar").onclick();
 assert.equal(entorno.micro.lang,"es-PE");
 assert.ok($("enviar").disabled);
 entorno.micro.dictar("en revi");
 entorno.micro.dictar("en revisión");
 $("dictar").onclick();
 assert.equal(input.value,"Expediente en revisión");
 assert.ok(!voz.dictando()&&!input.readOnly&&!$("enviar").disabled);
});
test("un dictado cancelado o sin permiso no contamina el turno siguiente",()=>{
 const {voz,$,entorno,input}=probarVoz();
 $("dictar").onclick();
 const anterior=entorno.micro;
 voz.cancelar();
 assert.ok(anterior.abortado);
 $("dictar").onclick();
 anterior.dictar("descartado");
 anterior.onend();
 assert.ok(voz.dictando());
 entorno.micro.onerror({error:"not-allowed"});
 entorno.micro.onend();
 assert.match($("estadoVoz").textContent,/permisos/);
 assert.equal(input.value,"Expediente");
 assert.ok(!input.readOnly);
});

// Pruebas de regresión del diálogo: casos sintéticos, sin expedientes reales.
const paso=(s,text,pick="",model=null)=>M.paso(s,text,pick,model);
function frenteDiseno(){
 let s=paso(M.inicial(),"Tenemos la licencia pendiente, comparamos ofertas y coordinamos planos.");
 s=paso(s,"Diseño y coordinación técnica","diseno");
 return paso(s,"Sí","si");
}
const tieneOpcion=(s,k)=>s.options.some(([id])=>id===k);
test("el recorrido de la prueba conserva ambos bloqueos y no vuelve al menú circular",()=>{
 let s=frenteDiseno();
 for(const [text,pick] of [["Costo o recursos","b-2"],["Sí","responsable"],["Revisar el hito","revisar"],["Sí","si"],["¿Qué más puedo preparar?","mas"],["Otra restricción","otro"],["Tercero o aprobación","b-0"]])s=paso(s,text,pick);
 assert.match(s.question,/quién debe responder/);
 assert.equal(s.restrictions.length,2);
 assert.equal(s.restrictions.find(r=>r.kind===2).dependency,"si");
 s=paso(s,"Aún no","pendiente");
 assert.ok(tieneOpcion(s,"cerrar"));assert.match(s.question,/2 restricciones pendientes/);
 s=paso(s,"ya termine con todas las restricciones");
 assert.ok(s.restrictions.every(r=>r.status==="resuelta"));
 assert.match(s.question,/validó/);
 s=paso(s,"ya puedo continuar y marcar como completado");
 assert.notEqual(s.status,"cerrado");
 assert.ok(tieneOpcion(s,"validar-cierre"));
 s=paso(s,"Sí, el responsable validó el hito","validar-cierre");
 assert.equal(s.status,"cerrado");
 assert.ok(!tieneOpcion(s,"revisar"));
 assert.ok(s.options.some(([key])=>["permisos","ofertas"].includes(key)));
});
test("tres restricciones quedan registradas y conocer al responsable no las resuelve",()=>{
 let s=frenteDiseno();
 for(const [kind,ans] of [[2,"responsable"],[0,"pendiente"],[1,"responsable"]]){
  s=paso(s,"Otra restricción","otro");s=paso(s,"x","b-"+kind);s=paso(s,ans==="responsable"?"Sí":"Aún no",ans);
 }
 assert.deepEqual(s.restrictions.map(r=>[r.kind,r.dependency,r.status]),[[2,"si","pendiente"],[0,"no","pendiente"],[1,"si","pendiente"]]);
 const plan=M.plan(s).join(" ");
 assert.match(plan,/compromisos ya asumidos/);assert.match(plan,/solicitud breve/);assert.match(plan,/registro de insumos faltantes/);
 s=paso(s,"Sin bloqueo","b-4");
 assert.equal(s.restrictions.filter(r=>r.status==="pendiente").length,3);
 s=paso(s,"Revisar cierre","cerrar");assert.ok(!tieneOpcion(s,"validar-cierre"));
});
test("un no o por confirmar y las restricciones abiertas impiden cerrar",()=>{
 for(const answer of ["no","duda"]){
  let s=paso(M.inicial(),"Diseño y coordinación técnica","diseno");
  s=paso(s,answer==="no"?"No":"Por confirmar",answer);
  s=paso(s,"Sin bloqueo","b-4");s=paso(s,"Revisar cierre","cerrar");
  assert.notEqual(s.status,"cerrado");assert.ok(!tieneOpcion(s,"validar-cierre"));
  s=paso(s,"Confirmo cierre","validar-cierre");assert.notEqual(s.status,"cerrado");
  s=paso(s,"Finalizar orientación","pausar");assert.equal(s.status,"pausado");
 }
});
test("declarar restricciones resueltas no equivale a validar el hito ni a modificar su respuesta",()=>{
 let s=paso(M.inicial(),"Diseño y coordinación técnica","diseno");
 s=paso(s,"ya termine con todas las restricciones");
 assert.equal(s.gate,null);assert.notEqual(s.status,"cerrado");
 s=paso(s,"ya puedo continuar y marcar como completado");
 assert.notEqual(s.status,"cerrado");
});
test("el estado de cada frente se recupera al alternar y el relato inicial conserva candidatos",()=>{
 let s=frenteDiseno();
 assert.ok(s.candidates.includes("permisos")&&s.candidates.includes("ofertas"));
 s=paso(s,"Costo o recursos","b-2");s=paso(s,"Sí","responsable");
 s=paso(s,"Licitación y comparación de ofertas","ofertas");
 assert.equal(s.gate,null);assert.equal(s.restrictions.length,0);
 s=paso(s,"No","no");s=paso(s,"Sin bloqueo","b-4");
 s=paso(s,"Diseño y coordinación técnica","diseno");
 assert.equal(s.gate,"si");assert.equal(s.restrictions.length,1);assert.equal(s.restrictions[0].dependency,"si");
 assert.equal(s.fronts.ofertas.gate,"no");
});
test("revisar un hito mantiene la respuesta anterior hasta que se corrija",()=>{
 let s=paso(frenteDiseno(),"Sin bloqueo","b-4");
 for(let i=0;i<12;i++){
  s=paso(s,"Revisar el hito","revisar");assert.equal(s.gate,"si");
  s=paso(s,"Sí","si");assert.ok(tieneOpcion(s,"cerrar"));assert.match(s.notice,/sin cambios/i);
 }
 s=paso(s,"Revisar el hito","revisar");s=paso(s,"No","no");
 assert.equal(s.gate,"no");
});
test("una nueva restricción explícita reabre un frente cerrado sin borrar el historial",()=>{
 let s=paso(frenteDiseno(),"Sin bloqueo","b-4");s=paso(s,"Revisar cierre","cerrar");
 s=paso(s,"Sí, el responsable validó el hito","validar-cierre");assert.equal(s.status,"cerrado");
 s=paso(s,"Otra restricción","otro");s=paso(s,"Falta presupuesto","b-2");
 assert.equal(s.status,"en_curso");assert.equal(s.restrictions[0].status,"pendiente");
});
test("el modelo generativo no puede confirmar cierre ni anular una negativa explícita",()=>{
 let s=paso(frenteDiseno(),"Sin bloqueo","b-4");
 s=paso(s,"Revisar cierre","cerrar");
 s=paso(s,"No","",{hito:"si",etapa:"obra",tarea:"Iniciar obra",pregunta:"¿Comenzamos?"});
 assert.notEqual(s.status,"cerrado"); assert.equal(s.key,"diseno");
});
test("las restricciones de una misma categoría se distinguen por descripción y se resuelven individualmente",()=>{
 let s=paso(frenteDiseno(),"Falta presupuesto para estructuras");
 s=paso(s,"Sí","responsable");
 s=paso(s,"Falta presupuesto para instalaciones");
 assert.equal(s.restrictions.length,2);
 assert.notEqual(s.restrictions[0].id,s.restrictions[1].id);
 s=paso(s,"Por confirmar","duda");
 s=paso(s,"Revisar cierre","cerrar");
 s=paso(s,"Declaro resuelta una restricción","resolver-"+s.restrictions[0].id);
 assert.equal(s.restrictions[0].status,"resuelta");assert.equal(s.restrictions[1].status,"pendiente");
 assert.ok(!tieneOpcion(s,"validar-cierre"));
});
test("una negativa a la resolución no marca restricciones como resueltas y puede corregirse el hito por texto",()=>{
 let s=paso(frenteDiseno(),"Costo o recursos","b-2");s=paso(s,"Sí","responsable");
 s=paso(s,"No he resuelto todas las restricciones");
 assert.equal(s.restrictions[0].status,"pendiente");
 s=paso(s,"Corrijo el hito: No");
 assert.equal(s.gate,"no");assert.equal(s.restrictions.length,1);
});
test("la revisión municipal distingue ausencia de observaciones de autorización formal",()=>{
 let s=paso(M.inicial(),"Permisos y revisión del expediente","permisos");
 s=paso(s,"No","no");s=paso(s,"Sin bloqueo","b-4");s=paso(s,"Revisar cierre","cerrar");
 assert.ok(tieneOpcion(s,"validar-cierre"));assert.notEqual(s.status,"cerrado");
 s=paso(s,"Aún falta la validación","pendiente-cierre");assert.equal(s.status,"pendiente_validacion");assert.match(s.question,/pendiente/);
});
test("una orientación pausada puede retomarse conservando la restricción y el hito",()=>{
 let s=paso(frenteDiseno(),"Costo o recursos","b-2");s=paso(s,"Finalizar orientación por ahora","pausar");
 assert.equal(s.status,"pausado");s=paso(s,"Retomar este frente","reabrir");
 assert.equal(s.status,"en_curso");assert.equal(s.gate,"si");assert.equal(s.restrictions.length,1);assert.match(s.question,/liberar los recursos/);
});
test("la petición de orientación adicional no altera el estado ni duplica la lista",()=>{
 let s=paso(frenteDiseno(),"Sin bloqueo","b-4");
 s=paso(s,"¿Qué más puedo preparar?","mas");const tasks=M.plan(s);
 s=paso(s,"¿Qué más puedo preparar?");
 assert.deepEqual(M.plan(s),tasks);assert.match(s.notice,/ya está/);assert.ok(tieneOpcion(s,"cerrar"));
});
test("las doce etapas ofrecen una salida de cierre validado y avance sin autorizar trabajos",()=>{
 for(const [key,p] of Object.entries(M.etapas)){
  let s=paso(M.inicial(),p.nombre,key);
  const gate=["permisos","obra"].includes(key)?"no":"si";
  s=paso(s,gate==="si"?"Sí":"No",gate);s=paso(s,"Sin bloqueo","b-4");s=paso(s,"Revisar cierre","cerrar");
  assert.ok(tieneOpcion(s,"validar-cierre"),key);assert.notEqual(s.status,"cerrado");
  s=paso(s,"Sí, el responsable validó el hito","validar-cierre");
  assert.equal(s.status,"cerrado",key);assert.ok(tieneOpcion(s,"reabrir"));assert.match(s.question,/descargar el resumen/);
 }
});
test("repetir el recorrido anterior con respuestas contradictorias no puede cerrar sin corregir la última respuesta",()=>{
 let s=frenteDiseno();
 for(const [text,pick] of [["Costo o recursos","b-2"],["Sí","responsable"],["Revisar el hito","revisar"],["Sí","si"],["¿Qué más puedo preparar?","mas"],["Otra restricción","otro"],["Tercero o aprobación","b-0"],["Aún no","pendiente"]])s=paso(s,text,pick);
 for(const answer of ["si","si","si","si","si","si","no","duda"]){
  s=paso(s,"Revisar el hito","revisar");
  s=paso(s,answer==="si"?"Sí":answer==="no"?"No":"Por confirmar",answer);
  assert.ok(tieneOpcion(s,"cerrar"));
 }
 s=paso(s,"Revisar el hito","revisar");s=paso(s,"ya termine con todas las restricciones");
 s=paso(s,"ya puedo continuar y marcar como completado");
 assert.equal(s.gate,"?");assert.equal(s.step,"closure");assert.ok(!tieneOpcion(s,"validar-cierre"));
 s=paso(s,"Revisar el hito","revisar");s=paso(s,"Sí","si");s=paso(s,"Revisar cierre","cerrar");
 s=paso(s,"Sí, el responsable validó el hito","validar-cierre");assert.equal(s.status,"cerrado");
});

// Integra el script de la interfaz con el motor real, mediante nodos simulados.
// No necesita un navegador, micrófono o modelo instalado.
function interfaz(mockModel=false){
 const nodes={},downloads=[],navigation=[],errors=[];
 const node=(tag="",value="")=>({tag,textContent:value??"",children:[],value:"",style:{},classList:{toggle(){}},append(...children){this.children.push(...children)},prepend(...children){this.children.unshift(...children)},replaceChildren(...children){this.children=[...children]},scrollIntoView(){},setAttribute(){},focus(){}});
 const $=id=>nodes[id]??=node(id);
 const btn=(text,onclick)=>Object.assign(node("button",text),{onclick});
 let modelCalls=0,voice="";
 const env={Orientador:M,$,el:node,btn,txt:(id,text)=>$(id).textContent=text,
  options:(select,items)=>select.items=items,document:{createElementNS:(_ns,tag)=>node(tag)},matchMedia:()=>({matches:false}),
  prepararVoz:()=>({cancelar(){},dictando:()=>false,mostrar:t=>voice=t}),db:null,reset:ids=>navigation.push([...ids]),tab:id=>navigation.push(id),
  download:(name,type,data)=>downloads.push({name,data}),AbortController,setTimeout,clearTimeout,
 };
 if(mockModel)env.LanguageModel={availability:async()=>"available",create:async()=>({destroy(){},prompt:async()=>{modelCalls++;return JSON.stringify({etapa:"diseno",hito:"si",tarea:"Prepara la matriz editable.",pregunta:M.etapas.diseno.pregunta})}})};
 const chat=runInNewContext(readFileSync(new URL("chat.js",import.meta.url),"utf8")+"\nAsistente",env);
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const send=async text=>{$("relato").value=text;$("dialogo").onsubmit({preventDefault(){}});await tick()};
 const press=async label=>{const found=$("opciones").children.find(b=>b.textContent===label);assert.ok(found,"No existe opción "+label);await found.onclick();await tick()};
 const strings=n=>[n.textContent,...n.children.flatMap(strings)].join(" ");
 return {$,chat,env,send,press,tick,downloads,navigation,voice:()=>voice,modelCalls:()=>modelCalls,strings,errors};
}
test("integración del chat: botones, alternancia de frentes, Excel, cierre, voz y exportación",async()=>{
 const h=interfaz();await h.tick();
 await h.send("Tenemos la licencia pendiente, comparamos ofertas y coordinamos planos.");
 await h.press("Diseño y coordinación técnica");await h.press("Sí");await h.press("Costo o recursos");await h.press("Sí");
 await h.press("¿Qué más puedo preparar?");await h.press("Agregar otra restricción");await h.press("Tercero o aprobación");
 assert.match(h.$("pregunta").textContent,/quién debe responder/);await h.press("Aún no");
 assert.match(h.strings(h.$("ruta")),/2 pendientes/);
 assert.match(h.strings(h.$("ruta")),/Costo o recursos/);assert.match(h.strings(h.$("ruta")),/Tercero o aprobación/);
 await h.send("ya termine con todas las restricciones");
 assert.match(h.$("pregunta").textContent,/validó/);await h.send("ya puedo continuar y marcar como completado");
 await h.press("Sí, el responsable validó el hito");
 assert.match(h.$("pregunta").textContent,/Hito registrado/);assert.match(h.voice(),/Hito validado/);
 const download=h.$("ruta").children.find(b=>b.textContent==="Descargar resumen");download.onclick();
 assert.match(h.downloads[0].data,/Estado de los frentes/);assert.match(h.downloads[0].data,/Costo o recursos/);assert.match(h.downloads[0].data,/Validación declarada/);
 await h.press("Revisar · Licitación y comparación de ofertas");await h.press("No");await h.press("Sin bloqueo");
 await h.press("Finalizar orientación por ahora");assert.match(h.$("pregunta").textContent,/finalizada por ahora/);
 const design=h.$("ruta").children.find(b=>b.textContent.startsWith("Diseño y coordinación técnica ·"));assert.ok(design);await design.onclick();
 assert.match(h.$("pregunta").textContent,/Hito registrado/);
 h.env.db=C.prepare(C.build(fixture()));h.chat.refrescar();assert.match(h.strings(h.$("ruta")),/Antecedentes del Excel/);
 h.$("nuevo").onclick();assert.equal(h.$("historia").children.length,0);
});
test("integración con modelo simulado: la sugerencia no altera las preguntas ni la confirmación",async()=>{
 const h=interfaz(true);await h.tick();
 await h.send("Estamos coordinando los planos de estructuras");assert.match(h.$("pregunta").textContent,/misma versión/);
 await h.press("Sí");await h.press("Sin bloqueo");await h.press("Revisar cierre del hito");
 assert.match(h.$("pregunta").textContent,/validó/);
 await h.send("ya puedo continuar y marcar como completado");
 assert.match(h.$("pregunta").textContent,/validó/);
 await h.send("No");assert.match(h.$("pregunta").textContent,/Validación del hito pendiente/);
 assert.equal(h.modelCalls(),1);
});

// OneDrive: estas pruebas no usan credenciales ni expedientes reales.
import OD from "./onedrive.js";
import {webcrypto} from "node:crypto";
const rootName=OD.ROOT;
const bookName=n=>"IpCorp_Peru_Base_Maestra_Preconstruccion_v"+String(n).padStart(4,"0")+".xlsx";
function localFile(relative,text="X"){
 const f=new File([text],relative.split("/").at(-1),{lastModified:1700000000000});
 Object.defineProperty(f,"webkitRelativePath",{value:rootName+"/"+relative});return f;
}
function localFixture(){
 return [localFile("03 Base de datos/"+bookName(9)),localFile("03 Base de datos/"+bookName(10)),localFile("01 Originales/Cotizaciones/Cotización ficticia.pdf"),localFile("02 Metodologías/Guía.pdf"),localFile("04 Instrucciones/Informe ejemplo.docx")];
}
test("OneDrive sincronizado: raíz exacta, navegación por carpeta y versiones numéricas",async()=>{
 const s=OD.local(localFixture()),root=await s.root(),children=await s.list(root);
 assert.deepEqual(children.map(x=>x.name),["01 Originales","02 Metodologías","03 Base de datos","04 Instrucciones"]);
 const books=await OD.versions(s,root);
 assert.deepEqual(books.map(x=>OD.version(x.name)),[10,9]);assert.equal((await s.file(books[0])).name,bookName(10));
 const original=(await s.list(children[0]))[0],doc=(await s.list(original))[0];
 assert.equal(OD.category(doc),"Posible cotización");
 await assert.rejects(s.file(doc),/Solo se importa/);
 assert.throws(()=>OD.local([new File(["x"],"privado.xlsx")]),/Selecciona exactamente/);
 s.disconnect();await assert.rejects(s.list(root),/no disponible/);
});
test("OneDrive: el inventario recorre subcarpetas y marca límites sin leer documentos",async()=>{
 const s=OD.local(localFixture()),root=await s.root(),inv=await OD.inventory(s,root);
 assert.equal(inv.items.length,5);assert.equal(inv.truncated,false);assert.ok(inv.items.some(x=>x.path.join("/").includes("Cotizaciones")));
 const truncated=await OD.inventory(s,root,{limit:2});assert.equal(truncated.items.length,2);assert.equal(truncated.truncated,true);
 assert.match(OD.csv(inv.items),/Posible cotización/);assert.match(OD.csv([{name:"=1+1",path:["=1+1"],size:1,id:"x"}]),/"'=1\+1"/);
});
test("OneDrive: PKCE usa estado aleatorio, S256 y permiso delegado de lectura",async()=>{
 const request=await OD.pkce(webcrypto),other=await OD.pkce(webcrypto);
 assert.notEqual(request.state,other.state);
 const client="11111111-2222-3333-4444-555555555555",redirect="https://example.org/onedrive-callback.html";
 const u=new URL(OD.authorizationURL(client,redirect,request));
 assert.equal(u.origin,"https://login.microsoftonline.com");assert.equal(u.pathname,"/consumers/oauth2/v2.0/authorize");
 assert.equal(u.searchParams.get("scope"),"https://graph.microsoft.com/Files.Read");assert.equal(u.searchParams.get("code_challenge_method"),"S256");
 assert.equal(u.searchParams.get("state"),request.state);assert.equal(u.searchParams.get("code_challenge"),request.challenge);
 assert.notEqual(request.verifier,request.challenge);assert.ok(!u.searchParams.has("client_secret"));
 let called=0;const f=async(url,opt)=>{called++;assert.equal(new URL(url).pathname,"/consumers/oauth2/v2.0/token");assert.equal(opt.method,"POST");assert.equal(opt.body.get("code_verifier"),request.verifier);assert.ok(!opt.body.has("client_secret"));assert.equal(opt.body.get("scope"),OD.SCOPE);return new Response(JSON.stringify({token_type:"Bearer",access_token:"token-ficticio",refresh_token:"no-conservar",expires_in:3600}),{status:200})};
 await assert.rejects(OD.exchange(f,client,redirect,request,{state:other.state,code:"x"}),/no coincide/);assert.equal(called,0);
 const session=await OD.exchange(f,client,redirect,request,{state:request.state,code:"ficticio"});assert.equal(session.token,"token-ficticio");assert.equal(session.refresh_token,undefined);
});
function graphFixture(overrides={}){
 const drive="drive-ficticio",root={id:"root-ipcorp",name:rootName,folder:{},parentReference:{driveId:drive}};
 const dbFolder={id:"db",name:OD.DB,folder:{},parentReference:{id:root.id,driveId:drive}};
 const docFolder={id:"docs",name:"01 Originales",folder:{},parentReference:{id:root.id,driveId:drive}};
 const book=(id,n)=>({id,name:bookName(n),file:{mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"},size:4,lastModifiedDateTime:"2026-01-01T00:00:00Z",eTag:"tag-"+id,parentReference:{id:"db",driveId:drive}});
 const b1=book("old",9),b2=book("new",10);
 const next="https://graph.microsoft.com/v1.0/drives/"+drive+"/items/db/children?$skiptoken=a";
 const calls=[];
 const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json"}});
 const fetcher=async(url,opts)=>{
  const u=new URL(url),path=decodeURIComponent(u.pathname);calls.push({url,opts});
  if(u.origin!=="https://graph.microsoft.com"){
   assert.equal(u.origin,"https://fake.files.1drv.com");assert.equal(opts.headers,undefined);assert.equal(opts.credentials,"omit");return new Response("book",{status:200});
  }
  assert.equal(opts.method,"GET");assert.equal(opts.headers.Authorization,"Bearer token-ficticio");
  if(path==="/v1.0/me/drive/root:/"+rootName)return response(root);
  if(path==="/v1.0/me/drive/items/root-ipcorp/children")return response({value:[docFolder,dbFolder,{id:"shortcut",name:"Otra cuenta",remoteItem:{folder:{}},folder:{}}]});
  if(path==="/v1.0/me/drive/items/db/children")return response({value:[b1],"@odata.nextLink":overrides.next||next});
  if(path==="/v1.0/drives/"+drive+"/items/db/children")return response({value:[b2],"@odata.nextLink":overrides.repeat?next:undefined});
  if(path==="/v1.0/me/drive/items/docs/children")return response({value:[]});
  if(path==="/v1.0/me/drive/items/new")return response({...b2,eTag:overrides.tag||b2.eTag,parentReference:overrides.parent||b2.parentReference,"@microsoft.graph.downloadUrl":overrides.download||"https://fake.files.1drv.com/download-token"});
  return response({},404);
 };
 const s=OD.cloud({token:"token-ficticio",expires:Date.now()+60000},fetcher);
 return {s,calls,root};
}
test("Graph: solo GET dentro de la carpeta, paginación y descarga sin enviar el token al host de archivos",async()=>{
 const {s,calls}=graphFixture(),root=await s.root();
 assert.deepEqual((await s.list(root)).map(x=>x.name),["01 Originales","03 Base de datos"]);
 const books=await OD.versions(s,root);assert.deepEqual(books.map(x=>OD.version(x.name)),[10,9]);
 const f=await s.file(books[0]);assert.equal(f.name,bookName(10));assert.equal(await f.text(),"book");
 assert.ok(calls.some(x=>x.url.includes("$skiptoken")));
 assert.ok(calls.filter(x=>x.url.startsWith("https://graph.microsoft.com")).every(x=>x.opts.method==="GET"));
 await assert.rejects(s.list({id:"otras-carpetas"}),/carpeta autorizada/);
 await assert.rejects(s.file({id:"secreto"}),/carpeta autorizada/);
 s.disconnect();await assert.rejects(s.root(),/expiró/);
});
test("Graph: rechaza paginación hacia otro host, carpeta ajena o bucle",async()=>{
 for(const overrides of [{next:"https://otro.example/v1.0/me/drive/items/db/children"},{next:"https://graph.microsoft.com/v1.0/me/drive/root/children"},{repeat:true}]){
  const {s,calls}=graphFixture(overrides),root=await s.root();
  await assert.rejects(OD.versions(s,root),/paginación|Paginación|destino permitido/);
  assert.ok(calls.every(x=>x.url.startsWith("https://graph.microsoft.com")));
 }
});
test("Graph: rechaza descarga insegura, archivo movido y revisión cambiada",async()=>{
 for(const overrides of [{download:"https://files.exfiltracion.example/a"},{tag:"otra-revision"},{parent:{id:"otro",driveId:"drive-ficticio"}}]){
  const {s,calls}=graphFixture(overrides),root=await s.root(),books=await OD.versions(s,root);
  await assert.rejects(s.file(books[0]),/URL de descarga segura|cambió/);
  assert.ok(calls.every(x=>x.url.startsWith("https://graph.microsoft.com")));
 }
});
test("Graph: la desconexión y la expiración impiden peticiones",async()=>{
 let called=0;
 const s=OD.cloud({token:"ficticio",expires:Date.now()-1},()=>{called++;throw Error("No debería acceder")});
 await assert.rejects(s.root(),/expiró/);assert.equal(called,0);
});
test("La carpeta sincronizada impide seleccionar versiones ambiguas o una base fuera de 03 Base de datos",async()=>{
 const s=OD.local([localFile("03 Base de datos/"+bookName(12)),localFile("03 Base de datos/IpCorp_Peru_Base_Maestra_Preconstruccion_v12.xlsx"),localFile("01 Originales/"+bookName(11))]);
 const root=await s.root();await assert.rejects(OD.versions(s,root),/duplicados/);
 const folders=await s.list(root);const wrong=(await s.list(folders.find(x=>x.name==="01 Originales")))[0];
 await assert.rejects(s.file(wrong),/Solo se importa/);
});
test("Integración de la interfaz OneDrive: seleccionar carpeta, leer ambos libros, exportar y desconectar",async()=>{
 const nodes={},loaded=[],downloads=[],tabs=[];
 const node=(tag="",value="")=>({tag,textContent:value??"",value:"",children:[],append(...x){this.children.push(...x)},replaceChildren(...x){this.children=[...x]},querySelectorAll(){return []},click(){}});
 const $=id=>nodes[id]??=node(id);
 const env={OneDrive:OD,$,txt:(id,text)=>$(id).textContent=text,el:node,btn:(text,fn)=>Object.assign(node("button",text),{onclick:fn}),table:(_h,rows)=>Object.assign(node("table"),{children:rows.flat()}),
  location:{protocol:"file:",href:"file:///index.html"},document:{body:{dataset:{portable:"true"}}},tab:id=>tabs.push(id),load:async(files,source)=>{loaded.push({files:files.map(f=>f.name),source});return true},
  download:(name,type,data)=>downloads.push({name,data}),setTimeout,clearTimeout};
 runInNewContext(readFileSync(new URL("onedrive-ui.js",import.meta.url),"utf8"),env);
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 $("odOpen").onclick();assert.deepEqual(tabs,["onedrive"]);assert.ok($("odConnect").disabled);
 $("odLocal").files=localFixture();$("odLocal").onchange();await flush();await flush();
 assert.equal($("odBrowser").hidden,false);assert.match($("odVersionInfo").textContent,/v0010/);
 $("odCompare").onclick();await flush();await flush();
 assert.deepEqual(Array.from(loaded[0].files),[bookName(10),bookName(9)]);assert.equal(loaded[0].source,"OneDrive sincronizado");
 $("odScan").onclick();await flush();await flush();
 $("odExport").onclick();assert.match(downloads[0].data,/Cotización ficticia/);
 $("odDisconnect").onclick();assert.equal($("odBrowser").hidden,true);assert.ok($("odLatest").disabled);
});
