import { store, uid, CUENTA_ING } from '../store.js';
import { euros, parseEuros, centsToInput, hoyISO, mesLabel, sumarMes, mesActual, etiquetaDia } from '../format.js';
import { h, abrirModal, confirmar, toast, campo, inputEuro } from '../ui.js';
import { icono } from '../iconos.js';
import { mesDe, saldoCuenta, tipoTransferencia, TIPOS_TRANSFERENCIA } from '../calculos.js';
import { mesSeleccionado, irAMes } from '../mes.js';
import { selectorDia } from './gastos.js';

/*
 * Transferencias: mueven dinero de una cuenta a otra. No son gasto ni ingreso.
 * Las de tipo Ahorro u Objetivo suman al ahorro del mes y las Retiradas lo restan.
 */

/** Tipo (con emoji y nombre) de una transferencia guardada. */
export function tipoDe(t, porCuenta) {
  return TIPOS_TRANSFERENCIA[tipoTransferencia(porCuenta.get(t.origenId), porCuenta.get(t.destinoId))];
}

const nombreCuenta = (c) => (c ? `${c.emoji} ${c.nombre}` : 'Cuenta borrada');

/**
 * Fila de una transferencia. Al tocarla se edita.
 * `cuentaId`: si se pinta en la ficha de una cuenta, el importe sale en negativo (origen) o positivo (destino).
 */
export function filaTransferencia(t, porCuenta, cuentaId = null) {
  const tipo = tipoDe(t, porCuenta);
  const signo = cuentaId ? (t.origenId === cuentaId ? '−' : '+') : '';
  const claseImporte = signo === '+' ? 'positivo' : signo === '−' ? 'negativo-suave' : 'neutro';
  return h('li', { class: 'row' },
    h('button', { class: 'row-main', type: 'button', onclick: () => formTransferencia({ transferencia: t }), 'aria-label': `Editar transferencia de ${euros(t.importe)}` },
      h('span', { class: 'row-info' },
        h('span', { class: 'row-title' }, h('span', { 'aria-hidden': 'true' }, tipo.emoji), ' ', t.concepto || tipo.nombre),
        h('span', { class: 'row-sub row-sub-largo' },
          // El tipo ya sale en el título si no hay concepto: no se repite.
          cuentaId ? `${etiquetaDia(t.fecha)} · ` : t.concepto ? `${tipo.nombre} · ` : '',
          `${nombreCuenta(porCuenta.get(t.origenId))} → ${nombreCuenta(porCuenta.get(t.destinoId))}`)),
      h('span', { class: `row-end ${claseImporte}` }, h('span', { class: 'num' }, `${signo}${euros(t.importe)}`))),
    h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'Borrar transferencia', onclick: () => borrarTransferencia(t) }, icono('papelera')));
}

export async function borrarTransferencia(t) {
  if (!(await confirmar(`¿Borrar la transferencia de ${euros(t.importe)}?`, { ok: 'Borrar', peligro: true }))) return false;
  store.update((s) => { s.transferencias = s.transferencias.filter((x) => x.id !== t.id); });
  toast('Transferencia borrada');
  return true;
}

/** Conceptos que se pueden tocar: primero los más usados hacia esa cuenta, luego los de siempre. */
function sugerencias(s, destino, fecha) {
  if (!destino) return [];
  const base = {
    ahorro: ['Ahorro mensual', 'Comisiones', 'Extra'],
    recibos: [`Recibos de ${mesLabel(sumarMes(mesDe(fecha), 1)).split(' ')[0].toLowerCase()}`],
    objetivo: [destino.nombre],
  }[destino.tipo] || [];
  const usos = new Map();
  for (const t of s.transferencias) {
    if (t.destinoId === destino.id && t.concepto) usos.set(t.concepto, (usos.get(t.concepto) || 0) + 1);
  }
  const usados = [...usos].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  return [...new Set([...usados, ...base])].slice(0, 6);
}

/**
 * Formulario de transferencia.
 * { transferencia } para editar una. Para una nueva se pueden proponer
 * origenId, destinoId, importe (céntimos) y concepto (p. ej. la provisión de los fijos).
 */
