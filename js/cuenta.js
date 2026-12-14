import { auth } from './auth.js';
import { sync, sincronizar, cerrarSesion, hayPendientes } from './sync.js';
import { h, confirmar, toast } from './ui.js';

const TEXTOS = {
  inactivo: '',
  sincronizando: 'Sincronizando…',
  ok: '✓ Todo guardado en la nube',
  pendiente: 'Hay cambios por subir',
  'sin-conexion': 'Sin conexión: se subirá al volver',
  conflicto: 'Falta elegir qué datos conservar',
  error: 'No se pudo sincronizar',
};

let emailEnviado = ''; // para seguir en el paso del código si se reabre Ajustes

/** Sección "Sincronización" de Ajustes. Devuelve { nodo, quitar }. */
export function seccionCuenta() {
  const nodo = h('section', { class: 'settings-section' });

  function pintar() {
    const s = auth.sesion();
    nodo.replaceChildren(h('h3', null, 'Sincronización'), ...(s ? conectado(s) : emailEnviado ? pasoCodigo() : pasoEmail()));
  }

  function pasoEmail() {
    const email = h('input', { type: 'email', autocomplete: 'email', required: true, placeholder: 'tu@email.com' });
    const enviar = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Enviarme un enlace');
    return [
      h('p', { class: 'setting-text' }, 'Entra con tu email para guardar tus datos en la nube y verlos en todos tus dispositivos.'),
      h('form', {
        class: 'form',
        onsubmit: async (e) => {
          e.preventDefault();
          enviar.disabled = true;
          try {
            await auth.enviarEmail(email.value.trim());
            emailEnviado = email.value.trim();
            pintar();
          } catch (err) {
            toast(err.message);
            enviar.disabled = false;
          }
        },
      }, h('div', { class: 'field' }, email), enviar),
    ];
  }

  function pasoCodigo() {
    const codigo = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 10, required: true, placeholder: 'Código', 'aria-label': 'Código del email' });
    const entrar = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Entrar');
    return [
      h('p', { class: 'setting-text' }, `Te hemos enviado un email a ${emailEnviado}. Abre el enlace en este dispositivo o escribe aquí el código.`),
      h('form', {
        class: 'form',
        onsubmit: async (e) => {
          e.preventDefault();
          entrar.disabled = true;
          try {
            await auth.verificarCodigo(emailEnviado, codigo.value.replace(/\s/g, ''));
            emailEnviado = '';
            toast('Sesión iniciada');
          } catch (err) {
            toast(err.message);
            entrar.disabled = false;
          }
        },
      },
      h('div', { class: 'field' }, codigo),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: () => { emailEnviado = ''; pintar(); } }, 'Otro email'),
        entrar)),
    ];
  }

  function conectado(s) {
    const { tipo, mensaje } = sync.estado();
    const texto = tipo === 'error' && mensaje ? `${TEXTOS.error}: ${mensaje}` : TEXTOS[tipo];
    return [
      h('p', { class: 'setting-text' }, 'Conectado como ', h('strong', null, s.email)),
      texto && h('p', { class: `setting-text sync-${tipo}` }, texto),
      h('div', { class: 'settings-actions' },
        h('button', { class: 'btn btn-block', type: 'button', disabled: tipo === 'sincronizando', onclick: () => sincronizar() },
          tipo === 'conflicto' ? 'Elegir datos' : '↻ Sincronizar ahora'),
        h('button', { class: 'btn btn-block', type: 'button', onclick: salir }, 'Cerrar sesión')),
    ];
  }

  async function salir() {
    const aviso = hayPendientes()
      ? 'Hay cambios que aún no se han subido a la nube y se perderán. Se borrarán los datos de este dispositivo. ¿Cerrar sesión?'
      : 'Tus datos seguirán en la nube, pero se borrarán de este dispositivo. ¿Cerrar sesión?';
    if (!(await confirmar(aviso, { ok: 'Cerrar sesión', peligro: hayPendientes() }))) return;
    await cerrarSesion();
    toast('Sesión cerrada');
  }

  pintar();
  const q1 = auth.suscribir(pintar);
  const q2 = sync.suscribir(pintar);
  return { nodo, quitar: () => { q1(); q2(); } };
}
