import { store } from './store.js';
import { auth } from './auth.js';
import { SUPABASE_URL, SUPABASE_CLAVE } from './config.js';
import { h, abrirModal } from './ui.js';

/*
 * Sincronización con Supabase: una fila por usuario (tabla "finanzas") con todos los datos.
 * Se trabaja siempre en local y se sube al poco de cada cambio. "version" sube en cada
 * escritura: si al subir la de la nube no es la esperada, otro dispositivo cambió algo.
 * Meta guardada: { usuario, version (última vista en la nube), pendiente, marca }
 */
const CLAVE_META = 'finanzas-sync';
const TABLA = 'finanzas';
const ESPERA_MS = 1500;

let meta = leerMeta();
let enConflicto = false;
let cola = Promise.resolve();
let temporizador = null;
let estado = { tipo: 'inactivo', mensaje: '' };
const oyentes = new Set();

function leerMeta() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_META));
  } catch {
    return null;
  }
}
const guardarMeta = () => localStorage.setItem(CLAVE_META, JSON.stringify(meta));

function ponerEstado(tipo, mensaje = '') {
  estado = { tipo, mensaje };
  oyentes.forEach((fn) => fn(estado));
}

/** Meta del usuario con sesión; si es la primera vez en este dispositivo, lo local cuenta como pendiente. */
function prepararMeta() {
  const { usuario } = auth.sesion();
  if (meta?.usuario !== usuario) {
    meta = { usuario, version: null, pendiente: store.tieneDatos(), marca: 0 };
    guardarMeta();
  }
}

async function api(metodo, ruta, cuerpo) {
  const token = await auth.token();
  if (!token) throw new Error('No has iniciado sesión');
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${ruta}`, {
    method: metodo,
    headers: {
      apikey: SUPABASE_CLAVE,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    const falta = j.code === 'PGRST205' || j.code === '42P01';
    const e = new Error(falta ? 'Falta crear la tabla en Supabase' : j.message || `Error ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return res.status === 204 ? [] : res.json();
}

function aplicarNube(fila) {
  store.reemplazar(fila.datos, { desdeNube: true });
  meta.version = fila.version;
  meta.pendiente = false;
  enConflicto = false;
  guardarMeta();
}

/** Trae lo de la nube si ha cambiado. Si también hay cambios aquí, pregunta qué conservar. */
async function bajar() {
  const [cab] = await api('GET', `${TABLA}?select=version`);
  if (!cab) {
    // No hay nada en la nube (cuenta nueva o fila borrada): lo local se subirá.
    if (meta.version != null) {
      meta.version = null;
      meta.pendiente = true;
      guardarMeta();
    }
    return;
  }
  if (cab.version === meta.version) return;
  const [fila] = await api('GET', `${TABLA}?select=datos,version`);
  if (!fila) return;
  if (!meta.pendiente) return aplicarNube(fila);

  const eleccion = await preguntar(meta.version == null);
  if (eleccion === 'nube') {
    aplicarNube(fila);
  } else if (eleccion === 'local') {
    // Copia de lo que se descarta, por si acaso.
    localStorage.setItem('finanzas-app-descartado', JSON.stringify(fila.datos));
    meta.version = fila.version;
    meta.pendiente = true;
    enConflicto = false;
    guardarMeta();
  } else {
    enConflicto = true;
  }
}

async function subir(reintentar = true) {
  if (!meta.pendiente || enConflicto) return;
  const marca = meta.marca;
  const datos = store.get();
  let filas;
  if (meta.version == null) {
    filas = await api('POST', `${TABLA}?select=version`, { datos, version: 1 })
      .catch((e) => { if (e.status === 409) return []; throw e; });
  } else {
    filas = await api('PATCH', `${TABLA}?usuario=eq.${meta.usuario}&version=eq.${meta.version}&select=version`, {
      datos,
      version: meta.version + 1,
      actualizado: new Date().toISOString(),
    });
  }
  if (!filas.length) {
    // Otro dispositivo escribió antes.
    if (reintentar) {
      await bajar();
      return subir(false);
    }
    return;
  }
  meta.version = filas[0].version;
  if (meta.marca === marca) meta.pendiente = false;
  guardarMeta();
}

export function sincronizar() {
  clearTimeout(temporizador);
  temporizador = null;
  if (!auth.sesion()) return cola;
  cola = cola.then(async () => {
    if (!auth.sesion()) return;
    if (!navigator.onLine) return ponerEstado('sin-conexion');
    ponerEstado('sincronizando');
    try {
      prepararMeta();
      await bajar();
      await subir();
      ponerEstado(enConflicto ? 'conflicto' : meta.pendiente ? 'pendiente' : 'ok');
    } catch (e) {
      console.error(e);
      if (!auth.sesion()) ponerEstado('inactivo', e.message);
      else ponerEstado(navigator.onLine ? 'error' : 'sin-conexion', e.message);
    }
  });
  return cola;
}

function preguntar(primeraVez) {
  return new Promise((resolve) => {
    let eleccion = null; // cerrar sin elegir → se decide más tarde
    abrirModal('¿Qué datos conservas?', (cerrar) => {
      const boton = (texto, valor, clase) =>
        h('button', { class: `btn ${clase}`, type: 'button', onclick: () => { eleccion = valor; cerrar(); } }, texto);
      return h('div', null,
        h('p', { class: 'modal-text' }, primeraVez
          ? 'Ya tienes datos en la nube y también en este dispositivo.'
          : 'Has hecho cambios aquí y en otro dispositivo a la vez.'),
        h('p', { class: 'modal-text' }, 'Elige cuáles conservar. Los otros se reemplazarán.'),
        h('div', { class: 'form-actions' },
          boton('Los de la nube', 'nube', ''),
          boton('Los de este dispositivo', 'local', 'btn-primary')));
    }, { alCerrar: () => resolve(eleccion) });
  });
}

export async function cerrarSesion() {
  clearTimeout(temporizador);
  await cola;
  await auth.cerrar();
  meta = null;
  enConflicto = false;
  localStorage.removeItem(CLAVE_META);
  store.vaciar();
  ponerEstado('inactivo');
}

export const hayPendientes = () => !!(auth.sesion() && meta?.pendiente);

export const sync = {
  estado: () => estado,
  suscribir(fn) {
    oyentes.add(fn);
    return () => oyentes.delete(fn);
  },
};

export function iniciarSync() {
  store.alCambiarLocal(() => {
    if (!auth.sesion()) return;
    prepararMeta();
    meta.marca++;
    meta.pendiente = true;
    guardarMeta();
    if (estado.tipo === 'ok') ponerEstado('pendiente');
    clearTimeout(temporizador);
    temporizador = setTimeout(sincronizar, ESPERA_MS);
  });
  auth.suscribir((s) => { if (s && meta?.usuario !== s.usuario) sincronizar(); });
  window.addEventListener('online', sincronizar);
  document.addEventListener('visibilitychange', () => {
    // Al volver a la app: traer cambios. Al salir: subir lo pendiente ya.
    if (document.visibilityState === 'visible' || temporizador) sincronizar();
  });
  sincronizar();
}
