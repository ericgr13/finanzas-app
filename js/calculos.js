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
