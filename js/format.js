const fmtEuro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const fmtEntero = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });
const fmtDecimal = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtPct = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });
const fmtNum = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });

const pad = (n) => String(n).padStart(2, '0');

/** Céntimos → "1.234,56 €" */
export const euros = (cents) => fmtEuro.format(cents / 100);

/** Céntimos → "90" o "90,50" (sin símbolo) */
export const eurosCorto = (cents) => (cents % 100 === 0 ? fmtEntero : fmtDecimal).format(cents / 100);

/** Proporción → "12,5 %". Si el total es 0, "—". */
export const pctDe = (parte, total) => (total > 0 ? fmtPct.format(parte / total) : '—');

export const numero = (n) => fmtNum.format(n);

/** Texto del usuario ("12,50", "12.5", "1.234,56 €") → céntimos. NaN si no es válido. */
export function parseEuros(texto) {
  let s = String(texto ?? '').replace(/[\s€]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  return Math.round(parseFloat(s) * 100);
}

/** Texto decimal genérico ("1,5") → número. NaN si no es válido. */
export function parseNumero(texto) {
  const s = String(texto ?? '').trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
}

/** Céntimos → valor para un <input> ("12,50" / "12") */
export const centsToInput = (cents) =>
  cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace('.', ',');

export function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const mesActual = () => hoyISO().slice(0, 7);

export function sumarMes(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** "2026-12" → "Diciembre 2026" */
export function mesLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  const s = new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).replace(' de ', ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "2026-12-14" → "lun, 14 dic" */
export function fechaCorta(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
}
