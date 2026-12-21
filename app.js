"use strict";
const $=id=>document.getElementById(id),fmt=n=>n.toLocaleString("es-PE");
const txt=(id,value)=>$(id).textContent=value;
const el=(tag,value,style)=>{
 const node=document.createElement(tag);
 if(value!=null)node.textContent=value;
 if(style)node.className=style;
 return node;
};
const btn=(t,fn,style)=>{const b=el("button",t,style);b.type="button";b.onclick=fn;return b};
function options(node,items,empty){
 node.replaceChildren();
 if(empty)node.add(new Option(empty,""));
 for(const [key,name] of items)node.add(new Option(name,key));
}
const unique=values=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es")).map(x=>[x,x]);
let db,old,rows=[],page=0,selected,subset=null,busy=false,dbSource="Local";
const size=15;
function tab(id){
 if(id!=="asistente")Asistente.silenciar();
 for(const s of document.querySelectorAll("#panel>section"))s.hidden=s.id!==id;
 for(const b of document.querySelectorAll("nav button")){
   b.classList.toggle("on",b.dataset.tab===id);b.setAttribute("aria-pressed",b.dataset.tab===id)
 }
 window.scrollTo(0,0);
}
for(const b of document.querySelectorAll("nav button"))b.onclick=()=>tab(b.dataset.tab);
function message(s){txt("mensaje",s);$("mensaje").hidden=!s}
async function load(files,source="Local"){
 if(!files.length||busy)return false;
 busy=true;
 try{
   if(files.length>2||files.some(f=>!f.name.toLowerCase().endsWith(".xlsx")))throw Error("Elige uno o dos archivos .xlsx.");
   const list=[];
   for(const f of files){
     const data=await Lector.leer(f,name=>message("Leyendo "+name+" en "+f.name+"…"));
     const parsed=Catalogo.build(data);
     // Los nombres ayudan a elegir en OneDrive; manda la versión interna del libro.
     if(source.startsWith("OneDrive")){
       const match=f.name.match(/_v(\d+)\.xlsx$/i);
       if(!match||Number(match[1])!==Number(parsed.version.slice(1)))throw Error("El nombre no coincide con la versión interna del libro: "+f.name);
     }
     list.push(parsed);
   }
   list.sort((a,b)=>+b.version.slice(1)- +a.version.slice(1));
   const nuevo=Catalogo.prepare(list[0],list[1]);
   db=nuevo;old=list[1];dbSource=source;mount();message("");return true;
 }catch(e){message("No se pudo abrir la selección. "+e.message+(db?" Se conserva la consulta anterior.":""));return false}
 finally{busy=false;$("archivos").value=""}
}
$("archivos").onchange=e=>load([...e.target.files]);
$("elegir").onclick=$("cambiar").onclick=()=>$("archivos").click();
document.ondragover=e=>e.preventDefault();
document.ondrop=e=>{e.preventDefault();load([...e.dataTransfer.files])};
function mount(){
 $("inicio").hidden=true;$("secciones").hidden=false;$("cambiar").hidden=false;
 txt("estado",db.version+" · "+dbSource);
 const aa=db.d.Actividades;
 const fases=new Map(aa.map(a=>[a[5],a[5]+"  "+a[6]]));
 options($("fase"),[...fases].sort(),"Todas las fases");
 options($("tema"),unique(aa.map(a=>a[4])),"Todos los grupos");
 options($("dominio"),unique(aa.map(a=>a[7])),"Todo PMBOK");
 options($("fuente"),[...db.src].map(([id,s])=>[id,id+" · "+s[3]]),"Todas las fuentes");
 options($("actividad"),aa.map(a=>[a[1],a[1]+" · "+a[2]]),"Proponer una actividad nueva");
 options($("caso"),unique(db.d.Alcances.map(s=>s[2])));
 $("buscarFuente").value="";$("aporte").reset();txt("feedback","Descarga cada aporte antes de cerrar. El Excel permanece intacto.");
 reset();servicio();fuentes();balance();
 const active=Asistente.activo()&&!$("asistente").hidden;
 Asistente.refrescar();
 tab(active?"asistente":"consulta");
}
function reset(ids=null){
 for(const k of ["q","fase","tema","dominio","fuente"])$(k).value="";
 subset=ids;search();
}
$("limpiar").onclick=()=>reset();
function search(){
 const filtros={ids:subset,query:$("q").value};
 for(const k of ["fase","tema","dominio","fuente"])filtros[k]=$(k).value;
 rows=Catalogo.search(db,filtros);page=0;render();
}
for(const k of ["q","fase","tema","dominio","fuente"])$(k).oninput=search;
$("antes").onclick=()=>{if(page>0)page--;render()};
$("sigue").onclick=()=>{if((page+1)*size<rows.length)page++;render()};
function render(){
 const list=$("resultados");list.replaceChildren();list.scrollTop=0;
 txt("total",fmt(rows.length)+(rows.length===1?" actividad":" actividades")+(subset?" · selección":""));
 $("csv").disabled=!rows.length;$("antes").disabled=page===0;$("sigue").disabled=(page+1)*size>=rows.length;
 txt("pagina",rows.length?(page+1)+" / "+Math.ceil(rows.length/size):"—");
 if(!rows.length){txt("ficha","No hay coincidencias. Prueba con menos palabras o limpia los filtros.");return}
 for(const item of rows.slice(page*size,(page+1)*size)){
   const a=item.a;
   const b=btn("",()=>{detail(item,b);if(innerWidth<=780)$("ficha").scrollIntoView()},"item");
   b.append(el("small",a[1]+"  /  "+a[5]),el("span",a[2]),el("span",a[4],"muted"));list.append(b);
 }
 detail(rows[page*size],list.firstChild);
}
function detail(item,button){
 const {a,regs,uso}=item;selected=a[1];
 for(const b of $("resultados").children)b.classList.toggle("selected",b===button);
 const card=$("ficha");
 card.replaceChildren(el("span",a[1],"badge"),el("small",a[5]+"   "+a[6]),el("h2",a[2]),el("h3","Entregable"),el("p",a[3]));
 if(uso)card.append(el("div",uso,"note"));
 card.append(el("p","Clasificación de referencia · "+a[7]+" / "+a[8]+" / "+a[9],"muted"));
 const marcos=db.d["Otros marcos"].filter(m=>m[7]===selected);
 if(marcos.length)card.append(el("p","Correspondencias propuestas · "+marcos.map(m=>m[5]+" / "+m[2]).join(", "),"muted"));
 card.append(btn("Añadir evidencia",()=>{$("actividad").value=selected;tab("aportes")}),el("h3","Evidencias ("+regs.length+")"));
 const ordered=[...regs].sort((a,b)=>Number(b[2]===$("fuente").value)-Number(a[2]===$("fuente").value));
 ordered.forEach((r,i)=>{
   const det=el("details"),src=db.src.get(r[2]),s=db.scopes.get(r[1]);
   det.open=i===0;
   det.append(el("summary",r[1]+" · "+(r[6]||r[5])),el("p",src[3]+" / "+r[3],"muted"),el("p",r[7]||r[6]));
   if(s){
     det.append(el("p",[s[2],s[5],s[3],s[4]!==r[7]?s[4]:"",s[9],s[10],s[11],s[12],s[13]].filter(Boolean).join(" · ")));
     det.append(btn("Ver alcance del caso",()=>{$("caso").value=s[2];servicio(s[7]);tab("ofertas")}));
   }
   const note=db.notas.get(r[1]);
   if(note&&note!==uso)det.append(el("p",note,"note"));
   card.append(det);
 });
}
function download(name,type,data){
 const a=el("a");a.download=name;a.href=URL.createObjectURL(new Blob([data],{type}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
$("csv").onclick=()=>{
 const quote=x=>{let s=String(x??"");if(/^[\s\u0000-\u001f]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const out=[["ID","Actividad","Entregable","Grupo","Fase","Dominio","Proceso","Uso","Fuentes","Registros y localizadores"],...rows.map(({a,uso,fuentes,regs})=>[a[1],a[2],a[3],a[4],a[6],a[7],a[9],uso,fuentes.join(", "),regs.map(r=>r[1]+" / "+r[3]).join(" | ")])];
 download("Consulta_"+db.version+".csv","text/csv;charset=utf-8","\uFEFF"+out.map(row=>row.map(quote).join(";")).join("\r\n"));
};
function table(head,filas){
 const div=el("div",null,"scroll"),t=el("table"),h=t.createTHead().insertRow(),b=t.createTBody();
 for(const title of head)h.append(el("th",title));
 for(const row of filas){const tr=b.insertRow();for(const x of row)tr.insertCell().append(x)}
 div.append(t);return div;
}
function servicio(first){
 const ids=unique(db.d.Alcances.filter(s=>s[2]===$("caso").value).map(s=>s[7])).map(x=>x[0]);
 if(ids.includes(first)){ids.splice(ids.indexOf(first),1);ids.unshift(first)}
 $("columnas").replaceChildren();
 for(let i=0;i<3;i++){
   const sel=el("select");sel.setAttribute("aria-label","Fuente "+(i+1));
   options(sel,ids.map(id=>[id,id+" · "+db.src.get(id)[3]]),"Sin fuente "+(i+1));
   sel.value=ids[i]||"";sel.onchange=matrix;$("columnas").append(sel)
 }
 matrix();
}
$("caso").onchange=()=>servicio();
function matrix(){
 const ids=[...$("columnas").children].map(n=>n.value),yes=ids.filter(Boolean);
 if(!yes.length||new Set(yes).size!==yes.length){txt("matriz","Selecciona al menos una fuente, sin repetirla.");return}
 const data=Catalogo.matriz(db,$("caso").value,ids);
 const grid=data.map(r=>{
    const th=el("div",r.name);th.append(el("div",r.meta,"muted"));
    return [th,...r.values.map((v,i)=>{
      if(!ids[i])return "Sin fuente";
      if(!v.length)return "No indicado";
      const cell=el("div");
      for(const s of v){
        cell.append(el("div",[s[4],s[9],s[10],s[11],s[12],s[13]].filter(Boolean).join(" · ")),el("small",s[1]+" / "+db.reg.get(s[1])[3]));
        if(s[16])cell.append(el("p",s[16],"muted"));
      }
      return cell;
    })]
 });
 $("matriz").replaceChildren(el("p",data.length+" criterios. Cada valor pertenece al caso seleccionado. Una columna vacía no representa una oferta."),table(["Criterio",...ids.map(x=>x||"Sin fuente")],grid));
}
function fuentes(){
 const q=Catalogo.norm($("buscarFuente").value),box=$("fuentesLista");box.replaceChildren();
 for(const [id,s] of db.src){
   const lect=db.lect.get(id)||[];
   if(!Catalogo.norm([s.slice(1,8).join(" "),...lect.map(r=>r[11])].join(" ")).includes(q))continue;
   const det=el("details");
   det.append(el("summary",id+" · "+s[3]),el("p",[s[2],s[4],s[5],s[6]].filter(Boolean).join(" / ")),el("p",s[7]));
   for(const r of lect)det.append(el("p",[r[1],r[9],r[10],r[11]].join(" · "),"muted"));
   const records=db.d.Registros.filter(r=>r[2]===id);
   det.append(btn("Ver actividades",()=>{reset();$("fuente").value=id;search();tab("consulta")}));
   if(records.length){
     const pane=el("div");pane.hidden=true;
     const trigger=btn("Registros ("+records.length+")",()=>{
        pane.hidden=!pane.hidden;
        if(!pane.hasChildNodes())pane.append(table(["ID","Localizador","Concepto","Detalle","Uso"],records.map(r=>[r[1],r[3],r[6],r[7],db.notas.get(r[1])||"—"])));
     });
     det.append(trigger,pane);
   }
   box.append(det);
 }
 if(!box.childElementCount)box.append(el("p","No hay fuentes que coincidan."));
}
$("buscarFuente").oninput=fuentes;
function balance(){
 const box=$("balance"),d=db.diff;box.replaceChildren();
 if(d){
   box.append(table(["Tabla",old.version,db.version,"Altas","Bajas","Neto"],d.tabla.map(r=>r.map(x=>typeof x==="number"?fmt(x):x))));
   box.append(el("p","Se excluyen las afinidades metodológicas de los vínculos de origen. Cada ID previo con nueva procedencia se cuenta una sola vez."));
   for(const [ids,name] of [[d.nuevas," nuevas"],[d.reuso," reutilizadas"]])if(ids.length)box.append(btn(fmt(ids.length)+name,()=>{reset(new Set(ids));tab("consulta")}));
   box.append(el("p",d.temas.map(([t,n])=>t+" (+"+n+")").join(" · ")));
 }else box.append(el("p","Abre dos ediciones juntas para calcular las diferencias por ID."));
 box.append(el("h2","Integridad de la consulta"),el("p",[fmt(db.act.size)+" actividades",fmt(db.reg.size)+" registros",db.src.size+" fuentes",db.pro.size+" procesos"].join(" · ")));
 for(const m of db.warnings)box.append(el("div",m,"note"));
 if(db.recuperados)box.append(el("p",fmt(db.recuperados)+" explicaciones recuperadas en esta vista por coincidencia de ID y contenido con "+old.version+". Los libros originales siguen intactos."));
 box.append(el("h2","Historial declarado en Excel"),el("p","Los textos históricos pueden diferir del conteo por ID calculado arriba."));
 for(const v of [...db.d.Versiones].reverse()){const item=el("details");item.append(el("summary",v[1]+" / "+v[2]),el("p",v[4]));box.append(item)}
}
$("aporte").onsubmit=e=>{
 e.preventDefault();const data=Object.fromEntries(new FormData(e.target));
 if(["documento","localizador","evidencia","uso"].some(k=>!data[k].trim())){txt("feedback","Completa los campos de evidencia.");return}
 if(Boolean(data.actividad)===(data.tipo==="Actividad propuesta")){txt("feedback","Usa «Actividad propuesta» sin ID, o elige un ID existente para una precisión, corrección o experiencia.");return}
 download("Aporte_"+db.version+".json","application/json",JSON.stringify({version:db.version,fecha:new Date().toISOString(),estado:"Pendiente de revisión",...data},null,2));
 txt("feedback","Propuesta preparada. Conserva el JSON para la revisión del siguiente lote.");
};
