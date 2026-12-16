import { store, uid, CUENTA_ING } from '../store.js';
import { euros, eurosCorto, parseEuros, numero, hoyISO, isoDe, mesActual, sumarMes, inicialMes, mesLabel, mesCorto, etiquetaDia, fechaCorta } from '../format.js';
import { h, anadir, abrirModal, confirmar, toast, campo, inputEuro, dinero, chip } from '../ui.js';
import { icono, anillo } from '../iconos.js';
import { mesSeleccionado, selectorMes, irAMes } from '../mes.js';
import { refrescar } from '../router.js';
import { filaTransferencia, formTransferencia } from './transferencias.js';
import { ponerRegla } from '../atajo.js';
import { calcularRedondeo, categoriasDeTipo, gastosDelMes, gastadoPorCategoria, redondeoDelMes, mesDe, sumar, repartoMes, importeCat, totalPorTipo, totalFijos, gastadoMes, gastadoHastaDia, dineroLibre } from '../calculos.js';

// Filtro de la lista de movimientos (se mantiene al cambiar de mes o de apartado).
const FILTROS = { todos: 'Todos', gastos: 'Gastos', ingresos: 'Ingresos', transferencias: 'Transferencias' };
let filtro = 'todos';

let ultimaCategoria = null;
let ultimaFecha = null; // se mantiene entre gastos (para apuntar la semana de golpe)

const CERCA = 0.8; // a partir de aquí el presupuesto se pinta en naranja y sale un aviso

export default {
  id: 'gastos',
  titulo: 'Movimientos',
  render(el) {
    const s = store.get();
    const mes = mesSeleccionado();
    const rep = repartoMes(s, mes);
    // Más recientes primero (a igual fecha, el último añadido arriba)
    const delMes = gastosDelMes(s, mes).reverse().sort((a, b) => b.fecha.localeCompare(a.fecha));
    const gastado = gastadoPorCategoria(delMes, rep.fijos);
    const categorias = categoriasDeTipo(s, 'gasto');
    const porId = new Map(s.categorias.map((c) => [c.id, c]));
    const cuentas = s.cuentas.length > 1 ? new Map(s.cuentas.map((c) => [c.id, c])) : null;
    const redondeo = redondeoDelMes(s, mes);
    const comparar = comparacion(s, mes);

    anadir(el,
      selectorMes(),

      cabecera(s, mes, delMes),

      porRevisar(s, porId, cuentas),

      (s.ajustes.redondeoING || redondeo > 0) &&
        h('section', { class: 'card redondeo-banner' },
          h('span', null, 'Redondeo ING este mes'),
          dinero(redondeo, 'medio')),

      categorias.length > 0 && [
        h('div', { class: 'seccion-titulo' }, h('h2', null, 'Presupuestos'), h('a', { class: 'link', href: '#nomina' }, 'Categorías ›')),
        avisos(categorias, rep, gastado),
        h('section', { class: 'card' },
          h('div', { class: 'circulos' }, categorias.map((c) => circulo(c, importeCat(rep, c.id), gastado.get(c.id) || 0, comparar)))),
      ],

      h('div', { class: 'seccion-titulo' }, h('h2', null, 'Gasto por mes')),
      porMes(s, mes),

      h('div', { class: 'seccion-titulo' }, h('h2', null, 'Movimientos del mes')),
      selectorFiltro(),
      listaMovimientos(s, mes, delMes, porId, cuentas),
    );
  },
};

/**
 * Dinero libre para gastar: nómina − fijos (provisión del mes siguiente) − ahorro previsto − variables.
 * Debajo, el ritmo de gasto frente a lo disponible.
 */
