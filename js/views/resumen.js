import { store } from '../store.js';
import { euros, parseEuros, partesEuro, centsToInput, mesLabel, mesActual, hoyISO } from '../format.js';
import { h, anadir, abrirModal, toast, campo, inputEuro } from '../ui.js';
import { icono, iconoCategoria } from '../iconos.js';
import { categoriasDeTipo, gastosQueRestan, gastadoPorCategoria, teQuedan, paraGastar, repartoMes, importeCat } from '../calculos.js';
import { mesSeleccionado, selectorMes } from '../mes.js';
import { refrescar } from '../router.js';
import { abrirAjustes } from '../settings.js';
import { formEditar, gastosRecientes, verCategoria, SIN_CATEGORIA } from './gastos.js';

const MES_AJUSTE = '2026-12'; // único mes con el campo "Ajuste" (para cuadrar al empezar)
const CERCA = 0.8; // a partir de aquí la categoría avisa en naranja
const VISIBLES = 5; // categorías que se ven sin desplegar

let todas = false; // ¿lista de categorías desplegada?

const conSigno = (cents) => `${cents < 0 ? '−' : ''}${euros(Math.abs(cents))}`;
const sinCeros = (cents) => conSigno(cents).replace(',00', '');
const nombreMes = (ym) => mesLabel(ym).split(' ')[0].toLowerCase();

export default {
  id: 'resumen',
  titulo: 'Inicio',
  render(el) {
    const s = store.get();
    const ym = mesSeleccionado();
    anadir(el,
      h('header', { class: 'cabecera' },
        h('h1', { class: 'sr-only' }, 'Inicio'),
        selectorMes(),
        h('button', { class: 'cab-btn', type: 'button', 'aria-label': 'Ajustes', onclick: abrirAjustes }, icono('ajustes'))),
      queda(s, ym),
      seccionCategorias(s, ym),
      ultimosGastos(s, ym));
  },
};

/* ---------- Movimiento: las barras se llenan y la cifra cambia desde lo que se veía antes ---------- */

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const antes = new Map();

/** Barra de progreso (p de 0 a 1). */
function barra(clave, p, clase) {
  const relleno = h('span', { class: 'relleno' });
  const ancho = `${(Math.min(1, Math.max(0, p)) * 100).toFixed(1)}%`;
  relleno.style.width = antes.get(clave) ?? '0%';
  antes.set(clave, ancho);
  requestAnimationFrame(() => requestAnimationFrame(() => { relleno.style.width = ancho; }));
  return h('span', { class: `barra-progreso ${clase}`, 'aria-hidden': 'true' }, relleno);
}

/** Cifra grande, con los céntimos más pequeños. */
function cifra(cents) {
  const el = h('span', { class: `queda-cifra${cents < 0 ? ' mal' : ''}` });
  const pintar = (v) => {
    const { entero, resto } = partesEuro(Math.abs(v));
    el.classList.toggle('larga', entero.length > 5);
    el.replaceChildren((v < 0 ? '−' : '') + entero, h('small', null, resto));
  };
  const desde = antes.get('cifra');
  antes.set('cifra', cents);
  pintar(cents);
  if (desde != null && desde !== cents && !quieto.matches) {
    const inicio = performance.now();
    const paso = (t) => {
      const p = Math.min(1, Math.max(0, (t - inicio) / 250));
      pintar(p < 1 ? Math.round(desde + (cents - desde) * p) : cents);
      if (p < 1 && el.isConnected) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }
  return el;
}

/* ---------- Te quedan ---------- */

/** Al tocarla se cambian la nómina y lo que se pasa a ahorro e Imagin. */
function queda(s, ym) {
  const { importe, gastado, queda: resto } = teQuedan(s, ym);
  const editar = () => formParaGastar(ym);

  if (importe == null) {
    return h('section', { class: 'queda' },
      h('p', { class: 'queda-vacio' }, 'Pon tu nómina y lo que pasas a ahorro y a Imagin para saber cuánto te queda.'),
      h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: editar }, 'Poner la nómina'));
  }

  const hoy = hoyISO();
  const [anio, mes] = ym.split('-').map(Number);
  const dias = new Date(anio, mes, 0).getDate();
  const dia = ym === mesActual() ? Number(hoy.slice(8)) : 0; // la marca y el "al día", solo en el mes en curso
  const alDia = dia && resto > 0 ? Math.floor(resto / (dias - dia + 1) / 100) : null;
  const linea = barra('queda', importe > 0 ? gastado / importe : resto < 0 ? 1 : 0, `principal${resto < 0 ? ' mal' : ''}`);
  if (dia) linea.append(h('span', { class: 'marca-hoy', style: `left:${((dia / dias) * 100).toFixed(1)}%` }));

  return h('button', {
    class: 'queda',
    type: 'button',
    'aria-label': `Te quedan ${conSigno(resto)} de ${conSigno(importe)}${dia ? `. Día ${dia} de ${dias}` : ''}${alDia != null ? `. ${alDia} € al día` : ''}. Cambiar la nómina`,
    onclick: editar,
  },
    h('span', { class: 'queda-titulo' }, 'Te quedan'),
    cifra(resto),
    linea,
    h('span', { class: 'queda-pie' },
      h('span', null, `de ${sinCeros(importe)}${dia ? ` · día ${dia} de ${dias}` : ''}`),
      alDia != null && h('span', { class: 'queda-dia' }, `${alDia} € al día`)));
}

