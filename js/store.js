import { toast } from './ui.js';
import { mesActual } from './format.js';

/** Colores para elegir al crear una categoría. */
export const COLORES_CATEGORIA = ['#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#14b8a6', '#0ea5e9', '#3b82f6', '#6366f1', '#a855f7', '#ec4899'];

const CLAVE = 'finanzas-app';
export const VERSION = 4;

/** Tipos de cuenta. */
export const TIPOS_CUENTA = { diario: 'Gasto diario', recibos: 'Recibos', ahorro: 'Ahorro', objetivo: 'Objetivo' };

/** Cuenta que se crea al empezar o al pasar datos antiguos: los gastos sin cuenta salen de aquí. */
export const CUENTA_ING = 'ing';
const cuentaING = () => ({ id: CUENTA_ING, nombre: 'ING', emoji: '🏦', tipo: 'diario', inicial: 0 });

/*
 * Estructura (importes en céntimos):
 * {
 *   version,
 *   categorias: [{ id, nombre, tipo: 'gasto' | 'ahorro', emoji, color: '#rrggbb' (ya no se muestra), icono? (nombre en js/iconos.js; si falta se deduce) }],
 *   meses:      { 'AAAA-MM': { nomina, importes: { categoriaId: céntimos }, fijos: [{ id, nombre, importe, categoriaId, dia, cuentaId, desde, hasta }] } },
 *               (fijos: dia = día del cargo 1-31 o null; cuentaId = cuenta de la que se paga, o null = la cuenta de recibos;
 *                desde / hasta = primer y último mes 'AAAA-MM' en que cuenta, o null = sin límite)
 *   paraGastar: { 'AAAA-MM': { nomina, ahorro, imagin, ajuste } }   (reparto de la nómina: el mes está "empezado" si lo tiene.
 *               Para gastar = nomina − ahorro − imagin + ajuste + lo que sobró del mes anterior, que se calcula y no se guarda.
 *               El ajuste puede ser negativo y no se copia. Un número suelto es la cifra única de la versión anterior)
 *   cuentas:    [{ id, nombre, emoji, tipo: 'diario' | 'recibos' | 'ahorro' | 'objetivo', inicial (puede ser negativo) }],
 *   gastos:     [{ id, fecha: 'AAAA-MM-DD', importe, categoriaId, cuentaId, nota, ing, redondeo, devuelven?, cobrado?, cobradoImporte?, auto?, tarjeta?, revisar? }],
 *               (devuelven: lo que me devuelven de un gasto compartido; cobrado: ya me lo han pagado todo;
 *               cobradoImporte: lo que me han pagado hasta ahora, si es solo una parte)
 *               (auto: apuntado por el atajo de Apple Pay, id 'ap_<n.º en la bandeja>'; revisar: comercio sin categoría reconocida)
 *   ingresos:   [{ id, fecha: 'AAAA-MM-DD', importe, cuentaId, nota }]   (dinero extra que entra en una cuenta; en "Te quedan" suman los de ING)
 *   transferencias: [{ id, fecha: 'AAAA-MM-DD', importe, origenId, destinoId, concepto }]   (el tipo se calcula)
 *   pagosFijos: [{ id, fijoId, nombre, mes: 'AAAA-MM', fecha: 'AAAA-MM-DD', importe, cuentaId }]   (fijo marcado como pagado: resta de esa cuenta)
 *   objetivos:  [{ id, nombre, objetivo, limite: 'AAAA-MM', categoriaId, inicial, desde: 'AAAA-MM' }],
 *   ajustes:    { redondeoING, multiplicadorING, diaCobro (1-31: día en que se cobra la nómina) }
 *   atajo:      { reglas: [{ id, palabra, categoriaId }], tarjetas: [{ id, texto, cuentaId }] }   (pagos con Apple Pay)
 * }
 * Un mes sin datos propios en `meses` usa los del último mes anterior que tenga. En `paraGastar`, no.
 * No se muestran, pero se conservan: nomina, fijos, transferencias, pagosFijos, objetivos,
 * categorías de ahorro, saldo inicial de las cuentas y diaCobro.
 */