function cabecera(s, mes, gastos) {
  const dl = dineroLibre(s, mes);
  const mesSig = mesLabel(sumarMes(mes, 1)).split(' ')[0].toLowerCase();
  return h('section', { class: `card hero centrado${dl.libre < 0 ? ' estado-error' : ''}` },
    h('span', { class: 'mini-label' }, 'Libre para gastar'),
    h('div', { class: 'hero-cifra' },
      dinero(Math.abs(dl.libre), 'grande'),
      h('span', { class: 'hero-nota' }, dl.libre < 0 ? 'de más' : 'te quedan')),
    h('div', { class: 'hero-sub' }, `de ${euros(dl.disponible)} disponibles este mes`),
    h('div', { class: 'metricas metricas-4' },
      h('div', { class: 'metrica' }, h('span', null, 'Nómina'), dinero(dl.nomina)),
      h('div', { class: 'metrica' }, h('span', null, `Fijos ${mesSig}`), dinero(dl.fijos)),
      h('div', { class: 'metrica' }, h('span', null, 'Ahorro'), dinero(dl.ahorro)),
      h('div', { class: 'metrica' }, h('span', null, 'Variables'), dinero(dl.variables))),
    ritmo(mes, Math.max(0, dl.disponible), gastos));
}

/**
 * Línea del gasto variable acumulado frente al ritmo ideal
 * (repartir lo disponible tras los fijos a partes iguales en el mes).
 */
function ritmo(ym, disponible, gastos) {
  const [y, m] = ym.split('-').map(Number);
  const dias = new Date(y, m, 0).getDate();
  const hoy = hoyISO();
  const hasta = ym < mesDe(hoy) ? dias : ym === mesDe(hoy) ? Number(hoy.slice(8)) : 0;
  if (!hasta || !(disponible > 0)) return null;

  const porDia = new Array(dias + 1).fill(0);
  for (const g of gastos) porDia[Number(g.fecha.slice(8))] += g.importe;
  const acumulado = [0];
  for (let d = 1; d <= hasta; d++) acumulado.push(acumulado[d - 1] + porDia[d]);

  const total = acumulado[hasta];
  const ideal = (disponible * hasta) / dias;
  const max = Math.max(disponible, total) * 1.08;
  const W = 300;
  const H = 110;
  const x = (d) => ((d / dias) * W).toFixed(1);
  const yv = (v) => (H - (v / max) * H).toFixed(1);
  const puntos = acumulado.map((v, d) => `${x(d)},${yv(v)}`).join(' ');
  const diferencia = ideal - total;

  const t = document.createElement('template');
  t.innerHTML = `<svg class="ritmo-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">` +
    `<line class="ritmo-ideal" x1="0" y1="${H}" x2="${W}" y2="${yv(disponible)}" vector-effect="non-scaling-stroke"/>` +
    `<polyline class="ritmo-area" points="0,${H} ${puntos} ${x(hasta)},${H}"/>` +
    `<polyline class="ritmo-linea" points="${puntos}" vector-effect="non-scaling-stroke"/></svg>`;
  const svg = t.content.firstChild;

  const punto = h('span', { class: 'ritmo-punto', style: `left:${x(hasta) / W * 100}%;top:${yv(total) / H * 100}%` });
  const etiqueta = h('span', { class: `ritmo-etiqueta ${diferencia >= 0 ? 'bien' : 'mal'}${hasta / dias < 0.5 ? ' derecha' : ''}`, style: `left:${x(hasta) / W * 100}%;top:${yv(total) / H * 100}%` },
    `${euros(Math.abs(diferencia))} ${diferencia >= 0 ? 'por debajo' : 'por encima'}`);

  return h('div', {
    class: `ritmo ${diferencia >= 0 ? 'bien' : 'mal'}`,
    role: 'img',
    'aria-label': `Llevas ${euros(total)} en gastos variables; al ritmo ideal llevarías ${euros(ideal)}`,
  }, svg, punto, etiqueta);
}

