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
};

/** Devuelve un <svg> con el icono pedido. */
export function icono(nombre, clase = 'ico') {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="${clase}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRAZOS[nombre] ?? ''}</svg>`;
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
