import { store, uid, compartido } from '../store.js';
import { euros, parseEuros, centsToInput, hoyISO, isoDe, mesActual, etiquetaDia, diaDelMes, diaMes, sinSimbolo } from '../format.js';
import { h, anadir, abrirModal, toast } from '../ui.js';
import { icono, iconoCategoria } from '../iconos.js';
import { alCambiarVista, refrescar } from '../router.js';
import { mesSeleccionado, selectorMes, irAMes } from '../mes.js';
import { ponerRegla, normalizar } from '../atajo.js';
import { calcularRedondeo, categoriasDeTipo, gastosDelMes, mesDe, cuentaDiaria, miParte, yaCobrado, meDebenDe, parteIgual, pendientesDeCobro, sumar, teQuedan } from '../calculos.js';
import { cuadrar, textoCuadrado } from './cuadrar.js';

let ultimaCategoria = null;
let ultimaFecha = null; // se mantiene entre gastos (para apuntar la semana de golpe)

// Categoría por la que se filtra la lista (al tocarla en Inicio). SIN_CATEGORIA: los que no tienen.
export const SIN_CATEGORIA = 'sin';
let filtro = null;
let busqueda = null; // texto de la lupa; null: cerrada
const MAX_RESULTADOS = 100;
let vistaAnterior = null;

/** Abre Movimientos enseñando solo una categoría. */
export function verCategoria(id) {
  filtro = id;
  busqueda = null;
  location.hash = '#gastos';
}

// Al salir de Movimientos se quitan el filtro y la búsqueda.
alCambiarVista((v) => {
  if (vistaAnterior === 'gastos' && v.id !== 'gastos') filtro = busqueda = null;
  vistaAnterior = v.id;
});

/** Gastos de un mes, los más recientes primero (a igual fecha, el último añadido arriba). */
export const gastosRecientes = (s, ym) => gastosDelMes(s, ym).reverse().sort((a, b) => b.fecha.localeCompare(a.fecha));

/** Une gastos e ingresos, los más recientes primero (en el mismo día, primero los ingresos). */
const mezclar = (gastos, ingresos) =>
  [...[...ingresos].reverse().map((i) => ({ ...i, ingreso: true })), ...gastos].sort((a, b) => b.fecha.localeCompare(a.fecha));

export default {
  id: 'gastos',
  titulo: 'Movimientos',
  render(el) {
    const s = store.get();
    const mes = mesSeleccionado();
    const delMes = gastosRecientes(s, mes);
    const porId = new Map(s.categorias.map((c) => [c.id, c]));
    const cuentas = new Map(s.cuentas.map((c) => [c.id, c]));
    cuentas.delete(cuentaDiaria(s)?.id); // solo se marca lo que no sale de ING

    // Se cuadra este mes. En otro mes se ve cuál es, y desde ahí se cambia.
    const esteMes = mes === mesActual();
    const sePuedeCuadrar = esteMes && teQuedan(s, mes).importe != null;
    const cuadrado = busqueda == null && sePuedeCuadrar && textoCuadrado();
    const cabecera = h('header', { class: 'cabecera' },
      h('div', null, h('h1', null, 'Movimientos'), cuadrado && h('p', { class: 'cabecera-nota' }, cuadrado)),
      h('div', { class: 'cabecera-acciones' },
        h('button', { class: 'cab-btn', type: 'button', 'aria-label': 'Buscar', 'aria-expanded': busqueda != null ? 'true' : 'false', onclick: alternarBusqueda }, icono('lupa')),
        busqueda == null && (sePuedeCuadrar // la lupa busca en todos los meses
          ? h('button', { class: 'cuadrar-btn', type: 'button', onclick: cuadrar }, 'Cuadrar')
          : selectorMes())));

    if (busqueda != null) {
      anadir(el, cabecera, buscador(s, porId, cuentas));
      return;
    }

    const cat = porId.get(filtro);
    if (filtro && (cat || filtro === SIN_CATEGORIA)) {
      const nombre = cat?.nombre ?? 'Sin categoría';
      const lista = delMes.filter((g) => (cat ? g.categoriaId === filtro : !porId.has(g.categoriaId)));
      anadir(el,
        cabecera,
        h('button', { class: 'filtro', type: 'button', 'aria-label': `Quitar el filtro ${nombre}`, onclick: () => { filtro = null; refrescar(); } },
          nombre, icono('cerrar')),
        lista.length
          ? listaMovimientos(lista, porId, cuentas)
          : h('p', { class: 'empty' }, `Aún no hay gastos de ${nombre} este mes.`));
      return;
    }

    anadir(el,
      cabecera,
      teDeben(s),
      porRevisar(s, porId, cuentas),
      listaMovimientos(mezclar(delMes, s.ingresos.filter((i) => mesDe(i.fecha) === mes)), porId, cuentas));
  },
};