/* ---------- Categorías y últimos gastos ---------- */

/** Categorías con presupuesto o con gastos de ING este mes: primero las más cerca del límite. */
function seccionCategorias(s, ym) {
  const rep = repartoMes(s, ym);
  const gastado = gastadoPorCategoria(gastosQueRestan(s, ym));
  const categorias = categoriasDeTipo(s, 'gasto');
  const ids = new Set(categorias.map((c) => c.id));
  let sinCategoria = 0;
  for (const [id, v] of gastado) if (!ids.has(id)) sinCategoria += v;

  const lista = categorias
    .map((c) => ({ c, presupuesto: importeCat(rep, c.id), gas: gastado.get(c.id) || 0 }))
    .filter((x) => x.presupuesto > 0 || x.gas > 0);
  if (sinCategoria > 0) lista.push({ c: { id: SIN_CATEGORIA, nombre: 'Sin categoría', emoji: '?' }, presupuesto: 0, gas: sinCategoria });
  // Las que no tienen presupuesto van al final, por lo gastado.
  const cerca = (x) => (x.presupuesto > 0 ? x.gas / x.presupuesto : -1);
  lista.sort((a, b) => cerca(b) - cerca(a) || (a.presupuesto ? 0 : b.gas - a.gas));

  const ver = todas ? lista : lista.slice(0, VISIBLES);
  return h('section', null,
    h('div', { class: 'seccion' },
      h('h2', null, 'Categorías'),
      lista.length > VISIBLES && h('button', { class: 'seccion-link', type: 'button', 'aria-expanded': todas ? 'true' : 'false', onclick: () => { todas = !todas; refrescar(); } },
        todas ? 'Ver menos' : `Ver las ${lista.length}`)),
    lista.length
      ? h('ul', { class: 'categorias' }, ver.map(filaCategoria))
      : h('p', { class: 'empty' }, categorias.length ? 'Aquí verás cuánto te queda en cada una.' : 'Crea tus categorías en Ajustes para verlas aquí.'));
}

function filaCategoria({ c, presupuesto, gas }) {
  const resto = presupuesto - gas;
  const estado = !presupuesto ? '' : resto < 0 ? 'mal' : gas >= presupuesto * CERCA ? 'cerca' : '';
  const texto = !presupuesto ? `${euros(gas)} gastados` : resto < 0 ? `Te pasas ${euros(-resto)}` : `Quedan ${euros(resto)}`;
  return h('li', null,
    h('button', { class: `categoria ${estado}`, type: 'button', 'aria-label': `${c.nombre}: ${texto}. Ver sus gastos`, onclick: () => verCategoria(c.id) },
      iconoCategoria(c),
      h('span', { class: 'categoria-info' },
        h('span', { class: 'categoria-linea' },
          h('span', { class: 'categoria-nombre' }, c.nombre),
          h('span', { class: 'categoria-resto num' }, texto)),
        presupuesto > 0 && barra(c.id, gas / presupuesto, ''))));
}

