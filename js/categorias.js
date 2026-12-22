import { store, uid, COLORES_CATEGORIA } from './store.js';
import { euros, parseEuros, centsToInput, mesLabel } from './format.js';
import { h, abrirModal, confirmar, toast, campo, inputEuro, chip } from './ui.js';
import { icono } from './iconos.js';
import { categoriasDeTipo, repartoMes, mesEditable, importeCat } from './calculos.js';
import { mesSeleccionado } from './mes.js';

const EMOJIS = ['🏠', '🔑', '🛒', '🍽️', '☕', '🍔', '🚗', '⛽', '🚌', '💡', '🔌', '📱',
  '🎮', '🎬', '🎁', '👕', '💊', '🏋️', '✈️', '🐶', '📚', '🎓', '💸', '🐷', '📈', '🏦', '💰', '🛡️'];

/** Sección de Ajustes: categorías de gasto con su presupuesto del mes elegido. Devuelve { nodo, quitar }. */
export function seccionCategorias() {
  const nodo = h('section', { class: 'settings-section' });
  const pintar = () => {
    const s = store.get();
    const ym = mesSeleccionado();
    const rep = repartoMes(s, ym);
    const categorias = categoriasDeTipo(s, 'gasto');
    nodo.replaceChildren(
      h('h3', null, 'Categorías'),
      h('p', { class: 'setting-text' }, `Presupuesto de ${mesLabel(ym).toLowerCase()}`,
        h('small', null, ' · Con presupuesto 0, solo salen en Inicio si gastas en ellas.')),
      categorias.length
        ? h('ul', { class: 'list' }, categorias.map((c) => filaCategoria(c, ym, rep)))
        : h('p', { class: 'empty' }, 'Aún no hay categorías. Añade la primera (Comida, Ocio…).'),
      h('div', { class: 'settings-actions' },
        h('button', { class: 'btn btn-block', type: 'button', onclick: () => formCategoria(null, ym, rep) }, '＋ Añadir categoría')));
  };
  pintar();
  return { nodo, quitar: store.subscribe(pintar) };
}

function filaCategoria(c, ym, rep) {
  return h('li', null,
    h('button', { class: 'row-main', type: 'button', onclick: () => formCategoria(c, ym, rep), 'aria-label': `Editar ${c.nombre}` },
      h('span', { class: 'row-info' }, chip(c)),
      h('span', { class: 'row-end' }, h('span', { class: 'num' }, euros(importeCat(rep, c.id))))));
}

function formCategoria(cat, ym, rep) {
  abrirModal(cat ? 'Editar categoría' : 'Nueva categoría', (cerrar) => {
    const usados = new Set(store.get().categorias.map((c) => c.color));
    const colorInicial = cat?.color ?? COLORES_CATEGORIA.find((c) => !usados.has(c)) ?? COLORES_CATEGORIA[0];
    const emojiInicial = cat?.emoji ?? EMOJIS[0];
    const enLista = EMOJIS.includes(emojiInicial);

    const nombre = h('input', {
      class: 'input-titulo', type: 'text', maxlength: 40, autocomplete: 'off', placeholder: 'Nombre',
      'aria-label': 'Nombre de la categoría', value: cat?.nombre ?? '',
    });
    const importe = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: cat ? centsToInput(importeCat(rep, cat.id)) : '' });
    const otroEmoji = h('input', {
      type: 'text', maxlength: 16, autocomplete: 'off', placeholder: 'Otro emoji', class: 'input-emoji',
      'aria-label': 'Otro emoji', value: enLista ? '' : emojiInicial,
      oninput: () => {
        if (otroEmoji.value.trim()) form.querySelectorAll('input[name=emoji]').forEach((r) => { r.checked = false; });
        vista();
      },
    });
    const muestra = h('span', { class: 'chip chip-grande', 'aria-hidden': 'true' });

    const valor = (n) => form.querySelector(`input[name=${n}]:checked`)?.value;
    const emojiElegido = () => otroEmoji.value.trim() || valor('emoji') || EMOJIS[0];
    function vista() {
      const color = valor('color') || colorInicial;
      muestra.replaceChildren(h('span', null, emojiElegido()), nombre.value.trim() || 'Categoría');
      muestra.style.setProperty('--c', color);
      nombre.style.setProperty('--c', color);
    }
    nombre.addEventListener('input', vista);

    const form = h('form', {
      class: 'form',
      novalidate: true,
      onchange: vista,
      onsubmit: (e) => {
        e.preventDefault();
        const n = nombre.value.trim();
        const imp = importe.value.trim() === '' ? 0 : parseEuros(importe.value);
        const datos = { nombre: n, tipo: 'gasto', emoji: emojiElegido(), color: valor('color') || colorInicial };
        if (!n) return toast('Pon un nombre');
        if (Number.isNaN(imp)) return toast('Importe no válido');
        store.update((s) => {
          let id = cat?.id;
          if (cat) Object.assign(s.categorias.find((x) => x.id === id), datos);
          else s.categorias.push({ id: (id = uid('c')), ...datos });
          mesEditable(s, ym).importes[id] = imp;
        });
        cerrar();
      },
    },
      h('div', { class: 'cat-cabecera' }, nombre, muestra),
      h('fieldset', { class: 'elegir' },
        h('legend', { class: 'sr-only' }, 'Color'),
        h('div', { class: 'tira-colores' }, COLORES_CATEGORIA.map((c) => {
          const lbl = h('label', { class: 'color-opcion' },
            h('input', { type: 'radio', name: 'color', value: c, checked: c === colorInicial, 'aria-label': `Color ${c}` }),
            h('span', { 'aria-hidden': 'true' }, icono('check')));
          lbl.style.setProperty('--c', c);
          return lbl;
        }))),
      campo(`Presupuesto en ${mesLabel(ym)}`, inputEuro(importe, true), 'cat-importe'),
      h('fieldset', { class: 'field elegir' },
        h('legend', { class: 'field-label' }, 'Icono'),
        h('div', { class: 'emojis' }, EMOJIS.map((e) =>
          h('label', { class: 'emoji-opcion' },
            h('input', { type: 'radio', name: 'emoji', value: e, checked: enLista && e === emojiInicial, onchange: () => { otroEmoji.value = ''; } }),
            h('span', null, e)))),
        otroEmoji),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar')),
      cat && h('button', { class: 'btn btn-texto-peligro', type: 'button', onclick: async () => { if (await borrarCategoria(cat)) cerrar(); } },
        icono('papelera'), 'Borrar categoría'));
    vista();
    return form;
  });
}

async function borrarCategoria(c) {
  const usados = store.get().gastos.filter((g) => g.categoriaId === c.id).length;
  const msg = `¿Borrar "${c.nombre}" de todos los meses?` +
    (usados ? ` Tiene ${usados} gasto(s): se conservarán como "Sin categoría".` : '');
  if (!(await confirmar(msg, { ok: 'Borrar', peligro: true }))) return false;
  store.update((s) => {
    s.categorias = s.categorias.filter((x) => x.id !== c.id);
    Object.values(s.meses).forEach((m) => {
      delete m.importes[c.id];
      (m.fijos || []).forEach((f) => { if (f.categoriaId === c.id) f.categoriaId = null; });
    });
    s.gastos.forEach((g) => { if (g.categoriaId === c.id) g.categoriaId = null; });
    s.objetivos.forEach((o) => { if (o.categoriaId === c.id) o.categoriaId = null; });
  });
  toast('Categoría borrada');
  return true;
}