/** Tarjeta "Te deben" con el total pendiente, de cualquier mes. Al tocarla, los gastos por cobrar. */
function teDeben(s) {
  const lista = pendientesDeCobro(s);
  if (!lista.length) return null;
  const total = sumar(lista, meDebenDe);
  return h('button', { class: 'te-deben', type: 'button', onclick: verPendientes },
    h('span', null, `Te deben de ${lista.length} ${lista.length === 1 ? 'gasto' : 'gastos'}`),
    h('strong', { class: 'num' }, euros(total)));
}

/** Los gastos por cobrar. Con uno solo, directamente a ese gasto. */
export function verPendientes() {
  const s = store.get();
  const lista = pendientesDeCobro(s);
  if (lista.length === 1) dividirGasto(lista[0]);
  else if (lista.length) listaPorCobrar(lista, new Map(s.categorias.map((c) => [c.id, c])));
}

function listaPorCobrar(lista, porId) {
  abrirModal('Te deben', (cerrar) => h('ul', { class: 'list' }, lista.map((g) => {
    const cat = porId.get(g.categoriaId);
    const cobrado = yaCobrado(g);
    return h('li', { class: 'row' },
      h('button', { class: 'row-main', type: 'button', onclick: () => { cerrar(); dividirGasto(g); } },
        iconoCategoria(cat),
        h('span', { class: 'row-info' },
          h('span', { class: 'row-title' }, g.nota || cat?.nombre || 'Gasto'),
          h('span', { class: 'row-sub' }, [diaMes(g.fecha), cobrado > 0 && `cobrado ${sinSimbolo(cobrado)}`].filter(Boolean).join(' · '))),
        h('span', { class: 'row-end num te-deben-importe' }, euros(meDebenDe(g)))));
  })));
}

/** Dividir (o anotar lo cobrado de) un gasto ya guardado. */
function dividirGasto(g) {
  formDividir({
    importe: g.importe,
    reparto: repartoDe(g),
    titulo: g.nota,
    categoria: store.get().categorias.find((c) => c.id === g.categoriaId),
    fecha: g.fecha,
    boton: 'Guardar',
    alGuardar: (r) => {
      let existe = false;
      store.update((st) => {
        const x = st.gastos.find((y) => y.id === g.id);
        if (!x) return;
        existe = true;
        ponerReparto(x, r);
      });
      toast(existe ? 'Guardado' : 'Este gasto ya no existe');
    },
  });
}

/* ---------- Buscar ---------- */

function alternarBusqueda() {
  busqueda = busqueda == null ? '' : null;
  filtro = null;
  refrescar();
  document.getElementById('buscar-gasto')?.focus();
}

/** Busca por concepto o categoría en los gastos e ingresos de todos los meses. */
function buscador(s, porId, cuentas) {
  const resultados = h('div', { 'aria-live': 'polite' });
  const campoTexto = h('input', {
    type: 'search', id: 'buscar-gasto', class: 'buscador', autocomplete: 'off', enterkeyhint: 'search', maxlength: 80,
    placeholder: 'Concepto o categoría', 'aria-label': 'Buscar por concepto o categoría', value: busqueda,
    oninput: (e) => { busqueda = e.target.value; pintar(); },
    onkeydown: (e) => {
      if (e.key === 'Enter') e.target.blur(); // esconde el teclado del móvil
      if (e.key === 'Escape') alternarBusqueda();
    },
  });
  function pintar() {
    const q = normalizar(busqueda);
    if (!q) return resultados.replaceChildren();
    const coincide = (x, tipo) => normalizar(x.nota).includes(q) || normalizar(tipo).includes(q);
    const lista = mezclar(
      s.gastos.filter((g) => coincide(g, porId.get(g.categoriaId)?.nombre ?? 'Sin categoría')).reverse(),
      s.ingresos.filter((i) => coincide(i, 'Ingreso')));
    resultados.replaceChildren(...[
      lista.length > MAX_RESULTADOS && h('p', { class: 'empty' }, `Hay ${lista.length}. Estos son los ${MAX_RESULTADOS} más recientes.`),
      lista.length
        ? listaMovimientos(lista.slice(0, MAX_RESULTADOS), porId, cuentas, fechaCompleta)
        : h('p', { class: 'empty' }, `Nada con «${busqueda.trim()}».`),
    ].filter(Boolean));
  }
  pintar();
  return [campoTexto, resultados];
}

/** "Hoy", "Ayer", "Lunes, 18 de enero" y, si es de otro año, también el año. */
const fechaCompleta = (iso) => etiquetaDia(iso) + (iso.slice(0, 4) === hoyISO().slice(0, 4) || etiquetaDia(iso) === 'Ayer' ? '' : ` de ${iso.slice(0, 4)}`);

