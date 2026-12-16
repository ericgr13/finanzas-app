import { registrarVista, iniciarRouter } from './router.js';
import { abrirAjustes } from './settings.js';
import { inicioPendiente } from './cuenta.js';
import { auth } from './auth.js';
import { iniciarSync } from './sync.js';
import { iniciarAtajo } from './atajo.js';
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
iniciarAtajo();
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
      navigator.serviceWorker.register('sw.js')
        .then((reg) => {
          // La app anclada del iPhone no siempre se recarga al abrirla: se busca versión nueva cada vez que vuelve a verse.
          document.addEventListener('visibilitychange', () => {
            if (document.hidden) return;
            reg.update().catch(() => {});
            if (versionNuevaPendiente) recargarSiSePuede();
          });
        })
        .catch((e) => console.warn('SW no registrado', e));
    });

    // Cuando llega una versión nueva, se recarga para verla. La primera instalación no cuenta.
    // Si hay una ventana abierta (p. ej. a mitad de apuntar un gasto) se espera a la próxima vez que se abra la app.
    const habiaVersion = !!navigator.serviceWorker.controller;
    let versionNuevaPendiente = false;
    const recargarSiSePuede = () => {
      if (document.getElementById('modal-root').childElementCount) versionNuevaPendiente = true;
      else location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (habiaVersion) recargarSiSePuede();
    });
  }
}
