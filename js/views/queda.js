import { euros, mesLabel, mesActual } from '../format.js';
import { h, dinero } from '../ui.js';
import { quedaMes } from '../calculos.js';

const conSigno = (cents) => `${cents < 0 ? '−' : ''}${euros(Math.abs(cents))}`;

/**
 * Tarjeta "Te quedan este mes", la misma en Inicio y en Movimientos.
 * enlace: al tocarla se abre Movimientos. extra: contenido añadido al final.
 */
export function tarjetaQueda(s, ym, { enlace = false, extra = null } = {}) {
  const { nomina, mesSiguiente, ahorro, fijos, recibos, apartado, pagado, exceso, gastado, paraGastar, queda } = quedaMes(s, ym);
  const titulo = ym === mesActual() ? 'Te quedan este mes' : `Te quedan en ${mesLabel(ym).toLowerCase()}`;
  const mesSig = mesLabel(mesSiguiente).split(' ')[0].toLowerCase();
  const p = paraGastar > 0 ? gastado / paraGastar : queda < 0 ? 1 : 0;
  const pasado = queda < 0;
  return h(enlace ? 'a' : 'section', {
    class: `card hero centrado queda-mes${pasado ? ' estado-error' : ''}`,
    href: enlace ? '#gastos' : null,
    'aria-label': enlace ? `${titulo}: ${conSigno(queda)} de ${conSigno(paraGastar)} para gastar. Ver los gastos del mes` : null,
  },
    h('span', { class: 'mini-label' }, titulo),
    h('div', { class: 'hero-cifra' }, pasado
      ? h('span', { class: 'negativo' }, h('span', { class: 'queda-menos', 'aria-hidden': 'true' }, '−'), dinero(-queda, 'grande'))
      : dinero(queda, 'grande')),
    h('div', { class: 'hero-sub' }, nomina > 0 ? `de ${conSigno(paraGastar)} para gastar` : 'Pon tu nómina de este mes en Plan'),
    h('div', { class: 'progreso', 'aria-hidden': 'true' }, h('span', { style: `width:${Math.min(100, p * 100).toFixed(1)}%` })),
    h('div', { class: 'hero-sub queda-detalle' }, `Ahorro: ${euros(ahorro)} · Fijos de ${mesSig}: ${euros(fijos)} · Gastado: ${euros(gastado)}`),
    exceso > 0 && h('p', { class: 'queda-aviso' },
      `⚠️ Desde ${recibos.nombre} se han pagado ${euros(pagado)} y había apartados ${euros(apartado)}. Los ${euros(exceso)} de más se restan aquí.`),
    extra);
}
