import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Reutiliza estilos.css y, en las pruebas, el motor original: por eso se permite leer la carpeta superior.
export default defineConfig({ plugins: [react()], server: { fs: { allow: [".."] } } });
