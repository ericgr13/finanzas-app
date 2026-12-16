import { store, uid } from './store.js';
import { auth } from './auth.js';
import { h, abrirModal, confirmar, toast } from './ui.js';
import { icono } from './iconos.js';
import { categoriasDeTipo } from './calculos.js';
import { estadoClave, nuevaClave, quitarClave, ponerRegla, URL_ATAJO, CLAVE_PUBLICA } from './atajo.js';

/** Sección de Ajustes: clave del atajo, tarjetas → cuenta y comercios → categoría. Devuelve { nodo, quitar }. */
export function seccionApplePay() {
  const nodo = h('section', { class: 'settings-section' });
  let clave = { cargando: true }; // { cargando } | { sinSesion } | { falta } | { creada } | { no } | { error }

  const pintar = () => nodo.replaceChildren(
    h('h3', null, 'Apple Pay (atajo del iPhone)'),
    bloqueClave(),
    bloqueTarjetas(),
    bloqueReglas());

  async function cargar() {
    if (!auth.sesion()) clave = { sinSesion: true };
    else {
      try {
        clave = (await estadoClave()) ?? { no: true };
      } catch (e) {
        clave = e.falta ? { falta: true } : { error: e.message };
      }
    }
    pintar();
  }

  function bloqueClave() {
    const texto = clave.cargando ? 'Comprobando…'
      : clave.sinSesion ? 'Inicia sesión para activarlo.'
        : clave.falta ? 'Falta preparar Supabase: sigue el paso 1 de docs/atajo-ios.md y vuelve a abrir la app.'
          : clave.error ? clave.error
          : clave.no ? 'Sin activar. Crea una clave y sigue los pasos de docs/atajo-ios.md.'
            : `Activado. Clave creada el ${new Date(clave.creada).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}.`;
    const puede = !clave.cargando && !clave.sinSesion && !clave.falta;
    return h('div', null,
      h('p', { class: `setting-text${clave.creada ? ' sync-ok' : clave.error ? ' sync-error' : ''}` }, texto),
      puede && h('div', { class: 'settings-actions' },
        h('button', { class: 'btn btn-block', type: 'button', onclick: crearClave }, clave.creada ? '🔑 Cambiar la clave' : '🔑 Crear clave'),
        clave.creada && h('button', { class: 'btn btn-block', type: 'button', onclick: desactivar }, 'Desactivar el atajo')));
  }

  async function crearClave() {
    if (clave.creada && !(await confirmar('La clave actual dejará de funcionar. Tendrás que pegar la nueva en el atajo del iPhone. ¿Seguir?', { ok: 'Cambiar clave' }))) return;
    try {
      const nueva = await nuevaClave();
      clave = { creada: new Date().toISOString() };
      pintar();
      mostrarClave(nueva);
    } catch (e) {
      toast(e.message);
    }
  }

  async function desactivar() {
    if (!(await confirmar('El atajo dejará de apuntar pagos hasta que crees otra clave. ¿Desactivar?', { ok: 'Desactivar', peligro: true }))) return;
    try {
      await quitarClave();
      clave = { no: true };
      pintar();
      toast('Atajo desactivado');
    } catch (e) {
      toast(e.message);
    }
  }

  const quitar = store.subscribe(pintar);
  pintar();
  cargar();
  return { nodo, quitar };
}