/** Avisos de las categorías que llegan al 80 % de su presupuesto (naranja) o lo pasan (rojo). */
function avisos(categorias, rep, gastado) {
  const lista = categorias
    .map((c) => ({ c, pres: importeCat(rep, c.id), gas: gastado.get(c.id) || 0 }))
    .filter(({ pres, gas }) => gas > 0 && (gas > pres || gas >= pres * CERCA))
    .map((x) => ({ ...x, pasado: x.gas > x.pres }))
    .sort((a, b) => b.pasado - a.pasado || b.gas / (b.pres || 1) - a.gas / (a.pres || 1));
  if (!lista.length) return null;

  return h('ul', { class: 'avisos' }, lista.map(({ c, pres, gas, pasado }) => {
    const texto = !pres
      ? `${euros(gas)} sin presupuesto`
      : pasado
        ? `Te has pasado ${euros(gas - pres)} (${Math.round((gas / pres) * 100)} %)`
        : `Llevas el ${Math.floor((gas / pres) * 100)} %. Quedan ${euros(pres - gas)}`;
    return h('li', { class: `aviso ${pasado ? 'mal' : 'cerca'}` },
      h('span', { class: 'aviso-emoji', 'aria-hidden': 'true' }, c.emoji),
      h('span', null, h('strong', null, c.nombre), h('span', null, texto)));
  }));
}

/**
 * Datos para comparar cada categoría con el mes anterior a la misma fecha.
 * Mes en curso: hasta hoy. Mes pasado: el mes entero. Mes futuro o mes anterior sin datos: no se compara.
 */
function comparacion(s, ym) {
  const hoy = hoyISO();
  const dia = ym === mesDe(hoy) ? Number(hoy.slice(8)) : ym < mesDe(hoy) ? 31 : 0;
  const anterior = sumarMes(ym, -1);
  if (!dia || !(gastadoMes(s, anterior) > 0)) return null;
  return { anterior, ahora: gastadoHastaDia(s, ym, dia), antes: gastadoHastaDia(s, anterior, dia) };
}

/** "+12 € vs nov" (rojo si llevas más, verde si menos). */
function versus(cat, comp) {
  const dif = Math.round(((comp.ahora.get(cat.id) || 0) - (comp.antes.get(cat.id) || 0)) / 100) * 100;
  const mes = mesLabel(comp.anterior).split(' ')[0].toLowerCase();
  const leer = dif === 0 ? `Igual que en ${mes} a la misma fecha` : `${euros(Math.abs(dif))} ${dif > 0 ? 'más' : 'menos'} que en ${mes} a la misma fecha`;
  return h('span', { class: `circulo-vs ${dif > 0 ? 'mal' : dif < 0 ? 'bien' : ''}`, title: leer, 'aria-label': leer },
    dif === 0 ? '=' : `${dif > 0 ? '+' : '−'}${eurosCorto(Math.abs(dif))} €`,
    ` vs ${mesCorto(comp.anterior)}`);
}

/** Círculo de presupuesto de una categoría: verde, naranja (cerca) o rojo (te pasas). */
function circulo(cat, presupuesto, gastado, comp) {
  const p = presupuesto > 0 ? gastado / presupuesto : gastado > 0 ? 1 : 0;
  const estado = gastado > presupuesto ? 'mal' : p >= CERCA ? 'cerca' : 'bien';
  const resto = presupuesto - gastado;
  const caja = h('div', {
    class: `circulo ${estado}`,
    role: 'img',
    'aria-label': `${cat.nombre}: ${euros(gastado)} de ${euros(presupuesto)}`,
  },
    h('div', { class: 'circulo-anillo' },
      anillo(p, { grosor: 9 }),
      h('span', { class: 'circulo-emoji', 'aria-hidden': 'true' }, cat.emoji)),
    h('strong', { class: 'circulo-importe num' }, `${eurosCorto(Math.abs(resto))} €`),
    h('span', { class: 'circulo-nota' }, resto < 0 ? 'de más' : 'restan'),
    h('span', { class: 'circulo-nombre' }, cat.nombre),
    comp && versus(cat, comp));
  caja.style.setProperty('--cat', cat.color);
  return caja;
}

