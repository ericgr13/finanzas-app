import { store, uid } from '../store.js';
import { euros, eurosCorto, parseEuros, centsToInput, hoyISO, isoDe, mesActual, etiquetaDia } from '../format.js';
import { h, anadir, abrirModal, toast, campo, inputEuro, dinero } from '../ui.js';
import { icono, iconoCategoria } from '../iconos.js';
import { alCambiarVista, refrescar } from '../router.js';
import { mesSeleccionado, selectorMes, irAMes } from '../mes.js';
import { ponerRegla } from '../atajo.js';
import { calcularRedondeo, categoriasDeTipo, gastosDelMes, mesDe, cuentaDiaria, miParte, pendientesDeCobro, sumar, teQuedan } from '../calculos.js';

let ultimaCategoria = null;
let ultimaFecha = null; // se mantiene entre gastos (para apuntar la semana de golpe)

// Categoría por la que se filtra la lista (al tocarla en Inicio). SIN_CATEGORIA: los que no tienen.
export const SIN_CATEGORIA = 'sin';
let filtro = null;
let vistaAnterior = null;

/** Abre Gastos enseñando solo una categoría. */
export function verCategoria(id) {
  filtro = id;
  location.hash = '#gastos';
}

// Al salir de Gastos se quita el filtro.
alCambiarVista((v) => {
  if (vistaAnterior === 'gastos' && v.id !== 'gastos') filtro = null;
  vistaAnterior = v.id;
});

/** Gastos de un mes, los más recientes primero (a igual fecha, el último añadido arriba). */
export const gastosRecientes = (s, ym) => gastosDelMes(s, ym).reverse().sort((a, b) => b.fecha.localeCompare(a.fecha));

export default {
  id: 'gastos',
  titulo: 'Gastos',
  render(el) {
    const s = store.get();
    const mes = mesSeleccionado();
    const delMes = gastosRecientes(s, mes);
    const porId = new Map(s.categorias.map((c) => [c.id, c]));
    const cuentas = new Map(s.cuentas.map((c) => [c.id, c]));
    cuentas.delete(cuentaDiaria(s)?.id); // solo se marca lo que no sale de ING

    const cabecera = h('header', { class: 'cabecera' }, h('h1', null, 'Gastos'), selectorMes());

    const cat = porId.get(filtro);
    if (filtro && (cat || filtro === SIN_CATEGORIA)) {
      const nombre = cat?.nombre ?? 'Sin categoría';
      const lista = delMes.filter((g) => (cat ? g.categoriaId === filtro : !porId.has(g.categoriaId)));
      anadir(el,
        cabecera,
        h('button', { class: 'filtro', type: 'button', 'aria-label': `Quitar el filtro ${nombre}`, onclick: () => { filtro = null; refrescar(); } },
          nombre, icono('cerrar')),
        lista.length
          ? listaGastos(lista, porId, cuentas)
          : h('p', { class: 'empty' }, `Aún no hay gastos de ${nombre} este mes.`));
      return;
    }

    anadir(el,
      cabecera,
      meDeben(s, porId),
      porRevisar(s, porId, cuentas),
      listaGastos(delMes, porId, cuentas));
  },
};

/** Tarjeta "Me deben" con los gastos pendientes de cobrar, de cualquier mes. */
function meDeben(s, porId) {
  const lista = pendientesDeCobro(s);
  if (!lista.length) return null;
  return h('section', { class: 'card me-deben' },
    h('h2', { class: 'me-deben-titulo' }, 'Me deben: ', dinero(sumar(lista, (g) => g.devuelven))),
    h('ul', { class: 'list' }, lista.map((g) => {
      const nombre = g.nota || porId.get(g.categoriaId)?.nombre || 'Gasto';
      return h('li', { class: 'row' },
        h('button', { class: 'row-main', type: 'button', 'aria-label': `${nombre}: me deben ${euros(g.devuelven)}. Marcar como pagado`, onclick: () => cobrar(g, nombre) },
          h('span', { class: 'row-info' },
            h('span', { class: 'row-title' }, nombre),
            h('span', { class: 'row-sub' }, etiquetaDia(g.fecha))),
          h('span', { class: 'row-end' }, dinero(g.devuelven))));
    })));
}

