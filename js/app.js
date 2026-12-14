import { registrarVista, iniciarRouter } from './router.js';
import { abrirAjustes } from './settings.js';
import nomina from './views/nomina.js';
import resumen from './views/resumen.js';
import gastos from './views/gastos.js';

// Orden = orden en la barra inferior
[nomina, resumen, gastos].forEach(registrarVista);

iniciarRouter({
  main: document.getElementById('vista'),
  nav: document.getElementById('nav'),
  titulo: document.getElementById('titulo'),
});

document.getElementById('btn-ajustes').addEventListener('click', abrirAjustes);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW no registrado', e));
  });
}
