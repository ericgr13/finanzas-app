import { store } from '../store.js';
import { euros, parseEuros, partesEuro, centsToInput, conSigno, sinCeros, nombreMes, sumarMes } from '../format.js';
import { h, abrirModal, toast } from '../ui.js';
import { icono } from '../iconos.js';
import { cuentaTipoRecibos, mesEmpezado, repartoNomina, teQuedan } from '../calculos.js';

const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const sinEuro = (texto) => texto.replace(/\s*€/, '');

/** "Trade Republic", "Trade Republic y Naranja" o "A, B y C" */
const enLista = (nombres) => nombres.join(', ').replace(/, ([^,]*)$/, ' y $1');

/**
 * Reparto de la nómina de un mes, a pantalla completa: nómina, ahorro y recibos (propuestos con los del
 * mes anterior) y lo que queda para gastar, contando lo que sobró del mes anterior. Guardarlo empieza el mes.
 */
export function repartirNomina(ym) {
  const s = store.get();
  const empezado = mesEmpezado(s, ym);
  const { sobro } = teQuedan(s, ym);
  const datos = { nomina: 0, ahorro: 0, imagin: 0, ajuste: 0, ...repartoNomina(s, ym) }; // NaN si lo escrito no vale
  const conAjuste = datos.ajuste !== 0;
  let resta = datos.ajuste < 0; // el teclado del iPhone no tiene el signo menos: se cambia con un botón

  const recibos = cuentaTipoRecibos(s);
  const ahorros = s.cuentas.filter((c) => ['ahorro', 'objetivo'].includes(c.tipo)).map((c) => c.nombre);

  /** Importe que se cambia al tocarlo. */
  function importe(clave, etiqueta, formato) {
    const mostrar = () => sinEuro(formato(Math.abs(datos[clave])));
    const caja = h('span', { class: 'ajustado' });
    const ajustar = () => { caja.dataset.texto = input.value || '0'; };
    const input = h('input', {
      type: 'text', id: `cobro-${clave}`, inputmode: 'decimal', autocomplete: 'off', maxlength: 10, placeholder: '0', 'aria-label': etiqueta,
      value: mostrar(),
      onfocus: () => {
        if (!Number.isNaN(datos[clave])) input.value = datos[clave] ? centsToInput(Math.abs(datos[clave])) : '';
        ajustar();
        input.select();
      },
      oninput: () => {
        const texto = input.value.trim().replace(/,$/, '');
        const v = texto ? parseEuros(texto) : 0;
        datos[clave] = clave === 'ajuste' && resta ? -v : v;
        input.toggleAttribute('aria-invalid', Number.isNaN(v));
        ajustar();
        pintar();
      },
      onblur: () => {
        if (!Number.isNaN(datos[clave])) input.value = mostrar();
        ajustar();
      },
    });
    caja.append(input);
    ajustar();
    return h('span', { class: 'cobro-importe' }, caja, h('span', { 'aria-hidden': 'true' }, '€'));
  }

  const signo = h('button', { class: 'cobro-signo', type: 'button', onclick: () => { resta = !resta; datos.ajuste = -datos.ajuste; pintar(); } });
  const bloqueAhorro = h('label', { class: 'cobro-bloque cobro-ahorro' },
    h('span', null, 'Ahorro', ahorros.length > 0 && h('small', null, enLista(ahorros))), importe('ahorro', 'Ahorro', sinCeros));
  const bloqueRecibos = h('label', { class: 'cobro-bloque cobro-recibos' },
    h('span', null, 'Recibos', h('small', null, `${recibos ? `${recibos.nombre}, ` : ''}para ${nombreMes(sumarMes(ym, 1))}`)), importe('imagin', 'Recibos', sinCeros));
  const total = h('strong', { 'aria-live': 'polite' });
  const bloqueGastar = h('div', { class: 'cobro-bloque cobro-gastar' }, h('span', null, 'Para gastar'), total);
  const boton = h('button', { class: 'btn btn-block', type: 'submit' }, empezado ? 'Guardar' : `Empezar ${nombreMes(ym)}`);

  function pintar() {
    const v = datos.nomina - datos.ahorro - datos.imagin + datos.ajuste + sobro;
    signo.replaceChildren(icono(resta ? 'menos' : 'mas'));
    signo.setAttribute('aria-label', resta ? 'El ajuste resta. Cambiar a sumar' : 'El ajuste suma. Cambiar a restar');
    boton.disabled = Number.isNaN(v) || !(datos.nomina > 0);
    if (Number.isNaN(v)) return total.replaceChildren('—');
    const { entero, resto } = partesEuro(Math.abs(v));
    const signoTotal = v < 0 ? '−' : '';
    total.classList.toggle('larga', entero.length > 5);
    // Con céntimos, van más pequeños, como en Inicio.
    if (v % 100) total.replaceChildren(signoTotal + entero, h('small', null, resto));
    else total.replaceChildren(sinCeros(v));
    for (const [bloque, valor] of [[bloqueAhorro, datos.ahorro], [bloqueRecibos, datos.imagin], [bloqueGastar, v]]) {
      bloque.style.flexGrow = String(Math.max(1, valor));
    }
  }

  pintar();
  abrirModal(`Reparte la nómina de ${nombreMes(ym)}`, (cerrar) => h('form', {
    class: 'cobro',
    novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      if (boton.disabled) return;
      store.update((st) => { st.paraGastar[ym] = { nomina: datos.nomina, ahorro: datos.ahorro, imagin: datos.imagin, ajuste: datos.ajuste || 0 }; });
      cerrar();
      toast(empezado ? 'Guardado' : `${mayuscula(nombreMes(ym))} empezado`);
    },
  },
    h('button', { class: 'cobro-volver', type: 'button', onclick: cerrar }, icono('izquierda'), 'Inicio'),
    h('h2', null, `Reparte la nómina de ${nombreMes(ym)}`),
    h('label', { class: 'cobro-fila cobro-nomina' }, h('span', null, 'Nómina'), importe('nomina', 'Nómina', euros)),
    h('div', { class: 'cobro-bloques' }, bloqueAhorro, bloqueRecibos, bloqueGastar),
    h('div', { class: 'cobro-filas' },
      h('div', { class: 'cobro-fila' }, h('span', null, `Sobró de ${nombreMes(sumarMes(ym, -1))}`), h('span', { class: 'num' }, conSigno(sobro))),
      conAjuste && h('div', { class: 'cobro-fila' }, h('span', null, 'Ajuste'), signo, importe('ajuste', 'Ajuste', euros))),
    h('div', { class: 'cobro-pie' }, boton)), { pantalla: true });
}