function cobrar(g, nombre) {
  abrirModal('Me deben', (cerrar) => h('div', null,
    h('p', { class: 'modal-text' }, `${nombre} · ${etiquetaDia(g.fecha)}. Te tienen que devolver ${euros(g.devuelven)} de ${euros(g.importe)}.`),
    h('p', { class: 'nota-form' }, 'Si te han pagado otra cantidad, cámbiala en Editar gasto.'),
    h('div', { class: 'form-actions' },
      h('button', { class: 'btn', type: 'button', onclick: () => { cerrar(); formEditar(g); } }, 'Editar gasto'),
      h('button', {
        class: 'btn btn-primary',
        type: 'button',
        onclick: () => {
          store.update((st) => {
            const x = st.gastos.find((y) => y.id === g.id);
            if (x?.devuelven > 0) x.cobrado = true;
          });
          cerrar();
          toast('Marcado como pagado');
        },
      }, 'Ya me lo han pagado'))));
}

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
  const sub = [
    conFecha && etiquetaDia(g.fecha),
    cuenta && `${cuenta.nombre}, no resta`,
    g.nota ? cat?.nombre ?? 'Sin categoría' : !cat && 'Sin categoría',
    g.auto && 'Apple Pay',
  ].filter(Boolean).join(' · ');
  const info = [
    iconoCategoria(cat),
    h('span', { class: 'row-info' },
      h('span', { class: 'row-title' }, g.nota || cat?.nombre || 'Gasto'),
      sub && h('span', { class: 'row-sub' }, sub),
      g.devuelven > 0 && h('span', { class: 'row-sub' }, `${eurosCorto(g.importe)} € · tu parte ${eurosCorto(miParte(g))} €`)),
    h('span', { class: 'row-end num' }, euros(g.importe)),
  ];
  return h('li', { class: 'row' },
    h('button', { class: 'row-main', type: 'button', 'aria-label': `Editar ${g.nota || cat?.nombre || 'gasto'}, ${euros(g.importe)}`, onclick: () => formEditar(g) }, info));
}

/* ---------- Añadir y editar un gasto ---------- */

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

export const formGasto = () => hojaGasto();
export const formEditar = (g) => hojaGasto(g);

