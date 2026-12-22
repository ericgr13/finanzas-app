// Modo antes de pintar, para que no parpadee (se carga sin esperar, en <head>). Sin elegir nada: oscuro.
try {
  var m = localStorage.getItem('finanzas-modo');
  if (m === 'claro' || (m === 'auto' && !matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.dataset.esquema = 'claro';
} catch (e) {}
