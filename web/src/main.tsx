import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./pantallas/estilo.css";

createRoot(document.getElementById("raiz")!).render(<StrictMode><App /></StrictMode>);
