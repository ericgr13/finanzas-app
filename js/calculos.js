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

/** Copia el plan de un mes para `ym`, sin los fijos que ya terminaron (hasta = último mes en que cuentan). */
const copiar = (m, ym) => ({
  nomina: m.nomina,
  importes: { ...m.importes },
  fijos: (m.fijos || []).filter((f) => !f.hasta || f.hasta >= ym).map((f) => ({ ...f })),
});

/**
 * Plan de un mes: { nomina, importes: { categoriaId: céntimos }, fijos: [...], heredadoDe }.
 * Si el mes no tiene datos propios, usa los del último mes anterior que tenga (heredadoDe = ese mes).
 */
export function repartoMes(s, ym) {
  const plan = planGuardado(s, ym);
  // Los fijos que aún no han empezado se guardan, pero no cuentan todavía.
  return { ...plan, fijos: plan.fijos.filter((f) => !f.desde || f.desde <= ym) };
}

/** Como repartoMes, pero con los fijos que empezarán más adelante (para no perderlos al copiar el mes). */
function planGuardado(s, ym) {
  if (s.meses[ym]) return { ...copiar(s.meses[ym], ym), heredadoDe: null };
  const previo = Object.keys(s.meses).filter((k) => k < ym).sort().pop();
  if (previo) return { ...copiar(s.meses[previo], ym), heredadoDe: previo };
  return { nomina: 0, importes: {}, fijos: [], heredadoDe: null };
}

/** Devuelve el mes listo para modificar (lo crea copiando el heredado si hace falta). */
export function mesEditable(st, ym) {
  if (!st.meses[ym]) {
    const { heredadoDe, ...plan } = planGuardado(st, ym);
    st.meses[ym] = plan;
  }
  st.meses[ym].fijos ??= [];
  return st.meses[ym];
}

export const importeCat = (reparto, id) => reparto.importes[id] || 0;

export const totalPorTipo = (s, reparto, tipo) => sumar(categoriasDeTipo(s, tipo), (c) => importeCat(reparto, c.id));

export const totalFijos = (reparto) => sumar(reparto.fijos || [], (f) => f.importe);

/** Mi parte de un gasto: el importe menos lo que me devuelven. */
export const miParte = (g) => g.importe - (g.devuelven || 0);

/** Lo que ya me han devuelto de un gasto. Los antiguos solo tienen cobrado: true (todo) o false (nada). */
export const yaCobrado = (g) => (g.cobrado ? g.devuelven || 0 : Math.min(g.cobradoImporte || 0, g.devuelven || 0));

/** Lo que aún me deben de un gasto. */
export const meDebenDe = (g) => (g.devuelven || 0) - yaCobrado(g);

/** Lo que un gasto ha sacado de la cuenta hoy: el importe menos lo que ya me han devuelto. */
export const salidoDeCuenta = (g) => g.importe - yaCobrado(g);

/** Gastos compartidos que aún me tienen que pagar, de cualquier mes (más recientes primero). */
export const pendientesDeCobro = (s) =>
  s.gastos.filter((g) => meDebenDe(g) > 0).sort((a, b) => b.fecha.localeCompare(a.fecha));

/** Mi parte si se divide entre n a partes iguales. */
export const parteIgual = (importe, n) => Math.round(importe / n);

/** Map categoriaId → céntimos gastados (variables, solo mi parte, + fijos, sin contar redondeo). */
export function gastadoPorCategoria(gastos, fijos = []) {
  const m = new Map();
  for (const g of [...gastos, ...fijos]) m.set(g.categoriaId, (m.get(g.categoriaId) || 0) + miParte(g));
  return m;
}

/** Total gastado en un mes: fijos + variables. */
export const gastadoMes = (s, ym) => totalFijos(repartoMes(s, ym)) + sumar(gastosDelMes(s, ym), (g) => g.importe);

/**
 * Saldo de una cuenta: saldo inicial + ingresos − gastos − fijos pagados
 * + transferencias que llegan − transferencias que salen.
 * `sinTransferencia`: id de una transferencia que no se cuenta (al editarla).
 * `hasta`: 'AAAA-MM-DD' para el saldo a esa fecha (incluida); sin él, con todos los movimientos.
 */
