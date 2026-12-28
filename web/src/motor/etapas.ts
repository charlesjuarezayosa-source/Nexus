// Casos sintéticos para clasificar el frente activo. Cada hito tiene dos rutas de preparación.
export interface Etapa {
 nombre: string; ejemplos: string; pregunta: string;
 si: string; no: string; paralelo: string; siguiente: string;
}
export const etapas: Record<string, Etapa> = {
 idea: {
  nombre:"Definición del proyecto",
  ejemplos:"idea inicial|recién empezamos el proyecto|definiendo los objetivos|quiero construir un edificio|abrir un nuevo local|programa de necesidades|definir el alcance inicial|queremos desarrollar una aplicación|necesidades del cliente|todavía no tenemos terreno|acta de constitución",
  pregunta:"¿El responsable de la inversión ya validó qué se entregará y para qué?",
  si:"Separa los requisitos imprescindibles de los deseables y prepara dos alternativas para evaluar.",
  no:"Redacta una ficha con usuario, problema, resultado esperado y exclusiones. Marca qué debe validar el promotor.",
  paralelo:"Identifica quién usará, pagará y recibirá el producto. Anota un criterio de aceptación por cada rol.",
  siguiente:"Evaluar alternativas y recursos con el alcance acordado."
 },
 viabilidad:{
  nombre:"Viabilidad e inversión",
  ejemplos:"estamos evaluando un terreno|prefactibilidad del proyecto|estudio de factibilidad|cabida de un edificio|buscando financiamiento|viabilidad económica|retorno de inversión|evaluamos alternativas de ubicación|comprar un predio|comité de inversión|modelo financiero|parámetros urbanísticos",
  pregunta:"¿Ya hay una alternativa elegida con un límite de inversión aprobado?",
  si:"Desglosa el límite por paquetes y señala las hipótesis de costo que aún necesitan cotización.",
  no:"Compara alternativas con la misma superficie, moneda, fecha y exclusiones. Aísla el supuesto que puede cambiar la decisión.",
  paralelo:"Arma una lista de restricciones de uso, accesos y servicios. Señala la fuente pendiente de cada una.",
  siguiente:"Documentar la decisión y encargar los estudios necesarios para validar la alternativa."
 },
 estudios:{
  nombre:"Estudios y levantamientos",
  ejemplos:"estudio de suelos|ensayos de laboratorio|levantamiento topográfico|estamos haciendo calicatas|esperando el informe geotécnico|mediciones en campo|levantamiento de instalaciones existentes|investigación del subsuelo|estudio de impacto vial|diagnóstico de la estructura|faltan los resultados del estudio",
  pregunta:"¿Cuentas con el informe final revisado por la especialidad que lo usará?",
  si:"Extrae los parámetros aceptados con unidad, página, limitaciones y responsable de incorporarlos al diseño.",
  no:"Prepara una lista de control del informe con puntos investigados, métodos, resultados, planos y limitaciones pendientes.",
  paralelo:"Cruza la ubicación de los puntos estudiados con la huella del proyecto y lista las zonas sin información.",
  siguiente:"Validar el informe con el proyectista antes de usar sus parámetros en el diseño."
 },
 concepto:{
  nombre:"Anteproyecto",
  ejemplos:"estamos desarrollando el anteproyecto|diseño conceptual|esquema de arquitectura|distribución de ambientes|layout preliminar|planos preliminares|cliente revisa el anteproyecto|validación del layout|programa arquitectónico|diseño preliminar",
  pregunta:"¿El cliente ha validado la distribución y las áreas de esta versión?",
  si:"Prepara una base fechada de arquitectura y un registro de cambios para distribuir a las especialidades.",
  no:"Compara el cuadro de áreas con el programa solicitado. Distingue decisiones pendientes de ajustes gráficos.",
  paralelo:"Marca zonas que requieren coordinación temprana de estructura, instalaciones, mantenimiento y accesos.",
  siguiente:"Acordar la versión de referencia y los insumos que necesita cada especialidad."
 },
 diseno:{
  nombre:"Diseño y coordinación técnica",
  ejemplos:"compatibilización de especialidades|interferencias BIM|estamos diseñando la estructura|coordinando instalaciones|planos de estructuras|desarrollo de ingeniería|diseño de detalle|expediente técnico|calculando la cimentación|arquitectura aprobada faltan los planos eléctricos|incompatibilidad entre ductos y vigas|modelado revit|proyectistas están diseñando|diseño del sistema|diseño estructural",
  pregunta:"¿Las especialidades trabajan sobre una misma versión aprobada de los planos base?",
  si:"Ordena las interferencias por ubicación y disciplinas. Registra quién propone la solución y quién debe validarla.",
  no:"Levanta un índice de planos con versión, fecha y autor por especialidad. Marca qué interfaces dependen de una versión pendiente.",
  paralelo:"Prepara una matriz de entregables y criterios de aceptación por especialidad, incluidos los archivos editables.",
  siguiente:"Emitir el paquete coordinado con sus revisiones y las discrepancias aún abiertas."
 },
 permisos:{
  nombre:"Permisos y revisión del expediente",
  ejemplos:"licencia de construcción|esperando licencia de edificación|trámite municipal|revisores urbanos|municipalidad nos observó el anteproyecto|subsanando observaciones|permiso de obra|acta de observaciones|levantamiento de observaciones|expediente ingresado a la municipalidad|esperando que aprueben la licencia|autorización municipal|revisión municipal|municipalidad todavía no responde",
  pregunta:"¿Recibiste un acta con observaciones que todavía debes responder?",
  si:"Numera cada observación y vincúlala con la lámina, el responsable, la corrección propuesta y la evidencia para cerrarla.",
  no:"Ordena los cargos de ingreso y las versiones enviadas. Prepara un registro de respuestas y verifica qué pronunciamiento falta.",
  paralelo:"Prepara el índice de planos, firmas y anexos de la siguiente entrega. Separa lo que depende de cambios del revisor.",
  siguiente:"Contrastar la respuesta formal con la versión enviada antes de liberar trabajos sujetos al permiso."
 },
 costos:{
  nombre:"Presupuesto y planificación",
  ejemplos:"preparando metrados|presupuesto de obra|estimando los costos|análisis de precios unitarios|armando el cronograma|ruta crítica|plan de trabajo|presupuesto objetivo|costos exceden lo previsto|ingeniería de valor|estimación de recursos|presupuesto en revisión",
  pregunta:"¿Tienes una versión de alcance y cantidades validada para estimar?",
  si:"Asocia cada partida a su metrado, precio unitario, moneda, fecha y fuente. Separa costos directos de provisiones.",
  no:"Etiqueta las cantidades provisionales y documenta su base de cálculo. Aísla qué partidas cambiarían con los planos.",
  paralelo:"Prepara una secuencia de paquetes con dependencias, insumos de larga entrega y responsables de actualización.",
  siguiente:"Conciliar el presupuesto y el programa con los supuestos confirmados antes de fijar la línea base."
 },
 ofertas:{
  nombre:"Licitación y comparación de ofertas",
  ejemplos:"estamos cotizando|pidiendo cotizaciones|tengo tres cotizaciones|comparando propuestas|evaluando ofertas de proveedores|licitación de la obra|concurso de contratistas|homologar alcances|términos de referencia|bases del concurso|recibimos propuestas económicas|un proveedor excluye una partida|esperando precios del proveedor|seleccionando proveedor|cuadro comparativo|cotización de estructuras",
  pregunta:"¿Todos los proveedores han confirmado por escrito qué partidas incluye su precio?",
  si:"Prepara el comparativo por unidad, cantidad, moneda, impuestos y plazo. Conserva la referencia de cada importe.",
  no:"Marca cada partida como incluida, excluida o sin dato. Redacta una consulta común y pide precio separado para las exclusiones.",
  paralelo:"Prepara los criterios de recepción y la lista de documentos que exigirás al proveedor elegido.",
  siguiente:"Comparar el costo del mismo alcance y registrar las diferencias pendientes antes de adjudicar."
 },
 contrato:{
  nombre:"Adjudicación y contrato",
  ejemplos:"ya adjudicamos|contratista seleccionado|negociando el contrato|falta firmar el contrato|contrato en revisión legal|orden de compra|emitir orden de servicio|firma pendiente|garantías contractuales|contrato firmado|adjudicado",
  pregunta:"¿Está firmado el contrato con la oferta y las aclaraciones incorporadas?",
  si:"Extrae los hitos, entregables, condiciones de pago y responsables en un registro de obligaciones.",
  no:"Cruza la última oferta con el borrador y sus anexos. Marca discrepancias de alcance, exclusiones y condiciones de inicio.",
  paralelo:"Prepara la agenda de arranque y el listado de documentos previos, sin emitir una orden de inicio.",
  siguiente:"Verificar las condiciones contractuales de inicio y la disponibilidad de los frentes."
 },
 inicio:{
  nombre:"Preparación del inicio",
  ejemplos:"a punto de iniciar obra|movilización del contratista|entrega de terreno|preparando el arranque|reunión de inicio|acta de inicio|aún no iniciamos la obra|pendiente ingreso al local|preparativos de obra|preparando el lanzamiento del proyecto",
  pregunta:"¿Ya existe una autorización documentada para iniciar el frente que describes?",
  si:"Prepara la secuencia de la primera semana y confirma con cada responsable la disponibilidad de insumos y accesos.",
  no:"Organiza las condiciones pendientes por frente, con evidencia de liberación y persona facultada para autorizar.",
  paralelo:"Prepara el acta de entrega de área con estado previo, límites del frente e interferencias conocidas.",
  siguiente:"Confirmar accesos, permisos y condiciones de seguridad aplicables antes de movilizar."
 },
 obra:{
  nombre:"Ejecución y coordinación de frentes",
  ejemplos:"estamos en obra|ya iniciamos la construcción|ejecutando cimentaciones|obra en marcha|obra paralizada|contratista está trabajando|vaciado de losa|estamos construyendo|en plena ejecución|obra atrasada|ejecutamos la obra|trabajos en campo|instalando equipos|programando la aplicación|desarrollando el software|ejecutando el proyecto|implementación en curso|acabados en obra",
  pregunta:"¿La restricción afecta a todos los frentes de trabajo?",
  si:"Documenta la causa común, la evidencia pendiente y quién puede levantar la restricción. Prepara escenarios de reprogramación.",
  no:"Identifica paquetes independientes y comprueba para cada uno planos, recursos, accesos y autorizaciones pendientes.",
  paralelo:"Prepara las fichas de inspección y los registros de aceptación que necesitarás en la siguiente entrega.",
  siguiente:"Validar la liberación del frente con el responsable antes de ajustar la secuencia o reiniciar."
 },
 entrega:{
  nombre:"Pruebas, recepción y cierre",
  ejemplos:"estamos haciendo pruebas|recepción de obra|entrega final|levantando pendientes de entrega|cierre de proyecto|liquidación de obra|dossier de calidad|puesta en marcha|pruebas de aceptación|as built|punch list|postventa|entregamos la obra|cerrando el proyecto|garantía posventa",
  pregunta:"¿Existe un acta de conformidad del usuario para la entrega?",
  si:"Prepara una relación de garantías, vencimientos y responsables de atención vinculada al acta.",
  no:"Arma la lista de pendientes por área y criterio de aceptación, con evidencia requerida y persona que dará conformidad.",
  paralelo:"Ordena los manuales, resultados de pruebas y versiones finales. Anota las lecciones reutilizables sin datos personales.",
  siguiente:"Conciliar pendientes, documentación final y obligaciones que sigan vigentes tras la entrega."
 }
};
