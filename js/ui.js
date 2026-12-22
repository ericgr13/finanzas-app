import { partesEuro, euros } from './format.js';
import { icono, iconoCategoria } from './iconos.js';

const PROPIEDADES = new Set(['value', 'checked', 'selected']);

/** Crea un elemento: h('div', { class: 'x', onclick: fn }, hijo1, [hijo2, hijo3]) */
export function h(tag, props, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (PROPIEDADES.has(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const hijo of hijos.flat(Infinity)) {
    if (hijo == null || hijo === false) continue;
    el.append(hijo instanceof Node ? hijo : String(hijo));
  }
  return el;
}

/**
 * Abre un modal. `contenido` puede ser un nodo o una función (cerrar) => nodo. Devuelve cerrar().
 * `cabecera`: (cerrar) => nodo que va encima de la hoja, en lugar del título y la ✕.
 * `pantalla`: ocupa toda la pantalla y el contenido pone su propio título.
 */
export function abrirModal(titulo, contenido, { alCerrar, cabecera, pantalla } = {}) {
  const root = document.getElementById('modal-root');
  let cerrado = false;
  // Escape cierra la ventana, salvo si se está usando un calendario (entonces solo cierra el calendario).
  const onKey = (e) => { if (e.key === 'Escape' && e.target?.type !== 'date' && root.lastElementChild === overlay) cerrar(); };
  function cerrar() {
    if (cerrado) return;
    cerrado = true;
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    alCerrar?.();
  }
  const overlay = h('div', { class: `modal-overlay${cabecera ? ' con-cabecera' : ''}${pantalla ? ' pantalla' : ''}`, onclick: (e) => { if (e.target === overlay) cerrar(); } },
    cabecera?.(() => cerrar()),
    h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo, tabindex: '-1' },
      !cabecera && !pantalla && h('div', { class: 'modal-head' },
        h('h2', null, titulo),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cerrar', onclick: () => cerrar() }, icono('cerrar'))),
      typeof contenido === 'function' ? contenido(cerrar) : contenido));
  root.append(overlay);
  overlay.querySelector('.modal').focus({ preventScroll: true });
  document.addEventListener('keydown', onKey);
  return cerrar;
}

/** Confirmación propia (sin window.confirm). Resuelve true/false. */
export function confirmar(mensaje, { ok = 'Aceptar', peligro = false } = {}) {
  return new Promise((resolve) => {
    let respuesta = false; // ✕, Escape o clic fuera → false
    abrirModal('Confirmar', (cerrar) => h('div', null,
      h('p', { class: 'modal-text' }, mensaje),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
        h('button', { class: `btn ${peligro ? 'btn-danger' : 'btn-primary'}`, type: 'button', onclick: () => { respuesta = true; cerrar(); } }, ok))),
    { alCerrar: () => resolve(respuesta) });
  });
}

/** Aviso breve. `accion`: { texto, alPulsar } añade un botón (por ejemplo, "Deshacer"). */
export function toast(mensaje, ms = 2200, accion = null) {
  const t = h('div', { class: 'toast', role: 'status' }, mensaje,
    accion && h('button', { type: 'button', onclick: () => { t.remove(); accion.alPulsar(); } }, accion.texto));
  document.getElementById('toast-root').append(t);
  setTimeout(() => t.remove(), ms);
}

/** Campo con etiqueta */
export const campo = (etiqueta, control, id) => {
  const sel = 'input, select, textarea';
  const objetivo = control.matches(sel) ? control : control.querySelector(sel);
  if (id && objetivo) objetivo.id = id;
  return h('div', { class: 'field' }, h('label', { class: 'field-label', for: objetivo?.id || null }, etiqueta), control);
};

/** Input de importe con símbolo € */
export const inputEuro = (input, grande = false) =>
  h('div', { class: `input-euro${grande ? ' input-big' : ''}` }, input, h('span', { 'aria-hidden': 'true' }, '€'));

/** Importe con los céntimos más pequeños: 1.250,50 € */
export function dinero(cents, clase = '') {
  const { entero, resto } = partesEuro(cents);
  return h('span', { class: `dinero num ${clase}`, 'aria-label': euros(cents) },
    h('span', { 'aria-hidden': 'true' }, entero),
    h('small', { 'aria-hidden': 'true' }, resto));
}

/** Círculo de color con el emoji de una categoría. */
export const burbuja = (cat, clase = '') => {
  const el = h('span', { class: `burbuja ${clase}`, 'aria-hidden': 'true' }, cat?.emoji ?? '❔');
  if (cat?.color) el.style.setProperty('--c', cat.color);
  return el;
};

/** Icono y nombre de la categoría. */
export const chip = (cat) => h('span', { class: 'chip' }, iconoCategoria(cat), h('span', null, cat?.nombre ?? 'Sin categoría'));

/** Añade hijos a un elemento ignorando los vacíos (null, false) y aplanando listas. */
export const anadir = (el, ...hijos) =>
  el.append(...hijos.flat(Infinity).filter((x) => x != null && x !== false).map((x) => (x instanceof Node ? x : String(x))));
