# IpCorp Perú | Asistente de proyectos

Asistente de orientación y consulta documental local. El Excel maestro conserva la autoridad sobre los datos. El repositorio contiene únicamente código, documentación y pruebas sintéticas.

## Conversación

Abre [el asistente](https://charlesjuarezayosa-source.github.io/asistente_de_proyectos/) y describe el trabajo en curso. Por ejemplo, «Recibimos tres cotizaciones de suelos y una omite la reposición del pavimento». Envía el mensaje, responde a cada pregunta con texto o botones y revisa los preparativos y el siguiente hito. Cada frente mantiene su estado en memoria y puedes alternar entre los frentes identificados o seleccionarlos manualmente. Las hipótesis de clasificación no son hechos confirmados. Usa **Agregar otra restricción** para registrar dependencias adicionales sin borrar las anteriores, y **Revisar cierre del hito** cuando quieras confirmar qué falta. Declarar una restricción resuelta no equivale a validar el hito: el cierre exige una respuesta compatible, que no haya restricciones declaradas pendientes y una confirmación explícita de validación por el responsable. **Finalizar orientación por ahora** conserva pendientes y permite retomar el frente. Usa **Descargar resumen** antes de salir o de iniciar una conversación nueva. El archivo contiene tu relato y el estado de los frentes revisados.

**Por voz.** Pulsa **Dictar**, permite el micrófono y habla en español. Pulsa **Detener** si el navegador sigue escuchando. Corrige el borrador y pulsa **Enviar**. También puedes dictar las respuestas siguientes. Cada dictado se añade al final, dura hasta 90 segundos y nunca se envía automáticamente al asistente. El campo admite hasta 3000 caracteres. **Escuchar respuesta** aparece si el equipo ofrece una voz local en español.

El reconocimiento de voz depende del navegador y sus permisos. Puede enviar audio a su proveedor para transcribirlo. No dictes información confidencial. La aplicación no graba archivos de audio. Si el dictado no está disponible, utiliza el teclado, su micrófono o las opciones en pantalla. La conversación de texto sigue funcionando sin activar el micrófono.

El clasificador local utiliza vecinos cercanos con pesos de frecuencia inversa, palabras y trigramas de caracteres sobre ejemplos sintéticos en español. Una política de diálogo con estados explícitos conserva la respuesta del hito, las restricciones independientes y sus dependencias por frente, y propone acciones de un repertorio de doce etapas centrado en construcción. Puede equivocarse con negaciones, jerga y frentes simultáneos. La etapa es una hipótesis. La orientación no autoriza trabajos, adjudicaciones ni decisiones técnicas.

Si el navegador ofrece la [API de modelo local en español](https://developer.chrome.com/docs/ai/prompt-api), se habilita el apoyo generativo. Cuando requiere instalar el modelo, el usuario decide si inicia la descarga. La etiqueta de la conversación indica el modo activo. Un fallo o tiempo de espera activa el modo guiado. El modelo recibe el relato, una parte del diálogo, el estado del frente y los nombres de las etapas. Sus sugerencias son opcionales; no sustituyen las preguntas del flujo ni confirman cierres. Los antecedentes del libro se buscan por coincidencia de texto y se muestran aparte, sin enviar su contenido al modelo. Cada sesión se mantiene en memoria. Para analizar el texto no hay servicio de IA remoto, claves, almacenamiento de chats ni escrituras en el Excel.

## Abrir la aplicación

1. Descarga el código, descomprime la carpeta y abre **index.html** con Chrome o Edge de escritorio. No hace falta instalar un servidor.
2. Para consultar evidencias, selecciona la edición vigente de la base maestra en formato XLSX. Es opcional. Para contrastar dos ediciones elige los dos archivos en la misma operación. El lector determina el orden desde la hoja Versiones. Pulsa **Asistente** para volver a la conversación.
3. Busca por entregable, texto, ID de actividad, localizador o fuente. Filtra por fase, grupo o dominio. Abre la evidencia para ver el origen y las condiciones del caso.
4. En **Alcances**, elige un servicio y hasta tres fuentes distintas. Las filas se alinean por criterio, clase, fase y unidades exactas. Revisa si los encargos son equivalentes. La omisión de un dato no implica precio cero ni exclusión.
5. En **Fuentes**, consulta la cobertura, la revisión y los registros, incluso aquellos sin una actividad enlazada. **Versiones** muestra diferencias por clave, detecta filas fuera del filtro y distingue las afinidades metodológicas.
6. En **Aportes**, documenta una precisión con su evidencia y localizador. Descarga el JSON y entrégalo para revisión interna antes de incorporarlo a un lote. Los borradores sin descargar se pierden al cerrar.

## OneDrive · primera integración (solo lectura)

Abre **OneDrive** en la barra superior. Se trabaja exclusivamente con la carpeta `IpCorp Perú - Base maestra de preconstrucción` y sus descendientes. La aplicación no publica información de la cuenta ni escribe en OneDrive.

Hay dos modalidades:

1. **OneDrive sincronizado.** Con OneDrive de escritorio previamente sincronizado, pulsa **Seleccionar carpeta sincronizada** y elige la carpeta raíz indicada (no `03 Base de datos`). La selección se lee en tu dispositivo. Para actualizar la vista, vuelve a seleccionar la carpeta. Los archivos que estén solo en la nube pueden requerir que OneDrive los descargue antes de abrirlos. Los navegadores que no permitan selección de carpetas todavía pueden usar **Abrir Excel**.
2. **Conexión directa.** Requiere registrar una aplicación en [Microsoft Entra](https://entra.microsoft.com/). Utiliza la cuenta personal propietaria de la carpeta; registra una aplicación compatible con cuentas personales de Microsoft. En Autenticación agrega **Single-page application (SPA)** y registra exactamente `https://charlesjuarezayosa-source.github.io/asistente_de_proyectos/onedrive-callback.html`. Agrega exclusivamente el permiso delegado Microsoft Graph `Files.Read`, copia el Application (client) ID, pégalo en la sección OneDrive y pulsa **Conectar con Microsoft**. Inicia sesión y autoriza desde la ventana oficial. No se necesita secreto de cliente ni permiso de escritura. Sigue la [guía de registro](https://learn.microsoft.com/en-us/graph/auth-register-app-v2) y la [guía de PKCE para SPA](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow). Si no cuentas con un directorio de Entra o autorización para registrar aplicaciones, usa la modalidad sincronizada mientras el responsable de identidad habilita el registro. La conexión directa requiere HTTPS, ventana emergente y un navegador con BroadcastChannel y Web Crypto. La versión portátil solo permite la modalidad sincronizada y la carga local.

Una vez seleccionada la fuente:
- Navega por las carpetas, filtra nombres/rutas y consulta tamaño y modificación. Los accesos directos a otras ubicaciones no se siguen.
- **Cargar última versión** o **Comparar dos últimas versiones**: busca en `03 Base de datos` los libros `IpCorp_Peru_Base_Maestra_Preconstruccion_vNNNN.xlsx` por versión numérica del nombre. El lector comprueba la versión interna, referencias y estructura antes de reemplazar la consulta actual.
- **Inventariar subcarpetas**: consulta metadatos (máximo 100 carpetas o 5000 archivos), con clasificación orientativa por nombre. El inventario no extrae ni resume documentos y marca los resultados parciales. **Exportar inventario CSV** descarga los metadatos en tu equipo.
- **Desconectar** elimina el token, las referencias e inventario de la fuente en memoria; una base ya cargada permanece disponible hasta recargar o abrir otra. No revoca autorizaciones en Microsoft. Si el token vence, vuelve a conectar. No se conservan tokens entre recargas ni se pide acceso sin conexión.

El permiso delegado Files.Read autoriza lectura de los archivos de la cuenta, no un permiso limitado a una sola carpeta. El código limita las consultas a la ruta definida, a los elementos obtenidos dentro de ella y a los hosts de Microsoft. Solo descarga libros seleccionados y usa los enlaces efímeros de Graph sin transferirles el token. Los metadatos e inventarios pueden contener nombres internos: consérvalos dentro de los medios autorizados. Esta etapa no incluye sincronización automática en segundo plano, extracción OCR/IA de cotizaciones e informes, escritura de la base, ni persistencia multiusuario.

## Alcance y protección

El navegador procesa los archivos en memoria. La aplicación no ejecuta macros, no modifica archivos de OneDrive ni sincroniza en segundo plano. Conserva las exportaciones dentro de los medios autorizados de la empresa. Los CSV son consultas derivadas y los JSON contienen propuestas. Ninguno sustituye la base maestra. Los aportes no evalúan proyectos ni se envían automáticamente.

El lector se diseñó para el formato de IpCorp Perú con encabezados en la fila 6. Lee diez hojas mediante sus nombres y relaciones OOXML. Para búsquedas utiliza el localizador completo de Registros. Una referencia de origen se identifica por actividad, registro, fuente y tipo de vínculo. Una actividad previa con varias referencias adicionales se cuenta una sola vez. La comparación por clave no mide ediciones de texto dentro de una misma clave.

Para restaurar notas en pantalla se exige el mismo ID y coincidencia de campos de control entre ambas ediciones. Si falta la nota de un registro se consulta Alcances por ID. El programa no corrige hipervínculos ni modifica archivos de Excel. El control de referencias es parcial y no sustituye el cotejo con los originales.

Usa únicamente archivos internos de confianza. Se admiten libros sin contraseña, con ZIP estándar de hasta 32 MiB comprimidos, 40 MiB por componente y 150 MiB expandidos. Se necesita un navegador con DecompressionStream para deflate-raw. La política de contenido permite conexiones exclusivamente a Microsoft Identity, Graph y hosts Microsoft de descarga para la modalidad directa; sin conexión autorizada no se envían documentos. La versión portátil bloquea las conexiones de datos. El dictado del navegador puede usar su propio servicio de voz y el contenido del Excel se presenta como texto. No incluyas archivos de trabajo, datos personales, enlaces privados, secretos ni informes reales en Git.

## Desarrollo

- **lector.js** lee el contenedor y el XML del libro.
- **catalogo.js** valida, indexa, compara y agrupa la evidencia.
- **etapas.js**, **orientador.js**, **voz.js** y **chat.js** contienen ejemplos, clasificación, diálogo y enlace opcional al modelo local.
- **app.js**, **index.html** y **estilos.css** implementan la interfaz.
- **onedrive.js**, **onedrive-ui.js**, **onedrive-callback.html** implementan fuentes de solo lectura, autorización PKCE, inventario y selección de libros. Las pruebas de Graph usan respuestas sintéticas; la autorización real requiere una aplicación registrada.
- Ejecuta `node --test test.mjs` con Node.js 22 o posterior para las pruebas de reglas de negocio y regresiones del diálogo.
- Ejecuta `node empaquetar.mjs` para crear la versión portátil en un solo HTML sin datos. El proyecto no necesita paquetes de terceros.
- En cada entrega, prueba la carga de una edición, la comparación de dos, búsquedas con y sin tildes, los localizadores completos, una fuente sin dato, las exportaciones y el rechazo de un archivo inválido.

Uso interno de IpCorp Perú. La publicación como servicio multiusuario requiere un diseño independiente de permisos, almacenamiento y auditoría.