/** Movimientos agrupados por día (más recientes primero). El total de cada día cuenta solo los gastos, y de ellos mi parte. */
function listaMovimientos(movimientos, porId, cuentas, etiqueta = diaDelMes) {
  if (!movimientos.length) {
    return h('button', { class: 'vacio-accion', type: 'button', onclick: () => formGasto() },
      h('strong', null, 'Aún no hay movimientos este mes'),
      h('span', null, 'Apunta aquí lo que vayas gastando: compra, comidas fuera, gasolina…'));
  }
  const grupos = new Map();
  for (const g of movimientos) {
    if (!grupos.has(g.fecha)) grupos.set(g.fecha, []);
    grupos.get(g.fecha).push(g);
  }
  return h('section', { class: 'lista-dias' },
    [...grupos].map(([fecha, lista]) => {
      const gastos = lista.filter((x) => !x.ingreso);
      return [
        h('div', { class: 'dia' }, h('h2', null, etiqueta(fecha)), gastos.length > 0 && h('span', { class: 'num' }, euros(sumar(gastos, miParte)))),
        h('ul', { class: 'list' }, lista.map((x) => (x.ingreso
          ? filaIngreso(x, cuentas.get(x.cuentaId))
          : filaGasto(x, porId.get(x.categoriaId), cuentas.get(x.cuentaId))))),
      ];
    }));
}

/** Gastos de Apple Pay sin categoría reconocida (de cualquier mes). Se tocan para elegirla. */
function porRevisar(s, porId, cuentas) {
  const lista = s.gastos.filter((g) => g.revisar).sort((a, b) => b.fecha.localeCompare(a.fecha));
  if (!lista.length) return null;
  return [
    h('section', { class: 'card por-revisar' },
      h('div', { class: 'seccion' }, h('h2', null, `Por revisar (${lista.length})`), h('span', { class: 'muted' }, 'Elige su categoría')),
      h('ul', { class: 'list' }, lista.map((g) => filaGasto(g, porId.get(g.categoriaId), cuentas.get(g.cuentaId), true)))),
  ];
}

function filaGasto(g, cat, cuenta, conFecha = false) {
  const sub = [
    conFecha && diaMes(g.fecha),
    cuenta && `${cuenta.nombre}, no resta`,
    g.nota && cat ? cat.nombre : !cat && !conFecha && 'Sin categoría',
    g.auto && 'Apple Pay',
  ].filter(Boolean).join(' · ');
  const info = [
    iconoCategoria(cat),
    h('span', { class: 'row-info' },
      h('span', { class: 'row-title' }, g.nota || cat?.nombre || 'Gasto'),
      sub && h('span', { class: 'row-sub' }, sub)),
    h('span', { class: 'row-end num' }, euros(g.importe),
      g.devuelven > 0 && h('span', { class: 'row-sub' }, `tu parte ${sinSimbolo(miParte(g))}`)),
  ];
  return h('li', { class: 'row' },
    h('button', { class: 'row-main', type: 'button', 'aria-label': `Editar ${g.nota || cat?.nombre || 'gasto'}, ${euros(g.importe)}`, onclick: () => formEditar(g) }, info));
}

function filaIngreso(i, cuenta) {
  const sub = [i.nota && 'Ingreso', cuenta && `${cuenta.nombre}, no suma`].filter(Boolean).join(' · ');
  return h('li', { class: 'row' },
    h('button', { class: 'row-main', type: 'button', 'aria-label': `Editar ingreso ${i.nota}, ${euros(i.importe)}`, onclick: () => hojaMovimiento({ i }) },
      icono('entrada', 'ico-cat'),
      h('span', { class: 'row-info' },
        h('span', { class: 'row-title' }, i.nota || 'Ingreso'),
        sub && h('span', { class: 'row-sub' }, sub)),
      h('span', { class: 'row-end num' }, `+${euros(i.importe)}`)));
}

/* ---------- Añadir y editar un gasto o un ingreso ---------- */

const DIAS_DE_USO = 60; // para ordenar las categorías por las que más se usan
const EN_CUADRICULA = 8; // si hay más, la última casilla es "Más"
const MAX_ENTEROS = 6;

/** Categorías de gasto, las más usadas en los últimos 60 días primero. */
function categoriasPorUso(s) {
  const d = new Date();
  d.setDate(d.getDate() - DIAS_DE_USO);
  const desde = isoDe(d);
  const usos = new Map();
  for (const g of s.gastos) if (g.fecha >= desde) usos.set(g.categoriaId, (usos.get(g.categoriaId) || 0) + 1);
  return categoriasDeTipo(s, 'gasto').sort((a, b) => (usos.get(b.id) || 0) - (usos.get(a.id) || 0));
}

/** Primera palabra del nombre ("Supermercado" no cabe). */
const nombreCorto = (c) => {
  const palabra = c.nombre.trim().split(/\s+/)[0];
  return /^supermercados?$/i.test(palabra) ? 'Súper' : palabra;
};

/** De dónde puede salir un gasto. Con el redondeo activado, ING se separa en tarjeta (con redondeo) y Bizum (sin él). */
function origenes(s) {
  const diaria = cuentaDiaria(s);
  const otras = s.cuentas.filter((c) => c !== diaria).map((c) => ({ cuentaId: c.id, ing: false, texto: c.nombre }));
  if (!diaria) return otras;
  if (!s.ajustes.redondeoING) return [{ cuentaId: diaria.id, ing: false, texto: diaria.nombre }, ...otras];
  return [
    { cuentaId: diaria.id, ing: true, texto: `${diaria.nombre} con tarjeta` },
    { cuentaId: diaria.id, ing: false, texto: `${diaria.nombre} por Bizum` },
    ...otras,
  ];
}

