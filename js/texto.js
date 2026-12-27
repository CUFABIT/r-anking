// Convierte el texto de los ejercicios en HTML y prepara las plantillas .R.

import { conDatos } from './ejercicios.js';

const ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ENTIDADES[c]);

const CODIGO = /``\s?(.+?)\s?``|`([^`]+)`/g;

// Una línea: `código`, x^{2} y x_{2}.
export function linea(t) {
  const trozos = [];
  return esc(t.replace(CODIGO, (_, a, b) => `\u0001${trozos.push(a ?? b) - 1}\u0001`))
    .replace(/\^\{(.+?)\}/g, '<sup>$1</sup>')
    .replace(/_\{(.+?)\}/g, '<sub>$1</sub>')
    .replace(/\u0001(\d+)\u0001/g, (_, i) => `<code>${esc(trozos[i])}</code>`);
}

// Colorea comentarios, textos y palabras clave de R.
export function pintaR(codigo) {
  const partes = /(#[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\b(?:function|if|else|for|while|repeat|break|in|return|TRUE|FALSE|NULL|NA)\b(?![.\w]))|([\w.]+|[^])/g;
  return codigo.replace(partes, (t, comentario, texto, clave) => {
    const tipo = comentario ? 'com' : texto ? 'txt' : clave ? 'cla' : '';
    return tipo ? `<span class="r-${tipo}">${esc(t)}</span>` : esc(t);
  });
}

// Bloques: párrafos, listas (con sublistas) y código con cuatro espacios.
export function html(texto) {
  let sale = '';
  let lista = null;     // 'ol' | 'ul'
  let dentro = false;   // sublista abierta dentro de un punto numerado
  let hueco = false;    // la línea anterior estaba en blanco
  let parrafo = [];
  let codigo = [];
  const cierraSub = () => { if (dentro) sale += '</ul>'; dentro = false; };
  const cierraLista = () => { cierraSub(); if (lista) sale += `</li></${lista}>`; lista = null; };
  const vuelca = () => {
    if (parrafo.length) sale += `<p>${linea(parrafo.join(' '))}</p>`;
    if (codigo.length) sale += `<pre><code>${pintaR(codigo.join('\n'))}</code></pre>`;
    parrafo = [];
    codigo = [];
  };
  for (const l of [...texto.split('\n'), '']) {
    let m;
    if (l.startsWith('    ')) {
      codigo.push(l.slice(4));
    } else if (!l.trim()) {
      vuelca();
    } else if ((m = l.match(/^(\d+)\. (.*)$/))) {
      vuelca();
      if (lista === 'ol') { cierraSub(); sale += '</li>'; } else { cierraLista(); sale += `<ol start="${m[1]}">`; lista = 'ol'; }
      sale += `<li>${linea(m[2])}`;
    } else if ((m = l.match(/^- (.*)$/))) {
      vuelca();
      if (lista === 'ol' && !hueco) {
        if (!dentro) sale += '<ul>';
        dentro = true;
        sale += `<li>${linea(m[1])}</li>`;
      } else {
        if (lista === 'ul') sale += '</li>'; else { cierraLista(); sale += '<ul>'; lista = 'ul'; }
        sale += `<li>${linea(m[1])}`;
      }
    } else {
      if (!parrafo.length) { vuelca(); cierraLista(); }
      parrafo.push(l);
    }
    hueco = !l.trim();
  }
  cierraLista();
  return sale;
}

// ---- Plantillas -------------------------------------------------------------

// En un comentario de R no hay superíndices: e^{−1 / x} pasa a e^(−1 / x) y x^{2} a x^2.
const liso = (t) => t.replace(CODIGO, (_, a, b) => a ?? b)
  .replace(/([\^_])\{(.+?)\}/g, (_, signo, dentro) => signo + (/^\w+$/.test(dentro) ? dentro : `(${dentro})`));

function comenta(texto, ancho = 78) {
  const sale = [];
  for (const l of liso(texto).split('\n')) {
    const sangria = l.match(/^(\d+\. |- |\s*)/)[0].length;
    let fila = '';
    for (const palabra of l.split(/ (?=\S)/)) {
      if (fila && (fila + ' ' + palabra).length > ancho) { sale.push(fila); fila = ' '.repeat(sangria) + palabra; } else fila = fila ? `${fila} ${palabra}` : palabra;
    }
    sale.push(fila);
  }
  return sale.map((f) => (f ? `# ${f}` : '#'));
}

export const nombreArchivo = (e) => `${e.id}.R`;

export function plantilla(e, base) {
  return [
    `#@ ${e.id}`,
    `# ${e.titulo}`,
    '# No borres la primera línea: la web la usa para saber qué ejercicio es.',
    '#',
    ...comenta(e.haz),
    '',
    conDatos(e.plantilla, base),
    '',
  ].join('\n');
}

// Ejercicio al que pertenece un archivo, según su primera línea.
export const etiqueta = (codigo) => codigo.match(/^\s*#@\s*(\d+-\d+)/m)?.[1] ?? null;
