import { store, uid } from '../store.js';
import { euros, parseEuros, centsToInput, mesLabel, mesActual, pctDe } from '../format.js';
import { h, anadir, abrirModal, confirmar, toast, campo, inputEuro, dinero, chip } from '../ui.js';
import { icono } from '../iconos.js';
import { categoriasDeTipo, progresoObjetivo } from '../calculos.js';

const MES = /^\d{4}-\d{2}$/;

/*
 * Objetivos de ahorro: cada uno va unido a una categoría de ahorro y avanza con
 * lo que se asigna a esa categoría cada mes (más lo que ya se tuviera ahorrado).
 */
export default {
  id: 'objetivos',
  titulo: 'Objetivos',
  grupo: 'plan',
  grupoTitulo: 'Plan',
  render(el) {
    const s = store.get();
    const hoy = mesActual();
    const porId = new Map(s.categorias.map((c) => [c.id, c]));
    const lista = [...s.objetivos].sort((a, b) => a.limite.localeCompare(b.limite));

    anadir(el,
      h('div', { class: 'seccion-titulo' },
        h('h2', null, 'Objetivos de ahorro'),
        h('button', { class: 'link', type: 'button', onclick: () => formObjetivo(null) }, 'Añadir ›')),

      lista.length
        ? lista.map((o) => tarjeta(o, porId.get(o.categoriaId), progresoObjetivo(s, o, hoy), hoy))
        : h('button', { class: 'vacio-accion', type: 'button', onclick: () => formObjetivo(null) },
          h('strong', null, 'Crea tu primer objetivo'),
          h('span', null, 'Un viaje, un colchón para imprevistos, la entrada de un coche… Te diré cuánto apartar cada mes para llegar a tiempo.')),
    );
  },
};

function tarjeta(o, cat, pr, hoy) {
  const conseguido = pr.falta === 0;
  const vencido = !conseguido && o.limite < hoy;
  const estado = conseguido ? 'bien' : vencido || (pr.mesesRestantes > 0 && pr.apartas < pr.alMes) ? 'mal' : 'bien';

  let consejo;
  if (conseguido) consejo = h('p', { class: 'objetivo-consejo bien' }, '🎉 ¡Objetivo conseguido!');
  else if (vencido) consejo = h('p', { class: 'objetivo-consejo mal' }, `La fecha límite ya pasó. Te faltaron ${euros(pr.falta)}.`);
  else if (pr.mesesRestantes === 0) consejo = h('p', { class: 'objetivo-consejo mal' }, `Este mes es el último: te faltan ${euros(pr.falta)}.`);
  else {
    consejo = h('div', { class: 'objetivo-consejo' },
      h('div', { class: 'objetivo-almes' },
        h('span', null, 'Tendrías que apartar'),
        h('span', null, dinero(pr.alMes, 'medio'), h('small', null, ' /mes'))),
      h('p', { class: `objetivo-nota ${estado}` },
        `${pr.mesesRestantes} ${pr.mesesRestantes === 1 ? 'mes' : 'meses'} hasta ${mesLabel(o.limite).toLowerCase()}. `,
        !cat ? 'Une el objetivo a una categoría de ahorro para que avance solo.'
          : pr.apartas >= pr.alMes ? `Ahora apartas ${euros(pr.apartas)} al mes: vas bien.`
            : `Ahora apartas ${euros(pr.apartas)} al mes: te faltan ${euros(pr.alMes - pr.apartas)} al mes.`));
  }

  const barra = h('div', { class: 'progreso objetivo-barra', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(Math.min(1, pr.p) * 100), 'aria-label': `Progreso de ${o.nombre}` },
    h('span', { style: `width:${Math.min(100, pr.p * 100).toFixed(1)}%` }));
  if (cat?.color) barra.style.setProperty('--c', cat.color);

  return h('button', { class: `card objetivo ${estado}`, type: 'button', onclick: () => formObjetivo(o), 'aria-label': `Editar ${o.nombre}` },
    h('div', { class: 'objetivo-cab' },
      h('span', { class: 'objetivo-nombre' }, o.nombre),
      h('strong', { class: 'objetivo-pct num' }, pctDe(pr.ahorrado, o.objetivo))),
    barra,
    h('div', { class: 'objetivo-cifras' },
      h('span', null, dinero(pr.ahorrado), h('span', { class: 'muted' }, ` de ${euros(o.objetivo)}`)),
      cat ? chip(cat) : h('span', { class: 'row-sub' }, 'Sin categoría')),
    consejo);
}

