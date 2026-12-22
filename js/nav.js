import { h } from './ui.js';
import { icono } from './iconos.js';
import { alCambiarVista } from './router.js';
import { formGasto } from './views/gastos.js';

/* Barra de navegación fija abajo: Inicio · [+] · Movimientos */
const BOTONES = [
  { id: 'resumen', texto: 'Inicio', icono: 'inicio' },
  null, // botón central +
  { id: 'gastos', texto: 'Movimientos', icono: 'lista' },
];

export function iniciarNav(barra) {
  const enlaces = [];
  barra.replaceChildren(...BOTONES.map((b) => {
    if (!b) {
      return h('button', { class: 'barra-mas', type: 'button', 'aria-label': 'Añadir gasto o ingreso', onclick: () => formGasto() }, icono('mas'));
    }
    const a = h('a', { class: 'barra-item', href: `#${b.id}`, 'aria-label': b.texto }, icono(b.icono), h('span', { 'aria-hidden': 'true' }, b.texto));
    enlaces.push({ a, b });
    return a;
  }));

  alCambiarVista((vista) => {
    for (const { a, b } of enlaces) {
      if (vista.id === b.id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
  });
}
