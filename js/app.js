import { registrarVista, iniciarRouter } from './router.js';
import { abrirAjustes } from './settings.js';
import { inicioPendiente } from './cuenta.js';
import { auth } from './auth.js';
import { iniciarSync } from './sync.js';
import { toast } from './ui.js';
import { icono } from './iconos.js';
import { iniciarTema } from './tema.js';
import nomina from './views/nomina.js';
import fijos from './views/fijos.js';
import gastos from './views/gastos.js';
import resumen from './views/resumen.js';
import objetivos from './views/objetivos.js';
import cuentas from './views/cuentas.js';
import { iniciarNav } from './nav.js';

iniciarTema();

// Antes del router: al volver del enlace del email la sesión llega en la dirección.
const retornoLogin = auth.leerRetorno();

// La primera es la que se abre al entrar. Nómina, Fijos y Objetivos van juntas en Plan.
[resumen, gastos, cuentas, nomina, fijos, objetivos].forEach(registrarVista);

iniciarNav(document.getElementById('barra'));
iniciarRouter({
  main: document.getElementById('vista'),
  titulo: document.getElementById('titulo'),
});

const btnAjustes = document.getElementById('btn-ajustes');
btnAjustes.append(icono('ajustes'));
btnAjustes.addEventListener('click', abrirAjustes);

iniciarSync();
if (retornoLogin) toast(retornoLogin.error || 'Sesión iniciada');
// Si el iPhone recargó la app al ir al Correo a por el código, se vuelve al paso del código.
else if (inicioPendiente()) abrirAjustes();

// En el ordenador de desarrollo no se guarda la app sin conexión: siempre se ve la versión nueva.
const enDesarrollo = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

if ('serviceWorker' in navigator) {
  if (enDesarrollo) {
    navigator.serviceWorker.getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .then(() => caches.keys())
      .then((claves) => Promise.all(claves.filter((k) => k.startsWith('finanzas-')).map((k) => caches.delete(k))))
      .catch((e) => console.warn('No se pudo quitar el modo sin conexión', e));
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW no registrado', e));
    });
  }
}
