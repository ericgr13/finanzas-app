import { store, uid } from '../store.js';
import { euros, parseEuros, centsToInput, mesLabel, mesActual, hoyISO, fechaCorta } from '../format.js';
import { h, anadir, abrirModal, confirmar, toast, campo, inputEuro, dinero, chip } from '../ui.js';
import { icono } from '../iconos.js';
import { repartoMes, mesEditable, totalFijos, sumar, fijosDelMes, provisionMes, cuentaRecibos, cuentaDeFijo } from '../calculos.js';
import { mesSeleccionado, selectorMes } from '../mes.js';
import { formTransferencia } from './transferencias.js';

/*
 * Gastos fijos del mes (alquiler, luz, suscripciones…): se copian solos al mes siguiente.
 * Provisión a un mes vista: con la nómina de este mes se aparta en la cuenta de recibos
 * lo que costarán los fijos del mes siguiente. Cada fijo tiene día y cuenta; al marcarlo
 * como pagado se resta de esa cuenta.
 */
export default {
  id: 'fijos',
  titulo: 'Fijos',
  grupo: 'plan',
  grupoTitulo: 'Plan',
  render(el) {
    const s = store.get();
    const ym = mesSeleccionado();
    const rep = repartoMes(s, ym);
    const lista = fijosDelMes(s, ym);
    const tFijos = totalFijos(rep);
    const pagado = sumar(lista.filter((x) => x.pago), (x) => x.pago.importe);
    const porId = new Map(s.categorias.map((c) => [c.id, c]));

    anadir(el,
      selectorMes(),

      rep.heredadoDe && lista.length > 0 && h('p', { class: 'aviso-mes' },
        `Copiados de ${mesLabel(rep.heredadoDe)}. Revísalos: si cambias algo, se guarda solo para ${mesLabel(ym)}.`),

      tarjetaProvision(s, ym),

      h('div', { class: 'seccion-titulo' },
        h('h2', null, `Fijos de ${mesLabel(ym)}`),
        h('button', { class: 'link', type: 'button', onclick: () => formFijo(null, ym) }, 'Añadir ›')),

      lista.length
        ? h('section', { class: 'card' },
          h('ul', { class: 'list' }, lista.map((x) => filaFijo(x, porId.get(x.fijo.categoriaId), ym))),
          h('div', { class: 'total-row total-pie' }, h('span', null, 'Total fijos'), dinero(tFijos)),
          h('div', { class: 'total-row' }, h('span', null, 'Pagado'), dinero(pagado)),
          h('div', { class: 'total-row' }, h('span', null, 'Pendiente'), dinero(sumar(lista.filter((x) => !x.pago), (x) => x.fijo.importe))))
        : h('button', { class: 'vacio-accion', type: 'button', onclick: () => formFijo(null, ym) },
          h('strong', null, 'Apunta tus gastos fijos'),
          h('span', null, 'Lo que pagas cada mes: alquiler, luz, internet, gimnasio… Se copian solos al mes siguiente.')),

      h('a', { class: 'btn btn-block btn-siguiente', href: '#gastos' }, 'Apuntar gastos variables', icono('flecha')),
    );
  },
};

/**
 * Provisión a un mes vista con el saldo real de la cuenta de recibos:
 * saldo a final de mes − fijos de este mes aún por pagar = cubierto para los del mes siguiente.
 */
