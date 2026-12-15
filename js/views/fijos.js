import { store, uid } from '../store.js';
import { euros, parseEuros, centsToInput, mesLabel } from '../format.js';
import { h, anadir, abrirModal, confirmar, toast, campo, inputEuro, dinero, chip } from '../ui.js';
import { icono } from '../iconos.js';
import { repartoMes, mesEditable, totalFijos, gastosDelMes, sumar } from '../calculos.js';
import { mesSeleccionado, selectorMes } from '../mes.js';

/*
 * Gastos fijos del mes (alquiler, luz, suscripciones…): se apuntan al empezar el mes
 * y se copian solos al mes siguiente. Cuentan como gasto de su categoría.
 */
export default {
  id: 'fijos',
  titulo: 'Fijos',
  grupo: 'plan',
  grupoTitulo: 'Plan',
  render(el) {
    const s = store.get();
    const ym = mesSeleccionado();
    const rep = repartoMes(s, ym);
    const fijos = rep.fijos;
    const tFijos = totalFijos(rep);
    const variables = sumar(gastosDelMes(s, ym), (g) => g.importe);
    const libre = rep.nomina - tFijos;
    const queda = libre - variables;
    const porId = new Map(s.categorias.map((c) => [c.id, c]));

    anadir(el,
      selectorMes(),

      rep.heredadoDe && fijos.length > 0 && h('p', { class: 'aviso-mes' },
        `Copiados de ${mesLabel(rep.heredadoDe)}. Revísalos: si cambias algo, se guarda solo para ${mesLabel(ym)}.`),

      h('section', { class: `card hero centrado${libre < 0 ? ' estado-error' : ''}` },
        h('div', { class: 'hero-cifra' }, dinero(libre, 'grande'), h('span', { class: 'hero-nota' }, 'libres tras los fijos')),
        h('div', { class: 'hero-sub' }, `Nómina ${euros(rep.nomina)} − fijos ${euros(tFijos)}`),
        h('div', { class: 'metricas' },
          metrica('Fijos', tFijos),
          metrica('Variables', variables),
          metrica(queda < 0 ? 'Te pasas' : 'Te quedan', Math.abs(queda), queda < 0 ? 'mal' : 'bien'))),

      h('div', { class: 'seccion-titulo' },
        h('h2', null, 'Gastos fijos'),
        h('button', { class: 'link', type: 'button', onclick: () => formFijo(null, ym) }, 'Añadir ›')),

      fijos.length
        ? h('section', { class: 'card' },
          h('ul', { class: 'list' }, fijos.map((f) => filaFijo(f, porId.get(f.categoriaId), ym))),
          h('div', { class: 'total-row total-pie' }, h('span', null, 'Total fijos'), dinero(tFijos)))
        : h('button', { class: 'vacio-accion', type: 'button', onclick: () => formFijo(null, ym) },
          h('strong', null, 'Apunta tus gastos fijos'),
          h('span', null, 'Lo que pagas cada mes: alquiler, luz, internet, gimnasio… Se copian solos al mes siguiente.')),

      h('a', { class: 'btn btn-block btn-siguiente', href: '#gastos' }, 'Apuntar gastos variables', icono('flecha')),
    );
  },
};

function metrica(etiqueta, importe, clase = '') {
  return h('div', { class: `metrica ${clase}` }, h('span', null, etiqueta), dinero(importe));
}

function filaFijo(f, cat, ym) {
  return h('li', null,
    h('button', { class: 'row-main', type: 'button', onclick: () => formFijo(f, ym), 'aria-label': `Editar ${f.nombre}` },
      h('span', { class: 'row-info' },
        h('span', { class: 'row-title' }, f.nombre),
        cat ? chip(cat) : h('span', { class: 'row-sub' }, 'Sin categoría')),
      h('span', { class: 'row-end' }, dinero(f.importe))));
}

function formFijo(fijo, ym) {
  const s = store.get();
  const categorias = s.categorias.filter((c) => c.tipo === 'gasto');

  abrirModal(fijo ? 'Editar gasto fijo' : 'Nuevo gasto fijo', (cerrar) => {
    const nombre = h('input', { type: 'text', maxlength: 40, autocomplete: 'off', placeholder: 'Ej. Alquiler', value: fijo?.nombre ?? '' });
    const importe = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: fijo ? centsToInput(fijo.importe) : '' });
    const categoria = h('select', null,
      h('option', { value: '' }, 'Sin categoría'),
      categorias.map((c) => h('option', { value: c.id, selected: c.id === fijo?.categoriaId }, `${c.emoji} ${c.nombre}`)));

    return h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const n = nombre.value.trim();
        const imp = parseEuros(importe.value);
        if (!n) return toast('Pon un nombre');
        if (!(imp > 0)) return toast('Importe no válido');
        const datos = { nombre: n, importe: imp, categoriaId: categoria.value || null };
        store.update((st) => {
          const lista = mesEditable(st, ym).fijos;
          const existente = fijo && lista.find((x) => x.id === fijo.id);
          if (existente) Object.assign(existente, datos);
          else lista.push({ id: uid('f'), ...datos });
        });
        cerrar();
      },
    },
      campo('Importe', inputEuro(importe, true), 'fijo-importe'),
      campo('Concepto', nombre, 'fijo-nombre'),
      campo('Categoría', categoria, 'fijo-categoria'),
      h('p', { class: 'nota-form' }, `Se guarda en ${mesLabel(ym)} y se copia a los meses siguientes.`),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar')),
      fijo && h('button', {
        class: 'btn btn-texto-peligro',
        type: 'button',
        onclick: async () => {
          if (!(await confirmar(`¿Quitar "${fijo.nombre}" de ${mesLabel(ym)}? Los meses anteriores no cambian.`, { ok: 'Quitar', peligro: true }))) return;
          store.update((st) => {
            const m = mesEditable(st, ym);
            m.fijos = m.fijos.filter((x) => x.id !== fijo.id);
          });
          cerrar();
          toast('Gasto fijo quitado');
        },
      }, icono('papelera'), 'Quitar gasto fijo'));
  });
}
