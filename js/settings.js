import { store } from './store.js';
import { h, abrirModal, confirmar, toast } from './ui.js';
import { hoyISO, euros, numero, parseNumero } from './format.js';
import { sumarArchivo, sinNovedades } from './importar.js';
import { seccionCuenta } from './cuenta.js';
import { seccionCategorias } from './categorias.js';
import { seccionApplePay } from './ajustes-atajo.js';
import { MODOS, modoActual, aplicarModo } from './tema.js';

export function abrirAjustes() {
  let quitarCuenta = () => {};
  abrirModal('Ajustes', (cerrar) => {
    const categorias = seccionCategorias();
    const cuenta = seccionCuenta();
    const applePay = seccionApplePay();
    quitarCuenta = () => { categorias.quitar(); cuenta.quitar(); applePay.quitar(); };

    const archivo = h('input', {
      type: 'file',
      accept: 'application/json,.json',
      hidden: true,
      onchange: async (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        try {
          const datos = JSON.parse(await f.text());
          const ok = await confirmar('Se reemplazarán TODOS los datos actuales por los del archivo. ¿Continuar?', { ok: 'Importar', peligro: true });
          if (!ok) return;
          store.reemplazar(datos);
          toast('Datos importados');
          cerrar();
        } catch (err) {
          toast(err instanceof SyntaxError ? 'El archivo no es un JSON válido' : err.message);
        }
      },
    });

    const archivoGastos = h('input', {
      type: 'file',
      accept: 'application/json,.json',
      hidden: true,
      onchange: async (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        try {
          if (await anadirDesdeArchivo(JSON.parse(await f.text()))) cerrar();
        } catch (err) {
          toast(err instanceof SyntaxError ? 'El archivo no es un JSON válido' : err.message, 4000);
        }
      },
    });

    return h('div', null,
      categorias.nodo,
      seccionRedondeo(),
      h('section', { class: 'settings-section' },
        h('h3', null, 'Datos'),
        h('div', { class: 'settings-actions' },
          h('button', { class: 'btn btn-block', type: 'button', onclick: () => archivoGastos.click() }, 'Añadir gastos desde archivo'),
          archivoGastos,
          h('button', { class: 'btn btn-block', type: 'button', onclick: exportar }, 'Exportar JSON'),
          h('button', { class: 'btn btn-block', type: 'button', onclick: () => archivo.click() }, 'Importar JSON'),
          archivo),
        h('p', { class: 'nota-form' }, 'Añadir gastos los suma a los que ya tienes. Importar JSON reemplaza todo.')),
      applePay.nodo,
      cuenta.nodo,
      seccionApariencia());
  }, { alCerrar: () => quitarCuenta() });
}

/** Enseña lo que se va a añadir y, si se acepta, lo suma a los datos. Devuelve true si se añadió. */
async function anadirDesdeArchivo(datos) {
  const r = sumarArchivo(structuredClone(store.get()), datos); // ensayo sobre una copia
  if (sinNovedades(r)) {
    toast('Todo lo del archivo ya estaba: no se añade nada', 3500);
    return false;
  }
  const mensaje = [
    `Se añadirán ${r.gastos} gastos (${euros(r.total)}).`,
    r.repetidos && `${r.repetidos} ya estaban y no se repiten.`,
    r.categorias.length && `Categorías nuevas: ${r.categorias.join(', ')}.`,
    r.renombradas.length && `Cambia de nombre: ${r.renombradas.join(', ')}.`,
    r.fijos.length && `Fijos nuevos (se guardan, pero no se ven): ${r.fijos.join(', ')}.`,
    'No se borra nada de lo que tienes.',
  ].filter(Boolean).join(' ');
  if (!(await confirmar(mensaje, { ok: 'Añadir' }))) return false;
  let hecho;
  store.update((s) => { hecho = sumarArchivo(s, datos); });
  toast(`${hecho.gastos} gastos añadidos`);
  return true;
}

function exportar() {
  const blob = new Blob([store.exportar()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: `finanzas-${hoyISO()}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Copia exportada');
}

/** Redondeo de ING. Solo afecta a los gastos que se apunten desde ese momento. */
function seccionRedondeo() {
  const { redondeoING, multiplicadorING } = store.get().ajustes;
  const multiplicador = h('input', {
    type: 'text', id: 'mult-ing', inputmode: 'decimal', autocomplete: 'off', value: numero(multiplicadorING), disabled: !redondeoING,
    onchange: (e) => {
      const v = parseNumero(e.target.value);
      const vale = v > 0 && v <= 100;
      if (vale) store.update((s) => { s.ajustes.multiplicadorING = v; });
      else toast('Multiplicador no válido');
      e.target.value = numero(store.get().ajustes.multiplicadorING);
    },
  });
  const interruptor = h('input', {
    type: 'checkbox', id: 'redondeo-ing', class: 'switch', role: 'switch', checked: redondeoING,
    onchange: (e) => {
      store.update((s) => { s.ajustes.redondeoING = e.target.checked; });
      multiplicador.disabled = !e.target.checked;
    },
  });
  return h('section', { class: 'settings-section' },
    h('h3', null, 'Redondeo de ING'),
    h('div', { class: 'setting' },
      h('label', { for: 'redondeo-ing' }, 'Redondear al pagar con tarjeta', h('small', null, 'Resta de «Te quedan», pero no de las categorías: es ahorro')),
      interruptor),
    h('div', { class: 'setting' },
      h('label', { for: 'mult-ing' }, 'Multiplicador', h('small', null, 'x1 = redondeo normal')),
      h('div', { class: 'field' }, multiplicador)));
}

/** Modo claro/oscuro (solo en este dispositivo). */
function seccionApariencia() {
  const modo = modoActual();
  return h('section', { class: 'settings-section' },
    h('h3', null, 'Apariencia'),
    h('fieldset', { class: 'elegir' },
      h('legend', { class: 'setting-text' }, 'Modo'),
      h('div', { class: 'segmented', role: 'radiogroup' }, Object.entries(MODOS).map(([id, nombre]) =>
        h('label', null,
          h('input', { type: 'radio', name: 'modo', value: id, checked: id === modo, onchange: () => aplicarModo(id) }),
          h('span', null, nombre))))));
}
