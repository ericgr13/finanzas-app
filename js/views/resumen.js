import { store } from '../store.js';
import { euros, pctDe, mesLabel } from '../format.js';
import { h, anadir, dinero, chip } from '../ui.js';
import { categoriasDeTipo, totalPorTipo, redondeoDelMes, repartoMes, importeCat, gastosDelMes, gastadoPorCategoria, gastadoMes, totalFijos } from '../calculos.js';
import { mesSeleccionado, selectorMes } from '../mes.js';

export default {
  id: 'resumen',
  titulo: 'Resumen',
  render(el) {
    const s = store.get();
    const ym = mesSeleccionado();
    const rep = repartoMes(s, ym);
    const totalGastos = totalPorTipo(s, rep, 'gasto');
    const totalAhorro = totalPorTipo(s, rep, 'ahorro');
    const redondeo = redondeoDelMes(s, ym);
    const verRedondeo = s.ajustes.redondeoING || redondeo > 0;
    const gastado = gastadoPorCategoria(gastosDelMes(s, ym), rep.fijos);

    const fila = (etiqueta, importe, clase = '') =>
      h('div', { class: `total-row ${clase}` },
        h('span', null, etiqueta),
        h('span', { class: 'total-val' }, dinero(importe), h('small', { class: 'num' }, pctDe(importe, rep.nomina))));

    anadir(el,
      selectorMes(),

      h('section', { class: 'card hero centrado' },
        h('div', { class: 'hero-cifra' }, dinero(rep.nomina, 'grande'), h('span', { class: 'hero-nota' }, 'de nómina')),
        reparto(s, rep)),

      h('div', { class: 'seccion-titulo' }, h('h2', null, `Año ${ym.slice(0, 4)}`)),
      anio(s, ym),

      h('div', { class: 'seccion-titulo' }, h('h2', null, `Gastos de ${mesLabel(ym)}`)),
      h('section', { class: 'card' },
        categoriasDeTipo(s, 'gasto').length
          ? h('div', { class: 'metricas-cat' }, categoriasDeTipo(s, 'gasto').map((c) => metricasCategoria(c, gastado.get(c.id) || 0, importeCat(rep, c.id))))
          : h('p', { class: 'empty' }, 'Sin categorías de gasto.')),

      h('div', { class: 'seccion-titulo' }, h('h2', null, 'Ahorro e inversión')),
      h('section', { class: 'card' },
        categoriasDeTipo(s, 'ahorro').length
          ? h('ul', { class: 'list' }, categoriasDeTipo(s, 'ahorro').map((c) => {
            const importe = importeCat(rep, c.id);
            return h('li', null, h('div', { class: 'row-main' },
              h('span', { class: 'row-info' }, chip(c)),
              h('span', { class: 'row-end' }, dinero(importe), h('small', { class: 'num' }, pctDe(importe, rep.nomina)))));
          }))
          : h('p', { class: 'empty' }, 'Sin categorías de ahorro.')),

      h('div', { class: 'seccion-titulo' }, h('h2', null, 'Totales')),
      h('section', { class: 'card' },
        fila('Presupuesto de gastos', totalGastos),
        fila('Gastos fijos', totalFijos(rep)),
        fila('Ahorro + inversión', totalAhorro),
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

/** Barra horizontal con el reparto de la nómina por categorías (y lo que queda sin asignar). */
function reparto(s, rep) {
  const partes = s.categorias.map((c) => ({ c, v: importeCat(rep, c.id) })).filter((x) => x.v > 0);
  const asignado = partes.reduce((a, x) => a + x.v, 0);
  if (!(Math.max(rep.nomina, asignado) > 0)) return h('p', { class: 'empty' }, 'Pon tu nómina y repártela en categorías para ver el reparto.');
  const libre = rep.nomina - asignado;

  const barra = h('div', { class: 'reparto', role: 'img', 'aria-label': 'Reparto de la nómina por categorías' });
  for (const { c, v } of partes) {
    const seg = h('span', { title: `${c.nombre}: ${euros(v)}` });
    seg.style.setProperty('--c', c.color);
    seg.style.flexGrow = v;
    barra.append(seg);
  }
  if (libre > 0) barra.append(h('span', { class: 'libre', title: `Sin asignar: ${euros(libre)}`, style: `flex-grow:${libre}` }));

  const leyenda = h('ul', { class: 'leyenda' },
    partes.map(({ c, v }) => {
      const punto = h('i', { 'aria-hidden': 'true' });
      punto.style.setProperty('--c', c.color);
      return h('li', null, punto, `${c.emoji} ${c.nombre}`, h('span', { class: 'num' }, pctDe(v, rep.nomina)));
    }),
    libre > 0 && h('li', { class: 'libre' }, h('i', { 'aria-hidden': 'true' }), 'Sin asignar', h('span', { class: 'num' }, pctDe(libre, rep.nomina))));

  return h('div', { class: 'reparto-caja' }, barra, leyenda);
}

/** Total gastado en el año (hasta el mes elegido) y media por mes. */
function anio(s, ym) {
  const [y, m] = ym.split('-').map(Number);
  const meses = Array.from({ length: m }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`);
  const porMes = meses.map((mm) => gastadoMes(s, mm));
  const total = porMes.reduce((a, v) => a + v, 0);
  // La media solo cuenta los meses con gastos (si empezaste a usar la app a mitad de año, no baja de más).
  const conGastos = porMes.filter((v) => v > 0).length;
  return h('section', { class: 'card' },
    h('div', { class: 'total-row' }, h('span', null, `Total gastado (enero – ${mesLabel(ym).split(' ')[0].toLowerCase()})`), dinero(total)),
    h('div', { class: 'total-row' },
      h('span', null, 'Media por mes', conGastos < m && h('small', { class: 'muted' }, ` (${conGastos} ${conGastos === 1 ? 'mes' : 'meses'} con gastos)`)),
      dinero(conGastos ? Math.round(total / conGastos) : 0)));
}

/** Gastado / Presupuesto / Diferencia de una categoría. */
function metricasCategoria(c, gastado, presupuesto) {
  const dif = presupuesto - gastado;
  return h('div', { class: 'metrica-cat' },
    chip(c),
    h('div', { class: 'metrica-cols' },
      h('div', null, h('span', null, 'Gastado'), dinero(gastado)),
      h('div', null, h('span', null, 'Presupuesto'), dinero(presupuesto)),
      h('div', { class: dif < 0 ? 'mal' : 'bien' }, h('span', null, dif < 0 ? 'De más' : 'Te sobra'), dinero(Math.abs(dif)))));
}