export function formTransferencia({ transferencia = null, origenId = null, destinoId = null, importe: importePropuesto = null, concepto: conceptoPropuesto = '' } = {}) {
  const s = store.get();
  if (s.cuentas.length < 2) return toast('Crea al menos dos cuentas en Cuentas para hacer transferencias');
  const porCuenta = new Map(s.cuentas.map((c) => [c.id, c]));
  const existe = (id) => porCuenta.has(id);

  const origenInicial = transferencia?.origenId ?? (existe(origenId) ? origenId : existe(CUENTA_ING) ? CUENTA_ING : s.cuentas[0].id);
  let fecha = transferencia?.fecha ?? (mesSeleccionado() === mesActual() ? hoyISO() : `${mesSeleccionado()}-01`);

  abrirModal(transferencia ? 'Editar transferencia' : 'Nueva transferencia', (cerrar) => {
    const opciones = (lista, elegida) => lista.map((c) => h('option', { value: c.id, selected: c.id === elegida }, nombreCuenta(c)));
    const origen = h('select', null, opciones(s.cuentas, origenInicial));
    const destino = h('select');
    const importe = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: transferencia ? centsToInput(transferencia.importe) : importePropuesto > 0 ? centsToInput(importePropuesto) : '' });
    const concepto = h('input', { type: 'text', maxlength: 60, autocomplete: 'off', placeholder: 'Opcional', value: transferencia?.concepto ?? conceptoPropuesto });
    const tipo = h('div', { class: 'transfer-tipo', 'aria-live': 'polite' });
    const chips = h('div', { class: 'sugerencias' });
    const aviso = h('p', { class: 'aviso-form', 'aria-live': 'polite', hidden: true });

    /** Rellena "A" con todas las cuentas menos la de origen, manteniendo la elegida si se puede. */
    function rellenarDestino(preferida) {
      const lista = s.cuentas.filter((c) => c.id !== origen.value);
      const elegida = lista.some((c) => c.id === preferida) ? preferida : lista[0]?.id;
      destino.replaceChildren(...opciones(lista, elegida));
      destino.value = elegida;
    }

    function actualizar() {
      const o = porCuenta.get(origen.value);
      const d = porCuenta.get(destino.value);
      const t = TIPOS_TRANSFERENCIA[tipoTransferencia(o, d)];
      const efecto = t.efecto > 0 ? 'Suma al ahorro del mes' : t.efecto < 0 ? 'Resta del ahorro del mes' : 'No cuenta como ahorro';
      tipo.replaceChildren(h('span', { 'aria-hidden': 'true' }, t.emoji), h('strong', null, t.nombre), h('small', null, efecto));
      tipo.dataset.efecto = String(t.efecto);

      chips.replaceChildren(...sugerencias(store.get(), d, fecha).map((txt) =>
        h('button', { class: 'sugerencia', type: 'button', onclick: () => { concepto.value = txt; concepto.focus(); } }, txt)));
      chips.hidden = !chips.childElementCount;

      // Aviso si el origen se queda en negativo (deja guardar igualmente).
      const imp = parseEuros(importe.value);
      const queda = saldoCuenta(store.get(), origen.value, transferencia?.id) - (imp > 0 ? imp : 0);
      aviso.hidden = !(imp > 0 && queda < 0);
      aviso.textContent = `⚠️ ${o?.nombre ?? 'La cuenta'} se quedará en −${euros(-queda)}. Puedes guardar igualmente.`;
    }

    origen.addEventListener('change', () => { rellenarDestino(destino.value); actualizar(); });
    destino.addEventListener('change', actualizar);
    importe.addEventListener('input', actualizar);
    rellenarDestino(transferencia?.destinoId ?? destinoId);
    actualizar();

    const dias = selectorDia(fecha, (iso) => { fecha = iso; actualizar(); });

    return h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const imp = parseEuros(importe.value);
        if (!(imp > 0)) return toast('Importe no válido');
        if (!destino.value || destino.value === origen.value) return toast('Elige dos cuentas distintas');
        const datos = { fecha, importe: imp, origenId: origen.value, destinoId: destino.value, concepto: concepto.value.trim() };
        store.update((st) => {
          const existente = transferencia && st.transferencias.find((x) => x.id === transferencia.id);
          if (existente) Object.assign(existente, datos);
          else st.transferencias.push({ id: uid('t'), ...datos });
        });
        if (mesDe(fecha) !== mesSeleccionado()) irAMes(mesDe(fecha));
        cerrar();
        toast(transferencia ? 'Transferencia guardada' : 'Transferencia hecha');
      },
    },
      h('div', { class: 'transfer-cuentas' },
        campo('De', origen, 'transfer-origen'),
        h('span', { class: 'transfer-flecha', 'aria-hidden': 'true' }, icono('flecha')),
        campo('A', destino, 'transfer-destino')),
      tipo,
      campo('Importe', inputEuro(importe, true), 'transfer-importe'),
      aviso,
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Día'), dias),
      campo('Concepto', concepto, 'transfer-concepto'),
      chips,
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar')),
      transferencia && h('button', {
        class: 'btn btn-texto-peligro',
        type: 'button',
        onclick: async () => { if (await borrarTransferencia(transferencia)) cerrar(); },
      }, icono('papelera'), 'Borrar transferencia'));
  });
}