const vacio = () => ({
  version: VERSION,
  categorias: [],
  meses: {},
  paraGastar: {},
  cuentas: [cuentaING()],
  gastos: [],
  ingresos: [],
  transferencias: [],
  pagosFijos: [],
  objetivos: [],
  ajustes: { redondeoING: false, multiplicadorING: 1, diaCobro: 4 },
  atajo: { reglas: [], tarjetas: [] },
});

const MES = /^\d{4}-\d{2}$/;

const centimos = (v) => (Number.isFinite(+v) ? Math.max(0, Math.round(+v)) : 0);
const entero = (v) => (Number.isFinite(+v) ? Math.round(+v) : 0);
const texto = (v) => (typeof v === 'string' ? v : '');

/** v1 (nómina y reparto únicos) → v2 (por mes). Se guarda en el primer mes con gastos o en el actual. */
function migrarV1(d) {
  const meses = {};
  const cats = d.categorias.filter((c) => c && c.id != null);
  if (centimos(d.nomina) || cats.length) {
    const fechas = d.gastos.map((g) => g?.fecha).filter((f) => typeof f === 'string').sort();
    const ym = [mesActual(), fechas[0]?.slice(0, 7)].filter(Boolean).sort()[0];
    meses[ym] = { nomina: d.nomina, importes: Object.fromEntries(cats.map((c) => [String(c.id), c.importe])) };
  }
  return { ...d, version: 2, meses };
}

function normalizarMeses(meses, ids) {
  const out = {};
  for (const [ym, m] of Object.entries(meses && typeof meses === 'object' ? meses : {})) {
    if (!/^\d{4}-\d{2}$/.test(ym) || !m || typeof m !== 'object') continue;
    const importes = {};
    for (const [id, v] of Object.entries(m.importes || {})) importes[id] = centimos(v);
    const fijos = (Array.isArray(m.fijos) ? m.fijos : [])
      .filter((f) => f && f.id != null && typeof f.nombre === 'string')
      .map((f) => ({
        id: String(f.id),
        nombre: f.nombre.trim(),
        importe: centimos(f.importe),
        categoriaId: f.categoriaId != null ? String(f.categoriaId) : null,
        dia: Number.isInteger(+f.dia) && +f.dia >= 1 && +f.dia <= 31 && f.dia !== null && f.dia !== '' ? +f.dia : null,
        cuentaId: ids.has(String(f.cuentaId)) ? String(f.cuentaId) : null,
        desde: MES.test(f.desde) ? f.desde : null,
        hasta: MES.test(f.hasta) ? f.hasta : null,
      }));
    out[ym] = { nomina: centimos(m.nomina), importes, fijos };
  }
  return out;
}

/** Cuentas válidas; si no hay ninguna (datos antiguos) se crea ING. */
function normalizarCuentas(lista) {
  const cuentas = (Array.isArray(lista) ? lista : [])
    .filter((c) => c && c.id != null && typeof c.nombre === 'string' && c.nombre.trim())
    .map((c) => ({
      id: String(c.id),
      nombre: c.nombre.trim(),
      emoji: typeof c.emoji === 'string' && c.emoji.trim() && c.emoji.length <= 16 ? c.emoji.trim() : '🏦',
      tipo: Object.prototype.hasOwnProperty.call(TIPOS_CUENTA, c.tipo) ? c.tipo : 'diario',
      inicial: entero(c.inicial),
    }));
  return cuentas.length ? cuentas : [cuentaING()];
}

/** Campos de un gasto compartido, coherentes entre sí. {} si no me devuelven nada. */
export function compartido(importe, devuelven, cobrado, cobradoImporte) {
  const d = Math.min(devuelven || 0, importe);
  if (!(d > 0)) return {};
  const c = Math.min(cobradoImporte || 0, d);
  const todo = !!cobrado || c === d;
  return { devuelven: d, cobrado: todo, ...(c > 0 && !todo ? { cobradoImporte: c } : {}) };
}

