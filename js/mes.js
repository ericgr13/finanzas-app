import { h } from './ui.js';
import { mesActual, sumarMes, mesLabel, mesCorto } from './format.js';
import { refrescar } from './router.js';

// Mes seleccionado, compartido por todos los apartados.
let mes = mesActual();

export const mesSeleccionado = () => mes;

export function irAMes(ym) {
  mes = ym;
  refrescar();
}

/** Fila de píldoras con los meses (6 antes y 6 después del elegido). */
export function selectorMes() {
  const hoy = mesActual();
  const fila = h('div', { class: 'pildoras', role: 'tablist', 'aria-label': 'Mes' });
  for (let i = -6; i <= 6; i++) {
    const ym = sumarMes(mes, i);
    if (ym.endsWith('-01') || i === -6) fila.append(h('span', { class: 'pildora-anio', 'aria-hidden': 'true' }, ym.slice(0, 4)));
    fila.append(h('button', {
      class: `pildora${ym === hoy ? ' hoy' : ''}`,
      type: 'button',
      role: 'tab',
      'aria-selected': ym === mes ? 'true' : 'false',
      'aria-label': mesLabel(ym),
      onclick: () => irAMes(ym),
    }, mesCorto(ym)));
  }
  // Centrar el mes elegido sin mover la página.
  requestAnimationFrame(() => {
    const activa = fila.querySelector('[aria-selected="true"]');
    if (activa) fila.scrollLeft = activa.offsetLeft - (fila.clientWidth - activa.offsetWidth) / 2;
  });
  return h('div', { class: 'selector-mes' },
    fila,
    mes !== hoy && h('button', { class: 'link-hoy', type: 'button', onclick: () => irAMes(hoy) }, 'Volver a este mes'));
}
