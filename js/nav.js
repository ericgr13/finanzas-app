import { h } from './ui.js';
import { icono } from './iconos.js';
import { alCambiarVista } from './router.js';
import { formGasto } from './views/gastos.js';

/* Barra de navegación fija abajo (en ordenador, a la izquierda): Inicio · [+] · Gastos */
const BOTONES = [
  { id: 'resumen', texto: 'Inicio', icono: 'inicio' },
  null, // botón central +
  { id: 'gastos', texto: 'Gastos', icono: 'movimientos' },
];

export function iniciarNav(barra) {
  const enlaces = [];
  barra.replaceChildren(...BOTONES.map((b) => {
    if (!b) {
      return h('div', { class: 'barra-hueco' },
        h('button', { class: 'barra-mas', type: 'button', 'aria-label': 'Añadir gasto', onclick: () => formGasto() }, icono('mas')));
    }
    const a = h('a', { class: 'barra-item', href: `#${b.id}`, 'aria-label': b.texto });
    enlaces.push({ a, b });
    return a;
  }));

  alCambiarVista((vista) => {
    for (const { a, b } of enlaces) {
      const activo = vista.id === b.id;
      if (activo) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
      a.replaceChildren(
        h('span', { class: 'barra-icono' }, icono(b.icono, 'ico', { relleno: activo })),
        h('span', { class: 'barra-texto', 'aria-hidden': 'true' }, b.texto));
    }
  });
}
