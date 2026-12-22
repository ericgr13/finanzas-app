/* Iconos propios en SVG (24×24, trazo). Solo texto fijo de este archivo: nunca datos del usuario. */
const TRAZOS = {
  cartera: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="3.5" y="8" width="17" height="11.5" rx="2.5"/><path d="M16 13.75h1.5"/>',
  resumen: '<path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12z"/><path d="M15 3.8A8.5 8.5 0 0 1 20.2 9H15z"/>',
  gastos: '<path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z"/><path d="M9 8.5h6M9 12h6M9 15.5h3"/>',
  ajustes: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4"/>',
  lupa: '<path d="M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500 20 20"/>',
  menos: '<path d="M5 12h14"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  papelera: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  editar: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  nube: '<path d="M7 18.5a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 10a4.25 4.25 0 0 1-.5 8.5z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  flecha: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  inicio: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  lista: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  abajo: '<path d="M6 9l6 6 6-6"/>',
  izquierda: '<path d="M15 6l-6 6 6 6"/>',
  derecha: '<path d="M9 6l6 6-6 6"/>',
  entrada: '<path d="M12 4v11M7 10.500l5 5 5-5M5 20h14"/>',
  personas: '<path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.5 2.8-6 6.5-6s6.5 2.5 6.5 6M16 4.500a3.500 3.500 0 0 1 0 6M18.500 14.500c1.900.9 3 2.900 3 5.500"/>',
  retroceso: '<path d="M9 6h12v12H9l-6-6zM12 9.500l5 5M17 9.500l-5 5"/>',
  cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
  movimientos: '<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 8.5h8M8 12h8M8 15.5h5"/>',
  plan: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  transferencia: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
};

/* Versión rellena (botón activo de la barra). Los huecos son recortes reales (evenodd), no pintura. */
const RELLENOS = {
  movimientos: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M7 2.6h10a3.9 3.9 0 0 1 3.9 3.9v11a3.9 3.9 0 0 1-3.9 3.9H7a3.9 3.9 0 0 1-3.9-3.9v-11A3.9 3.9 0 0 1 7 2.6zM8 7.6h8v1.8H8zM8 11.1h8v1.8H8zM8 14.6h5v1.8H8z"/>',
  cartera: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M6 7.1h12a3.4 3.4 0 0 1 3.4 3.4V17a3.4 3.4 0 0 1-3.4 3.4H6A3.4 3.4 0 0 1 2.6 17v-6.5A3.4 3.4 0 0 1 6 7.1zM15.6 12.85h2.3v1.8h-2.3z"/>',
  plan: '<path d="M8 3v3M16 3v3"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M6.5 4.1h11a3.9 3.9 0 0 1 3.9 3.9v9.6a3.9 3.9 0 0 1-3.9 3.9h-11a3.9 3.9 0 0 1-3.9-3.9V8a3.9 3.9 0 0 1 3.9-3.9zM4.6 9.1h14.8v1.8H4.6z"/>',
};

/* ---------- Iconos de categoría ---------- */
const CATEGORIAS = {
  carrito: '<path d="M3 4h2l2.2 11h10l2-8H6.2M9 20h.01M16 20h.01"/>',
  taza: '<path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2M12 3v2"/>',
  pesa: '<path d="M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12"/>',
  bolsa: '<path d="M5 8h14l1 12H4zM9 8V7a3 3 0 0 1 6 0v1"/>',
  corazon: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  regalo: '<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C9 7 7.5 5.8 7.5 4.5S10 2.5 12 7c2-4.5 4.5-3.8 4.5-2.5S15 7 12 7"/>',
  maleta: '<path d="M5 8h14v11H5zM9 8V5h6v3M9 8v11M15 8v11"/>',
  caja: '<path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"/>',
  casa: '<path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"/>',
  coche: '<path d="M4 16v-4l2-6h12l2 6v4zM4 12h16M6 16v2.500M18 16v2.500M7.500 14h.01M16.500 14h.01"/>',
  autobus: '<path d="M5 5h14v12H5zM5 12h14M8 17v2.500M16 17v2.500M8.500 14.500h.01M15.500 14.500h.01"/>',
  telefono: '<path d="M7 3h10v18H7zM11 18h2"/>',
  ropa: '<path d="M9 4 4 7l2 4 2-1v10h8V10l2 1 2-4-5-3a3 3 0 0 1-6 0z"/>',
  mascota: '<path d="M8 18c0-3 2-5 4-5s4 2 4 5c0 2-2.500 2-4 1.200C10.500 20 8 20 8 18zM5.500 11.500v1M9.500 6.500v1.500M14.500 6.500v1.500M18.500 11.500v1"/>',
  libro: '<path d="M12 6.500C10 5 7 4.500 4 5v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500zM12 6.500v13"/>',
  bombilla: '<path d="M9 17c0-2-3-3.500-3-7a6 6 0 0 1 12 0c0 3.500-3 5-3 7zM10 20.500h4"/>',
};