export function saldoCuenta(s, cuentaId, sinTransferencia = null, hasta = null) {
  const enFecha = (x) => !hasta || x.fecha <= hasta;
  const de = (lista, campo) => lista.filter((x) => x[campo] === cuentaId && enFecha(x));
  return (s.cuentas.find((c) => c.id === cuentaId)?.inicial || 0)
    + sumar(de(s.ingresos, 'cuentaId'), (g) => g.importe)
    - sumar(de(s.gastos, 'cuentaId'), (g) => g.importe)
    - sumar(de(s.pagosFijos, 'cuentaId'), (p) => p.importe)
    + sumar(de(s.transferencias, 'destinoId').filter((t) => t.id !== sinTransferencia), (t) => t.importe)
    - sumar(de(s.transferencias, 'origenId').filter((t) => t.id !== sinTransferencia), (t) => t.importe);
}

/** Último día de un mes: '2026-12' → '2026-12-31' */
const finDeMes = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
};

/* ---------- Fijos: provisión a un mes vista y pagos ---------- */

/** Cuenta donde se aparta el dinero de los fijos: la primera de tipo Recibos (si no hay, ING o la primera). */
export const cuentaRecibos = (s) =>
  s.cuentas.find((c) => c.tipo === 'recibos') ?? s.cuentas.find((c) => c.id === 'ing') ?? s.cuentas[0];

/** Cuenta de la que se paga un fijo: la suya si la tiene, si no la de recibos. */
export const cuentaDeFijo = (s, f) => s.cuentas.find((c) => c.id === f.cuentaId) ?? cuentaRecibos(s);

/** Pago guardado de un fijo en un mes (o undefined si está pendiente). */
export const pagoDeFijo = (s, fijoId, ym) => s.pagosFijos.find((p) => p.fijoId === fijoId && p.mes === ym);

/** Fijos del mes con su estado: [{ fijo, cuenta, pago }], ordenados por día (los sin día al final). */
export function fijosDelMes(s, ym) {
  return repartoMes(s, ym).fijos
    .map((f) => ({ fijo: f, cuenta: cuentaDeFijo(s, f), pago: pagoDeFijo(s, f.id, ym) }))
    .sort((a, b) => (a.fijo.dia ?? 99) - (b.fijo.dia ?? 99));
}

/**
 * Provisión a un mes vista: el dinero de la cuenta de recibos (p. ej. Imagin) paga los fijos del mes siguiente.
 * Se calcula con lo que hay de verdad en la cuenta, da igual cuándo se metió:
 *   cubierto  = saldo de la cuenta de recibos a final de `ym` − fijos de `ym` que aún se cargarán en ella
 *   necesaria = fijos del mes siguiente que se pagan desde esa cuenta
 *   falta     = lo que hay que pasar todavía a la cuenta de recibos
 * Sin cuenta de tipo Recibos: recibos = null y no hay nada cubierto.
 */
export function provisionMes(s, ym) {
  const mesSiguiente = sumarMes(ym, 1);
  const recibos = s.cuentas.find((c) => c.tipo === 'recibos') ?? null;
  const deRecibos = (x) => !recibos || x.cuenta?.id === recibos.id;
  const necesaria = sumar(fijosDelMes(s, mesSiguiente).filter(deRecibos), (x) => x.fijo.importe);
  const pendientes = fijosDelMes(s, ym).filter((x) => !x.pago && deRecibos(x));
  const pendiente = sumar(pendientes, (x) => x.fijo.importe);
  const saldo = recibos ? saldoCuenta(s, recibos.id, null, finDeMes(ym)) : 0;
  const cubierto = recibos ? saldo - pendiente : 0;
  return {
    mesSiguiente,
    recibos,
    saldo, // saldo de la cuenta de recibos a final de mes
    pendientes, // fijos de este mes sin pagar que saldrán de esa cuenta
    pendiente,
    cubierto, // puede ser negativo: no llega ni para lo de este mes
    necesaria,
    falta: Math.max(0, necesaria - cubierto),
  };
}

/** Cuenta de tipo Recibos (p. ej. Imagin), o undefined si no hay. */
export const cuentaTipoRecibos = (s) => s.cuentas.find((c) => c.tipo === 'recibos');

/**
 * Gastos del mes que se pagan con la nómina de este mes: todos menos los de la cuenta de recibos,
 * que se pagan con lo que se apartó de la nómina anterior.
 */
export function gastosDeNomina(s, ym) {
  const recibos = cuentaTipoRecibos(s);
  return gastosDelMes(s, ym).filter((g) => g.cuentaId !== recibos?.id);
}

/**
 * Cuenta de recibos durante un mes:
 *   apartado = lo que tenía al empezar el mes (+ ingresos que lleguen a ella)
 *   pagado   = gastos y fijos pagados desde ella
 *   exceso   = lo pagado por encima de lo apartado: sale de la nómina de este mes
 *   neto     = transferencias que llegan − las que salen
 */
