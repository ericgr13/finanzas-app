import { store } from './store.js';
import { h, abrirModal, confirmar, toast } from './ui.js';
import { hoyISO, numero, parseNumero } from './format.js';
import { seccionCuenta } from './cuenta.js';
import { seccionApplePay } from './ajustes-atajo.js';
import { TEMAS, MODOS, temaActual, modoActual, aplicarTema, aplicarModo } from './tema.js';

export function abrirAjustes() {
  let quitarCuenta = () => {};
  abrirModal('Ajustes', (cerrar) => {
    const cuenta = seccionCuenta();
    const applePay = seccionApplePay();
    quitarCuenta = () => { cuenta.quitar(); applePay.quitar(); };
    const { ajustes } = store.get();

    const multiplicador = h('input', {
      id: 'mult-ing',
      type: 'text',
      inputmode: 'decimal',
      value: numero(ajustes.multiplicadorING),
      disabled: !ajustes.redondeoING,
      'aria-label': 'Multiplicador del redondeo',
      onchange: (e) => {
        const v = parseNumero(e.target.value);
        if (!(v > 0) || v > 100) {
          toast('Multiplicador no válido');
          e.target.value = numero(store.get().ajustes.multiplicadorING);
          return;
        }
        store.update((s) => { s.ajustes.multiplicadorING = v; });
        e.target.value = numero(v);
        toast(`Multiplicador x${numero(v)}`);
      },
    });

    const interruptor = h('input', {
      id: 'redondeo-ing',
      type: 'checkbox',
      class: 'switch',
      role: 'switch',
      checked: ajustes.redondeoING,
      onchange: (e) => {
        store.update((s) => { s.ajustes.redondeoING = e.target.checked; });
        multiplicador.disabled = !e.target.checked;
      },
    });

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

    return h('div', null,
      seccionApariencia(),
      cuenta.nodo,
      h('section', { class: 'settings-section' },
        h('h3', null, 'Nómina'),
        h('div', { class: 'setting' },
          h('label', { for: 'dia-cobro' }, 'Día de cobro', h('small', null, 'Ese día sale un punto rojo en Plan para recordarte repartir la nómina')),
          h('div', { class: 'field' }, h('input', {
            id: 'dia-cobro',
            type: 'text',
            inputmode: 'numeric',
            maxlength: 2,
            value: String(ajustes.diaCobro),
            onchange: (e) => {
              const v = Number(e.target.value.trim());
              if (!Number.isInteger(v) || v < 1 || v > 31) {
                toast('Pon un día del 1 al 31');
                e.target.value = String(store.get().ajustes.diaCobro);
                return;
              }
              store.update((s) => { s.ajustes.diaCobro = v; });
              toast(`Día de cobro: ${v}`);
            },
          })))),
      h('section', { class: 'settings-section' },
        h('h3', null, 'Redondeo ING'),
        h('div', { class: 'setting' },
          h('label', { for: 'redondeo-ing' }, 'Redondeo ING', h('small', null, 'Redondea cada gasto al euro siguiente y lo cuenta como ahorro')),
          interruptor),
        h('div', { class: 'setting' },
          h('label', { for: 'mult-ing' }, 'Multiplicador', h('small', null, 'x1 = redondeo normal')),
          h('div', { class: 'field' }, multiplicador))),
      applePay.nodo,
      h('section', { class: 'settings-section' },
        h('h3', null, 'Datos'),
        h('div', { class: 'settings-actions' },
          h('button', { class: 'btn btn-block', type: 'button', onclick: exportar }, '⬇ Exportar JSON'),
          h('button', { class: 'btn btn-block', type: 'button', onclick: () => archivo.click() }, '⬆ Importar JSON'),
          archivo)));
  }, { alCerrar: () => quitarCuenta() });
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

/** Modo claro/oscuro y color principal (solo en este dispositivo). */
function seccionApariencia() {
  const modo = modoActual();
  const color = temaActual();
  return h('section', { class: 'settings-section' },
    h('h3', null, 'Apariencia'),
    h('fieldset', { class: 'elegir' },
      h('legend', { class: 'setting-text' }, 'Modo'),
      h('div', { class: 'segmented', role: 'radiogroup' }, Object.entries(MODOS).map(([id, nombre]) =>
        h('label', null,
          h('input', { type: 'radio', name: 'modo', value: id, checked: id === modo, onchange: () => aplicarModo(id) }),
          h('span', null, nombre))))),
    h('fieldset', { class: 'elegir' },
      h('legend', { class: 'setting-text' }, 'Color principal'),
      h('div', { class: 'temas' }, Object.entries(TEMAS).map(([id, t]) => {
        const lbl = h('label', { class: 'tema-opcion' },
          h('input', { type: 'radio', name: 'tema', value: id, checked: id === color, onchange: () => aplicarTema(id) }),
          h('i', { 'aria-hidden': 'true' }),
          t.nombre);
        lbl.style.setProperty('--c', t.color);
        return lbl;
      }))));
}
