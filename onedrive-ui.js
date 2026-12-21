"use strict";
// La interfaz consume únicamente fuentes creadas por OneDrive; la base se carga
// por el mismo lector y las mismas validaciones que Abrir Excel.
(()=>{
 const O=OneDrive;
 let source=null,root=null,current=null,stack=[],items=[],inventory=null,view="folder",busyOD=false,shown=100,cancelAuth=null;
 const redirect=location.protocol==="https:"?new URL("onedrive-callback.html",location.href).href:"https://charlesjuarezayosa-source.github.io/asistente_de_proyectos/onedrive-callback.html";
 const cloudReady=location.protocol==="https:"&&!document.body.dataset.portable&&typeof BroadcastChannel!=="undefined"&&!!crypto.subtle;
 const status=text=>txt("odStatus",text);
 const date=value=>{const d=new Date(value);return value&&Number.isFinite(d.valueOf())?d.toLocaleString("es-PE"):"—"};
 const size=bytes=>bytes>0?bytes>=1024*1024?(bytes/(1024*1024)).toFixed(1)+" MiB":Math.ceil(bytes/1024)+" KiB":"—";
 txt("odRedirect",redirect);
 function controls(){
  $("odConnect").disabled=busyOD||!cloudReady;
  $("odClient").disabled=busyOD;$("odLocalPick").disabled=busyOD;
  $("odDisconnect").disabled=busyOD||!source;$("odRefresh").disabled=busyOD||!source;
  $("odLatest").disabled=busyOD||!source;$("odCompare").disabled=busyOD||!source;
  $("odScan").disabled=busyOD||!source;$("odExport").disabled=busyOD||!inventory;
  $("odBack").disabled=busyOD;$("odCancel").hidden=!cancelAuth;
 }
 if(!cloudReady)status("La conexión directa necesita la versión web HTTPS. Puedes seleccionar la carpeta sincronizada o abrir Excel localmente.");
 function safeMessage(e){return e?.message||"No se pudo completar la operación."}
 async function operation(fn){
  if(busyOD)return;
  busyOD=true;controls();render();
  try{await fn()}catch(e){status(safeMessage(e));if(e?.code===401&&source?.mode==="cloud")disconnect(false)}
  finally{busyOD=false;controls();render()}
 }
 function disconnect(announce=true){
  source?.disconnect();source=null;root=null;current=null;stack=[];items=[];inventory=null;view="folder";shown=100;
  if(announce)status("OneDrive desconectado. La base maestra ya cargada, si la hay, permanece disponible durante esta sesión.");
  txt("odVersionInfo","");controls();render();
 }
 async function activate(next){
  try{
   const r=await next.root(),list=await next.list(r);
   source?.disconnect();source=next;root=r;current=r;stack=[r];items=list;inventory=null;view="folder";shown=100;
   status(next.label+" · carpeta autorizada abierta en solo lectura.");
   await versionInfo();
  }catch(e){if(source!==next)next.disconnect();throw e}
 }
 async function folder(n){
  const list=await source.list(n);current=n;items=list;view="folder";shown=100;$("odFilter").value="";render();
 }
 async function versionInfo(){
  try{
   const books=await O.versions(source,root);
   txt("odVersionInfo","Vigente según nombre: "+books[0].name+(books[1]?" · anterior: "+books[1].name:" · no hay segunda versión"));
  }catch(e){txt("odVersionInfo","Base maestra: "+safeMessage(e));if(e?.code===401)throw e}
 }
 function cell(n){
  if(n.kind==="folder")return btn("Abrir carpeta",()=>operation(async()=>{await folder(n);stack.push(n)}));
  const group=el("div",null,"odRowActions");
  if(O.isMaster(n.name)&&n.path.length===3&&n.path[1]===O.DB)group.append(btn("Cargar Excel",()=>operation(()=>importBooks([n]))));
  if(n.web){
   const link=el("a","Ver en OneDrive","odLink");link.href=n.web;link.target="_blank";link.rel="noopener noreferrer";group.append(link);
  }
  return group.children.length?group:el("span","—","muted");
 }
 function render(){
  $("odBrowser").hidden=!source;
  if(!source){$("odList").replaceChildren();return}
  txt("odConnection",source.label+" · solo lectura");
  txt("odPath",view==="inventory"?"Inventario de "+root.name:current.path.join(" / "));
  $("odBack").hidden=view==="folder"&&stack.length<=1;
  $("odBack").textContent=view==="inventory"?"Volver a carpeta":"Subir un nivel";
  const q=$("odFilter").value.trim().normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
  const list=(view==="inventory"?inventory?.items||[]:items).filter(x=>[x.path.join("/"),O.category(x)].join(" ").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().includes(q));
  txt("odCount",list.length+" "+(list.length===1?"elemento":"elementos")+(view==="inventory"&&inventory?.truncated?" · inventario parcial":""));
  $("odMore").hidden=list.length<=shown;
  if(!list.length){$("odList").replaceChildren(el("p","Sin coincidencias en esta vista.","muted"));return}
  const rows=list.slice(0,shown).map(n=>{
   const name=el("div",n.name,n.kind==="folder"?"odFolder":"");
   if(view==="inventory")name.append(el("div",n.path.slice(0,-1).join(" / "),"muted"));
   return [name,O.category(n),date(n.modified),size(n.size),cell(n)];
  });
  $("odList").replaceChildren(table(["Nombre","Tipo preliminar","Modificación","Tamaño","Acción"],rows));
  if(busyOD)for(const b of $("odList").querySelectorAll("button"))b.disabled=true;
 }
 async function importBooks(books){
  status("Importando "+books.map(x=>x.name).join(" y ")+"…");
  const files=[];for(const x of books)files.push(await source.file(x));
  const ok=await load(files,source.label);
  if(!ok)throw Error("No se pudo cargar la base maestra. Revisa el mensaje de validación del lector; se conserva la consulta anterior.");
  status("Base maestra importada desde "+source.label+". Los originales no se modificaron.");
 }
 async function importLatest(count){
  const books=await O.versions(source,root);
  if(books.length<count)throw Error("No hay dos versiones distintas para comparar.");
  await importBooks(books.slice(0,count));
 }
 $("odOpen").onclick=()=>tab("onedrive");
 $("odReturn").onclick=()=>tab("asistente");
 $("odLocalPick").onclick=()=>{$("odLocal").value="";$("odLocal").click()};
 $("odLocal").onchange=()=>{const files=[...$("odLocal").files];if(files.length)operation(()=>activate(O.local(files)));$("odLocal").value=""};
 $("odDisconnect").onclick=()=>disconnect();
 $("odRefresh").onclick=()=>{
  if(source?.mode==="local"){$("odLocalPick").click();return}
  operation(async()=>{await folder(current);inventory=null;await versionInfo();status("Carpeta actualizada desde OneDrive.")});
 };
 $("odBack").onclick=()=>{if(view==="inventory"){view="folder";shown=100;$("odFilter").value="";render();return}
  if(stack.length>1)operation(async()=>{await folder(stack[stack.length-2]);stack.pop()});
 };
 $("odFilter").oninput=()=>{shown=100;render()};
 $("odMore").onclick=()=>{shown+=100;render()};
 $("odLatest").onclick=()=>operation(()=>importLatest(1));
 $("odCompare").onclick=()=>operation(()=>importLatest(2));
 $("odScan").onclick=()=>operation(async()=>{
  status("Inventariando archivos y subcarpetas (solo metadatos)…");
  inventory=await O.inventory(source,root,{progress:(n,f)=>status("Inventario: "+n+" archivos en "+f+" carpetas…")});
  view="inventory";shown=100;$("odFilter").value="";
  status("Inventario: "+inventory.items.length+" archivos en "+inventory.folders+" carpetas"+(inventory.truncated?" (parcial por límite de seguridad).":".")+" La clasificación por nombre requiere revisión.");render();
 });
 $("odExport").onclick=()=>{if(inventory)download("Inventario_OneDrive_Preconstruccion.csv","text/csv;charset=utf-8",O.csv(inventory.items))};
 $("odCancel").onclick=()=>cancelAuth?.();
 $("odConnect").onclick=()=>{
  if(!cloudReady||busyOD)return;
  const client=$("odClient").value.trim();
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(client)){status("Introduce el ID de aplicación (cliente) de Microsoft Entra. No se necesita secreto.");return}
  // Abrir sin espera en el evento del usuario; se corta el acceso al opener.
  const popup=window.open("about:blank","_blank","popup,width=540,height=700");
  if(!popup){status("El navegador bloqueó la ventana de Microsoft. Permite ventanas emergentes para el asistente.");return}
  try{popup.opener=null}catch{}
  operation(async()=>{
   let channel,timer;
   try{
    const request=await O.pkce(crypto);
    channel=new BroadcastChannel("ipcorp-od-"+request.state);
    const waiting=new Promise((resolve,reject)=>{
     cancelAuth=()=>reject(Error("Conexión cancelada."));controls();
     timer=setTimeout(()=>reject(Error("Microsoft no completó la autorización a tiempo. Inténtalo nuevamente.")),180000);
     channel.onmessage=e=>{if(e.data?.state===request.state)resolve(e.data)};
    });
    status("Autoriza el acceso de lectura en la ventana de Microsoft. No introduzcas una contraseña en el asistente.");
    popup.location.replace(O.authorizationURL(client,redirect,request));
    const reply=await waiting;
    clearTimeout(timer);cancelAuth=null;controls();
    const session=await O.exchange(fetch,client,redirect,request,reply);
    await activate(O.cloud(session));
   }finally{
    clearTimeout(timer);channel?.close();cancelAuth=null;try{popup.close()}catch{}controls();
   }
  });
 };
 controls();render();
})();
