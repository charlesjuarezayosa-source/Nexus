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
