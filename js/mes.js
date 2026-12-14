import { h } from './ui.js';
import { mesActual, sumarMes, mesLabel } from './format.js';
import { refrescar } from './router.js';

// Mes seleccionado, compartido por todos los apartados.
let mes = mesActual();

export const mesSeleccionado = () => mes;

export function irAMes(ym) {
  mes = ym;
  refrescar();
}

export function selectorMes() {
  return h('div', { class: 'month-nav' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Mes anterior', onclick: () => irAMes(sumarMes(mes, -1)) }, '‹'),
    h('button', { class: 'month-label', type: 'button', title: 'Ir al mes actual', onclick: () => irAMes(mesActual()) }, mesLabel(mes)),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Mes siguiente', onclick: () => irAMes(sumarMes(mes, 1)) }, '›'));
}