/** Barras con el gasto total (fijos + variables) de los 12 meses hasta el elegido. */
function porMes(s, ym) {
  const meses = Array.from({ length: 12 }, (_, i) => sumarMes(ym, i - 11));
  const datos = meses.map((m) => ({ m, v: gastadoMes(s, m), tope: totalPorTipo(s, repartoMes(s, m), 'gasto') }));
  const actual = datos[datos.length - 1];
  const max = Math.max(...datos.map((d) => d.v), actual.tope) * 1.1;
  if (!(max > 0)) return h('section', { class: 'card' }, h('p', { class: 'empty' }, 'Todavía no hay gastos.'));

  const lineaTop = 100 - (actual.tope / max) * 100;
  return h('section', { class: 'card' },
    h('div', { class: 'meses-cabecera' },
      h('div', null, h('span', { class: 'mini-label' }, `Gastado en ${mesLabel(ym)}`), dinero(actual.v, 'medio')),
      actual.tope > 0 && h('span', { class: `meses-dif ${actual.v > actual.tope ? 'mal' : 'bien'}` },
        `${euros(Math.abs(actual.tope - actual.v))} ${actual.v > actual.tope ? 'de más' : 'por debajo'}`)),
    h('div', { class: 'barras-mes' },
      actual.tope > 0 && h('div', { class: 'linea-tope', style: `top:calc((100% - 20px) * ${(lineaTop / 100).toFixed(4)})` },
        h('span', { class: 'num' }, eurosCorto(actual.tope))),
      datos.map((d) =>
        h('button', {
          class: `barra-mes ${d.tope > 0 && d.v > d.tope ? 'mal' : 'bien'}${d.m === ym ? ' actual' : ''}`,
          type: 'button',
          title: `${mesLabel(d.m)}: ${euros(d.v)}`,
          'aria-label': `${mesLabel(d.m)}: ${euros(d.v)}`,
          onclick: () => irAMes(d.m),
        },
          h('span', { class: 'barra-mes-pista' }, h('span', { style: `height:${Math.max(d.v ? 3 : 0, (d.v / max) * 100)}%` })),
          h('span', { class: 'barra-mes-eje' }, inicialMes(d.m))))));
}

function selectorFiltro() {
  return h('div', { class: 'segmented filtro-mov', role: 'radiogroup', 'aria-label': 'Qué movimientos ver' },
    Object.entries(FILTROS).map(([id, texto]) =>
      h('label', null,
        h('input', { type: 'radio', name: 'filtro-mov', value: id, checked: id === filtro, onchange: () => { filtro = id; refrescar(); } }),
        h('span', null, texto))));
}

const nombreCuenta = (c) => (c ? `${c.emoji} ${c.nombre}` : 'Cuenta borrada');

/** Gastos, ingresos y transferencias del mes, agrupados por día (más recientes primero). */
function listaMovimientos(s, mes, gastos, porId, cuentas) {
  const porCuenta = new Map(s.cuentas.map((c) => [c.id, c]));
  const ver = (tipo) => filtro === 'todos' || filtro === tipo;
  // Del último añadido al primero; luego por fecha (el orden se mantiene dentro del mismo día).
  const recientes = (lista) => lista.filter((x) => mesDe(x.fecha) === mes).reverse();
  const items = [
    ...(ver('gastos') ? gastos.map((g) => ({ fecha: g.fecha, fila: () => filaGasto(g, porId.get(g.categoriaId), cuentas?.get(g.cuentaId)) })) : []),
    // Fijos marcados como pagados este mes (cuentan como gasto de su cuenta).
    ...(ver('gastos') ? recientes(s.pagosFijos).map((p) => ({ fecha: p.fecha, fila: () => filaPagoFijo(p, porCuenta.get(p.cuentaId)) })) : []),
    ...(ver('ingresos') ? recientes(s.ingresos).map((i) => ({ fecha: i.fecha, fila: () => filaIngreso(i, porCuenta.get(i.cuentaId)) })) : []),
    ...(ver('transferencias') ? recientes(s.transferencias).map((t) => ({ fecha: t.fecha, fila: () => filaTransferencia(t, porCuenta) })) : []),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha));

  if (!items.length) {
    const [titulo, texto, accion] = {
      todos: ['Aún no hay movimientos este mes', 'Apunta aquí lo que vayas gastando: compra, comidas fuera, gasolina…', formGasto],
      gastos: ['Aún no hay gastos este mes', 'Apunta aquí lo que vayas gastando: compra, comidas fuera, gasolina…', formGasto],
      ingresos: ['Aún no hay ingresos este mes', 'Apunta el dinero que entra en tus cuentas con el botón +.', null],
      transferencias: ['Aún no hay transferencias este mes', 'Mueve dinero entre tus cuentas: ahorro, recibos, objetivos…', () => formTransferencia()],
    }[filtro];
    return accion
      ? h('button', { class: 'vacio-accion', type: 'button', onclick: accion }, h('strong', null, titulo), h('span', null, texto))
      : h('div', { class: 'vacio-accion' }, h('strong', null, titulo), h('span', null, texto));
  }

  const grupos = new Map();
  for (const it of items) {
    if (!grupos.has(it.fecha)) grupos.set(it.fecha, []);
    grupos.get(it.fecha).push(it);
  }
  return h('section', { class: 'card lista-dias' },
    [...grupos].map(([fecha, lista]) => [
      h('h3', { class: 'dia' }, etiquetaDia(fecha)),
      h('ul', { class: 'list' }, lista.map((it) => it.fila())),
    ]));
}