/** Cuentas donde puede entrar un ingreso, ING la primera, y para qué sirve el dinero en cada una. */
function destinos(s) {
  const diaria = cuentaDiaria(s);
  const uso = { diario: 'no suma', recibos: 'recibos', ahorro: 'ahorro', objetivo: 'objetivo' };
  return [diaria, ...s.cuentas.filter((c) => c !== diaria)].filter(Boolean)
    .map((c) => ({ id: c.id, nombre: c.nombre, uso: c === diaria ? 'para gastar' : uso[c.tipo] }));
}

export const formGasto = () => hojaMovimiento();
export const formEditar = (g) => hojaMovimiento({ g });
/** Al cuadrar: un gasto de hoy con lo que falta. Sin redondeo, porque lo que falta en el banco ya lo lleva dentro. */
export const anadirQueFalta = (importe) => hojaMovimiento({ falta: importe });

/** Hoja para añadir un gasto o un ingreso o, si se le pasa uno (g: gasto, i: ingreso), editarlo o borrarlo. */
function hojaMovimiento({ g = null, i = null, falta = 0 } = {}) {
  const original = g ?? i;
  let esIngreso = !!i;
  const s = store.get();
  const categorias = categoriasPorUso(s);
  const actual = g && s.categorias.find((c) => c.id === g.categoriaId);
  // Si su categoría es de otro tipo, se puede dejar como está.
  if (actual && !categorias.includes(actual)) categorias.unshift(actual);
  if (!i && !categorias.length) return toast('Primero crea una categoría en Ajustes');

  const mes = mesSeleccionado();
  const mesInicial = original && mesDe(original.fecha); // g cambia al guardar
  // La fecha elegida se mantiene para el siguiente gasto.
  let fecha = falta ? hoyISO() : original?.fecha ?? ultimaFecha ?? (mes === mesActual() ? hoyISO() : `${mes}-01`);
  let texto = original || falta ? centsToInput(original?.importe ?? falta) : '';
  let categoriaId = g ? actual?.id ?? null : categorias.some((c) => c.id === ultimaCategoria) ? ultimaCategoria : null;
  const opciones = origenes(s);
  let origen = Math.max(0, g ? opciones.findIndex((o) => o.cuentaId === g.cuentaId && (!s.ajustes.redondeoING || o.ing === !!g.ing)) : falta ? opciones.findIndex((o) => !o.ing) : 0);
  const cuentasDestino = destinos(s);
  let destinoId = i?.cuentaId ?? cuentasDestino[0]?.id;
  let reparto = repartoDe(g);
  let desplegadas = false;

  const importe = () => parseEuros(texto.replace(/,$/, '')) || 0;

  /* --- Piezas --- */
  const quedan = h('span', { class: 'num' });
  const cifra = h('p', { class: 'hoja-cifra', 'aria-live': 'polite' });
  const concepto = h('input', {
    type: 'text', class: 'hoja-concepto', id: 'gasto-concepto', maxlength: 80, autocomplete: 'off', enterkeyhint: 'done',
    placeholder: 'Añadir concepto', 'aria-label': 'Concepto', value: original?.nota ?? '',
  });
  const cuadricula = h('div', { class: 'hoja-categorias solo-gasto', role: 'group', 'aria-label': 'Categoría' });
  const origenTexto = h('span');
  const origenSelect = h('select', {
    'aria-label': 'De dónde sale',
    onchange: (e) => { origen = Number(e.target.value); e.target.blur(); pintar(); },
  }, opciones.map((o, i) => h('option', { value: String(i), selected: i === origen }, o.texto)));
  const dividirTexto = h('span');
  const btnGuardar = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => guardar(false) }, 'Guardar');
  const btnOtro = !original && h('button', { class: 'btn solo-gasto', type: 'button', 'data-nativo': true, onclick: () => guardar(true) }, 'Guardar y otro');

  const botonesTipo = [false, true].map((v) => h('button', { type: 'button', onclick: () => { esIngreso = v; pintar(); } }, v ? 'Ingreso' : 'Gasto'));
  const botonesDestino = cuentasDestino.map((c) => h('button', { type: 'button', onclick: () => { destinoId = c.id; pintar(); } },
    h('span', null, c.nombre), h('small', null, c.uso)));

  // Apple Pay: recordar la categoría para ese comercio
  const recordar = h('input', { type: 'checkbox', checked: !!g?.revisar, onchange: () => { palabra.hidden = !recordar.checked; } });
  const palabra = h('input', { type: 'text', id: 'gasto-palabra', maxlength: 40, autocomplete: 'off', 'aria-label': 'Palabra del comercio', value: (g?.nota || '').toLowerCase() });
  palabra.hidden = !recordar.checked;

  /* --- Pintar --- */
  function pintar() {
    const [entero = '', decimales] = texto.split(',');
    const visible = (entero || '0').replace(/\B(?=(\d{3})+$)/g, '.') + (decimales != null ? `,${decimales}` : '');
    cifra.replaceChildren(esIngreso ? `+${visible}` : visible, h('small', null, ' €'));
    cifra.classList.toggle('vacia', !texto);
    cifra.classList.toggle('larga', visible.length > 7);
    cuerpo.classList.toggle('es-ingreso', esIngreso);
    botonesTipo.forEach((b, n) => b.setAttribute('aria-pressed', esIngreso === !!n ? 'true' : 'false'));
    botonesDestino.forEach((b, n) => b.setAttribute('aria-pressed', cuentasDestino[n].id === destinoId ? 'true' : 'false'));

    const resto = teQuedan(store.get(), mesDe(fecha));
    quedan.textContent = resto.importe == null ? '' : `Te quedan ${resto.queda < 0 ? '−' : ''}${euros(Math.abs(resto.queda))}`;
    origenTexto.textContent = opciones[origen]?.texto ?? '';
    if (reparto.personas > 1) reparto.devuelven = importe() - parteIgual(importe(), reparto.personas);
    dividirTexto.textContent = reparto.devuelven > 0 && importe() >= reparto.devuelven ? `Tu parte ${euros(importe() - reparto.devuelven)}` : 'Dividir';
    const listo = importe() > 0 && (esIngreso ? destinoId != null : categoriaId != null);
    btnGuardar.disabled = !listo;
    if (btnOtro) btnOtro.disabled = !listo;
    for (const b of cuadricula.children) if (b.dataset.id) b.setAttribute('aria-pressed', b.dataset.id === categoriaId ? 'true' : 'false');
  }

  function pintarCategorias() {
    let lista = categorias;
    const conMas = !desplegadas && categorias.length > EN_CUADRICULA;
    if (conMas) {
      lista = categorias.slice(0, EN_CUADRICULA - 1);
      const elegida = categorias.find((c) => c.id === categoriaId);
      if (elegida && !lista.includes(elegida)) lista[lista.length - 1] = elegida; // la elegida siempre se ve
    }
    cuadricula.replaceChildren(
      ...lista.map((c) => h('button', {
        class: 'hoja-categoria', type: 'button', 'data-id': c.id, 'aria-label': c.nombre,
        onclick: () => { categoriaId = c.id; pintar(); },
      }, iconoCategoria(c), h('span', null, nombreCorto(c)))),
      ...(conMas ? [h('button', { class: 'hoja-categoria', type: 'button', 'aria-label': 'Ver todas las categorías', onclick: () => { desplegadas = true; pintarCategorias(); pintar(); } },
        icono('abajo'), h('span', null, 'Más'))] : []));
  }

  function pulsar(tecla) {
    if (tecla === 'borrar') texto = texto.slice(0, -1);
    else if (tecla === ',') { if (!texto.includes(',')) texto = `${texto || '0'},`; }
    else {
      const [entero, decimales] = texto.split(',');
      if (decimales != null ? decimales.length >= 2 : entero.length >= MAX_ENTEROS) return;
      texto = texto === '0' ? tecla : texto + tecla;
    }
    pintar();
  }

  function dividir() {
    if (!importe()) return toast('Pon antes el importe');
    formDividir({
      importe: importe(),
      reparto,
      titulo: concepto.value.trim(),
      categoria: categorias.find((c) => c.id === categoriaId),
      fecha,
      boton: 'Listo', // se guarda con el gasto
      alGuardar: (r) => { reparto = r; pintar(); },
    });
  }

  let cerrarHoja;

  function guardarIngreso() {
    const imp = importe();
    if (!(imp > 0) || destinoId == null) return;
    const datos = { fecha, importe: imp, cuentaId: destinoId, nota: concepto.value.trim() };
    let existe = true;
    store.update((st) => {
      if (!i) return st.ingresos.push({ id: uid('i'), ...datos });
      const x = st.ingresos.find((y) => y.id === i.id);
      if (x) Object.assign(x, datos);
      else existe = false;
    });
    cerrarHoja();
    if (!existe) return toast('Este ingreso ya no existe');
    if (mesDe(fecha) !== (mesInicial ?? mesSeleccionado())) irAMes(mesDe(fecha));
    toast(i ? 'Guardado' : 'Ingreso añadido');
  }

  function guardar(otro) {
    if (esIngreso) return guardarIngreso();
    const imp = importe();
    if (!(imp > 0) || categoriaId == null) return;
    const { devuelven } = reparto;
    if (devuelven > imp) return toast('No te pueden devolver más que el importe');
    const o = opciones[origen];
    const nota = concepto.value.trim();
    const p = palabra.value.trim();
    const conRegla = g?.auto && recordar.checked;
    if (conRegla && !p) return toast('Escribe la palabra del comercio');

    if (!g) {
      ultimaCategoria = categoriaId;
      store.update((st) => {
        st.gastos.push({
          id: uid('g'), fecha, importe: imp, categoriaId, cuentaId: o.cuentaId, nota,
          ing: o.ing,
          redondeo: o.ing ? calcularRedondeo(imp, st.ajustes.multiplicadorING) : 0,
          ...compartido(imp, devuelven, false, reparto.cobrado),
        });
      });
      if (mesDe(fecha) !== mesSeleccionado()) irAMes(mesDe(fecha));
      if (!otro) {
        cerrarHoja();
        return toast('Gasto añadido');
      }
      // Sigue abierta con el mismo día, cuenta y categoría.
      texto = '';
      concepto.value = '';
      reparto = repartoDe(null);
      pintar();
      return toast(`Añadido: ${euros(imp)} · ${etiquetaDia(fecha)}`);
    }

    let existe = false;
    let otros = 0;
    store.update((st) => {
      const x = st.gastos.find((y) => y.id === g.id);
      if (!x) return;
      existe = true;
      // Con el redondeo desactivado no se elige tarjeta o Bizum: si la cuenta no cambia, se queda como estaba.
      const ing = !st.ajustes.redondeoING && x.cuentaId === o.cuentaId ? !!x.ing : o.ing;
      if (ing !== !!x.ing || x.importe !== imp) x.redondeo = ing ? calcularRedondeo(imp, st.ajustes.multiplicadorING) : 0;
      Object.assign(x, { importe: imp, fecha, categoriaId, cuentaId: o.cuentaId, nota, ing });
      ponerReparto(x, reparto);
      delete x.revisar;
      if (conRegla) otros = ponerRegla(st, p, categoriaId);
    });
    cerrarHoja();
    if (!existe) return toast('Este gasto ya no existe');
    if (mesDe(fecha) !== mesInicial) irAMes(mesDe(fecha)); // si pasa a otro mes, se enseña ese mes
    toast(otros ? `Guardado · ${otros} más con la misma categoría` : 'Guardado');
  }

  /* --- Teclado del ordenador --- */
  function alTeclear(e) {
    const hoja = cuerpo.closest('.modal-overlay');
    if (!hoja || hoja.parentElement.lastElementChild !== hoja) return; // hay otra ventana encima
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.target !== document.body && !hoja.contains(e.target)) return;
    const enCampo = e.target.matches('input, select');
    if (e.key === 'Enter') {
      if (e.target.closest('[data-nativo], select, input[type="date"], input[type="checkbox"]')) return; // ese botón hace lo suyo
      e.preventDefault();
      if (e.repeat) return;
      // En el móvil, "OK" en el concepto solo esconde el teclado.
      if (enCampo && matchMedia('(pointer: coarse)').matches) return e.target.blur();
      return guardar(false);
    }
    if (enCampo) return;
    const tecla = /^\d$/.test(e.key) ? e.key : e.key === ',' || e.key === '.' ? ',' : e.key === 'Backspace' ? 'borrar' : null;
    if (!tecla) return;
    e.preventDefault();
    pulsar(tecla);
  }

  const cuerpo = h('div', { class: `hoja${g?.auto ? ' con-comercio' : ''}` },
    !original && h('div', { class: 'hoja-tipo', role: 'group', 'aria-label': 'Tipo' }, botonesTipo),
    cifra,
    concepto,
    cuadricula,
    selectorDia(fecha, (iso) => { fecha = iso; if (!original) ultimaFecha = iso; pintar(); }),
    h('div', { class: 'hoja-destino solo-ingreso' },
      h('p', { id: 'hoja-destino' }, 'Entra en'),
      h('div', { role: 'group', 'aria-labelledby': 'hoja-destino' }, botonesDestino)),
    h('div', { class: 'hoja-opciones solo-gasto' },
      h('label', { class: 'hoja-origen' }, origenTexto, icono('abajo'), origenSelect),
      h('button', { class: 'hoja-dividir', type: 'button', 'data-nativo': true, onclick: dividir }, icono('personas'), dividirTexto)),
    g?.auto && h('div', { class: 'hoja-recordar' },
      h('label', { class: 'check' }, recordar, h('span', null, 'Recordar la categoría para este comercio')), palabra),
    h('div', { class: 'teclado', role: 'group', 'aria-label': 'Importe' },
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'borrar'].map((t) =>
        h('button', { type: 'button', 'aria-label': t === ',' ? 'Coma' : t === 'borrar' ? 'Borrar cifra' : t, onclick: () => pulsar(t) },
          t === 'borrar' ? icono('retroceso') : t))),
    h('p', { class: 'hoja-nota solo-ingreso' }, 'Si te devuelven parte de un gasto, márcalo en ese gasto con «Dividir», no aquí.'),
    h('div', { class: 'hoja-botones' },
      original ? h('button', { class: 'btn btn-danger', type: 'button', 'data-nativo': true, onclick: () => { cerrarHoja(); borrar(i ? 'ingresos' : 'gastos', original.id); } }, 'Borrar') : btnOtro,
      btnGuardar));

  pintarCategorias();
  pintar();
  document.addEventListener('keydown', alTeclear);
  cerrarHoja = abrirModal(i ? 'Editar ingreso' : g ? 'Editar gasto' : 'Añadir gasto o ingreso', cuerpo, {
    cabecera: (cerrar) => h('div', { class: 'hoja-cabecera' },
      h('button', { type: 'button', 'data-nativo': true, onclick: cerrar }, 'Cancelar'), quedan),
    alCerrar: () => document.removeEventListener('keydown', alTeclear),
  });
  if (i) botonesDestino.find((b) => b.getAttribute('aria-pressed') === 'true')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/* ---------- Dividir ---------- */

