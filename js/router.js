import { h } from './ui.js';
import { store } from './store.js';

/*
 * Cada vista es un objeto { id, titulo, render(contenedor), grupo? }.
 * Las vistas con el mismo grupo (p. ej. 'plan') se muestran con pestañas internas arriba.
 * Para añadir un apartado nuevo: crear js/views/xxx.js y registrarlo en app.js.
 */
const vistas = [];
const oyentes = new Set();
let actual = null;

export function registrarVista(vista) {
  vistas.push(vista);
}

/** Vuelve a pintar la vista actual (para cambios de estado propios de una vista). */
export let refrescar = () => {};

/** Avisa cada vez que se pinta una vista: fn(vista). */
export function alCambiarVista(fn) {
  oyentes.add(fn);
  if (actual) fn(actual);
}

export const vistasDelGrupo = (grupo) => vistas.filter((v) => v.grupo === grupo);

/** Pestañas internas de un grupo (Nómina · Fijos · Objetivos). */
function subpestanas(vista) {
  return h('nav', { class: 'subpestanas', 'aria-label': 'Apartados del plan' },
    vistasDelGrupo(vista.grupo).map((v) =>
      h('a', { class: 'subpestana', href: `#${v.id}`, 'aria-current': v.id === vista.id ? 'page' : null }, v.titulo)));
}

export function iniciarRouter({ main, titulo }) {
  function render() {
    const id = location.hash.slice(1);
    const vista = vistas.find((v) => v.id === id) || vistas[0];
    const cambia = vista !== actual;
    actual = vista;

    titulo.textContent = vista.grupoTitulo || vista.titulo;
    document.title = `${vista.titulo} · Finanzas`;

    const scroll = window.scrollY;
    main.replaceChildren();
    if (vista.grupo) main.append(subpestanas(vista));
    vista.render(main);
    window.scrollTo(0, cambia ? 0 : scroll);
    oyentes.forEach((fn) => fn(vista));
  }

  refrescar = render;
  window.addEventListener('hashchange', render);
  store.subscribe(render);
  render();
}
