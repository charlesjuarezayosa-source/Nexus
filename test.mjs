import test from "node:test";
import assert from "node:assert/strict";
import C from "./catalogo.js";
import M from "./orientador.js";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
test("cada recurso publicado lleva su versión de contenido",()=>{
 const read=path=>readFileSync(new URL(path,import.meta.url));
 const assets=[...read("index.html").toString().matchAll(/(?:src|href)="([^"?]+)\?v=([a-f0-9]+)"/g)];
 assert.equal(assets.length,8);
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
