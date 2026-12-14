import { SUPABASE_URL, SUPABASE_CLAVE } from './config.js';

/*
 * Inicio de sesión sin contraseña: Supabase envía un email con un enlace
 * (y un código, si la plantilla incluye {{ .Token }}).
 * Sesión guardada: { access, refresh, expira (segundos), usuario, email }
 */
const CLAVE = 'finanzas-sesion';
const oyentes = new Set();
let sesion = leer();
let renovando = null;

function leer() {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE));
    return s?.access && s?.refresh ? s : null;
  } catch {
    return null;
  }
}

function fijar(s) {
  sesion = s;
  if (s) localStorage.setItem(CLAVE, JSON.stringify(s));
  else localStorage.removeItem(CLAVE);
  oyentes.forEach((fn) => fn(s));
}

function contenidoToken(token) {
  const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(decodeURIComponent(escape(atob(b64))));
}

function desdeRespuesta(r) {
  const p = contenidoToken(r.access_token);
  return {
    access: r.access_token,
    refresh: r.refresh_token,
    expira: +r.expires_at || p.exp || Math.floor(Date.now() / 1000) + (+r.expires_in || 3600),
    usuario: p.sub,
    email: p.email || r.user?.email || '',
  };
}

function mensajeError(status, j) {
  const txt = `${j.error_code || ''} ${j.msg || j.error_description || j.message || ''}`;
  if (/invalid_credentials|invalid login/i.test(txt)) return 'Email o contraseña incorrectos';
  if (/weak_password|password should/i.test(txt)) return 'Contraseña demasiado débil: usa al menos 8 caracteres';
  if (/same_password/i.test(txt)) return 'Es la misma contraseña que ya tenías';
  if (/signups? not allowed|otp_disabled|user not found/i.test(txt)) return 'Este email no tiene cuenta en la app';
  const segundos = txt.match(/after (\d+) seconds?/i)?.[1];
  if (segundos) return `Espera ${segundos} segundos antes de pedir otro email`;
  if (/email rate limit|over_email_send_rate_limit/i.test(txt)) return 'Se han pedido demasiados emails. Espera hasta 1 hora y pide solo uno';
  if (status === 429 || /rate limit|security purposes/i.test(txt)) return 'Demasiados intentos seguidos. Espera unos minutos';
  if (/otp_expired|expired|invalid/i.test(txt)) return 'El código no es correcto o ha caducado';
  if (/email/i.test(txt) && status === 400) return 'Revisa el email';
  return j.msg || j.error_description || j.message || `Error ${status}`;
}

async function peticion(ruta, cuerpo, { metodo = 'POST', token } = {}) {
  const headers = { apikey: SUPABASE_CLAVE, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/${ruta}`, {
    method: metodo,
    headers,
    body: JSON.stringify(cuerpo),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(mensajeError(res.status, j));
    e.status = res.status;
    throw e;
  }
  return j;
}

const urlApp = () => location.origin + location.pathname;

export const auth = {
  sesion: () => sesion,

  enviarEmail: (email) =>
    peticion(`otp?redirect_to=${encodeURIComponent(urlApp())}`, { email, create_user: false }), // no se crean cuentas nuevas desde la app

  async verificarCodigo(email, codigo) {
    fijar(desdeRespuesta(await peticion('verify', { type: 'email', email, token: codigo })));
  },

  async entrarConContrasena(email, password) {
    fijar(desdeRespuesta(await peticion('token?grant_type=password', { email, password })));
  },

  /** Crea o cambia la contraseña de la cuenta con sesión iniciada. */
  async ponerContrasena(password) {
    const token = await this.token();
    if (!token) throw new Error('No has iniciado sesión');
    await peticion('user', { password }, { metodo: 'PUT', token });
  },

  /** Al volver desde el enlace del email los datos llegan tras '#'. Llamar antes del router. */
  leerRetorno() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.has('access_token') && !p.has('error')) return null;
    history.replaceState(null, '', location.pathname + location.search);
    if (p.has('error')) {
      const txt = `${p.get('error_code')} ${p.get('error_description')}`;
      return { error: /expired/i.test(txt) ? 'El enlace ha caducado. Pide otro.' : 'No se pudo iniciar sesión' };
    }
    try {
      fijar(desdeRespuesta(Object.fromEntries(p)));
      return { ok: true };
    } catch {
      return { error: 'No se pudo iniciar sesión' };
    }
  },

  /** Token válido para hablar con Supabase (lo renueva si va a caducar). */
  async token() {
    if (!sesion) return null;
    if (sesion.expira - 60 > Date.now() / 1000) return sesion.access;
    renovando ??= peticion('token?grant_type=refresh_token', { refresh_token: sesion.refresh })
      .then((r) => fijar(desdeRespuesta(r)))
      .catch((e) => {
        if (e.status >= 400 && e.status < 500) {
          fijar(null);
          throw new Error('La sesión ha caducado. Vuelve a entrar.');
        }
        throw e;
      })
      .finally(() => { renovando = null; });
    await renovando;
    return sesion?.access ?? null;
  },

  async cerrar() {
    const access = sesion?.access;
    fijar(null);
    if (access) {
      fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: 'POST',
        headers: { apikey: SUPABASE_CLAVE, Authorization: `Bearer ${access}` },
      }).catch(() => {});
    }
  },

  suscribir(fn) {
    oyentes.add(fn);
    return () => oyentes.delete(fn);
  },
};
