import { store, uid, TIPOS_CUENTA, CUENTA_ING } from '../store.js';
import { euros, parseEuros, centsToInput, hoyISO, etiquetaDia } from '../format.js';
import { h, anadir, abrirModal, confirmar, toast, campo, inputEuro, dinero } from '../ui.js';
import { icono } from '../iconos.js';
import { sumar, saldoCuenta } from '../calculos.js';
import { formGasto, selectorDia, filaPagoFijo } from './gastos.js';
import { formTransferencia, filaTransferencia } from './transferencias.js';

const EMOJIS = ['🏦', '💳', '💶', '💰', '🐷', '📈', '🧾', '🏠', '🎯', '✈️', '🚗', '🛡️'];

/*
 * Cuentas: saldo actual de cada una y el total.
 * Saldo = saldo inicial + ingresos − gastos ± transferencias. Al tocar una cuenta se abre su ficha
 * con sus movimientos y botones para apuntar un ingreso, un gasto o una transferencia.
 */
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
        h('div', { class: 'hero-sub' }, `Total en ${s.cuentas.length} ${s.cuentas.length === 1 ? 'cuenta' : 'cuentas'}`),
        h('div', { class: 'form-actions' },
          h('button', { class: 'btn', type: 'button', onclick: () => formIngreso(null) }, icono('mas'), 'Ingreso'),
          h('button', { class: 'btn', type: 'button', onclick: () => formGasto() }, icono('gastos'), 'Gasto'))),

      h('div', { class: 'seccion-titulo' },
        h('h2', null, 'Cuentas'),
        h('button', { class: 'link', type: 'button', onclick: () => formCuenta(null) }, 'Crear cuenta ›')),

      h('section', { class: 'card' },
        h('ul', { class: 'list' }, s.cuentas.map((c) => fila(c, saldos.get(c.id))))),

      h('p', { class: 'nota-form' }, 'Toca una cuenta para ver sus movimientos, apuntar un ingreso o un gasto, o cambiar cuánto tienes.'),
    );
  },
};

/** Importe con signo: rojo si es negativo. */
function saldo(cents, clase = '') {
  return cents < 0
    ? h('span', { class: `negativo ${clase}` }, h('span', { 'aria-hidden': 'true' }, '−'), dinero(-cents, clase))
    : dinero(cents, clase);
}

function fila(c, s) {
  return h('li', null,
    h('button', { class: 'row-main', type: 'button', onclick: () => fichaCuenta(c.id), 'aria-label': `Abrir ${c.nombre}` },
      h('span', { class: 'row-info' },
        h('span', { class: 'row-title' }, h('span', { 'aria-hidden': 'true' }, c.emoji), ' ', c.nombre),
        h('span', { class: 'row-sub' }, TIPOS_CUENTA[c.tipo])),
      h('span', { class: 'row-end' }, saldo(s))));
}

/** Ficha de una cuenta: saldo, botones y últimos movimientos. Se actualiza sola mientras está abierta. */
function fichaCuenta(id) {
  const caja = h('div', { class: 'ficha-cuenta' });
  let cerrarFicha = () => {};

  function pintar() {
    const s = store.get();
    const c = s.cuentas.find((x) => x.id === id);
    if (!c) return cerrarFicha();
    const porCat = new Map(s.categorias.map((x) => [x.id, x]));
    const porCuenta = new Map(s.cuentas.map((x) => [x.id, x]));
    const movimientos = [
      ...s.ingresos.filter((m) => m.cuentaId === id).map((m) => ({ fecha: m.fecha, fila: () => filaMovimiento({ ...m, ingreso: true }) })),
      ...s.gastos.filter((m) => m.cuentaId === id).map((m) => ({ fecha: m.fecha, fila: () => filaMovimiento({ ...m, ingreso: false }, porCat.get(m.categoriaId)) })),
      ...s.transferencias.filter((t) => t.origenId === id || t.destinoId === id).map((t) => ({ fecha: t.fecha, fila: () => filaTransferencia(t, porCuenta, id) })),
      ...s.pagosFijos.filter((p) => p.cuentaId === id).map((p) => ({ fecha: p.fecha, fila: () => filaPagoFijo(p, c, true) })),
    ].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 30);

    const abrir = (fn) => () => { cerrarFicha(); fn(); };
    caja.replaceChildren(
      h('div', { class: 'ficha-saldo' },
        h('span', { class: 'mini-label' }, `${c.emoji} ${TIPOS_CUENTA[c.tipo]}`),
        saldo(saldoCuenta(s, id), 'grande')),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn btn-primary', type: 'button', onclick: abrir(() => formIngreso(id)) }, icono('mas'), 'Ingreso'),
        h('button', { class: 'btn', type: 'button', onclick: abrir(() => formGasto(id)) }, icono('gastos'), 'Gasto')),
      h('button', { class: 'btn btn-block', type: 'button', onclick: abrir(() => formTransferencia({ origenId: id })) }, icono('transferencia'), 'Transferencia'),
      h('button', { class: 'btn btn-block', type: 'button', onclick: abrir(() => formCuenta(c)) }, icono('editar'), 'Editar cuenta o cambiar cuánto tienes'),
      h('h3', { class: 'dia' }, 'Últimos movimientos'),
      movimientos.length
        ? h('ul', { class: 'list' }, movimientos.map((m) => m.fila()))
        : h('p', { class: 'empty' }, 'Aún no hay movimientos en esta cuenta.'));
  }

  pintar();
  const quitar = store.subscribe(pintar);
  const c = store.get().cuentas.find((x) => x.id === id);
  cerrarFicha = abrirModal(c.nombre, caja, { alCerrar: quitar });
}