function tarjetaProvision(s, ym) {
  const pr = provisionMes(s, ym);
  const mes = mesLabel(ym).split(' ')[0].toLowerCase();
  const mesSig = mesLabel(pr.mesSiguiente).split(' ')[0].toLowerCase();

  if (!pr.recibos) {
    return h('section', { class: 'card hero centrado' },
      h('span', { class: 'mini-label' }, `Fijos de ${mesSig}`),
      h('p', { class: 'hero-sub' }, 'En Cuentas, pon tu cuenta de los recibos (p. ej. Imagin) como tipo Recibos y aquí verás si tienes cubiertos los fijos del mes siguiente.'));
  }

  const cubierto = pr.necesaria > 0 && pr.falta === 0;
  const p = pr.necesaria > 0 ? Math.max(0, Math.min(1, pr.cubierto / pr.necesaria)) : 1;
  const sobra = pr.cubierto - pr.necesaria;
  const linea = (texto, cents, clase = '') => h('div', { class: `total-row ${clase}` }, h('span', null, texto), saldo(cents));

  return h('section', { class: `card hero centrado${cubierto ? ' estado-ok' : pr.cubierto < 0 ? ' estado-error' : ''}` },
    h('span', { class: 'mini-label' }, `Cubierto para los fijos de ${mesSig}`),
    h('div', { class: 'hero-cifra' },
      saldo(pr.cubierto, 'grande'),
      h('span', { class: 'hero-nota' }, `de ${euros(pr.necesaria)}`)),
    h('div', { class: 'progreso', role: 'img', 'aria-label': `Cubierto ${euros(Math.max(0, pr.cubierto))} de ${euros(pr.necesaria)}` },
      h('span', { style: `width:${(p * 100).toFixed(1)}%` })),
    h('div', { class: 'provision-cuentas' },
      linea(`${pr.recibos.emoji} Saldo en ${pr.recibos.nombre} a final de ${mes}`, pr.saldo),
      linea(`− Fijos de ${mes} aún por pagar (${pr.pendientes.length})`, -pr.pendiente),
      linea(`= Cubierto para ${mesSig}`, pr.cubierto, 'destacado'),
      linea(`Fijos de ${mesSig} desde ${pr.recibos.nombre}`, pr.necesaria)),
    pr.necesaria === 0
      ? h('p', { class: 'hero-sub' }, `No hay fijos apuntados para ${mesSig}.`)
      : cubierto
        ? h('p', { class: 'hero-sub provision-ok' }, `✓ Los fijos de ${mesSig} están cubiertos${sobra > 0 ? ` y sobran ${euros(sobra)}` : ''}.`)
        : h('button', {
          class: 'btn btn-primary',
          type: 'button',
          onclick: () => formTransferencia({ destinoId: pr.recibos.id, importe: pr.falta, concepto: `Recibos de ${mesSig}` }),
        }, icono('transferencia'), `Pasar ${euros(pr.falta)} a ${pr.recibos.nombre}`));
}
const saldo = (cents, clase = '') => (cents < 0
  ? h('span', { class: 'negativo' }, h('span', { 'aria-hidden': 'true' }, '−'), dinero(-cents, clase))
  : dinero(cents, clase));

function filaFijo({ fijo: f, cuenta, pago }, cat, ym) {
  const detalle = [f.dia ? `Día ${f.dia}` : 'Sin día', cuenta ? `${cuenta.emoji} ${cuenta.nombre}` : null, f.hasta ? `Hasta ${mesLabel(f.hasta).toLowerCase()}` : null].filter(Boolean).join(' · ');
  return h('li', { class: `row fijo${pago ? ' pagado' : ''}` },
    h('button', { class: 'row-main', type: 'button', onclick: () => formFijo(f, ym), 'aria-label': `Editar ${f.nombre}` },
      h('span', { class: 'row-info' },
        h('span', { class: 'row-title' }, f.nombre),
        cat ? chip(cat) : h('span', { class: 'row-sub' }, 'Sin categoría'),
        h('span', { class: 'row-sub row-sub-largo' }, pago ? `Pagado el ${fechaCorta(pago.fecha)} · ${detalle}` : detalle)),
      h('span', { class: 'row-end' }, dinero(f.importe))),
    h('button', {
      class: `pagar-btn${pago ? ' hecho' : ''}`,
      type: 'button',
      'aria-pressed': pago ? 'true' : 'false',
      'aria-label': pago ? `${f.nombre}: pagado. Desmarcar` : `Marcar ${f.nombre} como pagado`,
      onclick: () => (pago ? desmarcar(f, pago) : marcarPagado(f, ym)),
    }, icono('check'), h('span', null, pago ? 'Pagado' : 'Pagar')));
}

/** Fecha del pago: hoy si es este mes; si no, el día del cargo (o el último día del mes). */
function fechaPago(f, ym) {
  if (ym === mesActual()) return hoyISO();
  const [y, m] = ym.split('-').map(Number);
  const dias = new Date(y, m, 0).getDate();
  return `${ym}-${String(Math.min(f.dia ?? dias, dias)).padStart(2, '0')}`;
}

function marcarPagado(f, ym) {
  const s = store.get();
  const cuenta = cuentaDeFijo(s, f);
  store.update((st) => {
    if (st.pagosFijos.some((p) => p.fijoId === f.id && p.mes === ym)) return;
    st.pagosFijos.push({ id: uid('p'), fijoId: f.id, nombre: f.nombre, mes: ym, fecha: fechaPago(f, ym), importe: f.importe, cuentaId: cuenta.id });
  });
  toast(`${f.nombre} pagado: −${euros(f.importe)} de ${cuenta.nombre}`);
}

