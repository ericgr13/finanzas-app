/* Modo claro/oscuro. Se guarda solo en este dispositivo. */
const CLAVE_MODO = 'finanzas-modo';

export const MODOS = { auto: 'Automático', claro: 'Claro', oscuro: 'Oscuro' };

const sistemaOscuro = matchMedia('(prefers-color-scheme: dark)');

export const modoActual = () => (MODOS[localStorage.getItem(CLAVE_MODO)] ? localStorage.getItem(CLAVE_MODO) : 'oscuro');

function pintar() {
  const raiz = document.documentElement;
  const modo = modoActual();
  const oscuro = modo === 'oscuro' || (modo === 'auto' && sistemaOscuro.matches);
  raiz.dataset.esquema = oscuro ? 'oscuro' : 'claro';
  // La barra del sistema, del color del fondo
  requestAnimationFrame(() => {
    const color = getComputedStyle(raiz).getPropertyValue('--bg').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color || '#121416');
  });
}

export function aplicarModo(modo) {
  if (MODOS[modo]) localStorage.setItem(CLAVE_MODO, modo);
  pintar();
}

export function iniciarTema() {
  pintar();
  sistemaOscuro.addEventListener('change', pintar);
}
