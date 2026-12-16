import { store, uid, CUENTA_ING } from './store.js';
import { auth } from './auth.js';
import { sincronizar, sync } from './sync.js';
import { SUPABASE_URL, SUPABASE_CLAVE } from './config.js';
import { mesActual } from './format.js';
import { toast } from './ui.js';
import { calcularRedondeo, categoriasDeTipo, gastosDelMes, gastadoPorCategoria, repartoMes, importeCat } from './calculos.js';

/*
 * Pagos con Apple Pay. El atajo del iPhone deja cada pago en una bandeja de Supabase
 * (atajo_pendientes, ver supabase/atajo-apple-pay.sql). Al abrir la app:
 *   1. se sincroniza (para no añadir gastos sobre datos viejos),
 *   2. cada pendiente pasa a ser un gasto con id 'ap_<n.º>' (si ya existe no se repite),
 *   3. se sube y, solo cuando está en la nube, se vacía la bandeja.
 * La app publica además las reglas de comercios y lo que queda de cada presupuesto,
 * para que el atajo pueda responder "4,50 € en Bares · Te quedan 120 € de bares".
 */

export const URL_ATAJO = `${SUPABASE_URL}/rest/v1/rpc/registrar_pago`;
export const CLAVE_PUBLICA = SUPABASE_CLAVE;

const PREFIJO = 'ap_';
const ESPERA_PUBLICAR_MS = 2000;

/** Minúsculas y sin tildes (igual que en Supabase). */
export const normalizar = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/** Categoría según las reglas: gana la palabra más larga que aparezca en el comercio. null si ninguna. */
export function categoriaPorReglas(s, comercio) {
  const c = normalizar(comercio);
  const ids = new Set(categoriasDeTipo(s, 'gasto').map((x) => x.id));
  const regla = s.atajo.reglas
    .filter((r) => ids.has(r.categoriaId) && normalizar(r.palabra) && c.includes(normalizar(r.palabra)))
    .sort((a, b) => b.palabra.length - a.palabra.length)[0];
  return regla?.categoriaId ?? null;
}

/** Cuenta según la tarjeta (equivalencias de Ajustes). Si no hay ninguna, ING (o la primera cuenta). */
export function cuentaPorTarjeta(s, tarjeta) {
  const t = normalizar(tarjeta);
  const ids = new Set(s.cuentas.map((c) => c.id));
  const eq = s.atajo.tarjetas
    .filter((x) => ids.has(x.cuentaId) && normalizar(x.texto) && t.includes(normalizar(x.texto)))
    .sort((a, b) => b.texto.length - a.texto.length)[0];
  return eq?.cuentaId ?? (ids.has(CUENTA_ING) ? CUENTA_ING : s.cuentas[0]?.id);
}

/**
 * Añade (o cambia) la regla palabra → categoría dentro de un store.update.
 * Los gastos por revisar cuyo comercio la contiene pasan a esa categoría. Devuelve cuántos.
 */
export function ponerRegla(st, palabra, categoriaId) {
  const p = palabra.trim().toLowerCase();
  const existente = st.atajo.reglas.find((r) => normalizar(r.palabra) === normalizar(p));
  if (existente) existente.categoriaId = categoriaId;
  else st.atajo.reglas.push({ id: uid('r'), palabra: p, categoriaId });
  let n = 0;
  for (const g of st.gastos) {
    if (g.revisar && normalizar(g.nota).includes(normalizar(p))) {
      g.categoriaId = categoriaId;
      delete g.revisar;
      n++;
    }
  }
  return n;
}

/* ---------- Supabase ---------- */

// Si aún no se ha ejecutado supabase/atajo-apple-pay.sql, se deja de intentar hasta volver a abrir la app.
let sinPreparar = false;

function errorFalta() {
  const e = new Error('Falta preparar Supabase para Apple Pay (paso 1 de docs/atajo-ios.md)');
  e.falta = true;
  return e;
}

