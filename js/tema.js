/* Color principal y modo claro/oscuro. Se guardan solo en este dispositivo. */
const CLAVE_COLOR = 'finanzas-tema';
const CLAVE_MODO = 'finanzas-modo';

export const TEMAS = {
  verde: { nombre: 'Verde', color: '#22c55e' },
  azul: { nombre: 'Azul', color: '#3b82f6' },
  naranja: { nombre: 'Naranja', color: '#f97316' },
};

export const MODOS = { auto: 'Automático', claro: 'Claro', oscuro: 'Oscuro' };

const sistemaOscuro = matchMedia('(prefers-color-scheme: dark)');

export const temaActual = () => (TEMAS[localStorage.getItem(CLAVE_COLOR)] ? localStorage.getItem(CLAVE_COLOR) : 'azul');
export const modoActual = () => (MODOS[localStorage.getItem(CLAVE_MODO)] ? localStorage.getItem(CLAVE_MODO) : 'auto');

function pintar() {
  const raiz = document.documentElement;
  const modo = modoActual();
  const oscuro = modo === 'oscuro' || (modo === 'auto' && sistemaOscuro.matches);
  raiz.dataset.tema = temaActual();
  raiz.dataset.esquema = oscuro ? 'oscuro' : 'claro';
  // Color de la barra del sistema = color de la cabecera
  requestAnimationFrame(() => {
    const color = getComputedStyle(raiz).getPropertyValue('--cabecera-solida').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color || '#1d4ed8');
  });
}

export function aplicarTema(tema) {
  if (TEMAS[tema]) localStorage.setItem(CLAVE_COLOR, tema);
  pintar();
}

export function aplicarModo(modo) {
  if (MODOS[modo]) localStorage.setItem(CLAVE_MODO, modo);
  pintar();
}

export function iniciarTema() {
  pintar();
  sistemaOscuro.addEventListener('change', pintar);
}