export function recibosDelMes(s, ym) {
  const recibos = cuentaTipoRecibos(s);
  if (!recibos) return { recibos: null, apartado: 0, pagado: 0, exceso: 0, neto: 0 };
  const suma = (lista, campo) => sumar(lista.filter((x) => x[campo] === recibos.id && mesDe(x.fecha) === ym), (x) => x.importe);
  const apartado = Math.max(0, saldoCuenta(s, recibos.id, null, finDeMes(sumarMes(ym, -1)))) + suma(s.ingresos, 'cuentaId');
  const pagado = suma(s.gastos, 'cuentaId') + suma(s.pagosFijos, 'cuentaId');
  return {
    recibos,
    apartado,
    pagado,
    exceso: Math.max(0, pagado - apartado),
    neto: suma(s.transferencias, 'destinoId') - suma(s.transferencias, 'origenId'),
  };
}

/**
 * Lo que queda para gastar en el mes (la única cifra de "te quedan" de la app):
 * nómina − ahorro − fijos del mes siguiente − exceso de recibos − gastos (sin los de la cuenta de recibos).
 * - ahorro: el real (transferencias menos retiradas) o el previsto en la nómina, el mayor.
 *   Los ingresos directos a una cuenta de ahorro no restan: no salen de la nómina.
 * - fijos: los del mes siguiente, que se apartan con esta nómina, o lo ya pasado a la cuenta de recibos si es más
 *   (los que se pagan desde otra cuenta se suman aparte). Lo pasado para tapar un exceso no se cuenta dos veces.
 * Los fijos de este mes no restan: se pagaron con la nómina anterior.
 */
export function quedaMes(s, ym) {
  const rep = repartoMes(s, ym);
  const mesSiguiente = sumarMes(ym, 1);
  const ahorro = Math.max(ahorroDelMes(s, ym).deNomina, totalPorTipo(s, rep, 'ahorro'));
  const { recibos, apartado, pagado, exceso, neto } = recibosDelMes(s, ym);
  const siguientes = fijosDelMes(s, mesSiguiente);
  const deRecibos = (x) => !!recibos && x.cuenta?.id === recibos.id;
  const fijos = Math.max(sumar(siguientes.filter(deRecibos), (x) => x.fijo.importe), neto - exceso)
    + sumar(siguientes.filter((x) => !deRecibos(x)), (x) => x.fijo.importe);
  const gastado = sumar(gastosDeNomina(s, ym), (g) => g.importe);
  const paraGastar = rep.nomina - ahorro - fijos - exceso;
  return { nomina: rep.nomina, mesSiguiente, ahorro, fijos, recibos, apartado, pagado, exceso, gastado, paraGastar, queda: paraGastar - gastado };
}

/*
 * Tipo de una transferencia: se calcula con los tipos de las cuentas, no se guarda.
 * efecto: +1 suma al ahorro del mes, −1 lo resta, 0 neutra.
 */
export const TIPOS_TRANSFERENCIA = {
  ahorro: { emoji: '🐷', nombre: 'Ahorro', efecto: 1 },
  objetivo: { emoji: '🎯', nombre: 'Objetivo', efecto: 1 },
  recibos: { emoji: '🧾', nombre: 'Provisión de recibos', efecto: 0 },
  retirada: { emoji: '⚠️', nombre: 'Retirada de ahorro', efecto: -1 },
  traspaso: { emoji: '🔄', nombre: 'Traspaso', efecto: 0 },
};

/** Clave del tipo según las cuentas de origen y destino (objetos cuenta, pueden faltar). */
export function tipoTransferencia(origen, destino) {
  // Sacar dinero de ahorro u objetivo hacia el día a día o los recibos es una retirada.
  if (['ahorro', 'objetivo'].includes(origen?.tipo) && ['diario', 'recibos'].includes(destino?.tipo)) return 'retirada';
  if (destino?.tipo === 'ahorro') return 'ahorro';
  if (destino?.tipo === 'objetivo') return 'objetivo';
  if (destino?.tipo === 'recibos') return 'recibos';
  return 'traspaso';
}

export const transferenciasDelMes = (s, ym) => s.transferencias.filter((t) => mesDe(t.fecha) === ym);

/**
 * Ahorro real del mes: { ahorrado (transferencias a ahorro y objetivo), retirado,
 * ingresado (ingresos directos a esas cuentas: promociones, intereses…), deNomina (sin ingresos), neto }.
 */