function formObjetivo(obj) {
  const s = store.get();
  const usadas = new Set(s.objetivos.filter((o) => o.id !== obj?.id).map((o) => o.categoriaId));
  const categorias = categoriasDeTipo(s, 'ahorro').filter((c) => !usadas.has(c.id));
  if (!obj && !categorias.length) {
    return toast(categoriasDeTipo(s, 'ahorro').length
      ? 'Todas tus categorías de ahorro ya tienen un objetivo'
      : 'Primero crea una categoría de tipo Ahorro en Nómina');
  }
  const hoy = mesActual();

  abrirModal(obj ? 'Editar objetivo' : 'Nuevo objetivo', (cerrar) => {
    const nombre = h('input', { type: 'text', maxlength: 40, autocomplete: 'off', placeholder: 'Ej. Viaje a Japón', value: obj?.nombre ?? '' });
    const importe = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: obj ? centsToInput(obj.objetivo) : '' });
    const limite = h('input', { type: 'month', min: hoy, placeholder: 'AAAA-MM', value: obj?.limite ?? '' });
    const categoria = h('select', null,
      h('option', { value: '' }, 'Sin categoría'),
      categorias.map((c) => h('option', { value: c.id, selected: c.id === (obj ? obj.categoriaId : categorias[0]?.id) }, `${c.emoji} ${c.nombre}`)));
    const inicial = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: obj?.inicial ? centsToInput(obj.inicial) : '' });
    const desde = h('input', { type: 'month', max: hoy, placeholder: 'AAAA-MM', value: obj?.desde ?? hoy });

    return h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const n = nombre.value.trim();
        const imp = parseEuros(importe.value);
        const ini = inicial.value.trim() ? parseEuros(inicial.value) : 0;
        if (!n) return toast('Pon un nombre');
        if (!(imp > 0)) return toast('Importe objetivo no válido');
        if (!MES.test(limite.value)) return toast('Elige la fecha límite');
        if (!(ini >= 0)) return toast('Lo que ya tienes ahorrado no es válido');
        if (!MES.test(desde.value)) return toast('Elige desde cuándo contar');
        if (desde.value > limite.value) return toast('La fecha límite es anterior a cuando empiezas a contar');
        const datos = { nombre: n, objetivo: imp, limite: limite.value, categoriaId: categoria.value || null, inicial: ini, desde: desde.value };
        store.update((st) => {
          const existente = obj && st.objetivos.find((x) => x.id === obj.id);
          if (existente) Object.assign(existente, datos);
          else st.objetivos.push({ id: uid('o'), ...datos });
        });
        cerrar();
        toast(obj ? 'Objetivo guardado' : 'Objetivo creado');
      },
    },
      campo('Nombre', nombre, 'obj-nombre'),
      campo('Importe objetivo', inputEuro(importe, true), 'obj-importe'),
      campo('Fecha límite', limite, 'obj-limite'),
      campo('Categoría de ahorro', categoria, 'obj-categoria'),
      campo('Ya tengo ahorrado (opcional)', inputEuro(inicial), 'obj-inicial'),
      campo('Empezar a contar desde', desde, 'obj-desde'),
      h('p', { class: 'nota-form' }, 'Cada mes se suma lo que asignas a la categoría en Nómina, desde el mes indicado.'),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar')),
      obj && h('button', {
        class: 'btn btn-texto-peligro',
        type: 'button',
        onclick: async () => {
          if (!(await confirmar(`¿Borrar el objetivo "${obj.nombre}"? Lo ahorrado en la categoría no cambia.`, { ok: 'Borrar', peligro: true }))) return;
          store.update((st) => { st.objetivos = st.objetivos.filter((x) => x.id !== obj.id); });
          cerrar();
          toast('Objetivo borrado');
        },
      }, icono('papelera'), 'Borrar objetivo'));
  });
}
