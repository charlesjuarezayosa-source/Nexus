# Web de Nexus (Sprint 2)

Versión en React y TypeScript del asistente y del catálogo, con acceso por usuario en Supabase. La aplicación publicada (raíz del repositorio) sigue igual.

## Ejecutar

1. Copia `.env.example` como `.env.local` y completa la URL del proyecto y la clave publicable. Nunca uses la clave secreta.
2. `npm install`
3. `npm run dev`

Las cuentas se crean en Supabase (Authentication) y cada una debe estar en la tabla `members` para ver algo.

## Comprobar

- `npm test`: compara el motor con `orientador.js` y prueba el guardado de conversaciones.
- `npm run build`: revisa los tipos y compila.
