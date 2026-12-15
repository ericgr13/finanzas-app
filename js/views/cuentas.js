import { store, uid, TIPOS_CUENTA, CUENTA_ING } from '../store.js';
import { parseEuros, centsToInput } from '../format.js';
import { h, anadir, abrirModal, confirmar, toast, campo, inputEuro, dinero } from '../ui.js';
import { icono } from '../iconos.js';
import { sumar, saldoCuenta } from '../calculos.js';

const EMOJIS = ['🏦', '💳', '💶', '💰', '🐷', '📈', '🧾', '🏠', '🎯', '✈️', '🚗', '🛡️'];

/** Cuentas: saldo actual de cada una (saldo inicial − sus gastos) y el total. */
export default {
  id: 'cuentas',
  titulo: 'Cuentas',
  render(el) {
    const s = store.get();
    const saldos = new Map(s.cuentas.map((c) => [c.id, saldoCuenta(s, c.id)]));
    const total = sumar(s.cuentas, (c) => saldos.get(c.id));

    anadir(el,
      h('section', { class: `card hero centrado${total < 0 ? ' estado-error' : ''}` },
        h('div', { class: 'hero-cifra' },
          dinero(Math.abs(total), 'grande'),
          total < 0 && h('span', { class: 'hero-nota' }, 'en negativo')),
        h('div', { class: 'hero-sub' }, `Total en ${s.cuentas.length} ${s.cuentas.length === 1 ? 'cuenta' : 'cuentas'}`)),

      h('div', { class: 'seccion-titulo' },
        h('h2', null, 'Cuentas'),
        h('button', { class: 'link', type: 'button', onclick: () => formCuenta(null) }, 'Añadir ›')),

      h('section', { class: 'card' },
        h('ul', { class: 'list' }, s.cuentas.map((c) => fila(c, saldos.get(c.id))))),

      h('p', { class: 'nota-form' }, 'El saldo actual es el saldo inicial menos los gastos que salen de cada cuenta.'),
    );
  },
};

function fila(c, saldo) {
  return h('li', null,
    h('button', { class: 'row-main', type: 'button', onclick: () => formCuenta(c), 'aria-label': `Editar ${c.nombre}` },
      h('span', { class: 'row-info' },
        h('span', { class: 'row-title' }, h('span', { 'aria-hidden': 'true' }, c.emoji), ' ', c.nombre),
        h('span', { class: 'row-sub' }, TIPOS_CUENTA[c.tipo])),
      h('span', { class: `row-end${saldo < 0 ? ' negativo' : ''}` },
        saldo < 0 ? [h('span', { 'aria-hidden': 'true' }, '−'), dinero(-saldo)] : dinero(saldo))));
}

/** "-12,50" → -1250. Acepta negativos (una cuenta puede empezar en números rojos). */
function parseSaldo(texto) {
  const t = String(texto ?? '').trim();
  if (!t) return 0;
  const negativo = /^[−-]/.test(t);
  const v = parseEuros(t.replace(/^[−-]/, ''));
  return Number.isNaN(v) ? NaN : negativo ? -v : v;
}

function formCuenta(cuenta) {
  abrirModal(cuenta ? 'Editar cuenta' : 'Nueva cuenta', (cerrar) => {
    const emojiInicial = cuenta?.emoji ?? EMOJIS[0];
    const enLista = EMOJIS.includes(emojiInicial);
    const tipoActual = cuenta?.tipo ?? 'diario';

    const nombre = h('input', { type: 'text', maxlength: 40, autocomplete: 'off', placeholder: 'Ej. ING, Revolut, Hucha…', value: cuenta?.nombre ?? '' });
    const inicial = h('input', {
      type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00',
      value: cuenta?.inicial ? (cuenta.inicial < 0 ? '-' : '') + centsToInput(Math.abs(cuenta.inicial)) : '',
    });
    const otroEmoji = h('input', {
      type: 'text', maxlength: 16, autocomplete: 'off', placeholder: 'Otro emoji', class: 'input-emoji',
      'aria-label': 'Otro emoji', value: enLista ? '' : emojiInicial,
      oninput: () => { if (otroEmoji.value.trim()) form.querySelectorAll('input[name=emoji]').forEach((r) => { r.checked = false; }); },
    });
    const valor = (n) => form.querySelector(`input[name=${n}]:checked`)?.value;

    const form = h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const n = nombre.value.trim();
        const ini = parseSaldo(inicial.value);
        if (!n) return toast('Pon un nombre');
        if (Number.isNaN(ini)) return toast('Saldo inicial no válido');
        const datos = { nombre: n, emoji: otroEmoji.value.trim() || valor('emoji') || EMOJIS[0], tipo: valor('tipo') || 'diario', inicial: ini };
        store.update((s) => {
          const existente = cuenta && s.cuentas.find((x) => x.id === cuenta.id);
          if (existente) Object.assign(existente, datos);
          else s.cuentas.push({ id: uid('cu'), ...datos });
        });
        cerrar();
        toast(cuenta ? 'Cuenta guardada' : 'Cuenta creada');
      },
    },
      campo('Nombre', nombre, 'cuenta-nombre'),
      campo('Saldo inicial', inputEuro(inicial, true), 'cuenta-inicial'),
      h('div', { class: 'field' },
        h('span', { class: 'field-label' }, 'Tipo'),
        h('div', { class: 'segmented segmented-2x2', role: 'radiogroup' },
          Object.entries(TIPOS_CUENTA).map(([v, etiqueta]) =>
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
      cuenta && h('button', { class: 'btn btn-texto-peligro', type: 'button', onclick: async () => { if (await borrarCuenta(cuenta)) cerrar(); } },
        icono('papelera'), 'Borrar cuenta'));
    return form;
  });
}

/** Los gastos de la cuenta borrada pasan a ING (o a la primera cuenta que quede). */
async function borrarCuenta(c) {
  const s = store.get();
  if (s.cuentas.length === 1) {
    toast('Tiene que quedar al menos una cuenta');
    return false;
  }
  const resto = s.cuentas.filter((x) => x.id !== c.id);
  const destino = resto.find((x) => x.id === CUENTA_ING) ?? resto[0];
  const usados = s.gastos.filter((g) => g.cuentaId === c.id).length;
  const msg = `¿Borrar la cuenta "${c.nombre}"?` +
    (usados ? ` Sus ${usados} gasto(s) pasarán a ${destino.nombre}.` : '');
  if (!(await confirmar(msg, { ok: 'Borrar', peligro: true }))) return false;
  store.update((st) => {
    st.cuentas = st.cuentas.filter((x) => x.id !== c.id);
    st.gastos.forEach((g) => { if (g.cuentaId === c.id) g.cuentaId = destino.id; });
  });
  toast('Cuenta borrada');
  return true;
}
