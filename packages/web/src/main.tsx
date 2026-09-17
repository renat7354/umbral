import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import './estilos.css';

// El tema se recuerda por navegador. Si el almacenamiento está bloqueado
// (ventana privada, permisos), se lee de noche y no pasa nada.
try {
  const guardado = localStorage.getItem('umbral.tema');
  if (guardado === 'claro') document.documentElement.dataset['tema'] = 'claro';
} catch {
  /* sin memoria de tema: se queda en oscuro */
}

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
