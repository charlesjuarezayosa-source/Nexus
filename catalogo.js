"use strict";
const Catalogo=(()=>{
 const norm=x=>String(x??"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\d]+/gu," ").trim();
 const key=v=>JSON.stringify([v[1],v[2],v[3],v[5]]);
 const origen=v=>["Procedencia","Base heredada","Referencia histórica"].includes(v[5]);
 const group=(rows,k)=>{
   const m=new Map();
   for(const r of rows){const id=r[k];if(!m.has(id))m.set(id,[]);m.get(id).push(r)}
   return m
 };
 function index(rows,label,k=1){
   const m=new Map();
   for(const r of rows){
     if(!r[k]||m.has(r[k]))throw Error("ID ausente o duplicado en "+label+" "+(r[k]||""));
     m.set(r[k],r)
   }
   return m;
 }
 function build(d){
   const act=index(d.Actividades,"Actividades"),reg=index(d.Registros,"Registros"),src=index(d.Fuentes,"Fuentes");
   const scopes=index(d.Alcances,"Alcances"),pro=index(d.Procesos,"Procesos",2);
   const items=d["Vínculos"],links=new Set(),origins=new Map(),warnings=[...d.avisos];
   if(!act.size||!reg.size||!src.size||!d.Versiones.length)throw Error("Catálogo incompleto.");
   const version=d.Versiones.at(-1)[1];
   if(!/^v\d+$/i.test(version))throw Error("Versión no identificada.");
   if(+d.Versiones.at(-1)[3]!==act.size)warnings.push("Versiones declara otra cantidad de actividades.");
   if(pro.size!==40)warnings.push("Revisar el catálogo de procesos PMBOK 8.");
   for(const r of reg.values())if(!src.has(r[2]))throw Error("Registro sin fuente "+r[1]);
   for(const s of scopes.values())if(!reg.has(s[1])||!src.has(s[7])||(s[14]&&!act.has(s[14])))throw Error("Referencia de alcance no válida "+s[1]);
   for(const v of items){
     if(!act.has(v[1])||!reg.has(v[2])||!src.has(v[3]))throw Error("Vínculo incompleto "+v[1]+" / "+v[2]);
     if(links.has(key(v)))throw Error("Vínculo repetido "+v[1]+" / "+v[2]);
     links.add(key(v));
     if(origen(v))origins.set(key(v),v);
     else if(v[5]!=="Afinidad propuesta")throw Error("Clasifica el nuevo tipo de vínculo "+v[5]);
   }
   const byAct=group([...origins.values()],1),byReg=group([...origins.values()],2);
   let omitted=0, counts=0;
   for(const a of act.values()){
     if(!reg.has(a[12])||!src.has(a[11]))throw Error("Falta la referencia base de "+a[1]);
     if(+a[13] !== (byAct.get(a[1])||[]).length)counts++;
     if(a[14]==="Uso"&&!a[17])omitted++;
   }
   for(const r of reg.values())if(["Uso","Alcance"].includes(r[10])&&!r[17])omitted++;
   if(counts)warnings.push(counts+" actividades con diferencias en el contador de orígenes.");
   if(omitted)warnings.push(omitted.toLocaleString("es-PE")+" celdas de Uso o Alcance sin texto emergente. Se consulta la edición anterior por ID cuando está disponible.");
   return {d,act,reg,src,scopes,origins,byAct,byReg,pro,version,warnings,omitted,
     lect:group(d.Lecturas,2),usos:group(d.Usos,2)};
 }
 function compare(old,now){
   if(+old.version.slice(1)>=+now.version.slice(1))throw Error("La edición de contraste debe ser anterior.");
   const tabla=[],nuevas=[],reuso=new Set(),temas=new Map();
   for(const [field,label] of [["act","Actividades"],["reg","Registros"],["src","Fuentes"],["origins","Vínculos de origen"],["scopes","Alcances"]]){
     const a=old[field],b=now[field],added=[...b.keys()].filter(k=>!a.has(k)),dropped=[...a.keys()].filter(k=>!b.has(k));
     tabla.push([label,a.size,b.size,added.length,dropped.length,b.size-a.size]);
     if(field==="origins")for(const k of added){const id=b.get(k)[1];if(old.act.has(id))reuso.add(id)}
     if(field==="act")for(const id of added){
       const topic=b.get(id)[4];temas.set(topic,(temas.get(topic)||0)+1);nuevas.push(id)
     }
   }
   return {tabla,nuevas,reuso:[...reuso],temas:[...temas]};
 }
 function prepare(now,old){
   const diff=old?compare(old,now):null;
   let recuperados=0;
   function note(type,row,col){
     if(!["Uso","Alcance"].includes(row[col]))return row[col];
     if(row[17])return row[17];
     const other=old?.[type].get(row[1]);
     const keys=type==="act"?[2,3,12,14]:[2,3,6,7,10];
     if(other?.[17]&&keys.every(n=>row[n]===other[n])){
       recuperados++;
       return other[17];
     }
     if(type==="reg"&&now.scopes.has(row[1]))return now.scopes.get(row[1])[16];
     if(type==="act"){
       const ref=String(row[18]||"").match(/^'?Usos'?!B(\d+)$/);
       const u=ref&&now.d.Usos[+ref[1]-7];
       if(u&&u[2]===row[4])return "Uso del grupo. "+u[3];
     }
     return "";
   }
   const notas=new Map([...now.reg].map(([id,r])=>[id,note("reg",r,10)]));
   const entries=[...now.act.values()].map(a=>{
     const ids=[...new Set([a[12],...(now.byAct.get(a[1])||[]).map(v=>v[2])])];
     const regs=ids.map(id=>now.reg.get(id));
     const fuentes=[...new Set(regs.map(r=>r[2]))];
     const uso=note("act",a,14);
     const title=norm(a[1]+" "+a[2]);
     const indexText=norm([a.slice(1,13).join(" "),uso,...regs.map(r=>[r.slice(1,9).join(" "),notas.get(r[1]),now.scopes.get(r[1])?.slice(2).join(" ")].join(" ")),...fuentes.map(k=>now.src.get(k)[3])].join(" "));
     return {a,regs,fuentes,uso,title,indexText}
   });
   return {...now,diff,entries,notas,recuperados};
 }
 function search(db,{query="",fase="",tema="",fuente="",dominio="",ids=null}={}){
   const q=norm(query),parts=q.split(" ").filter(Boolean);
   return db.entries.filter(({a,fuentes,indexText})=>
     (!fase||a[5]===fase)&&(!tema||a[4]===tema)&&(!dominio||a[7]===dominio)&&
     (!fuente||fuentes.includes(fuente))&&(!ids||ids.has(a[1]))&&parts.every(p=>indexText.includes(p))
   ).map(e=>({e,score:q?(e.title.includes(q)?10:0)+parts.filter(p=>e.title.includes(p)).length:0}))
    .sort((a,b)=>b.score-a.score).map(x=>x.e);
 }
 function matriz(db,servicio,ids){
   const rows=new Map();
   for(const s of db.scopes.values()){
     if(s[2]!==servicio||!ids.includes(s[7]))continue;
     const k=JSON.stringify([s[3],s[5],s[6],s[11],s[13]]);
     if(!rows.has(k))rows.set(k,{name:s[3],meta:[s[5],s[6],s[11],s[13]].filter(Boolean).join(" / "),values:ids.map(()=>[])});
     rows.get(k).values[ids.indexOf(s[7])].push(s);
   }
   return [...rows.values()];
 }
 return {build,prepare,search,matriz,norm};
})();
if(typeof module!=="undefined")module.exports=Catalogo;