function ultimosGastos(s, ym) {
  const ultimos = gastosRecientes(s, ym).slice(0, 2);
  const nombre = (g) => g.nota || s.categorias.find((c) => c.id === g.categoriaId)?.nombre || 'Gasto';
  return h('section', null,
    h('div', { class: 'seccion' },
      h('h2', null, 'Últimos gastos'),
      ultimos.length > 0 && h('a', { class: 'seccion-link', href: '#gastos' }, 'Ver todos')),
    ultimos.length
      ? h('ul', { class: 'ultimos' }, ultimos.map((g) => h('li', null,
        h('button', { class: 'ultimo', type: 'button', 'aria-label': `Editar ${nombre(g)}, ${euros(g.importe)}`, onclick: () => formEditar(g) },
          h('span', { class: 'ultimo-nombre' }, nombre(g)),
          h('span', { class: 'num' }, euros(g.importe))))))
      : h('p', { class: 'empty' }, 'Apunta el primero de este mes con el botón +.'));
}

/** Nómina, ahorro e Imagin del mes. Los meses siguientes sin datos propios usan los mismos. */
function formParaGastar(ym) {
  const { partes } = paraGastar(store.get(), ym);
  const entrada = (v) => h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: v ? centsToInput(v) : '' });
  const nomina = entrada(partes?.nomina);
  const ahorro = entrada(partes?.ahorro);
  const imagin = entrada(partes?.imagin);
  const conAjuste = ym === MES_AJUSTE;
  const ajuste = entrada(Math.abs(partes?.ajuste ?? 0));
  // El teclado numérico del iPhone no tiene el signo menos: se elige aparte.
  const signo = h('select', { 'aria-label': 'Sumar o restar el ajuste' },
    h('option', { value: '1' }, 'Sumar'),
    h('option', { value: '-1', selected: (partes?.ajuste ?? 0) < 0 }, 'Restar'));
  const total = h('strong', { class: 'num' });

  const leer = (input) => (input.value.trim() === '' ? 0 : parseEuros(input.value));
  const datos = () => ({
    nomina: leer(nomina),
    ahorro: leer(ahorro),
    imagin: leer(imagin),
    ajuste: conAjuste ? leer(ajuste) * Number(signo.value) || (Number.isNaN(leer(ajuste)) ? NaN : 0) : 0,
  });
  const calcular = () => {
    const d = datos();
    const v = d.nomina - d.ahorro - d.imagin + d.ajuste;
    total.textContent = Number.isNaN(v) ? '—' : conSigno(v);
  };

  abrirModal(`Para gastar en ${nombreMes(ym)}`, (cerrar) => h('form', {
    class: 'form',
    novalidate: true,
    oninput: calcular,
    onsubmit: (e) => {
      e.preventDefault();
      const d = datos();
      if (Object.values(d).some(Number.isNaN)) return toast('Importe no válido');
      if (!d.nomina) return toast('Pon tu nómina');
      store.update((st) => { st.paraGastar[ym] = d; });
      cerrar();
      toast('Guardado');
    },
  },
    campo('Nómina', inputEuro(nomina), 'pg-nomina'),
    campo('Pasado a ahorro', inputEuro(ahorro), 'pg-ahorro'),
    campo('Pasado a Imagin', inputEuro(imagin), 'pg-imagin'),
    conAjuste && [
      campo('Ajuste (opcional)', inputEuro(ajuste), 'pg-ajuste'),
      h('div', { class: 'field' }, signo),
      h('p', { class: 'nota-form' }, 'Por si la cifra no cuadra con tu saldo de ING. Solo cuenta este mes.'),
    ],
    h('p', { class: 'modal-text', 'aria-live': 'polite' }, 'Para gastar: ', total),
    h('p', { class: 'nota-form' }, 'Se copia al mes siguiente hasta que lo cambies.'),
    h('div', { class: 'form-actions' },
      h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
      h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar'))));
  calcular();
  nomina.focus();
}
