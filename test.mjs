import test from "node:test";
import assert from "node:assert/strict";
import C from "./catalogo.js";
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
