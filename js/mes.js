import { h, abrirModal } from './ui.js';
import { icono } from './iconos.js';
import { mesActual, mesLabel, mesCorto } from './format.js';
import { refrescar } from './router.js';

// Mes seleccionado, compartido por todos los apartados.
let mes = mesActual();

export const mesSeleccionado = () => mes;

export function irAMes(ym) {
  mes = ym;
  refrescar();
}

/** "Enero" o, si no es de este año, "Diciembre 2026". */
const nombre = (ym) => (ym.slice(0, 4) === mesActual().slice(0, 4) ? mesLabel(ym).split(' ')[0] : mesLabel(ym));

/** Botón con el mes elegido. Al tocarlo se abre una hoja para elegir otro. */
export function selectorMes() {
  return h('button', { class: 'mes-btn', type: 'button', 'aria-haspopup': 'dialog', 'aria-label': `${mesLabel(mes)}. Cambiar de mes`, onclick: elegirMes },
    nombre(mes), icono('abajo'));
}

function elegirMes() {
  let anio = Number(mes.slice(0, 4));
  abrirModal('Elige un mes', (cerrar) => {
    const caja = h('div', { class: 'meses' });
    const mover = (n) => { anio += n; pintar(); };
    function pintar() {
      caja.replaceChildren(
        h('div', { class: 'meses-anio' },
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Año anterior', onclick: () => mover(-1) }, icono('izquierda')),
          h('strong', { 'aria-live': 'polite' }, anio),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Año siguiente', onclick: () => mover(1) }, icono('derecha'))),
        h('div', { class: 'meses-lista' }, Array.from({ length: 12 }, (_, i) => {
          const ym = `${anio}-${String(i + 1).padStart(2, '0')}`;
          return h('button', {
            class: `mes-opcion${ym === mesActual() ? ' hoy' : ''}`,
            type: 'button',
            'aria-label': `${mesLabel(ym)}${ym === mesActual() ? ', este mes' : ''}`,
            'aria-pressed': ym === mes ? 'true' : 'false',
            onclick: () => { cerrar(); irAMes(ym); },
          }, mesCorto(ym));
        })));
    }
    pintar();
    return caja;
  });
}
