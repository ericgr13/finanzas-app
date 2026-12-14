// Color y modo antes de pintar, para que no parpadee (se carga sin esperar, en <head>).
try {
  var r = document.documentElement, t = localStorage.getItem('finanzas-tema'), m = localStorage.getItem('finanzas-modo');
  if (t) r.dataset.tema = t;
  if (m === 'oscuro' || ((!m || m === 'auto') && matchMedia('(prefers-color-scheme: dark)').matches)) r.dataset.esquema = 'oscuro';
} catch (e) {}