const MAX_PERSONAS = 10;

/** Reparto de un gasto: { personas, devuelven, cobrado } en céntimos. personas: 1 = sin dividir, 0 = a mano. */
function repartoDe(g) {
  if (!(g?.devuelven > 0)) return { personas: 1, devuelven: 0, cobrado: 0 };
  let personas = 0;
  for (let n = 2; n <= MAX_PERSONAS && !personas; n++) if (g.importe - parteIgual(g.importe, n) === g.devuelven) personas = n;
  return { personas, devuelven: g.devuelven, cobrado: yaCobrado(g) };
}

/** Guarda el reparto en un gasto (dentro de un store.update). */
function ponerReparto(x, r) {
  const campos = compartido(x.importe, r.devuelven, false, r.cobrado);
  for (const k of ['devuelven', 'cobrado', 'cobradoImporte']) if (!(k in campos)) delete x[k];
  Object.assign(x, campos);
}

/** Hoja para repartir un gasto: entre cuántos (o mi parte a mano) y cuánto me han pagado ya. */
function formDividir({ importe, reparto, titulo, categoria, fecha, boton, alGuardar }) {
  // Sin dividir todavía: se propone entre dos.
  let personas = reparto.personas === 1 ? 2 : reparto.personas;
  let miImporte = personas ? parteIgual(importe, personas) : importe - reparto.devuelven; // NaN si lo escrito no vale
  let cobrado = Math.min(reparto.cobrado, importe - miImporte);

  const campoParte = h('input', {
    type: 'text', id: 'dividir-parte', inputmode: 'decimal', autocomplete: 'off', maxlength: 10, 'aria-label': 'Tu parte',
    onfocus: (e) => e.target.select(),
    oninput: () => { personas = 0; miImporte = leer(campoParte); pintar(); },
    onblur: () => { if (miImporte >= 0) campoParte.value = sinSimbolo(miImporte); ajustarAncho(); },
  });
  const campoCobrado = h('input', {
    type: 'text', id: 'dividir-cobrado', inputmode: 'decimal', autocomplete: 'off', maxlength: 10,
    onfocus: (e) => e.target.select(),
    oninput: () => { cobrado = campoCobrado.value.trim() === '' ? 0 : leer(campoCobrado); pintar(); },
    onblur: () => { if (cobrado >= 0) campoCobrado.value = sinSimbolo(cobrado); ajustarAncho(); },
  });
  const leer = (c) => parseEuros(c.value.trim().replace(/,$/, ''));
  const ajustarAncho = () => { for (const c of [campoParte, campoCobrado]) c.parentElement.dataset.texto = c.value || '0,00'; };

  // Cada campo mide lo que ocupa su texto, para que el € quede al lado.
  const parteAjustada = h('span', { class: 'ajustado' }, campoParte);
  const cobradoAjustado = h('span', { class: 'ajustado' }, campoCobrado);

  const barra = h('div', { class: 'reparto', role: 'img', 'aria-label': 'Reparto: tu parte, lo cobrado y lo que te deben' });
  const cuantas = h('span', { class: 'dividir-cuantas', 'aria-live': 'polite' });
  const menos = h('button', { type: 'button', 'aria-label': 'Una persona menos', onclick: () => cambiar(-1) }, icono('menos'));
  const mas = h('button', { type: 'button', 'aria-label': 'Una persona más', onclick: () => cambiar(1) }, icono('mas'));
  const deben = h('span', { class: 'num' });
  const todo = h('button', { class: 'btn', type: 'button', onclick: () => { cobrado = importe - miImporte; escribir(); } }, 'Todo cobrado');
  const guardar = h('button', { class: 'btn btn-primary', type: 'submit' }, boton);

  function cambiar(n) {
    // Si estaba a mano, se parte del número de personas más parecido.
    const desde = personas || Math.min(MAX_PERSONAS, Math.max(2, Math.round(importe / (miImporte || importe))));
    personas = personas ? Math.min(MAX_PERSONAS, Math.max(1, desde + n)) : desde;
    miImporte = parteIgual(importe, personas);
    cobrado = Math.min(cobrado || 0, importe - miImporte);
    escribir();
  }

  function escribir() {
    campoParte.value = sinSimbolo(miImporte);
    campoCobrado.value = sinSimbolo(cobrado);
    pintar();
  }

  function pintar() {
    const devuelven = importe - miImporte;
    const parteOk = devuelven >= 0;
    const ok = parteOk && cobrado >= 0 && cobrado <= devuelven;
    ajustarAncho();
    cuantas.textContent = personas === 1 ? 'solo tú' : personas ? `${personas} personas` : 'a mano';
    menos.disabled = personas === 1;
    mas.disabled = personas === MAX_PERSONAS;
    campoParte.toggleAttribute('aria-invalid', !parteOk);
    campoCobrado.toggleAttribute('aria-invalid', parteOk && !ok);
    campoCobrado.disabled = parteOk && devuelven === 0;
    todo.disabled = !(devuelven > 0) || cobrado === devuelven;
    guardar.disabled = !ok;
    deben.textContent = ok ? euros(devuelven - cobrado) : '—';
    deben.classList.toggle('te-deben-importe', ok && devuelven > cobrado);

    // Un bloque por persona; si es a mano, uno mío y otro del resto, según lo que ponga cada uno.
    if (!ok) return;
    const otros = personas ? personas - 1 : devuelven > 0 ? 1 : 0;
    const cada = devuelven / (otros || 1);
    const bloque = (clase, peso, lleno = null) => {
      const b = h('span', { class: clase }, lleno != null && h('span', { class: 'relleno' }));
      b.style.flexGrow = String(peso);
      if (lleno != null) b.firstChild.style.width = `${lleno * 100}%`;
      return b;
    };
    barra.replaceChildren(
      ...(miImporte > 0 ? [bloque('tuyo', personas ? 1 : miImporte / importe)] : []),
      ...Array.from({ length: otros }, (_, i) => {
        const lleno = cada > 0 ? Math.min(1, Math.max(0, (cobrado - cada * i) / cada)) : 0;
        return lleno > 0.999 ? bloque('cobrado', personas ? 1 : devuelven / importe) : bloque('pendiente', personas ? 1 : devuelven / importe, lleno);
      }));
  }

  escribir();
  abrirModal('Dividir', (cerrar) => h('form', {
    class: 'dividir',
    novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      if (guardar.disabled) return;
      cerrar();
      const devuelven = importe - miImporte;
      alGuardar({ personas: devuelven > 0 ? personas : 1, devuelven, cobrado });
    },
  },
    h('div', { class: 'dividir-titulo' }, h('h2', null, titulo || categoria?.nombre || 'Gasto'), h('span', { class: 'num' }, euros(importe))),
    h('p', { class: 'dividir-sub' }, [titulo && categoria?.nombre, diaMes(fecha)].filter(Boolean).join(' · ')),
    h('label', { class: 'dividir-etiqueta', for: 'dividir-parte' }, 'Tu parte'),
    h('label', { class: 'dividir-parte' }, parteAjustada, h('small', { 'aria-hidden': 'true' }, '€')),
    barra,
    h('div', { class: 'reparto-leyenda', 'aria-hidden': 'true' },
      h('span', { class: 'tuyo' }, 'Tú'), h('span', { class: 'cobrado' }, 'Cobrado'), h('span', { class: 'pendiente' }, 'Te deben')),
    h('div', { class: 'dividir-filas' },
      h('div', null, h('span', null, 'Entre'), h('div', { class: 'dividir-personas' }, menos, cuantas, mas)),
      h('div', null, h('label', { for: 'dividir-cobrado' }, 'Ya cobrado'), h('label', { class: 'dividir-cobrado' }, cobradoAjustado, h('span', { 'aria-hidden': 'true' }, '€'))),
      h('div', null, h('span', null, 'Te deben'), deben)),
    h('div', { class: 'hoja-botones' }, todo, guardar)),
  { cabecera: (cerrar) => h('div', { class: 'hoja-cabecera' }, h('button', { type: 'button', onclick: cerrar }, 'Cancelar')) });
}

