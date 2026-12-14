import { h } from './ui.js';
import { store } from './store.js';

/*
 * Cada vista es un objeto { id, titulo, icono, render(contenedor) }.
 * Para añadir un apartado nuevo: crear js/views/xxx.js y registrarlo en app.js.
 */
const vistas = [];
let actual = null;

export function registrarVista(vista) {
  vistas.push(vista);
}

/** Vuelve a pintar la vista actual (para cambios de estado propios de una vista). */
export let refrescar = () => {};

export function iniciarRouter({ main, nav, titulo }) {
  nav.replaceChildren(...vistas.map((v) =>
    h('a', { class: 'nav-item', href: `#${v.id}`, 'data-id': v.id },
      h('span', { class: 'nav-icon', 'aria-hidden': 'true' }, v.icono),
      h('span', null, v.titulo))));

  function render() {
    const id = location.hash.slice(1);
    const vista = vistas.find((v) => v.id === id) || vistas[0];
    const cambia = vista !== actual;
    actual = vista;

    for (const a of nav.children) {
      if (a.dataset.id === vista.id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    titulo.textContent = vista.titulo;
    document.title = `${vista.titulo} · Finanzas`;

    const scroll = window.scrollY;
    main.replaceChildren();
    vista.render(main);
    window.scrollTo(0, cambia ? 0 : scroll);
  }

  refrescar = render;
  window.addEventListener('hashchange', render);
  store.subscribe(render);
  render();
}
