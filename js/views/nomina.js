import { store, uid, COLORES_CATEGORIA } from '../store.js';
import { euros, pctDe, parseEuros, centsToInput, mesLabel } from '../format.js';
import { h, anadir, abrirModal, confirmar, toast, campo, inputEuro, dinero, chip } from '../ui.js';
import { icono } from '../iconos.js';
import { sumar, repartoMes, mesEditable, importeCat } from '../calculos.js';
import { mesSeleccionado, selectorMes } from '../mes.js';

export const TIPOS = { gasto: 'Gasto', ahorro: 'Ahorro/Inversión' };

const EMOJIS = ['🏠', '🔑', '🛒', '🍽️', '☕', '🍔', '🚗', '⛽', '🚌', '💡', '🔌', '📱',
  '🎮', '🎬', '🎁', '👕', '💊', '🏋️', '✈️', '🐶', '📚', '🎓', '💸', '🐷', '📈', '🏦', '💰', '🛡️'];

export default {
  id: 'nomina',
  titulo: 'Nómina',
  grupo: 'plan',
  grupoTitulo: 'Plan',
  render(el) {
    const s = store.get();
    const ym = mesSeleccionado();
    const rep = repartoMes(s, ym);
    const asignado = sumar(s.categorias, (c) => importeCat(rep, c.id));
    const sinAsignar = rep.nomina - asignado;
    const vacio = rep.nomina === 0 && asignado === 0;
    const estado = vacio ? 'vacio' : sinAsignar === 0 ? 'ok' : sinAsignar > 0 ? 'aviso' : 'error';
    const nota = { vacio: 'Pon tu nómina de este mes', ok: 'Todo repartido', aviso: 'sin asignar', error: 'de más asignados' }[estado];
    const avance = rep.nomina > 0 ? Math.min(100, (asignado / rep.nomina) * 100) : 0;

    anadir(el,
      selectorMes(),

      rep.heredadoDe && h('p', { class: 'aviso-mes' },
        `Copiado de ${mesLabel(rep.heredadoDe)}. Si cambias algo, se guarda solo para ${mesLabel(ym)}.`),

      h('section', { class: `card hero centrado estado-${estado}` },
        estado === 'vacio'
          ? h('div', { class: 'hero-cifra' }, h('span', { class: 'hero-nota' }, nota))
          : estado === 'ok'
            ? h('div', { class: 'hero-cifra' }, icono('check', 'ico ico-grande'), h('span', { class: 'hero-nota' }, nota))
            : h('div', { class: 'hero-cifra' }, dinero(Math.abs(sinAsignar), 'grande'), h('span', { class: 'hero-nota' }, nota)),
        estado === 'vacio'
          ? h('div', { class: 'hero-sub' }, 'Nómina: ', importeNomina(rep, ym))
          : h('div', { class: 'hero-sub' }, 'de ', importeNomina(rep, ym), ' de nómina'),
        h('div', { class: 'progreso', role: 'img', 'aria-label': `Repartido ${pctDe(asignado, rep.nomina)}` },
          h('span', { style: `width:${avance}%` }))),

      h('div', { class: 'seccion-titulo' },
        h('h2', null, 'Categorías'),
        h('button', { class: 'link', type: 'button', onclick: () => formCategoria(null, ym, rep) }, 'Añadir ›')),

      h('section', { class: 'card' },
        s.categorias.length
          ? h('ul', { class: 'list' }, s.categorias.map((c) => filaCategoria(c, ym, rep)))
          : h('p', { class: 'empty' }, 'Aún no hay categorías. Añade la primera (Casa, Comida, Ahorro…).')),
    );
  },
};

/** Importe de la nómina; al tocarlo se convierte en un campo para escribirla. */
function importeNomina(rep, ym) {
  const caja = h('span', { class: 'nomina-editable' });
  const mostrar = () => caja.replaceChildren(
    h('button', { class: 'nomina-boton', type: 'button', 'aria-label': `Nómina: ${euros(rep.nomina)}. Cambiar`, onclick: editar },
      dinero(rep.nomina), icono('editar')));

  function editar() {
    let hecho = false;
    const input = h('input', {
      class: 'input-nomina num',
      type: 'text',
      inputmode: 'decimal',
      placeholder: '0,00',
      autocomplete: 'off',
      'aria-label': 'Nómina neta del mes',
      value: rep.nomina ? centsToInput(rep.nomina) : '',
      onkeydown: (e) => {
        if (e.key === 'Enter') e.target.blur();
        if (e.key === 'Escape') { e.target.value = rep.nomina ? centsToInput(rep.nomina) : ''; e.target.blur(); }
      },
      onblur: (e) => {
        if (hecho) return;
        hecho = true;
        const v = e.target.value.trim() === '' ? 0 : parseEuros(e.target.value);
        if (Number.isNaN(v)) {
          toast('Importe no válido');
          return mostrar();
        }
        if (v === rep.nomina) return mostrar();
        store.update((st) => { mesEditable(st, ym).nomina = v; });
      },
    });
    caja.replaceChildren(inputEuro(input));
    input.focus();
    input.select();
  }

  mostrar();
  return caja;
}

function filaCategoria(c, ym, rep) {
  const importe = importeCat(rep, c.id);
  return h('li', null,
    h('button', { class: 'row-main', type: 'button', onclick: () => formCategoria(c, ym, rep), 'aria-label': `Editar ${c.nombre}` },
      h('span', { class: 'row-info' },
        chip(c),
        h('span', { class: `row-sub tipo-${c.tipo}` }, TIPOS[c.tipo])),
      h('span', { class: 'row-end' },
        dinero(importe),
        h('small', { class: 'num' }, pctDe(importe, rep.nomina)))));
}

function formCategoria(cat, ym, rep) {
  abrirModal(cat ? 'Editar categoría' : 'Nueva categoría', (cerrar) => {
    const usados = new Set(store.get().categorias.map((c) => c.color));
    const colorInicial = cat?.color ?? COLORES_CATEGORIA.find((c) => !usados.has(c)) ?? COLORES_CATEGORIA[0];
    const emojiInicial = cat?.emoji ?? EMOJIS[0];
    const enLista = EMOJIS.includes(emojiInicial);
    const tipoActual = cat?.tipo ?? 'gasto';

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
        const datos = { nombre: n, tipo: valor('tipo'), emoji: emojiElegido(), color: valor('color') || colorInicial };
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
      h('div', { class: 'field' },
        h('span', { class: 'field-label' }, 'Tipo'),
        h('div', { class: 'segmented', role: 'radiogroup' },
          Object.entries(TIPOS).map(([v, etiqueta]) =>
            h('label', null,
              h('input', { type: 'radio', name: 'tipo', value: v, checked: v === tipoActual }),
              h('span', null, etiqueta))))),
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
