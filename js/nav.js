import { h } from './ui.js';
import { store } from './store.js';
import { icono } from './iconos.js';
import { alCambiarVista } from './router.js';
import { formGasto } from './views/gastos.js';
import { formIngreso } from './views/cuentas.js';
import { formTransferencia } from './views/transferencias.js';

/*
 * Barra de navegación fija abajo (en ordenador, a la izquierda):
 * Inicio · Movimientos · [+] · Cuentas · Plan
 */
const BOTONES = [
  { id: 'resumen', texto: 'Inicio', icono: 'inicio' },
  { id: 'gastos', texto: 'Movimientos', icono: 'movimientos' },
  null, // botón central +
  { id: 'cuentas', texto: 'Cuentas', icono: 'cartera' },
  { id: 'nomina', texto: 'Plan', icono: 'plan', grupo: 'plan' },
];

let ultimaDelPlan = 'nomina'; // al volver a Plan se abre la última pestaña interna usada

/** ¿Hoy es el día de cobro? Si el mes es más corto (p. ej. día 31 en abril), cuenta el último día. */
function esDiaDeCobro() {
  const hoy = new Date();
  const diasMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
  return hoy.getDate() === Math.min(store.get().ajustes.diaCobro, diasMes);
}

export function iniciarNav(barra) {
  let vistaActual = null;
  const enlaces = [];

  const mas = h('button', {
    class: 'barra-mas',
    type: 'button',
    'aria-label': 'Añadir',
    'aria-haspopup': 'menu',
    'aria-expanded': 'false',
    onclick: () => (menu ? cerrarMenu() : abrirMenu()),
  }, icono('mas'));

  barra.replaceChildren(...BOTONES.map((b) => {
    if (!b) return h('div', { class: 'barra-hueco' }, mas);
    const a = h('a', { class: 'barra-item', href: `#${b.id}` });
    a.dataset.id = b.id;
    if (b.grupo) a.dataset.grupo = b.grupo;
    enlaces.push({ a, b });
    return a;
  }));

  function pintar() {
    const cobro = esDiaDeCobro();
    for (const { a, b } of enlaces) {
      const activo = !!vistaActual && (b.grupo ? vistaActual.grupo === b.grupo : vistaActual.id === b.id);
      if (b.grupo) a.href = `#${ultimaDelPlan}`;
      if (activo) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
      const punto = b.grupo === 'plan' && cobro;
      a.setAttribute('aria-label', punto ? `${b.texto} (hoy cobras: reparte la nómina)` : b.texto);
      a.replaceChildren(
        h('span', { class: 'barra-icono' }, icono(b.icono, 'ico', { relleno: activo }), punto && h('i', { class: 'barra-punto', 'aria-hidden': 'true' })),
        h('span', { class: 'barra-texto', 'aria-hidden': 'true' }, b.texto));
    }
  }

  alCambiarVista((v) => {
    vistaActual = v;
    if (v.grupo === 'plan') ultimaDelPlan = v.id;
    cerrarMenu();
    pintar();
  });
  store.subscribe(pintar);
  // Si la app se queda abierta y cambia el día, el punto se actualiza al volver a ella.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pintar(); });

  /* ---------- Menú del botón + ---------- */
  let menu = null;

  function opcion(texto, nombreIcono, accion) {
    return h('button', {
      class: 'menu-mas-opcion',
      type: 'button',
      role: 'menuitem',
      disabled: !accion,
      onclick: () => { cerrarMenu(); accion(); },
    }, icono(nombreIcono), h('span', null, texto), !accion && h('small', null, 'Próximamente'));
  }

  function fuera(e) {
    if (menu && !menu.contains(e.target) && !mas.contains(e.target)) cerrarMenu();
  }
  function tecla(e) {
    if (e.key === 'Escape') { cerrarMenu(); mas.focus(); }
  }

  function abrirMenu() {
    menu = h('div', { class: 'menu-mas', role: 'menu', 'aria-label': 'Añadir' },
      opcion('Gasto', 'gastos', () => formGasto()),
      opcion('Ingreso', 'mas', () => formIngreso(null)),
      opcion('Transferencia', 'transferencia', () => formTransferencia()));
    document.body.append(menu);
    mas.setAttribute('aria-expanded', 'true');
    mas.classList.add('abierto');
    menu.querySelector('button:not(:disabled)')?.focus();
    setTimeout(() => document.addEventListener('pointerdown', fuera));
    document.addEventListener('keydown', tecla);
  }

  function cerrarMenu() {
    if (!menu) return;
    menu.remove();
    menu = null;
    mas.setAttribute('aria-expanded', 'false');
    mas.classList.remove('abierto');
    document.removeEventListener('pointerdown', fuera);
    document.removeEventListener('keydown', tecla);
  }
}
