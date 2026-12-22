import { store, uid } from '../store.js';
import { euros, parseEuros, hoyISO, isoDe, mesActual, etiquetaDia } from '../format.js';
import { h, anadir, abrirModal, confirmar, toast, campo, inputEuro, dinero, chip } from '../ui.js';
import { icono } from '../iconos.js';
import { mesSeleccionado, selectorMes, irAMes } from '../mes.js';
import { ponerRegla } from '../atajo.js';
import { calcularRedondeo, categoriasDeTipo, gastosDelMes, mesDe, cuentaDiaria } from '../calculos.js';

let ultimaCategoria = null;
let ultimaFecha = null; // se mantiene entre gastos (para apuntar la semana de golpe)

export default {
  id: 'gastos',
  titulo: 'Gastos',
  render(el) {
    const s = store.get();
    const mes = mesSeleccionado();
    // Más recientes primero (a igual fecha, el último añadido arriba)
    const delMes = gastosDelMes(s, mes).reverse().sort((a, b) => b.fecha.localeCompare(a.fecha));
    const porId = new Map(s.categorias.map((c) => [c.id, c]));
    const cuentas = new Map(s.cuentas.map((c) => [c.id, c]));
    cuentas.delete(cuentaDiaria(s)?.id); // solo se marca lo que no sale de ING

    anadir(el,
      selectorMes(),
      porRevisar(s, porId, cuentas),
      listaGastos(delMes, porId, cuentas));
  },
};

/** Gastos del mes agrupados por día (más recientes primero). */
function listaGastos(gastos, porId, cuentas) {
  if (!gastos.length) {
    return h('button', { class: 'vacio-accion', type: 'button', onclick: () => formGasto() },
      h('strong', null, 'Aún no hay gastos este mes'),
      h('span', null, 'Apunta aquí lo que vayas gastando: compra, comidas fuera, gasolina…'));
  }
  const grupos = new Map();
  for (const g of gastos) {
    if (!grupos.has(g.fecha)) grupos.set(g.fecha, []);
    grupos.get(g.fecha).push(g);
  }
  return h('section', { class: 'card lista-dias' },
    [...grupos].map(([fecha, lista]) => [
      h('h3', { class: 'dia' }, etiquetaDia(fecha)),
      h('ul', { class: 'list' }, lista.map((g) => filaGasto(g, porId.get(g.categoriaId), cuentas.get(g.cuentaId)))),
    ]));
}

/** Gastos de Apple Pay sin categoría reconocida (de cualquier mes). Se tocan para elegirla. */
function porRevisar(s, porId, cuentas) {
  const lista = s.gastos.filter((g) => g.revisar).sort((a, b) => b.fecha.localeCompare(a.fecha));
  if (!lista.length) return null;
  return [
    h('div', { class: 'seccion-titulo' }, h('h2', null, `Por revisar (${lista.length})`)),
    h('section', { class: 'card por-revisar' },
      h('p', { class: 'empty' }, 'Pagos con Apple Pay de comercios que la app no reconoce. Toca uno para elegir su categoría.'),
      h('ul', { class: 'list' }, lista.map((g) => filaGasto(g, porId.get(g.categoriaId), cuentas.get(g.cuentaId), true)))),
  ];
}

function filaGasto(g, cat, cuenta, conFecha = false) {
  const sub = [conFecha && etiquetaDia(g.fecha), cuenta && `${cuenta.emoji} ${cuenta.nombre} · no resta`].filter(Boolean).join(' · ');
  const info = [
    h('span', { class: 'row-info' },
      h('span', { class: 'row-title' }, g.nota || cat?.nombre || 'Gasto'),
      h('span', { class: 'row-etiquetas' },
        chip(cat),
        g.auto && h('span', { class: 'marca-auto', title: 'Apuntado solo con Apple Pay' }, '📲 Apple Pay'),
        g.revisar && h('span', { class: 'marca-revisar' }, 'Por revisar')),
      sub && h('span', { class: 'row-sub' }, sub)),
    h('span', { class: 'row-end' },
      dinero(g.importe)),
  ];
  // Los automáticos se pueden tocar para cambiar la categoría.
  return h('li', { class: 'row' },
    g.auto
      ? h('button', { class: 'row-main', type: 'button', 'aria-label': `${g.nota}: elegir categoría`, onclick: () => elegirCategoria(g) }, info)
      : h('div', { class: 'row-main' }, info),
    h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'Borrar gasto', onclick: () => borrarGasto(g) }, icono('papelera')));
}

