import {readFileSync, writeFileSync} from "node:fs";
const read=name=>readFileSync(new URL(name,import.meta.url),"utf8");
let html=read("index.html").replace(/\?v=[a-f0-9]+(?=")/g,"").replace('<link rel="stylesheet" href="estilos.css">',()=>"<style>"+read("estilos.css")+"</style>");
html=html.replace(/connect-src [^;]+;/,"connect-src 'none';").replace("<body>",'<body data-portable="true">');
for(const file of ["lector.js","catalogo.js","etapas.js","orientador.js","app.js","voz.js","chat.js","onedrive.js","onedrive-ui.js"]){
 html=html.replace('<script src="'+file+'"></script>',()=>"<script>"+read(file)+"</script>");
}
writeFileSync("Preconstruccion_IpCorp_Peru.html",html);
