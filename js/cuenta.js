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

/*
 * Email al que se envió el código. Se guarda (1 hora) para seguir en el paso del código
 * aunque se reabra Ajustes o el iPhone recargue la app al volver del Correo.
 */
const CLAVE_EMAIL = 'finanzas-email-enviado';
const UNA_HORA = 60 * 60 * 1000;

function leerEmailEnviado() {
  try {
    const { email, hora } = JSON.parse(localStorage.getItem(CLAVE_EMAIL)) || {};
    return email && Date.now() - hora < UNA_HORA ? email : '';
  } catch {
    return '';
  }
}

function recordarEmail(email) {
  emailEnviado = email;
  if (email) localStorage.setItem(CLAVE_EMAIL, JSON.stringify({ email, hora: Date.now() }));
  else localStorage.removeItem(CLAVE_EMAIL);
}

let emailEnviado = leerEmailEnviado();

/** Abre Ajustes solo si había un inicio de sesión a medias (al volver del Correo). */
export const inicioPendiente = () => !auth.sesion() && !!leerEmailEnviado();

/** Sección "Sincronización" de Ajustes. Devuelve { nodo, quitar }. */
export function seccionCuenta() {
  const nodo = h('section', { class: 'settings-section' });
  let editandoClave = false;

  function pintar() {
    const s = auth.sesion();
    nodo.replaceChildren(h('h3', null, 'Sincronización'), ...(s ? conectado(s) : emailEnviado ? pasoCodigo() : pasoEmail()));
  }

  function pasoEmail() {
    const email = h('input', { type: 'email', autocomplete: 'username', required: true, placeholder: 'tu@email.com', 'aria-label': 'Email' });
    const clave = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Contraseña', 'aria-label': 'Contraseña' });
    const entrar = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Entrar');
    const enviar = h('button', {
      class: 'btn btn-block',
      type: 'button',
      onclick: async () => {
        const e = email.value.trim();
        if (!email.checkValidity() || !e) return toast('Escribe tu email');
        enviar.disabled = true;
        try {
          await auth.enviarEmail(e);
          recordarEmail(e);
          pintar();
        } catch (err) {
          toast(err.message);
          enviar.disabled = false;
        }
      },
    }, 'No tengo contraseña: enviarme un email');
    return [
      h('p', { class: 'setting-text' }, 'Entra con tu email para guardar tus datos en la nube y verlos en todos tus dispositivos.'),
      h('form', {
        class: 'form',
        onsubmit: async (e) => {
          e.preventDefault();
          if (!clave.value) return toast('Escribe tu contraseña o pide un email');
          entrar.disabled = true;
          try {
            await auth.entrarConContrasena(email.value.trim(), clave.value);
            toast('Sesión iniciada');
          } catch (err) {
            toast(err.message);
            entrar.disabled = false;
          }
        },
      }, h('div', { class: 'field' }, email), h('div', { class: 'field' }, clave), entrar, enviar),
    ];
  }

  /** Crear o cambiar la contraseña (para entrar sin email, p. ej. desde la app del iPhone). */
  function formContrasena() {
    const clave = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, placeholder: 'Nueva contraseña (mín. 8)', 'aria-label': 'Nueva contraseña' });
    const guardar = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar');
    return h('form', {
      class: 'form',
      onsubmit: async (e) => {
        e.preventDefault();
        if (clave.value.length < 8) return toast('Usa al menos 8 caracteres');
        guardar.disabled = true;
        try {
          await auth.ponerContrasena(clave.value);
          editandoClave = false;
          toast('Contraseña guardada');
          pintar();
        } catch (err) {
          toast(err.message);
          guardar.disabled = false;
        }
      },
    },
    h('div', { class: 'field' }, clave),
    h('div', { class: 'form-actions' },
      h('button', { class: 'btn', type: 'button', onclick: () => { editandoClave = false; pintar(); } }, 'Cancelar'),
      guardar));
  }

  function pasoCodigo() {
    const codigo = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 10, required: true, placeholder: 'Código', 'aria-label': 'Código del email' });
    const entrar = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Entrar');
    return [
      h('p', { class: 'setting-text' }, `Te hemos enviado un email a ${emailEnviado}. Si trae un código, escríbelo aquí.`),
      h('p', { class: 'setting-text muted' }, 'Si solo trae un enlace: ábrelo, ve a Ajustes y crea una contraseña. Luego entra aquí con ella (en el iPhone el enlace se abre en el navegador, no en la app).'),
      h('form', {
        class: 'form',
        onsubmit: async (e) => {
          e.preventDefault();
          entrar.disabled = true;
          try {
            await auth.verificarCodigo(emailEnviado, codigo.value.replace(/\s/g, ''));
            recordarEmail('');
            toast('Sesión iniciada');
          } catch (err) {
            toast(err.message);
            entrar.disabled = false;
          }
        },
      },
      h('div', { class: 'field' }, codigo),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: () => { recordarEmail(''); pintar(); } }, 'Otro email'),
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
        editandoClave
          ? formContrasena()
          : h('button', { class: 'btn btn-block', type: 'button', onclick: () => { editandoClave = true; pintar(); } }, 'Crear o cambiar contraseña'),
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
  // Mientras se escribe la contraseña nueva no se repinta (se borraría lo escrito).
  const q2 = sync.suscribir(() => { if (!editandoClave) pintar(); });
  return { nodo, quitar: () => { q1(); q2(); } };
}
