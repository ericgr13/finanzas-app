import { store, uid } from '../store.js';
import { euros, eurosCorto, parseEuros, centsToInput, hoyISO, isoDe, mesActual, etiquetaDia } from '../format.js';
import { h, anadir, abrirModal, confirmar, toast, campo, inputEuro, dinero } from '../ui.js';
import { icono, iconoCategoria } from '../iconos.js';
import { alCambiarVista, refrescar } from '../router.js';
import { mesSeleccionado, selectorMes, irAMes } from '../mes.js';
import { ponerRegla } from '../atajo.js';
import { calcularRedondeo, categoriasDeTipo, gastosDelMes, mesDe, cuentaDiaria, miParte, pendientesDeCobro, sumar } from '../calculos.js';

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

/**
 * Parte del formulario para gastos compartidos: "Me devuelven", botón ÷, "Tu parte" y "Ya me lo han pagado".
 * leer() → { devuelven, cobrado } o null si no es válido (y avisa).
 */
function camposCompartido(importe, g = {}) {
  let personas = 0; // si se calculó con ÷, se recalcula al cambiar el importe
  const devuelven = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Opcional', value: g.devuelven ? centsToInput(g.devuelven) : '' });
  const cobrado = h('input', { type: 'checkbox', checked: !!g.cobrado });
  const parte = h('p', { class: 'tu-parte', 'aria-live': 'polite' });
  const valor = () => (devuelven.value.trim() === '' ? 0 : parseEuros(devuelven.value));

  function actualizar() {
    const imp = parseEuros(importe.value);
    if (personas && imp > 0) devuelven.value = centsToInput(imp - Math.round(imp / personas));
    const d = valor();
    cobrado.disabled = !(d > 0);
    if (!(d > 0)) cobrado.checked = false;
    parte.hidden = !(d > 0 && imp > 0);
    parte.textContent = d > imp ? 'No te pueden devolver más que el importe' : `Tu parte: ${euros(imp - d)}`;
  }
  importe.addEventListener('input', actualizar);
  devuelven.addEventListener('input', () => { personas = 0; actualizar(); });

  function dividir() {
    if (!(parseEuros(importe.value) > 0)) return toast('Pon antes el importe');
    const cuantas = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, autocomplete: 'off', placeholder: '2' });
    abrirModal('Dividir el gasto', (cerrar) => h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const n = Number(cuantas.value.trim());
        if (!Number.isInteger(n) || n < 2) return toast('Pon 2 personas o más');
        personas = n;
        actualizar();
        cerrar();
      },
    },
      campo('¿Entre cuántas personas, contándote a ti?', cuantas, 'dividir-personas'),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Calcular'))));
    cuantas.focus();
  }

  actualizar();
  return {
    nodos: [
      campo('Me devuelven', h('div', { class: 'con-boton' }, inputEuro(devuelven),
        h('button', { class: 'btn', type: 'button', 'aria-label': 'Dividir entre varias personas', onclick: dividir }, '÷')), 'gasto-devuelven'),
      parte,
      h('label', { class: 'check' }, cobrado, 'Ya me lo han pagado'),
    ],
    leer() {
      const d = valor();
      if (Number.isNaN(d)) { toast('"Me devuelven" no es válido'); return null; }
      if (d > parseEuros(importe.value)) { toast('No te pueden devolver más que el importe'); return null; }
      return { devuelven: d, cobrado: d > 0 && cobrado.checked };
    },
    vaciar() {
      personas = 0;
      devuelven.value = '';
      actualizar();
    },
  };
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
    h('button', { class: 'row-main', type: 'button', 'aria-label': `Editar ${g.nota || cat?.nombre || 'gasto'}, ${euros(g.importe)}`, onclick: () => formEditar(g) }, info),
    h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'Borrar gasto', onclick: () => borrarGasto(g) }, icono('papelera')));
}