/** Valida y limpia datos de cualquier origen (localStorage o importación). */
function normalizar(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.categorias) || !Array.isArray(d.gastos)) {
    throw new Error('El archivo no tiene el formato de esta app');
  }
  if (!(d.version >= 2)) d = migrarV1(d);
  const mult = +d.ajustes?.multiplicadorING;
  const cuentas = normalizarCuentas(d.cuentas);
  const ids = new Set(cuentas.map((c) => c.id));
  // Gastos sin cuenta (datos antiguos) o de una cuenta que ya no existe → ING (o la primera cuenta).
  const porDefecto = ids.has(CUENTA_ING) ? CUENTA_ING : cuentas[0].id;
  return {
    version: VERSION,
    categorias: d.categorias
      .filter((c) => c && c.id != null && typeof c.nombre === 'string')
      .map((c, i) => ({
        id: String(c.id),
        nombre: c.nombre.trim(),
        tipo: c.tipo === 'ahorro' ? 'ahorro' : 'gasto',
        emoji: typeof c.emoji === 'string' && c.emoji.trim() && c.emoji.length <= 16 ? c.emoji.trim() : (c.tipo === 'ahorro' ? '🐷' : '💸'),
        color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color.toLowerCase() : COLORES_CATEGORIA[i % COLORES_CATEGORIA.length],
        ...(texto(c.icono) ? { icono: c.icono } : {}),
      })),
    meses: normalizarMeses(d.meses, ids),
    paraGastar: Object.fromEntries(Object.entries(d.paraGastar && typeof d.paraGastar === 'object' ? d.paraGastar : {})
      .filter(([ym, v]) => MES.test(ym) && v != null && (typeof v === 'object' || Number.isFinite(+v)))
      .map(([ym, v]) => [ym, typeof v === 'object'
        ? { nomina: centimos(v.nomina), ahorro: centimos(v.ahorro), imagin: centimos(v.imagin), ajuste: entero(v.ajuste) }
        : centimos(v)])),
    cuentas,
    gastos: d.gastos
      .filter((g) => g && g.id != null && /^\d{4}-\d{2}-\d{2}$/.test(g.fecha))
      .map((g) => ({
        id: String(g.id),
        fecha: g.fecha,
        importe: centimos(g.importe),
        categoriaId: g.categoriaId != null ? String(g.categoriaId) : null,
        cuentaId: ids.has(String(g.cuentaId)) ? String(g.cuentaId) : porDefecto,
        nota: texto(g.nota),
        ing: !!g.ing,
        redondeo: centimos(g.redondeo),
        ...compartido(centimos(g.importe), centimos(g.devuelven), g.cobrado, centimos(g.cobradoImporte)),
        ...(g.auto ? { auto: true, tarjeta: texto(g.tarjeta) } : {}),
        ...(g.revisar ? { revisar: true } : {}),
      })),
    ingresos: (Array.isArray(d.ingresos) ? d.ingresos : [])
      .filter((g) => g && g.id != null && /^\d{4}-\d{2}-\d{2}$/.test(g.fecha))
      .map((g) => ({
        id: String(g.id),
        fecha: g.fecha,
        importe: centimos(g.importe),
        cuentaId: ids.has(String(g.cuentaId)) ? String(g.cuentaId) : porDefecto,
        nota: texto(g.nota),
      })),
    // Datos antiguos sin transferencias: lista vacía. Se descartan las que van a la misma cuenta.
    transferencias: (Array.isArray(d.transferencias) ? d.transferencias : [])
      .filter((t) => t && t.id != null && /^\d{4}-\d{2}-\d{2}$/.test(t.fecha))
      .map((t) => ({
        id: String(t.id),
        fecha: t.fecha,
        importe: centimos(t.importe),
        origenId: ids.has(String(t.origenId)) ? String(t.origenId) : porDefecto,
        destinoId: ids.has(String(t.destinoId)) ? String(t.destinoId) : porDefecto,
        concepto: texto(t.concepto).trim(),
      }))
      .filter((t) => t.origenId !== t.destinoId),
    // Fijos marcados como pagados (datos antiguos: lista vacía). Uno por fijo y mes.
    pagosFijos: (Array.isArray(d.pagosFijos) ? d.pagosFijos : [])
      .filter((p) => p && p.id != null && p.fijoId != null && MES.test(p.mes) && /^\d{4}-\d{2}-\d{2}$/.test(p.fecha))
      .map((p) => ({
        id: String(p.id),
        fijoId: String(p.fijoId),
        nombre: texto(p.nombre).trim(),
        mes: p.mes,
        fecha: p.fecha,
        importe: centimos(p.importe),
        cuentaId: ids.has(String(p.cuentaId)) ? String(p.cuentaId) : porDefecto,
      }))
      .filter((p, i, lista) => lista.findIndex((x) => x.fijoId === p.fijoId && x.mes === p.mes) === i),
    objetivos: (Array.isArray(d.objetivos) ? d.objetivos : [])
      .filter((o) => o && o.id != null && typeof o.nombre === 'string' && MES.test(o.limite))
      .map((o) => ({
        id: String(o.id),
        nombre: o.nombre.trim(),
        objetivo: centimos(o.objetivo),
        limite: o.limite,
        categoriaId: o.categoriaId != null ? String(o.categoriaId) : null,
        inicial: centimos(o.inicial),
        desde: MES.test(o.desde) ? o.desde : mesActual(),
      })),
    ajustes: {
      redondeoING: !!d.ajustes?.redondeoING,
      multiplicadorING: Number.isFinite(mult) && mult > 0 ? mult : 1,
      diaCobro: Number.isInteger(+d.ajustes?.diaCobro) && +d.ajustes.diaCobro >= 1 && +d.ajustes.diaCobro <= 31 ? +d.ajustes.diaCobro : 4,
    },
    // Equivalencias del atajo de Apple Pay (datos antiguos: vacías).
    atajo: {
      reglas: (Array.isArray(d.atajo?.reglas) ? d.atajo.reglas : [])
        .filter((r) => r && r.id != null && texto(r.palabra).trim() && r.categoriaId != null)
        .map((r) => ({ id: String(r.id), palabra: r.palabra.trim().toLowerCase(), categoriaId: String(r.categoriaId) })),
      tarjetas: (Array.isArray(d.atajo?.tarjetas) ? d.atajo.tarjetas : [])
        .filter((t) => t && t.id != null && texto(t.texto).trim() && ids.has(String(t.cuentaId)))
        .map((t) => ({ id: String(t.id), texto: t.texto.trim(), cuentaId: String(t.cuentaId) })),
    },
  };
}