/** Elegir la categoría de un gasto automático y, si se quiere, recordarla para ese comercio. */
function elegirCategoria(g) {
  const categorias = categoriasDeTipo(store.get(), 'gasto');
  if (!categorias.length) return toast('Primero crea una categoría en Ajustes');
  abrirModal(g.revisar ? 'Por revisar' : 'Cambiar categoría', (cerrar) => {
    const seleccion = categorias.some((c) => c.id === g.categoriaId) ? g.categoriaId : categorias[0].id;
    const categoria = h('select', null,
      categorias.map((c) => h('option', { value: c.id, selected: c.id === seleccion }, `${c.emoji} ${c.nombre}`)));
    const palabra = h('input', { type: 'text', maxlength: 40, autocomplete: 'off', value: (g.nota || '').toLowerCase() });
    const recordar = h('input', { type: 'checkbox', checked: !!g.revisar });
    palabra.disabled = !recordar.checked;
    recordar.addEventListener('change', () => { palabra.disabled = !recordar.checked; });
    return h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const p = palabra.value.trim();
        if (recordar.checked && !p) return toast('Escribe la palabra del comercio');
        let otros = 0;
        store.update((st) => {
          const x = st.gastos.find((y) => y.id === g.id);
          if (x) {
            x.categoriaId = categoria.value;
            delete x.revisar;
          }
          if (recordar.checked) otros = ponerRegla(st, p, categoria.value);
        });
        cerrar();
        toast(otros ? `Guardado · ${otros} más con la misma categoría` : 'Guardado');
      },
    },
      h('p', { class: 'modal-text' }, `${g.nota} · ${euros(g.importe)} · ${etiquetaDia(g.fecha)}`),
      campo('Categoría', categoria, 'revisar-categoria'),
      h('label', { class: 'check' }, recordar, 'Recordarlo para los próximos pagos en este comercio'),
      campo('Palabra del comercio', palabra, 'revisar-palabra'),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar')));
  });
}

async function borrarGasto(g) {
  if (!(await confirmar(`¿Borrar el gasto de ${euros(g.importe)}?`, { ok: 'Borrar', peligro: true }))) return;
  store.update((s) => { s.gastos = s.gastos.filter((x) => x.id !== g.id); });
  toast('Gasto borrado');
}

const INICIAL_DIA = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

/** Últimos 7 días, del más antiguo a hoy: [{ iso, inicial, dia }] */
function ultimos7Dias() {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return { iso: isoDe(d), inicial: INICIAL_DIA[d.getDay()], dia: d.getDate() };
  });
}

/**
 * Píldoras con los últimos 7 días y "Otro día".
 * "Otro día" lleva encima un campo de fecha transparente: al tocarlo se abre el calendario
 * del propio móvil. Las píldoras se crean una vez y solo se actualizan (no se rehacen),
 * para no cerrar el calendario mientras se usa.
 */
export function selectorDia(inicial, alCambiar) {
  let elegida = inicial;
  const dias = ultimos7Dias();
  const hoy = hoyISO();

  const botones = dias.map((d) => h('button', {
    class: 'dia-pildora',
    type: 'button',
    role: 'radio',
    'aria-label': d.iso === hoy ? `Hoy, ${etiquetaDia(d.iso)}` : etiquetaDia(d.iso),
    onclick: () => elegir(d.iso),
  }, h('small', null, d.iso === hoy ? 'Hoy' : d.inicial), h('strong', null, d.dia)));

  const otroArriba = h('small', null, 'Otro');
  const otroAbajo = h('strong', null, 'día');
  const calendario = h('input', {
    type: 'date',
    class: 'dia-calendario',
    'aria-label': 'Otro día',
    value: elegida,
    // En ordenador el campo no abre el calendario con un clic normal: se pide explícitamente.
    onclick: (e) => { try { e.target.showPicker(); } catch { /* el móvil ya lo abre solo */ } },
    onchange: (e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) elegir(e.target.value, false); },
  });
  const otro = h('label', { class: 'dia-pildora dia-otro' }, otroArriba, otroAbajo, calendario);

  function elegir(iso, actualizarCampo = true) {
    elegida = iso;
    if (actualizarCampo) calendario.value = iso;
    pintar();
    alCambiar(iso);
  }

  function pintar() {
    const enLista = dias.some((d) => d.iso === elegida);
    botones.forEach((b, i) => {
      const activa = dias[i].iso === elegida;
      b.classList.toggle('activa', activa);
      b.setAttribute('aria-checked', activa ? 'true' : 'false');
    });
    otro.classList.toggle('activa', !enLista);
    if (enLista) {
      otroArriba.textContent = 'Otro';
      otroAbajo.textContent = 'día';
    } else {
      const [, m, d] = elegida.split('-');
      otroArriba.textContent = 'Día';
      otroAbajo.textContent = `${Number(d)}/${Number(m)}`;
    }
  }

  pintar();
  return h('div', { class: 'dias', role: 'radiogroup', 'aria-label': 'Fecha del gasto' }, botones, otro);
}

