import { store, uid } from '../store.js';
import { euros, eurosCorto, pctDe, parseEuros, numero, hoyISO, mesActual, fechaCorta } from '../format.js';
import { h, abrirModal, confirmar, toast, campo, inputEuro } from '../ui.js';
import { mesSeleccionado, selectorMes, irAMes } from '../mes.js';
import { calcularRedondeo, categoriasDeTipo, gastosDelMes, gastadoPorCategoria, redondeoDelMes, mesDe, sumar, repartoMes, importeCat } from '../calculos.js';

let ultimaCategoria = null;

export default {
  id: 'gastos',
  titulo: 'Gastos',
  icono: '🧾',
  render(el) {
    const s = store.get();
    const mes = mesSeleccionado();
    const rep = repartoMes(s, mes);
    // Más recientes primero (a igual fecha, el último añadido arriba)
    const delMes = gastosDelMes(s, mes).reverse().sort((a, b) => b.fecha.localeCompare(a.fecha));
    const gastado = gastadoPorCategoria(delMes);
    const categorias = categoriasDeTipo(s, 'gasto');
    const nombreCat = new Map(s.categorias.map((c) => [c.id, c.nombre]));
    const redondeo = redondeoDelMes(s, mes);

    el.append(
      selectorMes(),

      (s.ajustes.redondeoING || redondeo > 0) &&
        h('section', { class: 'card redondeo-banner' },
          h('span', null, 'Redondeo este mes:'),
          h('strong', { class: 'num' }, euros(redondeo))),

      h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: formGasto }, '+ Añadir gasto'),

      categorias.length
        ? h('div', { class: 'donuts' }, categorias.map((c) => donut(c, importeCat(rep, c.id), gastado.get(c.id) || 0)))
        : h('p', { class: 'card empty' }, 'Crea categorías de tipo Gasto en Nómina para ver los gráficos.'),

      h('section', { class: 'card' },
        h('div', { class: 'card-head' },
          h('h2', null, 'Gastos del mes'),
          h('strong', { class: 'num' }, euros(sumar(delMes, (g) => g.importe)))),
        delMes.length
          ? h('ul', { class: 'list' }, delMes.map((g) => filaGasto(g, nombreCat.get(g.categoriaId) ?? 'Sin categoría')))
          : h('p', { class: 'empty' }, 'No hay gastos este mes.')),
    );
  },
};

function donut(cat, presupuesto, gastado) {
  const p = presupuesto > 0 ? gastado / presupuesto : gastado > 0 ? Infinity : 0;
  const pasado = p > 1;
  return h('div', { class: 'card donut-card' },
    h('div', {
      class: `donut${pasado ? ' over' : ''}`,
      style: `--p:${Math.min(p, 1) * 100}`,
      role: 'img',
      'aria-label': `${cat.nombre}: ${euros(gastado)} de ${euros(presupuesto)}`,
    },
      h('div', { class: 'donut-hole' },
        h('span', { class: 'donut-amount num' }, `${eurosCorto(gastado)} / ${eurosCorto(presupuesto)} €`),
        h('span', { class: 'donut-pct num' }, pctDe(gastado, presupuesto)))),
    h('span', { class: 'donut-name' }, cat.nombre));
}

function filaGasto(g, categoria) {
  return h('li', { class: 'row' },
    h('div', { class: 'row-main' },
      h('span', { class: 'row-info' },
        h('span', { class: 'row-title' }, g.nota || categoria),
        h('span', { class: 'row-sub' }, `${fechaCorta(g.fecha)} · ${categoria}`)),
      h('span', { class: 'row-end' },
        h('strong', { class: 'num' }, euros(g.importe)),
        g.redondeo > 0 && h('span', { class: 'row-extra num' }, `+${euros(g.redondeo)} ING`))),
    h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'Borrar gasto', onclick: () => borrarGasto(g) }, '🗑'));
}

async function borrarGasto(g) {
  if (!(await confirmar(`¿Borrar el gasto de ${euros(g.importe)}?`, { ok: 'Borrar', peligro: true }))) return;
  store.update((s) => { s.gastos = s.gastos.filter((x) => x.id !== g.id); });
  toast('Gasto borrado');
}

function formGasto() {
  const s = store.get();
  const categorias = categoriasDeTipo(s, 'gasto');
  if (!categorias.length) return toast('Primero crea una categoría de tipo Gasto');
  const { redondeoING, multiplicadorING: mult } = s.ajustes;

  const mes = mesSeleccionado();

  abrirModal('Añadir gasto', (cerrar) => {
    const fecha = h('input', { type: 'date', required: true, value: mes === mesActual() ? hoyISO() : `${mes}-01` });
    const importe = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00' });
    const seleccion = categorias.some((c) => c.id === ultimaCategoria) ? ultimaCategoria : categorias[0].id;
    const categoria = h('select', null,
      categorias.map((c) => h('option', { value: c.id, selected: c.id === seleccion }, c.nombre)));
    const nota = h('input', { type: 'text', maxlength: 80, autocomplete: 'off', placeholder: 'Opcional' });

    const conING = redondeoING ? h('input', { type: 'checkbox', checked: true }) : null;
    const preview = redondeoING ? h('p', { class: 'redondeo-preview', 'aria-live': 'polite' }) : null;
    const redondeoActual = () => {
      const c = parseEuros(importe.value);
      return conING?.checked && c > 0 ? calcularRedondeo(c, mult) : 0;
    };
    const actualizar = () => {
      if (!preview) return;
      const sufijo = mult !== 1 ? ` (x${numero(mult)})` : '';
      preview.textContent = !conING.checked
        ? 'Sin redondeo'
        : Number.isNaN(parseEuros(importe.value))
          ? `Redondeo: —${sufijo}`
          : `Redondeo: ${euros(redondeoActual())}${sufijo}`;
    };
    importe.addEventListener('input', actualizar);
    conING?.addEventListener('change', actualizar);
    actualizar();

    const form = h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const imp = parseEuros(importe.value);
        if (!fecha.value) return toast('Pon una fecha');
        if (!(imp > 0)) return toast('Importe no válido');
        const gasto = {
          id: uid('g'),
          fecha: fecha.value,
          importe: imp,
          categoriaId: categoria.value,
          nota: nota.value.trim(),
          ing: !!conING?.checked,
          redondeo: redondeoActual(),
        };
        ultimaCategoria = gasto.categoriaId;
        store.update((st) => { st.gastos.push(gasto); });
        if (mesDe(gasto.fecha) !== mes) irAMes(mesDe(gasto.fecha));
        cerrar();
        toast('Gasto añadido');
      },
    },
      campo('Importe', inputEuro(importe, true), 'gasto-importe'),
      campo('Fecha', fecha, 'gasto-fecha'),
      campo('Categoría', categoria, 'gasto-categoria'),
      campo('Nota', nota, 'gasto-nota'),
      conING && h('label', { class: 'check' }, conING, 'Pagado con ING'),
      preview,
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar')));
    return form;
  });
}