async function desmarcar(f, pago) {
  if (!(await confirmar(`¿Desmarcar "${f.nombre}" como pagado? Se devuelven ${euros(pago.importe)} al saldo de la cuenta.`, { ok: 'Desmarcar' }))) return;
  store.update((st) => { st.pagosFijos = st.pagosFijos.filter((p) => p.id !== pago.id); });
  toast('Desmarcado');
}

function formFijo(fijo, ym) {
  const s = store.get();
  const categorias = s.categorias.filter((c) => c.tipo === 'gasto');
  const recibos = cuentaRecibos(s);

  abrirModal(fijo ? 'Editar gasto fijo' : 'Nuevo gasto fijo', (cerrar) => {
    const nombre = h('input', { type: 'text', maxlength: 40, autocomplete: 'off', placeholder: 'Ej. Alquiler', value: fijo?.nombre ?? '' });
    const importe = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: fijo ? centsToInput(fijo.importe) : '' });
    const categoria = h('select', null,
      h('option', { value: '' }, 'Sin categoría'),
      categorias.map((c) => h('option', { value: c.id, selected: c.id === fijo?.categoriaId }, `${c.emoji} ${c.nombre}`)));
    const dia = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, autocomplete: 'off', placeholder: 'Ej. 5 (opcional)', value: fijo?.dia ?? '' });
    const cuenta = h('select', null,
      h('option', { value: '' }, recibos ? `Cuenta de recibos (${recibos.nombre})` : 'Cuenta de recibos'),
      s.cuentas.map((c) => h('option', { value: c.id, selected: c.id === fijo?.cuentaId }, `${c.emoji} ${c.nombre}`)));

    const hasta = h('input', { type: 'month', min: ym, placeholder: 'AAAA-MM (opcional)', value: fijo?.hasta ?? '' });

    return h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const n = nombre.value.trim();
        const imp = parseEuros(importe.value);
        const d = dia.value.trim() === '' ? null : Number(dia.value.trim());
        if (!n) return toast('Pon un nombre');
        if (!(imp > 0)) return toast('Importe no válido');
        if (d !== null && !(Number.isInteger(d) && d >= 1 && d <= 31)) return toast('El día tiene que ser del 1 al 31');
        const fin = hasta.value.trim() || null;
        if (fin && !/^\d{4}-(0[1-9]|1[0-2])$/.test(fin)) return toast('El último mes no es válido');
        if (fin && fin < ym) return toast(`El último mes no puede ser anterior a ${mesLabel(ym).toLowerCase()}`);
        const datos = { nombre: n, importe: imp, categoriaId: categoria.value || null, dia: d, cuentaId: cuenta.value || null, hasta: fin };
        store.update((st) => {
          const lista = mesEditable(st, ym).fijos;
          const existente = fijo && lista.find((x) => x.id === fijo.id);
          if (existente) Object.assign(existente, datos);
          else lista.push({ id: uid('f'), ...datos });
        });
        cerrar();
      },
    },
      campo('Importe', inputEuro(importe, true), 'fijo-importe'),
      campo('Concepto', nombre, 'fijo-nombre'),
      campo('Categoría', categoria, 'fijo-categoria'),
      campo('Día del cargo', dia, 'fijo-dia'),
      campo('Se paga desde', cuenta, 'fijo-cuenta'),
      campo('Hasta (opcional)', hasta, 'fijo-hasta'),
      h('p', { class: 'nota-form' }, `Se guarda en ${mesLabel(ym)} y se copia a los meses siguientes (si pones "Hasta", solo hasta ese mes). Al marcarlo como pagado se resta de su cuenta.`),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn', type: 'button', onclick: cerrar }, 'Cancelar'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar')),
      fijo && h('button', {
        class: 'btn btn-texto-peligro',
        type: 'button',
        onclick: async () => {
          if (!(await confirmar(`¿Quitar "${fijo.nombre}" de ${mesLabel(ym)}? Los meses anteriores no cambian. Si ya estaba pagado, el pago se mantiene.`, { ok: 'Quitar', peligro: true }))) return;
          store.update((st) => {
            const m = mesEditable(st, ym);
            m.fijos = m.fijos.filter((x) => x.id !== fijo.id);
          });
          cerrar();
          toast('Gasto fijo quitado');
        },
      }, icono('papelera'), 'Quitar gasto fijo'));
  });
}
