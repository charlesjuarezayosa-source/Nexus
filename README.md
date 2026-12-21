# IpCorp Perú | Preconstrucción

Aplicación de consulta documental local. El Excel maestro conserva la autoridad sobre los datos. El repositorio contiene únicamente código, documentación y pruebas sintéticas.

## Abrir la aplicación

1. Descarga el código, descomprime la carpeta y abre **index.html** con Chrome o Edge de escritorio. No hace falta instalar un servidor.
2. Selecciona la edición vigente de la base maestra en formato XLSX. Para contrastar dos ediciones elige los dos archivos en la misma operación. El lector determina el orden desde la hoja Versiones.
3. Busca por entregable, texto, ID de actividad, localizador o fuente. Filtra por fase, grupo o dominio. Abre la evidencia para ver el origen y las condiciones del caso.
4. En **Alcances**, elige un servicio y hasta tres fuentes distintas. Las filas se alinean por criterio, clase, fase y unidades exactas. Revisa si los encargos son equivalentes. La omisión de un dato no implica precio cero ni exclusión.
5. En **Fuentes**, consulta la cobertura, la revisión y los registros, incluso aquellos sin una actividad enlazada. **Versiones** muestra diferencias por clave, detecta filas fuera del filtro y distingue las afinidades metodológicas.
6. En **Aportes**, documenta una precisión con su evidencia y localizador. Descarga el JSON y entrégalo para revisión interna antes de incorporarlo a un lote. Los borradores sin descargar se pierden al cerrar.

## Alcance y protección

El navegador procesa los archivos en memoria. La aplicación no guarda sesiones, ejecuta macros, consulta APIs ni sincroniza OneDrive. Conservar las exportaciones dentro de los medios autorizados de la empresa. Los CSV son consultas derivadas y los JSON contienen propuestas. Ninguno sustituye la base maestra. Los aportes no evalúan proyectos ni se envían automáticamente.

El lector se diseñó para el formato de IpCorp Perú con encabezados en la fila 6. Lee diez hojas mediante sus nombres y relaciones OOXML. Para búsquedas utiliza el localizador completo de Registros. Una referencia de origen se identifica por actividad, registro, fuente y tipo de vínculo. Una actividad previa con varias referencias adicionales se cuenta una sola vez. La comparación por clave no mide ediciones de texto dentro de una misma clave.

Para restaurar notas en pantalla se exige el mismo ID y coincidencia de campos de control entre ambas ediciones. Si falta la nota de un registro se consulta Alcances por ID. El programa no corrige hipervínculos ni modifica archivos de Excel. El control de referencias es parcial y no sustituye el cotejo con los originales.

Usa únicamente archivos internos de confianza. Se admiten libros sin contraseña, con ZIP estándar de hasta 32 MiB comprimidos, 40 MiB por componente y 150 MiB expandidos. Se necesita un navegador con DecompressionStream para deflate-raw. La política de contenido impide conexiones de datos y el contenido del Excel se presenta como texto. No incluyas archivos de trabajo, datos personales, enlaces privados, secretos ni informes reales en Git.

## Desarrollo

- **lector.js** lee el contenedor y el XML del libro.
- **catalogo.js** valida, indexa, compara y agrupa la evidencia.
- **app.js**, **index.html** y **estilos.css** implementan la interfaz.
- Ejecuta `node --test test.mjs` con Node.js 22 o posterior para las pruebas de reglas de negocio.
- Ejecuta `node empaquetar.mjs` para crear la versión portátil en un solo HTML sin datos. El proyecto no necesita paquetes de terceros.
- En cada entrega, prueba la carga de una edición, la comparación de dos, búsquedas con y sin tildes, los localizadores completos, una fuente sin dato, las exportaciones y el rechazo de un archivo inválido.

Uso interno de IpCorp Perú. La publicación como servicio multiusuario requiere un diseño independiente de permisos, almacenamiento y auditoría.