function filaMovimiento(m, cat) {
  const titulo = m.nota || (m.ingreso ? 'Ingreso' : cat?.nombre || 'Gasto');
  return h('li', { class: 'row' },
    h('div', { class: 'row-main' },
      h('span', { class: 'row-info' },
        h('span', { class: 'row-title' }, titulo),
        h('span', { class: 'row-sub' }, etiquetaDia(m.fecha))),
      h('span', { class: `row-end ${m.ingreso ? 'positivo' : ''}` },
        h('span', { class: 'num' }, `${m.ingreso ? '+' : '−'}${euros(m.importe)}`))),
    m.ingreso && h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'Borrar ingreso', onclick: () => borrarIngreso(m) }, icono('papelera')));
}

async function borrarIngreso(m) {
  if (!(await confirmar(`¿Borrar el ingreso de ${euros(m.importe)}?`, { ok: 'Borrar', peligro: true }))) return;
  store.update((s) => { s.ingresos = s.ingresos.filter((x) => x.id !== m.id); });
  toast('Ingreso borrado');
}

/** Apuntar dinero que entra en una cuenta. */
export function formIngreso(cuentaId) {
  const s = store.get();
  const inicial = s.cuentas.some((c) => c.id === cuentaId) ? cuentaId
    : s.cuentas.some((c) => c.id === CUENTA_ING) ? CUENTA_ING : s.cuentas[0].id;
  let fecha = hoyISO();

  abrirModal('Añadir ingreso', (cerrar) => {
    const importe = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00' });
    const cuenta = h('select', null,
      s.cuentas.map((c) => h('option', { value: c.id, selected: c.id === inicial }, `${c.emoji} ${c.nombre}`)));
    const nota = h('input', { type: 'text', maxlength: 80, autocomplete: 'off', placeholder: 'Ej. Nómina, Bizum, dividendos…' });

    return h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const imp = parseEuros(importe.value);
        if (!(imp > 0)) return toast('Importe no válido');
        store.update((st) => {
          st.ingresos.push({ id: uid('i'), fecha, importe: imp, cuentaId: cuenta.value, nota: nota.value.trim() });
        });
        cerrar();
        toast('Ingreso añadido');
      },
    },
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Día'), selectorDia(fecha, (iso) => { fecha = iso; })),
      campo('Importe', inputEuro(importe, true), 'ingreso-importe'),
      campo('Cuenta', cuenta, 'ingreso-cuenta'),
      campo('Nota', nota, 'ingreso-nota'),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar')));
  });
}

/** "-12,50" → -1250. Acepta negativos (una cuenta puede estar en números rojos). */
function parseSaldo(texto) {
  const t = String(texto ?? '').trim();
  if (!t) return 0;
  const negativo = /^[−-]/.test(t);
  const v = parseEuros(t.replace(/^[−-]/, ''));
  return Number.isNaN(v) ? NaN : negativo ? -v : v;
}

const textoSaldo = (cents) => (cents ? (cents < 0 ? '-' : '') + centsToInput(Math.abs(cents)) : '');

/**
 * Crear o editar una cuenta. Se escribe lo que hay ahora en la cuenta; por dentro se guarda
 * como saldo inicial (lo que hay ahora − ingresos + gastos), así los movimientos no se tocan.
 */