function filaIngreso(i, cuenta) {
  return h('li', { class: 'row' },
    h('div', { class: 'row-main' },
      h('span', { class: 'row-info' },
        h('span', { class: 'row-title' }, h('span', { 'aria-hidden': 'true' }, '💶'), ' ', i.nota || 'Ingreso'),
        h('span', { class: 'row-sub' }, `Ingreso · ${nombreCuenta(cuenta)}`)),
      h('span', { class: 'row-end positivo' }, h('span', { class: 'num' }, `+${euros(i.importe)}`))),
    h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'Borrar ingreso', onclick: () => borrarIngreso(i) }, icono('papelera')));
}

/** Fijo pagado: se quita desmarcándolo (vuelve a quedar pendiente en Plan → Fijos). */
export function filaPagoFijo(p, cuenta, conFecha = false) {
  return h('li', { class: 'row' },
    h('a', { class: 'row-main', href: '#fijos', 'aria-label': `${p.nombre || 'Gasto fijo'}: ver en Fijos` },
      h('span', { class: 'row-info' },
        h('span', { class: 'row-title' }, h('span', { 'aria-hidden': 'true' }, '🧾'), ' ', p.nombre || 'Gasto fijo'),
        h('span', { class: 'row-sub' }, `${conFecha ? `${etiquetaDia(p.fecha)} · ` : ''}Fijo pagado · ${nombreCuenta(cuenta)}`)),
      h('span', { class: 'row-end' }, h('span', { class: 'num' }, `−${euros(p.importe)}`))),
    h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'Desmarcar como pagado', onclick: () => desmarcarPago(p) }, icono('papelera')));
}

async function desmarcarPago(p) {
  if (!(await confirmar(`¿Desmarcar "${p.nombre || 'este fijo'}" como pagado? Volverá a quedar pendiente y se devuelven ${euros(p.importe)} al saldo.`, { ok: 'Desmarcar' }))) return;
  store.update((s) => { s.pagosFijos = s.pagosFijos.filter((x) => x.id !== p.id); });
  toast('Desmarcado');
}

async function borrarIngreso(i) {
  if (!(await confirmar(`¿Borrar el ingreso de ${euros(i.importe)}?`, { ok: 'Borrar', peligro: true }))) return;
  store.update((s) => { s.ingresos = s.ingresos.filter((x) => x.id !== i.id); });
  toast('Ingreso borrado');
}

/** Gastos de Apple Pay sin categoría reconocida (de cualquier mes). Se tocan para elegirla. */
function porRevisar(s, porId, cuentas) {
  const lista = s.gastos.filter((g) => g.revisar).sort((a, b) => b.fecha.localeCompare(a.fecha));
  if (!lista.length) return null;
  return [
    h('div', { class: 'seccion-titulo' }, h('h2', null, `Por revisar (${lista.length})`)),
    h('section', { class: 'card por-revisar' },
      h('p', { class: 'empty' }, 'Pagos con Apple Pay de comercios que la app no reconoce. Toca uno para elegir su categoría.'),
      h('ul', { class: 'list' }, lista.map((g) => filaGasto(g, porId.get(g.categoriaId), cuentas?.get(g.cuentaId), true)))),
  ];
}

