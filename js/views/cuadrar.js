import { store, uid, COLORES_CATEGORIA } from '../store.js';
import { euros, conSigno, parseEuros, sinSimbolo, hoyISO, mesActual, diaMes } from '../format.js';
import { h, abrirModal, toast } from '../ui.js';
import { icono } from '../iconos.js';
import { refrescar } from '../router.js';
import { categoriasDeTipo, cuentaDiaria, meDebenDe, pendientesDeCobro, sumar, teQuedan } from '../calculos.js';
import { anadirQueFalta, verPendientes } from './gastos.js';

const CLAVE = 'finanzas-cuadrado'; // último día en que cuadró, solo en este dispositivo

/** "Cuadrado el 18 ene", o null si aún no ha cuadrado nunca. */
export function textoCuadrado() {
  const fecha = localStorage.getItem(CLAVE);
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? `Cuadrado el ${diaMes(fecha)}` : null;
}

/** Apunta hoy lo que falta como un gasto de ING en "Otros" (la crea si no existe). */
function guardarEnOtros(falta) {
  store.update((st) => {
    let otros = categoriasDeTipo(st, 'gasto').find((c) => /^otr[oa]s$/i.test(c.nombre.trim()));
    if (!otros) {
      otros = { id: uid('c'), nombre: 'Otros', tipo: 'gasto', emoji: '📦', color: COLORES_CATEGORIA[6] };
      st.categorias.push(otros);
    }
    st.gastos.push({
      id: uid('g'), fecha: hoyISO(), importe: falta, categoriaId: otros.id, cuentaId: cuentaDiaria(st).id,
      nota: 'Diferencia al cuadrar', ing: false, redondeo: 0,
    });
  });
  toast('Guardado en Otros');
}

/**
 * Suma lo que sobra al ajuste de este mes. Si aún no se ha repartido su nómina, al del último mes repartido
 * (llega igual a este, con lo que sobró): ponerlo en este lo daría por empezado.
 */
function sumarAlAjuste(sobra) {
  store.update((st) => {
    const ym = Object.keys(st.paraGastar).filter((k) => k <= mesActual()).sort().pop();
    if (typeof st.paraGastar[ym] === 'number') st.paraGastar[ym] += sobra;
    else st.paraGastar[ym].ajuste += sobra;
  });
  toast('Diferencia sumada');
}

/** Pantalla para comparar el saldo del banco con "Te quedan" de este mes. El saldo escrito no se guarda. */
export function cuadrar() {
  let saldo = null; // null: vacío. NaN: lo escrito no vale
  const queda = () => teQuedan(store.get(), mesActual()).queda;

  const caja = h('span', { class: 'ajustado' });
  const campo = h('input', {
    type: 'text', id: 'cuadrar-saldo', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'done', maxlength: 10, placeholder: '0,00',
    oninput: () => {
      const texto = campo.value.trim().replace(/,$/, '');
      saldo = texto ? parseEuros(texto) : null;
      pintar();
    },
    onblur: () => {
      if (saldo >= 0 && saldo != null) campo.value = sinSimbolo(saldo);
      pintar();
      apuntarFecha();
    },
    onkeydown: (e) => { if (e.key === 'Enter') campo.blur(); },
  });
  caja.append(campo);
  const dice = h('span', { class: 'num' });
  const resultado = h('div', { 'aria-live': 'polite' });
  const pie = h('div', { class: 'cuadrar-pie' });

  /** Solo al terminar de escribir: a medias podría coincidir por casualidad. */
  function apuntarFecha() {
    if (saldo !== queda()) return;
    try { localStorage.setItem(CLAVE, hoyISO()); } catch { /* sin sitio: no es importante */ }
  }

  function pintar() {
    const app = queda();
    caja.dataset.texto = campo.value || '0,00';
    campo.toggleAttribute('aria-invalid', Number.isNaN(saldo));
    dice.textContent = conSigno(app);
    if (saldo == null || Number.isNaN(saldo)) {
      resultado.replaceChildren();
      pie.replaceChildren();
      return;
    }
    const dif = app - saldo; // positivo: hay menos en el banco
    const [titulo, texto] = dif > 0
      ? [`Te falta apuntar ${euros(dif)}`, 'Hay menos dinero en el banco que en la app: seguramente algún gasto se quedó sin apuntar.']
      : dif < 0 ? [`Tienes ${euros(-dif)} de más`, 'Puede ser un Bizum que te han hecho o un gasto repetido.']
        : ['Cuadra al céntimo'];
    const deben = sumar(pendientesDeCobro(store.get()), meDebenDe);
    resultado.replaceChildren(
      h('div', { class: 'cuadrar-resultado' }, h('strong', null, titulo), texto && h('p', null, texto)),
      ...(deben > 0 ? [h('button', { class: 'cuadrar-deben', type: 'button', onclick: verPendientes }, `Te deben ${euros(deben)}. Si ya te han pagado, márcalo`)] : []));
    pie.replaceChildren(...(dif > 0 ? [
      h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => anadirQueFalta(dif) }, 'Añadir el gasto que falta'),
      h('button', { class: 'btn btn-block', type: 'button', onclick: () => guardarEnOtros(dif) }, 'Guardar la diferencia en Otros'),
    ] : dif < 0 ? [
      h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => sumarAlAjuste(-dif) }, 'Sumar la diferencia'),
    ] : []));
  }

  pintar();
  // Al apuntar lo que falta se compara otra vez.
  const dejarDeMirar = store.subscribe(() => { pintar(); apuntarFecha(); });
  abrirModal('Cuadrar con el banco', (cerrar) => h('div', { class: 'cobro' },
    h('button', { class: 'cobro-volver', type: 'button', onclick: cerrar }, icono('izquierda'), 'Movimientos'),
    h('h2', null, '¿Cuánto tienes en tu Cuenta Nómina?'),
    h('label', { class: 'cuadrar-saldo', for: 'cuadrar-saldo' }, 'Saldo que ves en el banco',
      h('span', null, caja, h('small', { 'aria-hidden': 'true' }, '€'))),
    h('div', { class: 'cobro-fila' }, h('span', null, 'La app dice'), dice),
    resultado,
    pie), { pantalla: true, alCerrar: () => { dejarDeMirar(); apuntarFecha(); refrescar(); } });
  campo.focus();
}