function formCuenta(cuenta) {
  const actual = cuenta ? saldoCuenta(store.get(), cuenta.id) : 0;

  abrirModal(cuenta ? 'Editar cuenta' : 'Nueva cuenta', (cerrar) => {
    const emojiInicial = cuenta?.emoji ?? EMOJIS[0];
    const enLista = EMOJIS.includes(emojiInicial);
    const tipoActual = cuenta?.tipo ?? 'diario';

    const nombre = h('input', { type: 'text', maxlength: 40, autocomplete: 'off', placeholder: 'Ej. Trade Republic, Revolut, Hucha…', value: cuenta?.nombre ?? '' });
    const tengo = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: textoSaldo(Math.abs(actual)) });
    // El teclado numérico del iPhone no tiene signo menos: casilla para cuentas en números rojos.
    const negativa = h('input', { type: 'checkbox', checked: actual < 0 });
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
        const escrito = parseSaldo(tengo.value);
        const ahora = negativa.checked ? -Math.abs(escrito) : escrito;
        if (!n) return toast('Pon un nombre');
        if (Number.isNaN(ahora)) return toast('Cantidad no válida');
        const datos = { nombre: n, emoji: otroEmoji.value.trim() || valor('emoji') || EMOJIS[0], tipo: valor('tipo') || 'diario' };
        store.update((s) => {
          const existente = cuenta && s.cuentas.find((x) => x.id === cuenta.id);
          if (existente) Object.assign(existente, datos, { inicial: existente.inicial + (ahora - saldoCuenta(s, existente.id)) });
          else s.cuentas.push({ id: uid('cu'), ...datos, inicial: ahora });
        });
        cerrar();
        toast(cuenta ? 'Cuenta guardada' : 'Cuenta creada');
      },
    },
      campo('Nombre', nombre, 'cuenta-nombre'),
      campo('Cuánto tienes ahora', inputEuro(tengo, true), 'cuenta-saldo'),
      h('label', { class: 'check' }, negativa, 'Está en negativo (números rojos)'),
      cuenta && h('p', { class: 'nota-form' }, 'Si lo cambias, los movimientos apuntados se mantienen.'),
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

/** Los movimientos de la cuenta borrada pasan a ING (o a la primera cuenta que quede). */
async function borrarCuenta(c) {
  const s = store.get();
  if (s.cuentas.length === 1) {
    toast('Tiene que quedar al menos una cuenta');
    return false;
  }
  const resto = s.cuentas.filter((x) => x.id !== c.id);
  const destino = resto.find((x) => x.id === CUENTA_ING) ?? resto[0];
  const toca = (t) => t.origenId === c.id || t.destinoId === c.id;
  // Transferencias entre esta cuenta y la que recibe sus movimientos: quedarían de una cuenta a sí misma.
  const sobran = s.transferencias.filter((t) => toca(t) && (t.origenId === destino.id || t.destinoId === destino.id)).length;
  const usados = [...s.gastos, ...s.ingresos, ...s.pagosFijos].filter((g) => g.cuentaId === c.id).length
    + s.transferencias.filter(toca).length - sobran;
  const msg = `¿Borrar la cuenta "${c.nombre}"?` +
    (usados ? ` Sus ${usados} movimiento(s) pasarán a ${destino.nombre}.` : '') +
    (sobran ? ` Se borrarán ${sobran} transferencia(s) con ${destino.nombre}.` : '');
  if (!(await confirmar(msg, { ok: 'Borrar', peligro: true }))) return false;
  store.update((st) => {
    st.cuentas = st.cuentas.filter((x) => x.id !== c.id);
    [...st.gastos, ...st.ingresos, ...st.pagosFijos].forEach((g) => { if (g.cuentaId === c.id) g.cuentaId = destino.id; });
    // Los fijos que se pagaban desde esta cuenta pasan a pagarse desde la cuenta de recibos.
    Object.values(st.meses).forEach((m) => (m.fijos || []).forEach((f) => { if (f.cuentaId === c.id) f.cuentaId = null; }));
    st.transferencias.forEach((t) => {
      if (t.origenId === c.id) t.origenId = destino.id;
      if (t.destinoId === c.id) t.destinoId = destino.id;
    });
    st.transferencias = st.transferencias.filter((t) => t.origenId !== t.destinoId);
  });
  toast('Cuenta borrada');
  return true;
}
