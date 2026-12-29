import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Las pruebas reutilizan el motor original: por eso se permite leer la carpeta superior.
export default defineConfig({ plugins: [react()], server: { fs: { allow: [".."] } } });