/** Hoja para añadir un gasto o, si se le pasa uno, editarlo o borrarlo. */
function hojaGasto(g = null) {
  const s = store.get();
  const categorias = categoriasPorUso(s);
  const actual = g && s.categorias.find((c) => c.id === g.categoriaId);
  // Si su categoría es de otro tipo, se puede dejar como está.
  if (actual && !categorias.includes(actual)) categorias.unshift(actual);
  if (!categorias.length) return toast('Primero crea una categoría en Ajustes');

  const mes = mesSeleccionado();
  const mesInicial = g && mesDe(g.fecha); // g cambia al guardar
  // La fecha elegida se mantiene para el siguiente gasto.
  let fecha = g?.fecha ?? ultimaFecha ?? (mes === mesActual() ? hoyISO() : `${mes}-01`);
  let texto = g ? centsToInput(g.importe) : '';
  let categoriaId = g ? actual?.id ?? null : categorias.some((c) => c.id === ultimaCategoria) ? ultimaCategoria : null;
  const opciones = origenes(s);
  let origen = Math.max(0, g ? opciones.findIndex((o) => o.cuentaId === g.cuentaId && (!s.ajustes.redondeoING || o.ing === !!g.ing)) : 0);
  const sinDividir = () => ({ devuelven: 0, cobrado: false, personas: 0 });
  let reparto = g?.devuelven ? { devuelven: g.devuelven, cobrado: !!g.cobrado, personas: 0 } : sinDividir();
  let desplegadas = false;

  const importe = () => parseEuros(texto.replace(/,$/, '')) || 0;

  /* --- Piezas --- */
  const quedan = h('span', { class: 'num' });
  const cifra = h('p', { class: 'hoja-cifra', 'aria-live': 'polite' });
  const concepto = h('input', {
    type: 'text', class: 'hoja-concepto', id: 'gasto-concepto', maxlength: 80, autocomplete: 'off', enterkeyhint: 'done',
    placeholder: 'Añadir concepto', 'aria-label': 'Concepto', value: g?.nota ?? '',
  });
  const cuadricula = h('div', { class: 'hoja-categorias', role: 'group', 'aria-label': 'Categoría' });
  const origenTexto = h('span');
  const origenSelect = h('select', {
    'aria-label': 'De dónde sale',
    onchange: (e) => { origen = Number(e.target.value); e.target.blur(); pintar(); },
  }, opciones.map((o, i) => h('option', { value: String(i), selected: i === origen }, o.texto)));
  const dividirTexto = h('span');
  const btnGuardar = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => guardar(false) }, 'Guardar');
  const btnOtro = !g && h('button', { class: 'btn', type: 'button', 'data-nativo': true, onclick: () => guardar(true) }, 'Guardar y otro');

  // Apple Pay: recordar la categoría para ese comercio
  const recordar = h('input', { type: 'checkbox', checked: !!g?.revisar, onchange: () => { palabra.disabled = !recordar.checked; } });
  const palabra = h('input', { type: 'text', id: 'gasto-palabra', maxlength: 40, autocomplete: 'off', 'aria-label': 'Palabra del comercio', value: (g?.nota || '').toLowerCase() });
  palabra.disabled = !recordar.checked;

  /* --- Pintar --- */
  function pintar() {
    const [entero = '', decimales] = texto.split(',');
    const visible = (entero || '0').replace(/\B(?=(\d{3})+$)/g, '.') + (decimales != null ? `,${decimales}` : '');
    cifra.replaceChildren(visible, h('small', null, ' €'));
    cifra.classList.toggle('vacia', !texto);
    cifra.classList.toggle('larga', visible.length > 7);

    const resto = teQuedan(store.get(), mesDe(fecha));
    quedan.textContent = resto.importe == null ? '' : `Te quedan ${resto.queda < 0 ? '−' : ''}${euros(Math.abs(resto.queda))}`;
    origenTexto.textContent = opciones[origen]?.texto ?? '';
    if (reparto.personas > 1) reparto.devuelven = importe() - Math.round(importe() / reparto.personas);
    dividirTexto.textContent = reparto.devuelven > 0 && importe() >= reparto.devuelven ? `Tu parte ${euros(importe() - reparto.devuelven)}` : 'Dividir';
    const listo = importe() > 0 && categoriaId != null;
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
    formDividir(importe(), reparto, (r) => { reparto = r; pintar(); });
  }

  let cerrarHoja;

  function guardar(otro) {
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
          ...(devuelven > 0 ? { devuelven, cobrado: reparto.cobrado } : {}),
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
      reparto = sinDividir();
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
      if (devuelven > 0) Object.assign(x, { devuelven, cobrado: reparto.cobrado });
      else { delete x.devuelven; delete x.cobrado; }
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

  const cuerpo = h('div', { class: 'hoja' },
    !g && h('div', { class: 'hoja-tipo', role: 'group', 'aria-label': 'Tipo' },
      h('button', { type: 'button', 'aria-pressed': 'true' }, 'Gasto'),
      h('button', { type: 'button', 'aria-pressed': 'false', disabled: true }, 'Ingreso')),
    cifra,
    concepto,
    cuadricula,
    selectorDia(fecha, (iso) => { fecha = iso; if (!g) ultimaFecha = iso; pintar(); }),
    h('div', { class: 'hoja-opciones' },
      h('label', { class: 'hoja-origen' }, origenTexto, icono('abajo'), origenSelect),
      h('button', { class: 'hoja-dividir', type: 'button', 'data-nativo': true, onclick: dividir }, icono('personas'), dividirTexto)),
    g?.auto && h('div', { class: 'hoja-recordar' },
      h('label', { class: 'check' }, recordar, h('span', null, 'Recordar la categoría para')), palabra),
    h('div', { class: 'teclado', role: 'group', 'aria-label': 'Importe' },
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'borrar'].map((t) =>
        h('button', { type: 'button', 'aria-label': t === ',' ? 'Coma' : t === 'borrar' ? 'Borrar cifra' : t, onclick: () => pulsar(t) },
          t === 'borrar' ? icono('retroceso') : t))),
    h('div', { class: 'hoja-botones' },
      g ? h('button', { class: 'btn btn-danger', type: 'button', 'data-nativo': true, onclick: () => { cerrarHoja(); borrarGasto(g); } }, 'Borrar') : btnOtro,
      btnGuardar));

  pintarCategorias();
  pintar();
  document.addEventListener('keydown', alTeclear);
  cerrarHoja = abrirModal(g ? 'Editar gasto' : 'Añadir gasto', cuerpo, {
    cabecera: (cerrar) => h('div', { class: 'hoja-cabecera' },
      h('button', { type: 'button', 'data-nativo': true, onclick: cerrar }, 'Cancelar'), quedan),
    alCerrar: () => document.removeEventListener('keydown', alTeclear),
  });
}