/** Ventana con la clave nueva y los datos para el atajo. La clave no se vuelve a mostrar. */
function mostrarClave(clave) {
  const copiable = (etiqueta, valor) => h('div', { class: 'field' },
    h('span', { class: 'field-label' }, etiqueta),
    h('div', { class: 'copiable' },
      h('code', null, valor),
      h('button', { class: 'btn', type: 'button', onclick: () => copiar(valor) }, 'Copiar')));
  abrirModal('Clave para el atajo', (cerrar) => h('div', null,
    h('p', { class: 'modal-text' }, 'Cópiala ahora en el atajo del iPhone: por seguridad no se vuelve a mostrar. Si la pierdes, crea otra.'),
    copiable('Clave secreta', clave),
    copiable('Dirección (URL)', URL_ATAJO),
    copiable('apikey (clave pública de la app)', CLAVE_PUBLICA),
    h('div', { class: 'form-actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: cerrar }, 'Hecho'))));
}

async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    toast('Copiado');
  } catch {
    toast('No se pudo copiar: mantén pulsado el texto para copiarlo');
  }
}

const nombreCuenta = (c) => (c ? `${c.emoji} ${c.nombre}` : 'Cuenta borrada');
const nombreCat = (c) => (c ? `${c.emoji} ${c.nombre}` : 'Categoría borrada');

function filaEquivalencia(izquierda, derecha, alBorrar, etiqueta) {
  return h('li', { class: 'equivalencia' },
    h('span', { class: 'equivalencia-texto' }, h('strong', null, izquierda), h('span', { 'aria-hidden': 'true' }, ' → '), derecha),
    h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': etiqueta, onclick: alBorrar }, icono('papelera')));
}

/** Tarjeta (lo que manda el iPhone) → cuenta de la app. */
function bloqueTarjetas() {
  const s = store.get();
  const porId = new Map(s.cuentas.map((c) => [c.id, c]));
  // Tarjetas ya vistas en pagos automáticos que aún no tienen cuenta asignada, para sugerirlas.
  const vistas = [...new Set(s.gastos.filter((g) => g.auto && g.tarjeta).map((g) => g.tarjeta))]
    .filter((t) => !s.atajo.tarjetas.some((x) => x.texto.toLowerCase() === t.toLowerCase()));
  const texto = h('input', { type: 'text', maxlength: 60, autocomplete: 'off', placeholder: 'Tarjeta, p. ej. ING', list: 'tarjetas-vistas', 'aria-label': 'Nombre de la tarjeta' });
  const cuenta = h('select', { 'aria-label': 'Cuenta' }, s.cuentas.map((c) => h('option', { value: c.id }, nombreCuenta(c))));
  return h('div', { class: 'equivalencias' },
    h('p', { class: 'setting-text' }, 'Tarjetas → cuenta', h('small', null, 'Si el nombre de la tarjeta contiene el texto, el gasto sale de esa cuenta. Si no coincide ninguna, sale de ING.')),
    s.atajo.tarjetas.length > 0 && h('ul', { class: 'equivalencias-lista' }, s.atajo.tarjetas.map((t) =>
      filaEquivalencia(t.texto, nombreCuenta(porId.get(t.cuentaId)), () => store.update((st) => {
        st.atajo.tarjetas = st.atajo.tarjetas.filter((x) => x.id !== t.id);
      }), `Quitar la tarjeta ${t.texto}`))),
    h('form', {
      class: 'equivalencia-form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const t = texto.value.trim();
        if (!t) return toast('Escribe el nombre de la tarjeta');
        store.update((st) => {
          const ya = st.atajo.tarjetas.find((x) => x.texto.toLowerCase() === t.toLowerCase());
          if (ya) ya.cuentaId = cuenta.value;
          else st.atajo.tarjetas.push({ id: uid('t'), texto: t, cuentaId: cuenta.value });
        });
        toast('Tarjeta guardada');
      },
    }, texto, cuenta, h('button', { class: 'btn', type: 'submit' }, 'Añadir'),
    h('datalist', { id: 'tarjetas-vistas' }, vistas.map((v) => h('option', { value: v })))));
}

/** Palabra del comercio → categoría. */
function bloqueReglas() {
  const s = store.get();
  const categorias = categoriasDeTipo(s, 'gasto');
  const porId = new Map(s.categorias.map((c) => [c.id, c]));
  const palabra = h('input', { type: 'text', maxlength: 40, autocomplete: 'off', placeholder: 'Comercio, p. ej. mercadona', 'aria-label': 'Palabra del comercio' });
  const categoria = h('select', { 'aria-label': 'Categoría' }, categorias.map((c) => h('option', { value: c.id }, nombreCat(c))));
  const reglas = [...s.atajo.reglas].sort((a, b) => a.palabra.localeCompare(b.palabra, 'es'));
  return h('div', { class: 'equivalencias' },
    h('p', { class: 'setting-text' }, 'Comercios → categoría', h('small', null, 'Si el nombre del comercio contiene la palabra, el gasto va a esa categoría. Si no, queda "Por revisar".')),
    reglas.length > 0 && h('ul', { class: 'equivalencias-lista' }, reglas.map((r) =>
      filaEquivalencia(r.palabra, nombreCat(porId.get(r.categoriaId)), () => store.update((st) => {
        st.atajo.reglas = st.atajo.reglas.filter((x) => x.id !== r.id);
      }), `Quitar la regla ${r.palabra}`))),
    categorias.length === 0
      ? h('p', { class: 'empty' }, 'Primero crea una categoría de tipo Gasto.')
      : h('form', {
        class: 'equivalencia-form',
        novalidate: true,
        onsubmit: (e) => {
          e.preventDefault();
          const p = palabra.value.trim();
          if (!p) return toast('Escribe una palabra del comercio');
          let n = 0;
          store.update((st) => { n = ponerRegla(st, p, categoria.value); });
          toast(n ? `Regla guardada · ${n} ${n === 1 ? 'gasto revisado' : 'gastos revisados'}` : 'Regla guardada');
        },
      }, palabra, categoria, h('button', { class: 'btn', type: 'submit' }, 'Añadir')));
}