export function ahorroDelMes(s, ym) {
  const porId = new Map(s.cuentas.map((c) => [c.id, c]));
  let ahorrado = 0;
  let retirado = 0;
  for (const t of transferenciasDelMes(s, ym)) {
    const efecto = TIPOS_TRANSFERENCIA[tipoTransferencia(porId.get(t.origenId), porId.get(t.destinoId))].efecto;
    if (efecto > 0) ahorrado += t.importe;
    else if (efecto < 0) retirado += t.importe;
  }
  const ingresado = sumar(
    s.ingresos.filter((i) => mesDe(i.fecha) === ym && ['ahorro', 'objetivo'].includes(porId.get(i.cuentaId)?.tipo)),
    (i) => i.importe,
  );
  return { ahorrado, retirado, ingresado, deNomina: ahorrado - retirado, neto: ahorrado + ingresado - retirado };
}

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

/* ---------- Te quedan (la cifra de Inicio) ---------- */

/** Cuenta del día a día (ING): la única cuyos gastos restan. Si se borró, la primera de gasto diario. */
export const cuentaDiaria = (s) =>
  s.cuentas.find((c) => c.id === 'ing') ?? s.cuentas.find((c) => c.tipo === 'diario') ?? s.cuentas[0];

/** Gastos del mes que restan: solo los pagados desde ING. */
export function gastosQueRestan(s, ym) {
  const id = cuentaDiaria(s)?.id;
  return gastosDelMes(s, ym).filter((g) => g.cuentaId === id);
}

/** Un mes está empezado cuando tiene su propio reparto de la nómina. */
export const mesEmpezado = (s, ym) => s.paraGastar[ym] != null;

/**
 * Reparto { nomina, ahorro, imagin, ajuste } de un mes. Si no está empezado, se propone el del último mes
 * anterior que lo tenga, sin su ajuste. null si no hay ninguno (o solo la cifra suelta de la versión anterior).
 */
export function repartoNomina(s, ym) {
  const propio = s.paraGastar[ym];
  if (propio != null && typeof propio === 'object') return { ...propio };
  const previo = Object.keys(s.paraGastar).filter((k) => k < ym && typeof s.paraGastar[k] === 'object').sort().pop();
  return previo ? { ...s.paraGastar[previo], ajuste: 0 } : null;
}

/** Lo que aporta la nómina de un mes: nómina − ahorro − recibos + ajuste. Sin empezar, nada. */
function aportado(s, ym) {
  const v = s.paraGastar[ym] ?? 0;
  return typeof v === 'number' ? v : v.nomina - v.ahorro - v.imagin + v.ajuste;
}

/** Lo que ha salido de ING en un mes: gastos (menos lo ya cobrado) + sus redondeos. */
const salidoDeING = (s, ym) => sumar(gastosQueRestan(s, ym), (g) => salidoDeCuenta(g) + (g.redondeo || 0));

/** Ingresos extra del mes que se pueden gastar: solo los que entran en ING. */
export function ingresosParaGastar(s, ym) {
  const id = cuentaDiaria(s)?.id;
  return sumar(s.ingresos.filter((i) => i.cuentaId === id && mesDe(i.fecha) === ym), (i) => i.importe);
}

/**
 * Te quedan = para gastar + ingresos a ING − lo que ha salido de ING: { importe, sobro, ingresos, gastado, queda }.
 * importe (para gastar) = lo que aporta la nómina del mes + sobro, que es "Te quedan" del mes anterior.
 * Se calcula siempre desde el primer mes empezado, que no arrastra nada: así, si cambia un mes, cambian los siguientes.
 * Antes de ese mes, o si no hay ninguno: importe null.
 */
export function teQuedan(s, ym) {
  const primero = Object.keys(s.paraGastar).sort()[0];
  if (!primero || ym < primero) {
    const gastado = salidoDeING(s, ym);
    const ingresos = ingresosParaGastar(s, ym);
    return { importe: null, sobro: 0, ingresos, gastado, queda: ingresos - gastado };
  }
  let r = { queda: 0 };
  for (let m = primero; m <= ym; m = sumarMes(m, 1)) {
    const sobro = r.queda;
    const importe = aportado(s, m) + sobro;
    const ingresos = ingresosParaGastar(s, m);
    const gastado = salidoDeING(s, m);
    r = { importe, sobro, ingresos, gastado, queda: importe + ingresos - gastado };
  }
  return r;
}
