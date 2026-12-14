import { registrarVista, iniciarRouter } from './router.js';
import { abrirAjustes } from './settings.js';
import { auth } from './auth.js';
import { iniciarSync } from './sync.js';
import { toast } from './ui.js';
import nomina from './views/nomina.js';
import resumen from './views/resumen.js';
import gastos from './views/gastos.js';

// Antes del router: al volver del enlace del email la sesión llega en la dirección.
const retornoLogin = auth.leerRetorno();

// Orden = orden en la barra inferior
[nomina, resumen, gastos].forEach(registrarVista);

iniciarRouter({
  main: document.getElementById('vista'),
  nav: document.getElementById('nav'),
  titulo: document.getElementById('titulo'),
});

document.getElementById('btn-ajustes').addEventListener('click', abrirAjustes);

iniciarSync();
if (retornoLogin) toast(retornoLogin.error || 'Sesión iniciada');

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW no registrado', e));
  });
}
