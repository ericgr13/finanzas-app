/* Iconos propios en SVG (24×24, trazo). Solo texto fijo de este archivo: nunca datos del usuario. */
const TRAZOS = {
  cartera: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="3.5" y="8" width="17" height="11.5" rx="2.5"/><path d="M16 13.75h1.5"/>',
  resumen: '<path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12z"/><path d="M15 3.8A8.5 8.5 0 0 1 20.2 9H15z"/>',
  gastos: '<path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z"/><path d="M9 8.5h6M9 12h6M9 15.5h3"/>',
  ajustes: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2 5.5 5.5"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  papelera: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  editar: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  nube: '<path d="M7 18.5a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 10a4.25 4.25 0 0 1-.5 8.5z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  flecha: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  inicio: '<path d="M4 10.2 12 4l8 6.2V19a1.5 1.5 0 0 1-1.5 1.5H15V15a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5.5H5.5A1.5 1.5 0 0 1 4 19z"/>',
  movimientos: '<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 8.5h8M8 12h8M8 15.5h5"/>',
  plan: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  transferencia: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
};

/* Versión rellena (botón activo de la barra). Los huecos son recortes reales (evenodd), no pintura. */
const RELLENOS = {
  inicio: '<path fill="currentColor" d="M4 10.2 12 4l8 6.2V19a1.5 1.5 0 0 1-1.5 1.5H15V15a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5.5H5.5A1.5 1.5 0 0 1 4 19z"/>',
  movimientos: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M7 2.6h10a3.9 3.9 0 0 1 3.9 3.9v11a3.9 3.9 0 0 1-3.9 3.9H7a3.9 3.9 0 0 1-3.9-3.9v-11A3.9 3.9 0 0 1 7 2.6zM8 7.6h8v1.8H8zM8 11.1h8v1.8H8zM8 14.6h5v1.8H8z"/>',
  cartera: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M6 7.1h12a3.4 3.4 0 0 1 3.4 3.4V17a3.4 3.4 0 0 1-3.4 3.4H6A3.4 3.4 0 0 1 2.6 17v-6.5A3.4 3.4 0 0 1 6 7.1zM15.6 12.85h2.3v1.8h-2.3z"/>',
  plan: '<path d="M8 3v3M16 3v3"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M6.5 4.1h11a3.9 3.9 0 0 1 3.9 3.9v9.6a3.9 3.9 0 0 1-3.9 3.9h-11a3.9 3.9 0 0 1-3.9-3.9V8a3.9 3.9 0 0 1 3.9-3.9zM4.6 9.1h14.8v1.8H4.6z"/>',
};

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
