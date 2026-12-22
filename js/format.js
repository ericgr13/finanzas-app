const fmtEuro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const fmtEntero = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });
const fmtDecimal = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtPct = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });
const fmtNum = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });

const pad = (n) => String(n).padStart(2, '0');

/** Céntimos → "1.234,56 €" */
export const euros = (cents) => fmtEuro.format(cents / 100);

/** Céntimos → "−12,50 €", con el signo menos de verdad. */
export const conSigno = (cents) => `${cents < 0 ? '−' : ''}${euros(Math.abs(cents))}`;

/** Como conSigno, pero sin ",00": "680 €" */
export const sinCeros = (cents) => conSigno(cents).replace(',00', '');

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

/** Fecha → "AAAA-MM-DD" (hora local) */
export const isoDe = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const hoyISO = () => isoDe(new Date());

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

/** "2026-12" → "diciembre" */
export const nombreMes = (ym) => mesLabel(ym).split(' ')[0].toLowerCase();

/** "2026-12-14" → "lun, 14 dic" */
export function fechaCorta(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Céntimos → { entero: "1.250", resto: ",50 €" } para mostrar los céntimos más pequeños. */
export function partesEuro(cents) {
  let entero = '';
  let resto = '';
  let enDecimales = false;
  for (const p of fmtEuro.formatToParts(cents / 100)) {
    if (p.type === 'decimal') enDecimales = true;
    if (enDecimales || p.type === 'currency' || p.type === 'literal') resto += p.value;
    else entero += p.value;
  }
  return { entero, resto };
}

/** "2026-12" → "dic" */
export function mesCorto(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
}

/** "2026-12-14" → "Hoy", "Ayer" o "Viernes, 12 de diciembre" */
export function etiquetaDia(iso) {
  const hoy = hoyISO();
  const [y, m, d] = iso.split('-').map(Number);
  const ayer = new Date();
  ayer.setDate(ayer.getDate() - 1);
  if (iso === hoy) return 'Hoy';
  if (iso === `${ayer.getFullYear()}-${pad(ayer.getMonth() + 1)}-${pad(ayer.getDate())}`) return 'Ayer';
  const s = new Date(y, m - 1, d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Céntimos → "10,50" (siempre con decimales y sin símbolo) */
export const sinSimbolo = (cents) => fmtDecimal.format(cents / 100);

/** "2026-12-14" → "14 dic" */
export const diaMes = (iso) => `${Number(iso.slice(8))} ${mesCorto(iso.slice(0, 7))}`;

/** Para la lista de un mes: "Hoy", "Ayer" o "Lunes 18" */
export function diaDelMes(iso) {
  const larga = etiquetaDia(iso);
  return larga === 'Hoy' || larga === 'Ayer' ? larga : `${larga.split(',')[0]} ${Number(iso.slice(8))}`;
}

/** "2026-12" → "D" (inicial del mes) */
export const inicialMes = (ym) => mesCorto(ym).charAt(0).toUpperCase();
