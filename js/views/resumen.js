import { store } from '../store.js';
import { euros, pctDe } from '../format.js';
import { h } from '../ui.js';
import { categoriasDeTipo, totalPorTipo, redondeoDelMes, repartoMes, importeCat } from '../calculos.js';
import { mesSeleccionado, selectorMes } from '../mes.js';

export default {
  id: 'resumen',
  titulo: 'Resumen',
  icono: '📊',
  render(el) {
    const s = store.get();
    const ym = mesSeleccionado();
    const rep = repartoMes(s, ym);
    const totalGastos = totalPorTipo(s, rep, 'gasto');
    const totalAhorro = totalPorTipo(s, rep, 'ahorro');
    const redondeo = redondeoDelMes(s, ym);
    const verRedondeo = s.ajustes.redondeoING || redondeo > 0;

    const fila = (etiqueta, importe, clase = '') =>
      h('div', { class: `total-row ${clase}` },
        h('span', null, etiqueta),
        h('span', { class: 'total-val num' },
          h('strong', null, euros(importe)),
          h('small', null, pctDe(importe, rep.nomina))));

    el.append(
      selectorMes(),

      h('section', { class: 'card summary-head' },
        h('span', { class: 'muted' }, 'Nómina neta'),
        h('strong', { class: 'big num' }, euros(rep.nomina))),

      grupo('Gastos', 'gasto', s, rep, totalGastos),
      grupo('Ahorro e inversión', 'ahorro', s, rep, totalAhorro),

      h('section', { class: 'card' },
        h('h2', null, 'Totales'),
        fila('Total para gastos', totalGastos),
        fila('Total ahorro + inversión', totalAhorro),
        h('div', { class: 'total-row' },
          h('span', null, '% de ahorro sobre la nómina'),
          h('strong', { class: 'num' }, pctDe(totalAhorro, rep.nomina))),
        verRedondeo && [
          h('hr', { class: 'total-sep' }),
          fila('Redondeo ING (este mes)', redondeo),
          fila('Ahorro total con redondeo', totalAhorro + redondeo, 'destacado'),
        ]),
    );
  },
};

function grupo(titulo, tipo, s, rep, total) {
  const cats = categoriasDeTipo(s, tipo);
  return h('section', { class: 'card' },
    h('div', { class: 'card-head' },
      h('h2', null, titulo),
      h('strong', { class: 'num' }, euros(total))),
    cats.length
      ? h('ul', { class: 'list' }, cats.map((c) => {
        const importe = importeCat(rep, c.id);
        const ancho = rep.nomina > 0 ? Math.min(100, (importe / rep.nomina) * 100) : 0;
        return h('li', null,
          h('div', { class: 'row-main' },
            h('span', { class: 'row-title' }, c.nombre),
            h('span', { class: 'row-end' },
              h('strong', { class: 'num' }, euros(importe)),
              h('small', { class: 'num' }, pctDe(importe, rep.nomina)))),
          h('div', { class: `bar ${tipo}` }, h('span', { style: `width:${ancho}%` })));
      }))
      : h('p', { class: 'empty' }, 'Sin categorías de este tipo.'));
}