function filaGasto(g, cat, cuenta, conFecha = false) {
  const sub = [conFecha && etiquetaDia(g.fecha), cuenta && `${cuenta.emoji} ${cuenta.nombre}`].filter(Boolean).join(' · ');
  const info = [
    h('span', { class: 'row-info' },
      h('span', { class: 'row-title' }, g.nota || cat?.nombre || 'Gasto'),
      h('span', { class: 'row-etiquetas' },
        chip(cat),
        g.auto && h('span', { class: 'marca-auto', title: 'Apuntado solo con Apple Pay' }, '📲 Apple Pay'),
        g.revisar && h('span', { class: 'marca-revisar' }, 'Por revisar')),
      sub && h('span', { class: 'row-sub' }, sub)),
    h('span', { class: 'row-end' },
      dinero(g.importe),
      g.redondeo > 0 && h('span', { class: 'row-extra num' }, `+${euros(g.redondeo)} ING`)),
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
  if (!categorias.length) return toast('Primero crea una categoría de tipo Gasto');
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

/** Formulario de gasto. Se le puede pasar la cuenta de la que sale (si no, ING). */
export function formGasto(cuentaId) {
  const s = store.get();
  const categorias = categoriasDeTipo(s, 'gasto');
  if (!categorias.length) return toast('Primero crea una categoría de tipo Gasto');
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
    // Por defecto sale de ING (si se borró, de la primera cuenta).
    const cuentaInicial = s.cuentas.some((c) => c.id === cuentaId) ? cuentaId
      : s.cuentas.some((c) => c.id === CUENTA_ING) ? CUENTA_ING : s.cuentas[0]?.id;
    const cuenta = h('select', null,
      s.cuentas.map((c) => h('option', { value: c.id, selected: c.id === cuentaInicial }, c.emoji + ' ' + c.nombre)));
    const nota = h('input', { type: 'text', maxlength: 80, autocomplete: 'off', placeholder: 'Opcional' });
    const resumen = h('p', { class: 'anadidos', 'aria-live': 'polite', hidden: true });
    const btnCerrar = h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar');

    const conING = redondeoING ? h('input', { type: 'checkbox', checked: true }) : null;
    const preview = redondeoING ? h('p', { class: 'redondeo-preview', 'aria-live': 'polite' }) : null;
    const redondeoActual = () => {
      const c = parseEuros(importe.value);
      return conING?.checked && c > 0 ? calcularRedondeo(c, mult) : 0;
    };
    const actualizar = () => {
      if (!preview) return;
      const sufijo = mult !== 1 ? ` (x${numero(mult)})` : '';
      preview.textContent = !conING.checked
        ? 'Sin redondeo'
        : Number.isNaN(parseEuros(importe.value))
          ? `Redondeo: —${sufijo}`
          : `Redondeo: ${euros(redondeoActual())}${sufijo}`;
    };
    importe.addEventListener('input', actualizar);
    conING?.addEventListener('change', actualizar);
    actualizar();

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
        const gasto = {
          id: uid('g'),
          fecha,
          importe: imp,
          categoriaId: categoria.value,
          cuentaId: cuenta.value,
          nota: nota.value.trim(),
          ing: !!conING?.checked,
          redondeo: redondeoActual(),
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
        actualizar();
        importe.focus();
        toast(`Añadido: ${euros(imp)} · ${etiquetaDia(fecha)}`);
      },
    },
      resumen,
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Día'), dias),
      campo('Importe', inputEuro(importe, true), 'gasto-importe'),
      campo('Categoría', categoria, 'gasto-categoria'),
      campo('Cuenta', cuenta, 'gasto-cuenta'),
      campo('Nota', nota, 'gasto-nota'),
      conING && h('label', { class: 'check' }, conING, 'Pagado con ING'),
      preview,
      h('div', { class: 'form-actions' },
        btnCerrar,
        h('button', { class: 'btn btn-primary', type: 'submit', value: 'guardar' }, 'Guardar')),
      h('button', { class: 'btn btn-block btn-otro', type: 'submit', value: 'otro' }, icono('mas'), 'Guardar y añadir otro'));
    return form;
  });
}