/** Formulario de gasto. Por defecto sale de ING. */
export function formGasto() {
  const s = store.get();
  const categorias = categoriasDeTipo(s, 'gasto');
  if (!categorias.length) return toast('Primero crea una categoría en Ajustes');
  const diaria = cuentaDiaria(s)?.id;
  const { redondeoING, multiplicadorING: mult } = s.ajustes;

  const mes = mesSeleccionado();
  // La fecha elegida se mantiene para el siguiente gasto.
  let fecha = ultimaFecha ?? (mes === mesActual() ? hoyISO() : `${mes}-01`);
  let anadidos = 0;
  let sumaAnadidos = 0;

  abrirModal('Añadir gasto', (cerrar) => {
    const importe = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00' });
    const seleccion = categorias.some((c) => c.id === ultimaCategoria) ? ultimaCategoria : categorias[0].id;
    const categoria = h('select', null,
      categorias.map((c) => h('option', { value: c.id, selected: c.id === seleccion }, `${c.emoji} ${c.nombre}`)));
    const cuenta = h('select', null,
      s.cuentas.map((c) => h('option', { value: c.id, selected: c.id === diaria }, c.emoji + ' ' + c.nombre)));
    const nota = h('input', { type: 'text', maxlength: 80, autocomplete: 'off', placeholder: 'Opcional' });
    const resumen = h('p', { class: 'anadidos', 'aria-live': 'polite', hidden: true });
    const btnCerrar = h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar');

    const dias = selectorDia(fecha, (iso) => { fecha = iso; ultimaFecha = iso; });

    const form = h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const otro = e.submitter?.value === 'otro';
        const imp = parseEuros(importe.value);
        if (!fecha) return toast('Elige un día');
        if (!(imp > 0)) return toast('Importe no válido');
        // El redondeo no se muestra, pero se sigue guardando si estaba activado.
        const ing = redondeoING && cuenta.value === diaria;
        const gasto = {
          id: uid('g'),
          fecha,
          importe: imp,
          categoriaId: categoria.value,
          cuentaId: cuenta.value,
          nota: nota.value.trim(),
          ing,
          redondeo: ing ? calcularRedondeo(imp, mult) : 0,
        };
        ultimaCategoria = gasto.categoriaId;
        ultimaFecha = fecha;
        store.update((st) => { st.gastos.push(gasto); });
        if (mesDe(gasto.fecha) !== mesSeleccionado()) irAMes(mesDe(gasto.fecha));

        if (!otro) {
          cerrar();
          toast('Gasto añadido');
          return;
        }
        // Queda abierto con la misma fecha y categoría para el siguiente.
        anadidos++;
        sumaAnadidos += imp;
        resumen.hidden = false;
        btnCerrar.textContent = 'Terminar';
        resumen.textContent = `✓ ${anadidos} ${anadidos === 1 ? 'gasto añadido' : 'gastos añadidos'} · ${euros(sumaAnadidos)}`;
        importe.value = '';
        nota.value = '';
        importe.focus();
        toast(`Añadido: ${euros(imp)} · ${etiquetaDia(fecha)}`);
      },
    },
      resumen,
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Día'), dias),
      campo('Importe', inputEuro(importe, true), 'gasto-importe'),
      campo('Categoría', categoria, 'gasto-categoria'),
      campo('Pagado desde', cuenta, 'gasto-cuenta'),
      campo('Nota', nota, 'gasto-nota'),
      h('div', { class: 'form-actions' },
        btnCerrar,
        h('button', { class: 'btn btn-primary', type: 'submit', value: 'guardar' }, 'Guardar')),
      h('button', { class: 'btn btn-block btn-otro', type: 'submit', value: 'otro' }, icono('mas'), 'Guardar y añadir otro'));
    return form;
  });
}