async function nube(metodo, ruta, cuerpo, prefer = 'return=minimal') {
  if (sinPreparar) throw errorFalta();
  const token = await auth.token();
  if (!token) throw new Error('No has iniciado sesión');
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${ruta}`, {
    method: metodo,
    headers: {
      apikey: SUPABASE_CLAVE,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: prefer,
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    if (j.code === 'PGRST205' || j.code === '42P01' || j.code === 'PGRST202') {
      sinPreparar = true;
      throw errorFalta();
    }
    throw new Error(j.message || `Error ${res.status}`);
  }
  const txt = await res.text();
  return txt ? JSON.parse(txt) : null;
}

/** Huella SHA-256 (hex) de la clave: es lo único que se guarda en Supabase. */
async function huella(texto) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** ¿Hay clave creada? → { creada: fecha ISO } o null. */
export async function estadoClave() {
  const [fila] = await nube('GET', 'atajo_ajustes?select=clave_creada&clave_hash=not.is.null', null, '');
  return fila ? { creada: fila.clave_creada } : null;
}

/** Crea una clave nueva (la anterior deja de funcionar). Devuelve la clave: solo se ve esta vez. */
export async function nuevaClave() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const clave = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  await nube('POST', 'atajo_ajustes?on_conflict=usuario', {
    usuario: auth.sesion().usuario,
    clave_hash: await huella(clave),
    clave_creada: new Date().toISOString(),
    ...datosPublicos(store.get()),
    actualizado: new Date().toISOString(),
  }, 'resolution=merge-duplicates,return=minimal');
  ultimoPublicado = null;
  return clave;
}

/** Desactiva el atajo: ninguna clave vale hasta crear otra. */
export async function quitarClave() {
  await nube('PATCH', `atajo_ajustes?usuario=eq.${auth.sesion().usuario}`, { clave_hash: null, clave_creada: null });
}

/* ---------- Lo que la app publica para el atajo ---------- */

/** Mayor n.º de la bandeja que ya está apuntado como gasto. */
const ultimoApuntado = (s) =>
  Math.max(0, ...s.gastos.filter((g) => g.id.startsWith(PREFIJO)).map((g) => Number(g.id.slice(PREFIJO.length)) || 0));

/**
 * Reglas y presupuesto del mes: { mes, hasta, categorias: { id: { nombre, importe, restante } } }.
 * "hasta": los pagos de la bandeja con n.º mayor aún no cuentan aquí (el atajo los resta).
 */
function datosPublicos(s) {
  const mes = mesActual();
  const rep = repartoMes(s, mes);
  const gastado = gastadoPorCategoria(gastosDelMes(s, mes), rep.fijos);
  const categorias = {};
  for (const c of categoriasDeTipo(s, 'gasto')) {
    const importe = importeCat(rep, c.id);
    categorias[c.id] = { nombre: c.nombre, importe, restante: importe - (gastado.get(c.id) || 0) };
  }
  return {
    reglas: s.atajo.reglas.map((r) => ({ palabra: r.palabra, categoriaId: r.categoriaId })),
    presupuesto: { mes, hasta: ultimoApuntado(s), categorias },
  };
}

let ultimoPublicado = null;
let temporizador = null;

async function publicar() {
  clearTimeout(temporizador);
  temporizador = null;
  const sesion = auth.sesion();
  if (!sesion || !navigator.onLine || sinPreparar) return;
  const datos = datosPublicos(store.get());
  const txt = JSON.stringify(datos);
  if (txt === ultimoPublicado) return;
  try {
    // Si aún no hay clave (atajo sin activar) no hay fila y no se cambia nada.
    await nube('PATCH', `atajo_ajustes?usuario=eq.${sesion.usuario}`, { ...datos, actualizado: new Date().toISOString() });
    ultimoPublicado = txt;
  } catch (e) {
    if (!e.falta) console.warn('No se pudo publicar el presupuesto para el atajo', e);
  }
}

const publicarLuego = () => {
  clearTimeout(temporizador);
  temporizador = setTimeout(publicar, ESPERA_PUBLICAR_MS);
};

/* ---------- Bandeja → gastos ---------- */

let procesando = null;

export function procesarPendientes() {
  procesando ??= traerPendientes().finally(() => { procesando = null; });
  return procesando;
}

const sincronizado = () => ['ok', 'pendiente'].includes(sync.estado().tipo);

async function traerPendientes() {
  if (!auth.sesion() || !navigator.onLine || sinPreparar) return;
  await sincronizar();
  if (!auth.sesion() || !sincronizado()) return;

  let lista;
  try {
    lista = await nube('GET', 'atajo_pendientes?select=id,importe,comercio,tarjeta,categoria_id,fecha&order=id', null, '');
  } catch (e) {
    if (!e.falta) console.warn('No se pudo leer la bandeja de Apple Pay', e);
    return;
  }
  if (!lista?.length) return publicar();

  let nuevos = 0;
  let revisar = 0;
  store.update((st) => {
    const existentes = new Set(st.gastos.map((g) => g.id));
    const { redondeoING, multiplicadorING } = st.ajustes;
    for (const p of lista) {
      const id = `${PREFIJO}${p.id}`;
      if (existentes.has(id)) continue;
      const comercio = (p.comercio || '').trim();
      const categoriaId = categoriaPorReglas(st, comercio);
      const cuentaId = cuentaPorTarjeta(st, p.tarjeta);
      const ing = redondeoING && cuentaId === CUENTA_ING;
      st.gastos.push({
        id,
        fecha: p.fecha,
        importe: p.importe,
        categoriaId,
        cuentaId,
        nota: comercio || 'Apple Pay',
        ing,
        redondeo: ing ? calcularRedondeo(p.importe, multiplicadorING) : 0,
        auto: true,
        tarjeta: (p.tarjeta || '').trim(),
        ...(categoriaId ? {} : { revisar: true }),
      });
      nuevos++;
      if (!categoriaId) revisar++;
    }
  });

  // Solo se vacía la bandeja cuando los gastos ya están en la nube.
  await sincronizar();
  if (sync.estado().tipo !== 'ok') return;
  try {
    await nube('DELETE', `atajo_pendientes?id=in.(${lista.map((p) => p.id).join(',')})`);
  } catch (e) {
    console.warn('No se pudo vaciar la bandeja de Apple Pay', e);
  }
  await publicar();
  if (nuevos) {
    toast(`${nuevos} ${nuevos === 1 ? 'pago con Apple Pay apuntado' : 'pagos con Apple Pay apuntados'}`
      + (revisar ? ` · ${revisar} por revisar` : ''), 3500);
  }
}

export function iniciarAtajo() {
  store.subscribe(publicarLuego);
  auth.suscribir((s) => { if (s) procesarPendientes(); else ultimoPublicado = null; });
  window.addEventListener('online', () => procesarPendientes());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') procesarPendientes();
  });
  procesarPendientes();
}
