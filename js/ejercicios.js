// Lee los archivos de ejercicios/. El formato está explicado en LEEME.md.

export const ARCHIVOS = [
  '1-manantial', '2-arroyo', '3-rapidos', '4-embalse',
  '5-confluencia', '6-meandros', '7-delta', '8-mar',
];

export const PUNTOS = { corto: 10, medio: 20, largo: 40, simulacro: 80 };

const SECCIONES = /^\[(aprende|haz|plantilla|solucion|pistas|comprueba|variantes|datos)\]$/;

export function leeNivel(texto) {
  const nivel = { ejercicios: [] };
  let ej = null;
  let seccion = null;
  for (const linea of texto.replace(/\r\n?/g, '\n').split('\n')) {
    let m;
    if ((m = linea.match(/^@nivel (\d+)$/))) {
      nivel.n = Number(m[1]);
      ej = seccion = null;
    } else if ((m = linea.match(/^@ejercicio (\d+-\d+) (corto|medio|largo|simulacro)$/))) {
      ej = { id: m[1], tam: m[2], puntos: PUNTOS[m[2]] };
      nivel.ejercicios.push(ej);
      seccion = null;
    } else if (ej && (m = linea.match(SECCIONES))) {
      seccion = m[1];
      ej[seccion] = [];
    } else if (seccion) {
      ej[seccion].push(linea);
    } else if ((m = linea.match(/^(\w+): (.*)$/))) {
      (ej || nivel)[m[1]] = m[2];
    }
  }
  for (const e of nivel.ejercicios) {
    for (const s of ['aprende', 'haz', 'plantilla', 'solucion', 'comprueba']) {
      e[s] = (e[s] || []).join('\n').replace(/^\n+|\s+$/g, '');
    }
    const lista = (s) => (e[s] || []).map((l) => l.trim()).filter(Boolean);
    e.pistas = lista('pistas').map((l) => l.replace(/^- /, ''));
    e.variantes = lista('variantes');
    e.datos = lista('datos');
    e.nivel = nivel.n;
  }
  return nivel;
}

// Cambia {{datos}} por la dirección donde están los archivos de datos.
export const conDatos = (texto, base) => texto.replaceAll('{{datos}}', base);
