"use strict";
// Fuente documental de solo lectura. No contiene IDs, credenciales ni archivos reales.
const OneDrive=(()=>{
 const ROOT="IpCorp Perú - Base maestra de preconstrucción",DB="03 Base de datos",GRAPH="https://graph.microsoft.com",AUTH="https://login.microsoftonline.com/consumers/oauth2/v2.0",SCOPE=GRAPH+"/Files.Read",MAX=32*1024*1024;
 const fields="id,name,folder,file,size,lastModifiedDateTime,eTag,webUrl,remoteItem,parentReference";
 const enc=encodeURIComponent,norm=s=>String(s??"").normalize("NFC").toLowerCase(),fold=s=>norm(s).normalize("NFD").replace(/\p{M}/gu,"");
 const requireOK=(b,m)=>{if(!b)throw Error(m)};
 const timeLimit=ms=>typeof AbortSignal!=="undefined"&&AbortSignal.timeout?AbortSignal.timeout(ms):undefined;
 const isMaster=name=>/^IpCorp_Peru_Base_Maestra_Preconstruccion_v\d+\.xlsx$/i.test(name);
 const version=name=>Number(name.match(/_v(\d+)\.xlsx$/i)?.[1]||0);
 const uuid=s=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
 function microsoftURL(raw){
  try{
   const u=new URL(raw),h=u.hostname.toLowerCase();
   const roots=["1drv.com","onedrive.com","onedrive.live.com","sharepoint.com","microsoftpersonalcontent.com","storage.live.com"];
   return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&roots.some(x=>h===x||h.endsWith("."+x))?u.href:null;
  }catch{return null}
 }
 function graphURL(raw){
  const u=new URL(raw,GRAPH);
  requireOK(u.origin===GRAPH&&u.protocol==="https:"&&!u.username&&!u.password&&u.pathname.startsWith("/v1.0/"),"Respuesta de Microsoft Graph fuera del destino permitido.");
  return u.href;
 }
 function endpoint(path,select=fields){return graphURL("/v1.0"+path+"?"+new URLSearchParams({"$select":select}).toString())}
 function authBase64(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"")}
 async function pkce(crypto){
  const state=authBase64(crypto.getRandomValues(new Uint8Array(32))),verifier=authBase64(crypto.getRandomValues(new Uint8Array(48)));
  const challenge=authBase64(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier)));
  return {state,verifier,challenge};
 }
 function authorizationURL(client,redirect,request){
  requireOK(uuid(client),"Introduce un ID de aplicación (cliente) válido.");
  requireOK(new URL(redirect).protocol==="https:","La conexión directa requiere HTTPS.");
  return AUTH+"/authorize?"+new URLSearchParams({client_id:client,response_type:"code",redirect_uri:redirect,response_mode:"query",scope:SCOPE,state:request.state,code_challenge:request.challenge,code_challenge_method:"S256",prompt:"select_account"}).toString();
 }
 async function exchange(fetcher,client,redirect,request,reply){
  requireOK(reply&&reply.state===request.state,"La respuesta de Microsoft no coincide con esta sesión.");
  requireOK(!reply.error&&typeof reply.code==="string"&&reply.code,"Autorización no completada. Revisa los permisos o inicia sesión de nuevo.");
  let res;
  try{
   res=await fetcher(AUTH+"/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:client,scope:SCOPE,code:reply.code,redirect_uri:redirect,grant_type:"authorization_code",code_verifier:request.verifier}),credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",redirect:"error",signal:timeLimit(30000)});
  }catch{throw Error("No se pudo completar el intercambio de Microsoft. Verifica la conexión y que la URI esté registrada como SPA.")}
  requireOK(res.ok,"Microsoft no pudo completar el inicio de sesión. Comprueba el ID, el tipo SPA y la URI de redirección.");
  const data=await res.json();
  requireOK(typeof data.access_token==="string"&&data.access_token&&String(data.token_type).toLowerCase()==="bearer","Microsoft no devolvió un acceso válido.");
  // No se pide offline_access y no se conserva refresh_token, ID token ni contraseña.
  return {token:data.access_token,expires:Date.now()+Math.max(0,(Number(data.expires_in)||3600)-30)*1000};
 }
 function formatItem(raw,parent){
  requireOK(typeof raw.id==="string"&&raw.id&&typeof raw.name==="string"&&raw.name&&!/[\/\\]/.test(raw.name),"Elemento de OneDrive inválido.");
  return {id:raw.id,name:raw.name,kind:raw.folder?"folder":"file",path:parent?parent.path.concat(raw.name):[ROOT],size:Number(raw.size)||0,modified:raw.lastModifiedDateTime||"",etag:raw.eTag||"",web:microsoftURL(raw.webUrl),parent:parent?.id||"",isShortcut:!!raw.remoteItem,mime:raw.file?.mimeType||""};
 }
 function httpError(status){
  const e=Error(status===401?"La sesión de Microsoft expiró. Vuelve a conectar OneDrive.":status===403?"Microsoft no autorizó esta lectura. Comprueba el permiso delegado Files.Read y el acceso a la carpeta.":status===404?"No se encontró la carpeta o el archivo en esta cuenta. Verifica que sea la cuenta de OneDrive correcta.":status===429?"OneDrive está limitando las solicitudes. Espera unos minutos y actualiza.":"OneDrive no respondió correctamente (HTTP "+status+").");
  e.code=status;return e;
 }
 function sameChildren(url,folder,drive){
  const u=new URL(graphURL(url)),p=decodeURIComponent(u.pathname);
  return p==="/v1.0/me/drive/items/"+folder.id+"/children"||!!drive&&p==="/v1.0/drives/"+drive+"/items/"+folder.id+"/children";
 }
 async function readLimited(res,max=MAX){
  const size=Number(res.headers?.get?.("content-length")||0);
  requireOK(size<=max,"El libro supera el límite de 32 MiB.");
  if(!res.body?.getReader){
   const blob=await res.blob();requireOK(blob.size<=max,"El libro supera el límite de 32 MiB.");return blob;
  }
  const reader=res.body.getReader(),chunks=[];let total=0;
  try{
   while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;
    if(total>max){await reader.cancel();throw Error("El libro supera el límite de 32 MiB.");}chunks.push(value);
   }
  }finally{reader.releaseLock()}
  return new Blob(chunks);
 }
 function cloud(session,fetcher=fetch){
  let access=session.token,expires=session.expires,rootItem=null,drive="",known=new Map();
  async function read(url){
   if(!access||Date.now()>=expires)throw httpError(401);
   const target=graphURL(url);let res;
   try{res=await fetcher(target,{method:"GET",headers:{Authorization:"Bearer "+access},credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:timeLimit(30000)})}
   catch{throw Error("No se pudo contactar con Microsoft Graph. Revisa la conexión e inténtalo de nuevo.")}
   if(!res.ok)throw httpError(res.status);return res.json();
  }
  function item(n,kind){
   const x=known.get(n?.id);requireOK(x&&x.kind===kind&&!x.isShortcut,"Selecciona un elemento de la carpeta autorizada.");return x;
  }
  return {
   label:"OneDrive",mode:"cloud",
   async root(){
    const data=await read(endpoint("/me/drive/root:/"+enc(ROOT)));
    requireOK(data.folder&&!data.remoteItem&&norm(data.name)===norm(ROOT),"La carpeta autorizada no se encuentra en el OneDrive de esta cuenta.");
    rootItem=formatItem(data);drive=data.parentReference?.driveId||"";known=new Map([[rootItem.id,rootItem]]);return rootItem;
   },
   async list(folder){
    const f=item(folder,"folder"),base="/me/drive/items/"+enc(f.id)+"/children";
    let url=endpoint(base),result=[],visited=new Set(),ids=new Set();
    for(let page=0;url;page++){
     requireOK(page<50&&!visited.has(url)&&sameChildren(url,f,drive),"Paginación inválida o carpeta demasiado extensa. Abre una subcarpeta.");
     visited.add(url);const data=await read(url);
     requireOK(Array.isArray(data.value),"Respuesta de carpeta inválida.");
     for(const raw of data.value){
      // No se siguen accesos directos o referencias a otros espacios.
      if(raw.remoteItem)continue;
      requireOK(!raw.parentReference?.driveId||!drive||raw.parentReference.driveId===drive,"Elemento de otra unidad no permitido.");
      requireOK(!raw.parentReference?.id||raw.parentReference.id===f.id,"Elemento fuera de la carpeta autorizada.");
      const n=formatItem(raw,f);if(ids.has(n.id))continue;ids.add(n.id);known.set(n.id,n);result.push(n);
     }
     url=data["@odata.nextLink"]?graphURL(data["@odata.nextLink"]):"";
    }
    return sortItems(result);
   },
   async file(node){
    const x=item(node,"file");requireOK(isMaster(x.name)&&x.path[1]===DB&&x.path.length===3,"Solo se importa la base maestra desde 03 Base de datos.");
    requireOK(x.size<=MAX,"El libro supera el límite de 32 MiB.");
    const d=await read(endpoint("/me/drive/items/"+enc(x.id),"id,name,size,lastModifiedDateTime,eTag,parentReference,@microsoft.graph.downloadUrl"));
    requireOK(d.id===x.id&&d.name===x.name&&d.parentReference?.id===x.parent&&(!drive||!d.parentReference?.driveId||d.parentReference.driveId===drive),"El archivo cambió de ubicación. Actualiza la carpeta.");
    requireOK(!x.etag||!d.eTag||x.etag===d.eTag,"El archivo cambió desde la última consulta. Actualiza la carpeta.");
    requireOK(Number(d.size||0)<=MAX,"El libro supera el límite de 32 MiB.");
    const url=microsoftURL(d["@microsoft.graph.downloadUrl"]);requireOK(url,"Microsoft no devolvió una URL de descarga segura.");
    // URL efímera preautenticada: nunca se almacena, registra ni transmite el token a ella.
    let res;
    try{res=await fetcher(url,{method:"GET",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:timeLimit(60000)})}
    catch{throw Error("No se pudo descargar el libro desde Microsoft. Revisa la conexión o usa la carpeta sincronizada.")}
    if(!res.ok)throw httpError(res.status);
    requireOK(!res.url||microsoftURL(res.url),"Destino de descarga no permitido.");
    const blob=await readLimited(res);return new File([blob],x.name,{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",lastModified:Date.parse(d.lastModifiedDateTime)||Date.now()});
   },
   disconnect(){access="";expires=0;known.clear();rootItem=null}
  };
 }
 function sortItems(items){return [...items].sort((a,b)=>(a.kind==="folder"?0:1)-(b.kind==="folder"?0:1)||a.name.localeCompare(b.name,"es",{numeric:true}))}
 function local(files){
  const roots=new Map(),children=new Map(),stored=new Map();
  const root={id:"",name:ROOT,kind:"folder",path:[ROOT]},rootKey="";
  roots.set(rootKey,root);children.set(rootKey,[]);
  requireOK(files.length>0,"No hay archivos en la carpeta seleccionada.");
  requireOK(files.length<=15000,"La selección supera 15 000 archivos. Consulta OneDrive directamente.");
  for(const f of files){
   const parts=String(f.webkitRelativePath||"").split("/");
   requireOK(parts.length>=2&&norm(parts[0])===norm(ROOT)&&parts.every(s=>s&&s!=="."&&s!==".."&&!s.includes("\\")),"Selecciona exactamente la carpeta «"+ROOT+"» sincronizada con OneDrive.");
   let parent=rootKey;
   for(let i=1;i<parts.length;i++){
    const id=parts.slice(1,i+1).join("/"),last=i===parts.length-1;
    if(!roots.has(id)){
     const node={id,name:parts[i],kind:last?"file":"folder",path:[ROOT,...parts.slice(1,i+1)],size:last?f.size:0,modified:last?new Date(f.lastModified||0).toISOString():"",etag:"",parent};
     roots.set(id,node);children.get(parent).push(node);
     if(last)stored.set(id,f);else children.set(id,[]);
    }else requireOK(!last&&roots.get(id).kind==="folder","La selección contiene rutas repetidas o incompatibles.");
    parent=id;
   }
  }
  return {label:"OneDrive sincronizado",mode:"local",async root(){return root},async list(n){requireOK(roots.get(n?.id)?.kind==="folder","Carpeta no disponible.");return sortItems(children.get(n.id)||[])},
   async file(n){const x=roots.get(n?.id);requireOK(x&&x.kind==="file"&&isMaster(x.name)&&x.path[1]===DB&&x.path.length===3,"Solo se importa la base maestra desde 03 Base de datos.");const f=stored.get(x.id);requireOK(f&&f.size<=MAX,"El libro supera el límite de 32 MiB.");return f},
   disconnect(){roots.clear();children.clear();stored.clear()}
  };
 }
 async function versions(source,root){
  const folders=await source.list(root),folder=folders.find(x=>x.kind==="folder"&&x.name===DB);
  requireOK(folder,"No se encontró la carpeta "+DB+".");
  const books=(await source.list(folder)).filter(x=>x.kind==="file"&&isMaster(x.name)).sort((a,b)=>version(b.name)-version(a.name));
  requireOK(books.length,"No se encontraron versiones de la base maestra con el nombre esperado.");
  requireOK(new Set(books.map(b=>version(b.name))).size===books.length,"Hay números de versión duplicados. Revisa los nombres de la base maestra.");
  return books;
 }
 function category(item){
  const text=fold(item.name),path=fold(item.path.join("/"));
  if(isMaster(item.name))return "Base maestra";
  if(/cotiza|presupuesto|propuesta econ|oferta/.test(text))return "Posible cotización";
  if(/informe|memoria|estudio|dictamen|reporte|ensayo/.test(text))return "Posible informe técnico";
  if(path.includes("02 metodologias"))return "Metodología";
  return item.kind==="folder"?"Carpeta":"Otro documento";
 }
 async function inventory(source,root,{limit=5000,folders=100,progress=()=>{}}={}){
  const pending=[root],seen=new Set(),items=[];let truncated=false;
  while(pending.length){
   if(seen.size>=folders||items.length>=limit){truncated=true;break}
   const current=pending.shift();if(seen.has(current.id))continue;seen.add(current.id);
   for(const x of await source.list(current)){
    if(items.length>=limit){truncated=true;break}
    if(x.kind==="folder"){pending.push(x);continue}
    items.push(x);
   }
   progress(items.length,seen.size);
  }
  return {items,truncated,folders:seen.size};
 }
 function csv(items){
  const quote=x=>{let s=String(x??"");if(/^[\s\u0000-\u001f]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
  return "\uFEFF"+[["Nombre","Ruta","Tipo preliminar (nombre)","Bytes","Modificación","ID origen","ETag"],...items.map(x=>[x.name,x.path.join("/"),category(x),x.size,x.modified,x.id,x.etag])].map(r=>r.map(quote).join(";")).join("\r\n");
 }
 return {ROOT,DB,MAX,SCOPE,pkce,authorizationURL,exchange,cloud,local,versions,category,inventory,csv,isMaster,version,microsoftURL};
})();
if(typeof module!=="undefined")module.exports=OneDrive;