/** Repartir un gasto: entre cuántos, cuánto me devuelven y si ya está cobrado. alGuardar({ devuelven, cobrado, personas }) */
function formDividir(importe, r, alGuardar) {
  let porPersonas = r.personas; // si se calculó por personas, se recalcula al cambiar el importe
  const personas = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, autocomplete: 'off', placeholder: 'Opcional', value: r.personas > 1 ? r.personas : '' });
  const devuelven = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: r.devuelven > 0 ? centsToInput(r.devuelven) : '' });
  const cobrado = h('input', { type: 'checkbox', checked: r.cobrado });
  const parte = h('p', { class: 'tu-parte', 'aria-live': 'polite' });
  const valor = () => (devuelven.value.trim() === '' ? 0 : parseEuros(devuelven.value));

  function actualizar() {
    const d = valor();
    cobrado.disabled = !(d > 0);
    if (!(d > 0)) cobrado.checked = false;
    parte.textContent = d > importe ? 'No te pueden devolver más que el importe' : `Tu parte: ${euros(importe - (d || 0))} de ${euros(importe)}`;
  }
  personas.addEventListener('input', () => {
    const n = Number(personas.value.trim());
    porPersonas = Number.isInteger(n) && n > 1 ? n : 0;
    if (porPersonas) devuelven.value = centsToInput(importe - Math.round(importe / n));
    actualizar();
  });
  devuelven.addEventListener('input', () => { porPersonas = 0; personas.value = ''; actualizar(); });
  actualizar();

  abrirModal('Dividir', (cerrar) => h('form', {
    class: 'form',
    novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      const d = valor();
      if (Number.isNaN(d)) return toast('"Me devuelven" no es válido');
      if (d > importe) return toast('No te pueden devolver más que el importe');
      cerrar();
      alGuardar({ devuelven: d, cobrado: d > 0 && cobrado.checked, personas: porPersonas });
    },
  },
    campo('Entre cuántas personas, contándote a ti', personas, 'dividir-personas'),
    campo('Me devuelven', inputEuro(devuelven), 'dividir-devuelven'),
    parte,
    h('label', { class: 'check' }, cobrado, 'Ya me lo han pagado'),
    h('div', { class: 'form-actions' },
      h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
      h('button', { class: 'btn btn-primary', type: 'submit' }, 'Listo'))));
}

/** Borra sin preguntar, con 5 segundos para deshacerlo. */
function borrarGasto(g) {
  const i = store.get().gastos.findIndex((x) => x.id === g.id);
  if (i < 0) return toast('Este gasto ya no existe');
  const copia = structuredClone(store.get().gastos[i]);
  store.update((st) => { st.gastos = st.gastos.filter((x) => x.id !== g.id); });
  toast(`Borrado: ${euros(copia.importe)}`, 5000, {
    texto: 'Deshacer',
    alPulsar: () => store.update((st) => { if (!st.gastos.some((x) => x.id === copia.id)) st.gastos.splice(i, 0, copia); }),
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
  return h('div', { class: 'dias', role: 'radiogroup', 'aria-label': 'Fecha del gasto' }, botones, otro);
}
