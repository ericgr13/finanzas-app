import { mesEditable } from './calculos.js';
import { compartido } from './store.js';

/*
 * Archivo para añadir gastos a los que ya hay (no reemplaza nada):
 * {
 *   categorias: [{ id, nombre, antes?, tipo?, emoji?, color? }],   (antes: nombre actual, para renombrar la que ya existe)
 *   gastos:     [{ id, fecha: 'AAAA-MM-DD', importe (céntimos), categoriaId, cuentaId, nota?, ing?, redondeo?, devuelven?, cobrado?, cobradoImporte? }],
 *   fijos?:     [{ id, nombre, importe, categoriaId, cuentaId?, dia?, desde: 'AAAA-MM', hasta?: 'AAAA-MM' }],
 * }
 */
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const COLOR = /^#[0-9a-f]{6}$/i;

const lista = (v) => (Array.isArray(v) ? v : []);
const texto = (v) => (typeof v === 'string' ? v.trim() : '');
const clave = (v) => texto(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const importeValido = (v) => Number.isInteger(v) && v > 0;

function fechaValida(f) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  const d = new Date(`${f}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f;
}

/** Comprueba todo el archivo antes de tocar nada. Lanza un error si algo no cuadra. */
function comprobar(st, d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.gastos)) throw new Error('El archivo no tiene gastos con el formato de esta app');
  const cuentas = new Set(st.cuentas.map((c) => c.id));
  const categorias = new Set([...st.categorias, ...lista(d.categorias)].map((c) => String(c?.id)));
  const comun = (x) => x && x.id != null && importeValido(x.importe)
    && (x.categoriaId == null || categorias.has(String(x.categoriaId)));

  if (lista(d.categorias).some((c) => !c || c.id == null || !texto(c.nombre))) throw new Error('Hay una categoría sin nombre en el archivo');
  d.gastos.forEach((g, i) => {
    if (!comun(g) || !fechaValida(g.fecha)) throw new Error(`El gasto n.º ${i + 1} del archivo no es válido`);
    if (!cuentas.has(g.cuentaId)) throw new Error(`El gasto n.º ${i + 1} es de una cuenta que no tienes`);
  });
  lista(d.fijos).forEach((f, i) => {
    if (!comun(f) || !texto(f.nombre) || !MES.test(f.desde) || (f.hasta != null && (!MES.test(f.hasta) || f.hasta < f.desde))) {
      throw new Error(`El fijo n.º ${i + 1} del archivo no es válido`);
    }
    if (f.cuentaId != null && !cuentas.has(f.cuentaId)) throw new Error(`El fijo n.º ${i + 1} es de una cuenta que no tienes`);
  });
}

/**
 * Suma a `st` lo que falte del archivo, sin borrar ni duplicar. Devuelve qué ha añadido:
 * { gastos, total, repetidos, categorias: [nombres], renombradas: ['A → B'], fijos: [nombres] }
 */
export function sumarArchivo(st, d) {
  comprobar(st, d);
  const res = { gastos: 0, total: 0, repetidos: 0, categorias: [], renombradas: [], fijos: [] };

  // Categorías: por id, si no por nombre, y si no existe se crea. `real` traduce las del archivo a las de la app.
  const real = new Map(st.categorias.map((c) => [c.id, c.id]));
  for (const c of lista(d.categorias)) {
    const id = String(c.id);
    const nombre = texto(c.nombre);
    const porId = st.categorias.find((x) => x.id === id);
    const existente = porId ?? st.categorias.find((x) => x.tipo === (c.tipo === 'ahorro' ? 'ahorro' : 'gasto') && clave(x.nombre) === clave(nombre));
    if (existente) {
      real.set(id, existente.id);
      if (porId && c.antes && clave(porId.nombre) === clave(c.antes) && porId.nombre !== nombre) {
        res.renombradas.push(`${porId.nombre} → ${nombre}`);
        porId.nombre = nombre;
      }
      continue;
    }
    st.categorias.push({
      id,
      nombre,
      tipo: c.tipo === 'ahorro' ? 'ahorro' : 'gasto',
      emoji: texto(c.emoji) && c.emoji.length <= 16 ? texto(c.emoji) : '💸',
      color: COLOR.test(c.color) ? c.color.toLowerCase() : '#6366f1',
    });
    real.set(id, id);
    res.categorias.push(nombre);
  }
  const categoria = (id) => (id == null ? null : real.get(String(id)));

  // Gastos: repetido si ya está su id, o si había otro apuntado con la misma fecha, importe y cuenta
  // (cada uno de los que había solo tapa uno del archivo: dos cafés iguales el mismo día son dos gastos).
  const ids = new Set(st.gastos.map((g) => g.id));
  const idsArchivo = new Set(d.gastos.map((g) => String(g.id)));
  const huella = (g) => `${g.fecha}|${g.importe}|${g.cuentaId}`;
  const apuntados = new Map();
  for (const g of st.gastos) if (!idsArchivo.has(g.id)) apuntados.set(huella(g), (apuntados.get(huella(g)) || 0) + 1);
  for (const g of d.gastos) {
    const id = String(g.id);
    const iguales = apuntados.get(huella(g)) || 0;
    if (ids.has(id) || iguales) {
      if (!ids.has(id)) apuntados.set(huella(g), iguales - 1);
      res.repetidos++;
      continue;
    }
    ids.add(id);
    st.gastos.push({
      id,
      fecha: g.fecha,
      importe: g.importe,
      categoriaId: categoria(g.categoriaId),
      cuentaId: g.cuentaId,
      nota: texto(g.nota),
      ing: !!g.ing,
      redondeo: importeValido(g.redondeo) ? g.redondeo : 0,
      ...compartido(g.importe, importeValido(g.devuelven) ? g.devuelven : 0, g.cobrado, importeValido(g.cobradoImporte) ? g.cobradoImporte : 0),
    });
    res.gastos++;
    res.total += g.importe;
  }

  // Fijos: se guardan en el mes con datos propios que cubre su primer mes (y en los siguientes que ya tengan
  // los suyos). Con "desde" no cuentan antes, y así no hay que separar un mes nuevo del presupuesto que hereda.
  for (const f of lista(d.fijos)) {
    const nuevo = {
      id: String(f.id),
      nombre: texto(f.nombre),
      importe: f.importe,
      categoriaId: categoria(f.categoriaId),
      dia: Number.isInteger(f.dia) && f.dia >= 1 && f.dia <= 31 ? f.dia : null,
      cuentaId: f.cuentaId ?? null,
      desde: f.desde,
      hasta: f.hasta ?? null,
    };
    const esEste = (x) => x.id === nuevo.id || clave(x.nombre) === clave(nuevo.nombre);
    const propios = Object.keys(st.meses).sort();
    const base = propios.filter((m) => m <= f.desde).pop() ?? f.desde;
    // Si ya está en ese mes no se toca nada: en los demás pudo quitarse a propósito.
    if (mesEditable(st, base).fijos.some(esEste)) continue;
    for (const m of [base, ...propios.filter((x) => x > base && (!f.hasta || x <= f.hasta))]) {
      const { fijos } = mesEditable(st, m);
      if (!fijos.some(esEste)) fijos.push({ ...nuevo });
    }
    res.fijos.push(nuevo.nombre);
  }
  return res;
}

/** true si el archivo no aporta nada nuevo. */
export const sinNovedades = (r) => !r.gastos && !r.categorias.length && !r.renombradas.length && !r.fijos.length;
