"use strict";
// Lectura de las hojas de la base maestra. Nunca se evalúan fórmulas ni macros.
const Lector = (() => {
 const MB = 1024*1024;
 const requerir = (ok,msg) => { if(!ok) throw Error(msg) };
 const nombre = (n,k)=> n.getAttribute(k);
 const tags = (n,t) => n.getElementsByTagNameNS("*",t);
 const rel = n => n.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id");
 const texto = n => Array.from(tags(n,"t"),t=>t.textContent).join("");
 function ruta(base,destino) {
   const u = new URL(destino, "https://local.invalid/"+base);
   requerir(u.origin==="https://local.invalid","Referencia externa en el índice del libro.");
   return u.pathname.slice(1);
 }
 async function archivo(file) {
   requerir(file.size <= 32*MB,"Este lector admite archivos de hasta 32 MB.");
   const buf=await file.arrayBuffer(), view=new DataView(buf);
   const u16=i=>view.getUint16(i,true), u32=i=>view.getUint32(i,true);
   const dec = new TextDecoder("utf-8",{fatal:true});
   let i=buf.byteLength-22;
   while(i>=Math.max(0,buf.byteLength-65557) && u32(i)!==0x06054b50) i--;
   requerir(i>=0 && u32(i)===0x06054b50,"Selecciona un .xlsx sin contraseña.");
   const entries=new Map(), cantidad=u16(i+10);
   let pos=u32(i+16), total=0;
   requerir(cantidad<2000,"Demasiados componentes en el archivo.");
   for(let j=0;j<cantidad;j++){
     requerir(u32(pos)===0x02014b50 && !(u16(pos+8)&1),"Contenedor XLSX dañado o cifrado.");
     const n=u16(pos+28), path=dec.decode(buf.slice(pos+46,pos+46+n));
     const size=u32(pos+24);
     total+=size;
     requerir(!entries.has(path) && size<=40*MB && total<=150*MB,"Contenido duplicado o demasiado grande.");
     entries.set(path,{size,at:u32(pos+42),len:u32(pos+20),type:u16(pos+10)});
     pos+=46+n+u16(pos+30)+u16(pos+32);
   }
   requerir(![...entries.keys()].some(k=>/vbaProject\.bin$/i.test(k)),"Usa un libro sin macros.");
   async function xml(path) {
     const e=entries.get(path);
     requerir(e && [0,8].includes(e.type) && u32(e.at)===0x04034b50,"Falta un componente del Excel o su compresión es incompatible.");
     const start=e.at+30+u16(e.at+26)+u16(e.at+28);
     let stream=new Blob([buf.slice(start,start+e.len)]).stream();
     if(e.type) stream=stream.pipeThrough(new DecompressionStream("deflate-raw"));
     const reader=stream.getReader(), bytes=new Uint8Array(e.size);
     let p=0;
     for(;;){
       const {value,done}=await reader.read();
       if(done)break;
       if(p+value.length>bytes.length){await reader.cancel();throw Error("Longitud no válida.")}
       bytes.set(value,p);p+=value.length;
     }
     requerir(p===e.size,"Archivo incompleto.");
     const str=dec.decode(bytes);
     requerir(!/<!DOCTYPE|<!ENTITY/i.test(str),"Declaración XML no admitida.");
     const doc=new DOMParser().parseFromString(str,"application/xml");
     requerir(!doc.querySelector("parsererror"),"XML ilegible.");
     return doc;
   }
   return {xml,entries}
 }
 async function leer(file,informe=()=>{}) {
   const {xml,entries}=await archivo(file);
   const libro=await xml("xl/workbook.xml");
   const relaciones=async path=>new Map(Array.from(tags(await xml(path),"Relationship"),r=>[nombre(r,"Id"),nombre(r,"Target")]));
   const paths=await relaciones("xl/_rels/workbook.xml.rels");
   const hojas=new Map(Array.from(tags(libro,"sheet"),s=>[nombre(s,"name"),ruta("xl/workbook.xml",paths.get(rel(s)))]));
   const ss=entries.has("xl/sharedStrings.xml")?Array.from(tags(await xml("xl/sharedStrings.xml"),"si"),texto):[];
   const datos={avisos:[]};
   const titulos={Actividades:"ID actividad",Registros:"ID registro",Fuentes:"ID fuente",Alcances:"ID registro","Vínculos":"ID actividad",Versiones:"Versión",Procesos:"Fuente",Lecturas:"ID lectura",Usos:"ID de uso","Otros marcos":"ID fuente"};
   for(const [hoja,clave] of Object.entries(titulos)){
     informe(hoja);
     await new Promise(r=>setTimeout(r,0));
     const path=hojas.get(hoja);
     requerir(path,"Falta la hoja "+hoja+". Selecciona la base maestra.");
     const doc=await xml(path);
     const lista=[], porFila=new Map();
     let ultima=0, ok=false;
     for(const row of doc.getElementsByTagNameNS("*","row")){
       const numero=Number(nombre(row,"r"));
       if(numero<6) continue;
       const f=Array(17).fill("");
       for(const cell of row.children){
         if(cell.localName!=="c")continue;
         const ref=nombre(cell,"r");
         if(!/^[A-Q]\d+$/.test(ref))continue;
         const t=nombre(cell,"t"), v=tags(cell,"v")[0]?.textContent??"";
         f[ref.charCodeAt(0)-65]=t==="s"?ss[Number(v)]??"":t==="inlineStr"?texto(cell):v;
       }
       if(numero===6){ok=f[1]===clave;continue}
       if(f[1]){lista.push(f);porFila.set(numero,f);ultima=numero}
     }
     requerir(ok,"Encabezado inesperado en "+hoja+". Revisa la fila 6.");
     if(["Actividades","Registros"].includes(hoja)){
       for(const h of tags(doc,"hyperlink")){
         const ref=nombre(h,"ref");
         const col=hoja==="Actividades"?"O":"K";
         if(!ref.startsWith(col))continue;
         const f=porFila.get(Number(ref.slice(1)));
         if(f){f[17]=nombre(h,"tooltip")||"";f[18]=nombre(h,"location")||""}
       }
     }
     const table=tags(doc,"tablePart")[0];
     if(table){
       const r=await relaciones(path.replace(/([^/]+)$/,"_rels/$1.rels"));
       const t=await xml(ruta(path,r.get(rel(table))));
       const fin=Number(nombre(t.documentElement,"ref")?.match(/\d+$/)?.[0]);
       if(fin<ultima)datos.avisos.push(hoja+" tiene "+(ultima-fin)+(ultima-fin===1?" fila":" filas")+" fuera del filtro de Excel. La consulta incluye todas las filas.");
     }
     datos[hoja]=lista;
   }
   return datos;
 }
 return {leer};
})();