function cargar() {
  const raw = localStorage.getItem(CLAVE);
  if (!raw) return vacio();
  try {
    return normalizar(JSON.parse(raw));
  } catch (e) {
    // No perder datos dañados: se guarda una copia aparte.
    localStorage.setItem(`${CLAVE}-dañado-${Date.now()}`, raw);
    console.error('Datos no válidos, se empieza de cero', e);
    return vacio();
  }
}

let estado = cargar();
const oyentes = new Set();

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(estado));
  } catch (e) {
    console.error(e);
    toast('No se pudo guardar');
  }
}

const avisar = () => oyentes.forEach((fn) => fn(estado));
const cambiosLocales = new Set();
const cambioLocal = () => cambiosLocales.forEach((fn) => fn());

export const store = {
  get: () => estado,
  /** Modifica el estado: store.update(s => { s.nomina = 100 }) */
  update(fn) {
    fn(estado);
    guardar();
    avisar();
    cambioLocal();
  },
  /** Sustituye todos los datos (importación o nube). Lanza error si no son válidos. */
  reemplazar(datos, { desdeNube = false } = {}) {
    estado = normalizar(datos);
    guardar();
    avisar();
    if (!desdeNube) cambioLocal();
  },
  /** Borra los datos de este dispositivo (al cerrar sesión). */
  vaciar() {
    estado = vacio();
    guardar();
    avisar();
  },
  tieneDatos: () => estado.categorias.length > 0 || estado.gastos.length > 0 || estado.ingresos.length > 0 || estado.transferencias.length > 0 || estado.pagosFijos.length > 0 || estado.objetivos.length > 0 || Object.keys(estado.meses).length > 0 || Object.keys(estado.paraGastar).length > 0,
  /** Avisa de cambios hechos en este dispositivo (no de los que llegan de la nube). */
  alCambiarLocal(fn) {
    cambiosLocales.add(fn);
    return () => cambiosLocales.delete(fn);
  },
  exportar: () => JSON.stringify(estado, null, 2),
  subscribe(fn) {
    oyentes.add(fn);
    return () => oyentes.delete(fn);
  },
};

export const uid = (prefijo) => `${prefijo}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
