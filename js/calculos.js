import { sumarMes } from './format.js';

export const sumar = (lista, f) => lista.reduce((acc, x) => acc + (f(x) || 0), 0);

/** Redondeo ING en céntimos: (euro siguiente − importe) × multiplicador. Importe exacto → 0. */
export function calcularRedondeo(cents, multiplicador = 1) {
  if (!(cents > 0)) return 0;
  const resto = cents % 100;
  return resto === 0 ? 0 : Math.round((100 - resto) * multiplicador);
}

export const mesDe = (fecha) => fecha.slice(0, 7);

/** Gastos variables del mes (los que se van apuntando). */
export const gastosDelMes = (s, ym) => s.gastos.filter((g) => mesDe(g.fecha) === ym);

export const redondeoDelMes = (s, ym) => sumar(gastosDelMes(s, ym), (g) => g.redondeo);

export const categoriasDeTipo = (s, tipo) => s.categorias.filter((c) => c.tipo === tipo);

const copiar = (m) => ({ nomina: m.nomina, importes: { ...m.importes }, fijos: (m.fijos || []).map((f) => ({ ...f })) });

/**
 * Plan de un mes: { nomina, importes: { categoriaId: céntimos }, fijos: [...], heredadoDe }.
 * Si el mes no tiene datos propios, usa los del último mes anterior que tenga (heredadoDe = ese mes).
 */
export function repartoMes(s, ym) {
  if (s.meses[ym]) return { ...copiar(s.meses[ym]), heredadoDe: null };
  const previo = Object.keys(s.meses).filter((k) => k < ym).sort().pop();
  if (previo) return { ...copiar(s.meses[previo]), heredadoDe: previo };
  return { nomina: 0, importes: {}, fijos: [], heredadoDe: null };
}

/** Devuelve el mes listo para modificar (lo crea copiando el heredado si hace falta). */
export function mesEditable(st, ym) {
  if (!st.meses[ym]) {
    const { heredadoDe, ...plan } = repartoMes(st, ym);
    st.meses[ym] = plan;
  }
  st.meses[ym].fijos ??= [];
  return st.meses[ym];
}

export const importeCat = (reparto, id) => reparto.importes[id] || 0;

export const totalPorTipo = (s, reparto, tipo) => sumar(categoriasDeTipo(s, tipo), (c) => importeCat(reparto, c.id));

export const totalFijos = (reparto) => sumar(reparto.fijos || [], (f) => f.importe);

/** Map categoriaId → céntimos gastados (variables + fijos, sin contar redondeo). */
export function gastadoPorCategoria(gastos, fijos = []) {
  const m = new Map();
  for (const g of [...gastos, ...fijos]) m.set(g.categoriaId, (m.get(g.categoriaId) || 0) + g.importe);
  return m;
}

/** Total gastado en un mes: fijos + variables. */
export const gastadoMes = (s, ym) => totalFijos(repartoMes(s, ym)) + sumar(gastosDelMes(s, ym), (g) => g.importe);

/** Saldo actual de una cuenta: saldo inicial + ingresos − gastos. */
export const saldoCuenta = (s, cuentaId) =>
  (s.cuentas.find((c) => c.id === cuentaId)?.inicial || 0)
  + sumar(s.ingresos.filter((g) => g.cuentaId === cuentaId), (g) => g.importe)
  - sumar(s.gastos.filter((g) => g.cuentaId === cuentaId), (g) => g.importe);

/** Meses de diferencia: '2026-12' → '2027-03' = 3 */
export function mesesEntre(desde, hasta) {
  const [y1, m1] = desde.split('-').map(Number);
  const [y2, m2] = hasta.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

/** Gastado por categoría en un mes hasta el día indicado (incluido). Los fijos cuentan desde el día 1. */
export function gastadoHastaDia(s, ym, dia) {
  const gastos = gastosDelMes(s, ym).filter((g) => Number(g.fecha.slice(8)) <= dia);
  return gastadoPorCategoria(gastos, repartoMes(s, ym).fijos);
}

/**
 * Progreso de un objetivo de ahorro a fecha de `hoy` (AAAA-MM):
 * lo ya ahorrado + lo asignado a su categoría cada mes desde que empezó (este mes incluido).
 */
export function progresoObjetivo(s, o, hoy) {
  const hasta = o.limite < hoy ? o.limite : hoy;
  let ahorrado = o.inicial;
  if (o.categoriaId) {
    for (let m = o.desde; m <= hasta; m = sumarMes(m, 1)) ahorrado += importeCat(repartoMes(s, m), o.categoriaId);
  }
  const falta = Math.max(0, o.objetivo - ahorrado);
  const mesesRestantes = Math.max(0, mesesEntre(hoy, o.limite));
  return {
    ahorrado,
    falta,
    p: o.objetivo > 0 ? ahorrado / o.objetivo : 1,
    mesesRestantes,
    alMes: mesesRestantes > 0 ? Math.ceil(falta / mesesRestantes) : falta,
    apartas: o.categoriaId ? importeCat(repartoMes(s, hoy), o.categoriaId) : 0,
  };
}
