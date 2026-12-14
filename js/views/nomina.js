import { store, uid } from '../store.js';
import { euros, pctDe, parseEuros, centsToInput, mesLabel } from '../format.js';
import { h, abrirModal, confirmar, toast, campo, inputEuro } from '../ui.js';
import { sumar, repartoMes, mesEditable, importeCat } from '../calculos.js';
import { mesSeleccionado, selectorMes } from '../mes.js';

export const TIPOS = { gasto: 'Gasto', ahorro: 'Ahorro/Inversión' };

export default {
  id: 'nomina',
  titulo: 'Nómina',
  icono: '💶',
  render(el) {
    const s = store.get();
    const ym = mesSeleccionado();
    const rep = repartoMes(s, ym);
    const sinAsignar = rep.nomina - sumar(s.categorias, (c) => importeCat(rep, c.id));
    const estado = sinAsignar === 0 ? 'ok' : sinAsignar > 0 ? 'aviso' : 'error';
    const nota = { ok: 'Todo repartido', aviso: 'Te queda dinero por repartir', error: 'Te pasas de la nómina' }[estado];

    const inputNomina = h('input', {
      type: 'text',
      inputmode: 'decimal',
      placeholder: '0,00',
      autocomplete: 'off',
      value: rep.nomina ? centsToInput(rep.nomina) : '',
      onchange: (e) => {
        const v = e.target.value.trim() === '' ? 0 : parseEuros(e.target.value);
        if (Number.isNaN(v)) {
          toast('Importe no válido');
          e.target.value = rep.nomina ? centsToInput(rep.nomina) : '';
          return;
        }
        store.update((st) => { mesEditable(st, ym).nomina = v; });
      },
      onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
    });

    el.append(
      selectorMes(),

      rep.heredadoDe && h('p', { class: 'aviso-mes' },
        `Copiado de ${mesLabel(rep.heredadoDe)}. Si cambias algo, se guarda solo para ${mesLabel(ym)}.`),

      h('section', { class: 'card' }, campo('Nómina neta del mes', inputEuro(inputNomina, true), 'nomina')),

      h('section', { class: 'card' },
        h('div', { class: 'card-head' },
          h('h2', null, 'Categorías'),
          h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => formCategoria(null, ym, rep) }, '+ Añadir')),
        s.categorias.length
          ? h('ul', { class: 'list' }, s.categorias.map((c) => filaCategoria(c, ym, rep)))
          : h('p', { class: 'empty' }, 'Aún no hay categorías. Añade la primera (Ahorro, Ocio, Gimnasio…).')),

      h('section', { class: `card sin-asignar ${estado}` },
        h('div', null, h('span', { class: 'sa-label' }, 'Sin asignar'), h('small', null, nota)),
        h('strong', { class: 'num' }, euros(sinAsignar))),
    );
  },
};

function filaCategoria(c, ym, rep) {
  const importe = importeCat(rep, c.id);
  return h('li', { class: 'row' },
    h('button', { class: 'row-main', type: 'button', onclick: () => formCategoria(c, ym, rep), 'aria-label': `Editar ${c.nombre}` },
      h('span', { class: 'row-info' },
        h('span', { class: 'row-title' }, c.nombre),
        h('span', { class: `badge ${c.tipo}` }, TIPOS[c.tipo])),
      h('span', { class: 'row-end' },
        h('strong', { class: 'num' }, euros(importe)),
        h('small', { class: 'num' }, pctDe(importe, rep.nomina)))),
    h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': `Borrar ${c.nombre}`, onclick: () => borrarCategoria(c) }, '🗑'));
}

function formCategoria(cat, ym, rep) {
  abrirModal(cat ? 'Editar categoría' : 'Nueva categoría', (cerrar) => {
    const nombre = h('input', { type: 'text', maxlength: 40, autocomplete: 'off', placeholder: 'Ej. Ocio', value: cat?.nombre ?? '' });
    const importe = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: cat ? centsToInput(importeCat(rep, cat.id)) : '' });
    const tipoActual = cat?.tipo ?? 'gasto';

    const form = h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const n = nombre.value.trim();
        const imp = importe.value.trim() === '' ? 0 : parseEuros(importe.value);
        const tipo = form.elements.tipo.value;
        if (!n) return toast('Pon un nombre');
        if (Number.isNaN(imp)) return toast('Importe no válido');
        store.update((s) => {
          let id = cat?.id;
          if (cat) Object.assign(s.categorias.find((x) => x.id === id), { nombre: n, tipo });
          else s.categorias.push({ id: (id = uid('c')), nombre: n, tipo });
          mesEditable(s, ym).importes[id] = imp;
        });
        cerrar();
      },
    },
      campo('Nombre', nombre, 'cat-nombre'),
      campo(`Importe en ${mesLabel(ym)}`, inputEuro(importe), 'cat-importe'),
      h('div', { class: 'field' },
        h('span', { class: 'field-label' }, 'Tipo'),
        h('div', { class: 'segmented', role: 'radiogroup' },
          Object.entries(TIPOS).map(([valor, etiqueta]) =>
            h('label', null,
              h('input', { type: 'radio', name: 'tipo', value: valor, checked: valor === tipoActual }),
              h('span', null, etiqueta))))),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar')));
    return form;
  });
}

async function borrarCategoria(c) {
  const usados = store.get().gastos.filter((g) => g.categoriaId === c.id).length;
  const msg = `¿Borrar "${c.nombre}" de todos los meses?` +
    (usados ? ` Tiene ${usados} gasto(s): se conservarán como "Sin categoría".` : '');
  if (!(await confirmar(msg, { ok: 'Borrar', peligro: true }))) return;
  store.update((s) => {
    s.categorias = s.categorias.filter((x) => x.id !== c.id);
    Object.values(s.meses).forEach((m) => { delete m.importes[c.id]; });
    s.gastos.forEach((g) => { if (g.categoriaId === c.id) g.categoriaId = null; });
  });
  toast('Categoría borrada');
}