/** Borra sin preguntar un gasto o un ingreso (campo: 'gastos' | 'ingresos'), con 5 segundos para deshacerlo. */
function borrar(campo, id) {
  const pos = store.get()[campo].findIndex((x) => x.id === id);
  if (pos < 0) return toast('Ya estaba borrado');
  const copia = structuredClone(store.get()[campo][pos]);
  store.update((st) => { st[campo] = st[campo].filter((x) => x.id !== id); });
  toast(`Borrado: ${euros(copia.importe)}`, 5000, {
    texto: 'Deshacer',
    alPulsar: () => store.update((st) => { if (!st[campo].some((x) => x.id === copia.id)) st[campo].splice(pos, 0, copia); }),
  });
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
 * Píldoras con los últimos 7 días y "Otro".
 * "Otro" lleva encima un campo de fecha transparente: al tocarlo se abre el calendario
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
  const otroAbajo = h('strong', null, '…');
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
      otroAbajo.textContent = '…';
    } else {
      const [, m, d] = elegida.split('-');
      otroArriba.textContent = 'Día';
      otroAbajo.textContent = `${Number(d)}/${Number(m)}`;
    }
  }

  pintar();
  return h('div', { class: 'dias', role: 'radiogroup', 'aria-label': 'Fecha' }, botones, otro);
}
