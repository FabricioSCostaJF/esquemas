// Tema antes do primeiro pixel, para não piscar o errado. Arquivo à parte porque a CSP não deixa script na página.
var t = 'sistema'
try {
  t = JSON.parse(localStorage.getItem('esq.pref.tema') || '"sistema"')
} catch (_) {}
document.documentElement.dataset.tema = t === 'claro' || t === 'escuro' ? t : matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro'