/* Para deducir el icono si la categoría no tiene uno: palabras del nombre (sin tildes) y, si no, su emoji. */
const POR_NOMBRE = {
  carrito: 'super|mercado|compra semanal|comida|alimenta',
  taza: 'bar|bares|restaurant|cafe|desayun|comer|cena|tapas',
  pesa: 'deport|gim|gym|fitness|futbol|padel',
  bolsa: 'compras|tienda|shopping|capricho',
  corazon: 'salud|cuidado|farmacia|medic|dentista|peluquer|barber|belleza|higiene',
  regalo: 'ocio|regalo|cine|juego|fiesta|cumple',
  maleta: 'viaj|vacacion|escapada',
  caja: 'otros|otras|varios|resto',
  casa: 'casa|hogar|alquiler|hipoteca|piso',
  coche: 'coche|gasolin|parking|moto',
  autobus: 'bus|autobus|transport|metro|tren',
  telefono: 'movil|telefon|internet|suscrip',
  ropa: 'ropa|zapat|moda',
  mascota: 'mascota|perr|gat[oa]|veterinari',
  libro: 'libro|estudi|curso|formacion|educa',
  bombilla: 'luz|electric|recibo|factura|suministr|agua',
};
const POR_EMOJI = {
  carrito: '🛒🥦🍎🥕', taza: '🍽🍔☕🍻🍺🍕🍷🥐', pesa: '🏋💪⚽🏃🎾', bolsa: '🛍', corazon: '💊❤💇🏥💈🦷', regalo: '🎁🎮🎬🎉🎟',
  maleta: '✈🧳🏖🌍', caja: '📦', casa: '🏠🏡🔑', coche: '🚗⛽🚙🏍', autobus: '🚌🚇🚆', telefono: '📱', ropa: '👕👟👗',
  mascota: '🐶🐱🐾', libro: '📚🎓📖', bombilla: '💡🔌',
};
const REGLAS = Object.entries(POR_NOMBRE).map(([id, palabras]) => [id, new RegExp(`\\b(?:${palabras.replace(/\bbar\|/, 'bar\\b|')})`)]);

/** Nombre del icono de una categoría: el suyo o el deducido. null si no hay equivalencia. */
export function nombreIcono(cat) {
  if (Object.hasOwn(CATEGORIAS, cat?.icono ?? '')) return cat.icono;
  const nombre = (cat?.nombre ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // Si coinciden varias, gana la palabra que aparece antes en el nombre.
  const [mejor] = REGLAS.map(([id, re]) => [id, nombre.search(re)]).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1]);
  if (mejor) return mejor[0];
  const emoji = [...(cat?.emoji ?? '')][0];
  return (emoji && Object.keys(POR_EMOJI).find((id) => [...POR_EMOJI[id]].includes(emoji))) || null;
}

/** Icono de línea de una categoría; sin equivalencia, su emoji. */
export function iconoCategoria(cat) {
  const id = nombreIcono(cat);
  const t = document.createElement('template');
  if (!id) {
    const span = document.createElement('span');
    span.className = 'ico-cat ico-emoji';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = cat?.emoji ?? '?';
    return span;
  }
  t.innerHTML = `<svg class="ico-cat" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CATEGORIAS[id]}</svg>`;
  return t.content.firstChild;
}

/** Devuelve un <svg> con el icono pedido (relleno: versión rellena si existe). */
export function icono(nombre, clase = 'ico', { relleno = false } = {}) {
  const trazos = (relleno && RELLENOS[nombre]) || TRAZOS[nombre] || '';
  const t = document.createElement('template');
  t.innerHTML = `<svg class="${clase}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${trazos}</svg>`;
  return t.content.firstChild;
}

/**
 * Anillo de progreso. p = proporción (0..1, se corta en 1).
 * El color se pasa como variable CSS (--c), no dentro del SVG.
 */
export function anillo(p, { grosor = 10, color } = {}) {
  const r = 50 - grosor / 2;
  const L = 2 * Math.PI * r;
  const lleno = Math.max(0, Math.min(1, Number(p) || 0)) * L;
  const t = document.createElement('template');
  t.innerHTML = `<svg class="anillo" viewBox="0 0 100 100" aria-hidden="true">` +
    `<circle class="anillo-pista" cx="50" cy="50" r="${r}" stroke-width="${grosor}"/>` +
    `<circle class="anillo-valor" cx="50" cy="50" r="${r}" stroke-width="${grosor}" stroke-dasharray="${lleno} ${L}" transform="rotate(-90 50 50)"/></svg>`;
  const svg = t.content.firstChild;
  if (color) svg.style.setProperty('--c', color);
  return svg;
}
