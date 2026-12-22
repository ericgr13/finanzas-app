import { store } from '../store.js';
import { euros, eurosCorto, parseEuros, centsToInput, mesLabel, mesActual } from '../format.js';
import { h, anadir, dinero, abrirModal, toast, campo, inputEuro } from '../ui.js';
import { icono, anillo } from '../iconos.js';
import { categoriasDeTipo, gastosQueRestan, gastadoPorCategoria, teQuedan, paraGastar, repartoMes, importeCat } from '../calculos.js';
import { mesSeleccionado, selectorMes } from '../mes.js';

const CERCA = 0.8; // a partir de aquí el quesito se pinta en naranja

const conSigno = (cents) => `${cents < 0 ? '−' : ''}${euros(Math.abs(cents))}`;
const nombreMes = (ym) => mesLabel(ym).split(' ')[0].toLowerCase();

export default {
  id: 'resumen',
  titulo: 'Inicio',
  render(el) {
    const s = store.get();
    const ym = mesSeleccionado();
    anadir(el,
      selectorMes(),
      tarjetaQueda(s, ym),
      h('div', { class: 'seccion-titulo' }, h('h2', null, 'Por categoría')),
      quesitos(s, ym));
  },
};

/** "Te quedan X € de Y €". Al tocarla se cambia la cifra del mes. */
function tarjetaQueda(s, ym) {
  const { importe, heredadoDe, gastado, queda } = teQuedan(s, ym);
  const editar = () => formParaGastar(ym);

  if (importe == null) {
    return h('button', { class: 'card hero centrado queda-mes', type: 'button', onclick: editar },
      h('span', { class: 'hero-nota' }, '¿Cuánto tienes para gastar este mes?'),
      h('span', { class: 'hero-sub' }, 'Lo que dejas en ING después de pasar dinero a ahorro e Imagin.'),
      h('span', { class: 'btn btn-primary' }, 'Poner la cifra'));
  }

  const titulo = ym === mesActual() ? 'Te quedan' : `Te quedan en ${nombreMes(ym)}`;
  const pasado = queda < 0;
  const p = importe > 0 ? gastado / importe : pasado ? 1 : 0;
  return h('button', {
    class: `card hero centrado queda-mes${pasado ? ' estado-error' : ''}`,
    type: 'button',
    'aria-label': `${titulo} ${conSigno(queda)} de ${euros(importe)}. Cambiar la cifra del mes`,
    onclick: editar,
  },
    h('span', { class: 'mini-label' }, titulo),
    h('span', { class: 'hero-cifra' }, pasado
      ? h('span', { class: 'negativo' }, h('span', { class: 'queda-menos', 'aria-hidden': 'true' }, '−'), dinero(-queda, 'grande'))
      : dinero(queda, 'grande')),
    h('span', { class: 'queda-de' }, 'de ', euros(importe), icono('editar')),
    h('span', { class: 'progreso', 'aria-hidden': 'true' }, h('span', { style: `width:${Math.min(100, p * 100).toFixed(1)}%` })),
    h('span', { class: 'hero-sub queda-detalle' },
      `Gastado: ${euros(gastado)}${heredadoDe ? ` · Cifra copiada de ${nombreMes(heredadoDe)}` : ''}`));
}

/** Cifra "Para gastar" del mes. Los meses siguientes sin cifra propia usan la misma. */
function formParaGastar(ym) {
  const { importe } = paraGastar(store.get(), ym);
  let input;
  abrirModal(`Para gastar en ${nombreMes(ym)}`, (cerrar) => {
    input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: importe != null ? centsToInput(importe) : '' });
    return h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const v = parseEuros(input.value);
        if (Number.isNaN(v)) return toast('Importe no válido');
        store.update((st) => { st.paraGastar[ym] = v; });
        cerrar();
        toast('Guardado');
      },
    },
      h('p', { class: 'modal-text' }, 'Lo que dejas en ING después de pasar dinero a ahorro e Imagin. Se copia sola al mes siguiente.'),
      campo('Importe', inputEuro(input, true), 'para-gastar'),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar')));
  });
  input.focus();
  input.select();
}

/** Un quesito por categoría con presupuesto o con gastos de ING este mes. */
function quesitos(s, ym) {
  const rep = repartoMes(s, ym);
  const gastado = gastadoPorCategoria(gastosQueRestan(s, ym));
  const categorias = categoriasDeTipo(s, 'gasto');
  const ids = new Set(categorias.map((c) => c.id));
  // Lo que no tiene categoría también resta: se enseña para que los quesitos cuadren con lo gastado.
  let sinCategoria = 0;
  for (const [id, v] of gastado) if (!ids.has(id)) sinCategoria += v;

  const lista = categorias
    .map((c) => ({ c, presupuesto: importeCat(rep, c.id), gas: gastado.get(c.id) || 0 }))
    .filter((x) => x.presupuesto > 0 || x.gas > 0);
  if (sinCategoria > 0) lista.push({ c: { nombre: 'Sin categoría', emoji: '❔', color: '#94a3b8' }, presupuesto: 0, gas: sinCategoria });

  return h('section', { class: 'card' }, lista.length
    ? h('div', { class: 'circulos circulos-rejilla' }, lista.map((x) => circulo(x.c, x.presupuesto, x.gas)))
    : h('p', { class: 'empty' }, categorias.length
      ? 'Aún no hay gastos este mes.'
      : 'Crea tus categorías en Ajustes para verlas aquí.'));
}

/** Verde, naranja (cerca) o rojo (te pasas). Sin presupuesto: solo lo gastado. */
function circulo(cat, presupuesto, gastado) {
  const p = presupuesto > 0 ? gastado / presupuesto : 1;
  const resto = presupuesto - gastado;
  const estado = !presupuesto ? 'neutro' : resto < 0 ? 'mal' : p >= CERCA ? 'cerca' : 'bien';
  const caja = h('div', {
    class: `circulo ${estado}`,
    role: 'img',
    'aria-label': `${cat.nombre}: ${euros(gastado)}${presupuesto ? ` de ${euros(presupuesto)}` : ' gastados'}`,
  },
    h('div', { class: 'circulo-anillo' },
      anillo(p, { grosor: 9 }),
      h('span', { class: 'circulo-emoji', 'aria-hidden': 'true' }, cat.emoji)),
    h('strong', { class: 'circulo-importe num' }, `${eurosCorto(presupuesto ? Math.abs(resto) : gastado)} €`),
    h('span', { class: 'circulo-nota' }, !presupuesto ? 'gastados' : resto < 0 ? 'de más' : 'restan'),
    h('span', { class: 'circulo-nombre' }, cat.nombre));
  caja.style.setProperty('--cat', cat.color);
  return caja;
}