/** Editar o borrar un gasto. En los de Apple Pay, además, se puede recordar la categoría para ese comercio. */
export function formEditar(g) {
  const s = store.get();
  const diaria = cuentaDiaria(s)?.id;
  const actual = s.categorias.find((c) => c.id === g.categoriaId);
  // Si su categoría ya no existe (o es de otro tipo) se puede dejar como está.
  const categorias = categoriasDeTipo(s, 'gasto');
  if (actual && !categorias.includes(actual)) categorias.push(actual);
  const mesInicial = mesDe(g.fecha); // g cambia al guardar
  let fecha = g.fecha;

  abrirModal('Editar gasto', (cerrar) => {
    const importe = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: centsToInput(g.importe) });
    const categoria = h('select', null,
      !actual && h('option', { value: '', selected: true }, 'Sin categoría'),
      categorias.map((c) => h('option', { value: c.id, selected: c === actual }, c.nombre)));
    const cuenta = h('select', null,
      s.cuentas.map((c) => h('option', { value: c.id, selected: c.id === g.cuentaId }, c.nombre)));
    const nota = h('input', { type: 'text', maxlength: 80, autocomplete: 'off', placeholder: 'Opcional', value: g.nota });
    const compartido = camposCompartido(importe, g);
    const palabra = h('input', { type: 'text', maxlength: 40, autocomplete: 'off', value: (g.nota || '').toLowerCase() });
    const recordar = h('input', { type: 'checkbox', checked: !!g.revisar });
    palabra.disabled = !recordar.checked;
    recordar.addEventListener('change', () => { palabra.disabled = !recordar.checked; });

    return h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const imp = parseEuros(importe.value);
        const p = palabra.value.trim();
        const conRegla = g.auto && recordar.checked;
        if (!(imp > 0)) return toast('Importe no válido');
        const { devuelven, cobrado } = compartido.leer() ?? {};
        if (devuelven == null) return;
        if (conRegla && !categoria.value) return toast('Elige una categoría');
        if (conRegla && !p) return toast('Escribe la palabra del comercio');
        let existe = false;
        let otros = 0;
        store.update((st) => {
          const x = st.gastos.find((y) => y.id === g.id);
          if (!x) return;
          existe = true;
          const cambiaCuenta = x.cuentaId !== cuenta.value;
          if (cambiaCuenta || x.importe !== imp) {
            // El redondeo no se muestra, pero se mantiene al día.
            x.ing = cuenta.value === diaria && (cambiaCuenta ? st.ajustes.redondeoING : x.ing);
            x.redondeo = x.ing ? calcularRedondeo(imp, st.ajustes.multiplicadorING) : 0;
          }
          Object.assign(x, { importe: imp, fecha, categoriaId: categoria.value || null, cuentaId: cuenta.value, nota: nota.value.trim() });
          if (devuelven) Object.assign(x, { devuelven, cobrado });
          else { delete x.devuelven; delete x.cobrado; }
          if (x.categoriaId) delete x.revisar;
          if (conRegla) otros = ponerRegla(st, p, categoria.value);
        });
        cerrar();
        if (!existe) return toast('Este gasto ya no existe');
        // Si pasa a otro mes, se enseña ese mes.
        if (mesDe(fecha) !== mesInicial) irAMes(mesDe(fecha));
        toast(otros ? `Guardado · ${otros} más con la misma categoría` : 'Guardado');
      },
    },
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Día'), selectorDia(fecha, (iso) => { fecha = iso; })),
      campo('Importe', inputEuro(importe, true), 'editar-importe'),
      compartido.nodos,
      campo('Categoría', categoria, 'editar-categoria'),
      campo('Pagado desde', cuenta, 'editar-cuenta'),
      campo('Nota', nota, 'editar-nota'),
      g.auto && [
        h('label', { class: 'check' }, recordar, 'Recordar la categoría para los próximos pagos en este comercio'),
        campo('Palabra del comercio', palabra, 'editar-palabra'),
      ],
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn btn-danger', type: 'button', onclick: async () => { if (await borrarGasto(g)) cerrar(); } }, 'Borrar'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar')));
  });
}

/** Pregunta y borra. Devuelve true si se borró. */
async function borrarGasto(g) {
  if (!(await confirmar(`¿Borrar el gasto de ${euros(g.importe)}?`, { ok: 'Borrar', peligro: true }))) return false;
  store.update((s) => { s.gastos = s.gastos.filter((x) => x.id !== g.id); });
  toast('Gasto borrado');
  return true;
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
      categorias.map((c) => h('option', { value: c.id, selected: c.id === seleccion }, c.nombre)));
    const cuenta = h('select', null,
      s.cuentas.map((c) => h('option', { value: c.id, selected: c.id === diaria }, c.nombre)));
    const nota = h('input', { type: 'text', maxlength: 80, autocomplete: 'off', placeholder: 'Opcional' });
    const compartido = camposCompartido(importe);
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
        const { devuelven, cobrado } = compartido.leer() ?? {};
        if (devuelven == null) return;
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
          ...(devuelven ? { devuelven, cobrado } : {}),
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
        resumen.textContent = `${anadidos} ${anadidos === 1 ? 'gasto añadido' : 'gastos añadidos'} · ${euros(sumaAnadidos)}`;
        importe.value = '';
        nota.value = '';
        compartido.vaciar();
        importe.focus();
        toast(`Añadido: ${euros(imp)} · ${etiquetaDia(fecha)}`);
      },
    },
      resumen,
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Día'), dias),
      campo('Importe', inputEuro(importe, true), 'gasto-importe'),
      compartido.nodos,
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
