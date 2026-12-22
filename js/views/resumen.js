import { store } from '../store.js';
import { euros, eurosCorto, parseEuros, centsToInput, mesLabel, mesActual } from '../format.js';
import { h, anadir, dinero, abrirModal, toast, campo, inputEuro } from '../ui.js';
import { icono, anillo } from '../iconos.js';
import { categoriasDeTipo, gastosQueRestan, gastadoPorCategoria, teQuedan, paraGastar, repartoMes, importeCat } from '../calculos.js';
import { mesSeleccionado, selectorMes } from '../mes.js';

const MES_AJUSTE = '2026-12'; // único mes con el campo "Ajuste" (para cuadrar al empezar)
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
  const { importe, partes, heredadoDe, gastado, queda } = teQuedan(s, ym);
  const editar = () => formParaGastar(ym);

  if (importe == null) {
    return h('button', { class: 'card hero centrado queda-mes', type: 'button', onclick: editar },
      h('span', { class: 'hero-nota' }, '¿Cuánto tienes para gastar este mes?'),
      h('span', { class: 'hero-sub' }, 'Pon tu nómina y lo que pasas a ahorro y a Imagin.'),
      h('span', { class: 'btn btn-primary' }, 'Poner la cifra'));
  }

  const titulo = ym === mesActual() ? 'Te quedan' : `Te quedan en ${nombreMes(ym)}`;
  const pasado = queda < 0;
  const p = importe > 0 ? gastado / importe : pasado ? 1 : 0;
  return h('button', {
    class: `card hero centrado queda-mes${pasado ? ' estado-error' : ''}`,
    type: 'button',
    'aria-label': `${titulo} ${conSigno(queda)} de ${conSigno(importe)}. ${partes ? `${desglose(partes, importe)}. ` : ''}Cambiar`,
    onclick: editar,
  },
    h('span', { class: 'mini-label' }, titulo),
    h('span', { class: 'hero-cifra' }, pasado
      ? h('span', { class: 'negativo' }, h('span', { class: 'queda-menos', 'aria-hidden': 'true' }, '−'), dinero(-queda, 'grande'))
      : dinero(queda, 'grande')),
    h('span', { class: 'queda-de' }, 'de ', conSigno(importe), icono('editar')),
    partes && h('span', { class: 'hero-sub queda-detalle' }, desglose(partes, importe)),
    h('span', { class: 'progreso', 'aria-hidden': 'true' }, h('span', { style: `width:${Math.min(100, p * 100).toFixed(1)}%` })),
    h('span', { class: 'hero-sub queda-detalle' },
      `Gastado: ${euros(gastado)}${heredadoDe ? ` · Cifra copiada de ${nombreMes(heredadoDe)}` : ''}`));
}

/** "Nómina N € → 💰 Ahorro A € · 🧾 Imagin I € · 🛒 Para gastar Y €" (con el ajuste, si lo hay). */
const desglose = (p, importe) => [
  `Nómina ${euros(p.nomina)} → 💰 Ahorro ${euros(p.ahorro)}`,
  `🧾 Imagin ${euros(p.imagin)}`,
  p.ajuste && `Ajuste ${p.ajuste > 0 ? '+' : ''}${conSigno(p.ajuste)}`,
  `🛒 Para gastar ${conSigno(importe)}`,
].filter(Boolean).join(' · ');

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
