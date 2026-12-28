// Dibuja el río de la portada, con una estación a la altura de cada ejercicio de la lista.
// Va por capas, como una pista de juguete: borde negro, filo blanco, lecho seco y agua.
//
// El trazado es una curva senogenerada (Langbein y Leopold, 1966), la que se usa en
// hidrología para describir los meandros: el ángulo del cauce varía como un seno a lo
// largo del río. Con poco giro sale un arroyo casi recto; con mucho, meandros.

const TRAMOS = [            // giro máximo (radianes), longitud de onda y ancho del cauce
  null,
  { giro: 0.75, onda: 150, ancho: 9 },
  { giro: 0.95, onda: 200, ancho: 12 },
  { giro: 0.5, onda: 130, ancho: 16 },
  { giro: 0.3, onda: 300, ancho: 17 },
  { giro: 0.85, onda: 270, ancho: 21 },
  { giro: 1.6, onda: 430, ancho: 23 },
  { giro: 0.65, onda: 300, ancho: 27 },
  { giro: 0.8, onda: 330, ancho: 2 },
];
const PASO = 3;

const azar = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const r1 = (x) => Math.round(x * 10) / 10;
const une = (puntos) => puntos.map((p, i) => `${i ? 'L' : 'M'}${r1(p.x)} ${r1(p.y)}`).join('');

// Forma del río a cada altura, con transición suave entre tramos.
function forma(tramos, y) {
  let i = tramos.findIndex((t) => y < t.abajo);
  if (i < 0) i = tramos.length - 1;
  const t = tramos[i];
  const a = TRAMOS[tramos[Math.max(0, i - 1)].n];
  const b = TRAMOS[t.n];
  const m = Math.min(1, Math.max(0, (y - t.arriba) / 110));
  const s = m * m * (3 - 2 * m);
  return { giro: a.giro + (b.giro - a.giro) * s, onda: a.onda + (b.onda - a.onda) * s, ancho: a.ancho + (b.ancho - a.ancho) * s };
}

function traza({ tramos, ancho, fuente }) {
  const kOnda = Math.max(0.35, ancho / 300);
  const vuelta = Math.min(0.012, 1.2 / ancho);   // fuerza con la que vuelve al centro de la columna
  const kAncho = 0.45 + 0.55 * (ancho / 300);
  const fin = tramos.at(-1).filas.at(-1).y + 4;
  const centro = ancho / 2;
  const puntos = [];
  let { x, y } = fuente;
  let fase = 0;
  while (y < fin && puntos.length < 9000) {
    const f = forma(tramos, y);
    const angulo = f.giro * Math.sin(fase);
    puntos.push({ x, y, angulo, ancho: f.ancho * kAncho });
    x += Math.sin(angulo) * PASO + (centro - x) * vuelta;
    y += Math.cos(angulo) * PASO;
    fase += (2 * Math.PI * PASO) / (f.onda * kOnda);
  }
  return puntos;
}

const desvia = (p, d) => ({ x: p.x + Math.cos(p.angulo) * d, y: p.y - Math.sin(p.angulo) * d });

// Línea de costa: altura sobre el comienzo del mar en cada punto. La usa también la portada.
export const costa = (x) => -14 + 7 * Math.sin(x / 88) + 4 * Math.sin(x / 37 + 1);

export function dibuja(svg, { tramos, ancho, alto, margen, fuente, banderas, recien, alPulsar }) {
  const estrecho = ancho < 160;
  const puntos = traza({ tramos, ancho, fuente });
  const filas = tramos.flatMap((t) => t.filas.map((f) => ({ ...f, n: t.n })));
  let i = 0;
  for (const f of filas) {
    while (i < puntos.length - 1 && puntos[i].y < f.y) i++;
    f.i = i;
  }
  const tramo = (n) => tramos.find((t) => t.n === n);
  const hechosDe = (n) => tramo(n).filas.filter((f) => f.estado === 'hecho').length;
  const negro = [];
  const filo = [];
  const lecho = [];
  const agua = [];
  const encima = [];
  const seco = (d, w) => {
    negro.push(`<path class="negro" d="${d}" stroke-width="${r1(w + (estrecho ? 7 : 11))}"/>`);
    filo.push(`<path class="filo" d="${d}" stroke-width="${r1(w + (estrecho ? 3 : 5))}"/>`);
    lecho.push(`<path class="cauce" d="${d}" stroke-width="${r1(w)}"/>`);
  };
  const mojado = (d, w, clase = '') => {
    agua.push(`<path class="agua ${clase}" d="${d}" stroke-width="${r1(w)}" pathLength="1"/>`);
    agua.push(`<path class="brillo ${clase}" d="${d}" stroke-width="${r1(w * 0.28)}" pathLength="1"/>`);
  };

  // Embalse: se llena desde la presa hacia arriba.
  const emb = tramo(4);
  const presa = emb.filas.at(-1).y + 34;
  const cola = emb.filas[0].y - 30;
  const lado = (s, k) => Array.from({ length: 49 }, (_, j) => {
    const u = j / 48;
    const w = ancho * 0.43 * u ** 0.62 * (1 + 0.11 * Math.sin(8 * u + s) + 0.05 * Math.sin(21 * u + 2 * s)) * k;
    return { x: ancho / 2 + s * w, y: presa - (presa - cola) * (1 - u) * k };
  });
  const vaso = (k) => `${une(lado(-1, k))}${une(lado(1, k).reverse()).replace('M', 'L')}Z`;
  const lleno = hechosDe(4) / emb.filas.length;
  negro.push(`<path class="negro relleno" d="${vaso(1)}" stroke-width="${estrecho ? 7 : 11}"/>`);
  filo.push(`<path class="filo relleno" d="${vaso(1)}" stroke-width="${estrecho ? 3 : 5}"/>`);
  lecho.push(`<path class="cauce relleno" d="${vaso(1)}"/>`);
  agua.push(`<clipPath id="nivel"><rect x="0" width="${ancho}" y="${r1(presa - (presa - cola) * lleno)}" height="${r1((presa - cola) * lleno)}"/></clipPath><path class="agua relleno" clip-path="url(#nivel)" d="${vaso(1)}"/>`);
  agua.push(`<path class="curva" d="${vaso(0.78)}"/><path class="curva" d="${vaso(0.52)}"/>`);
  const [pi, pd] = [lado(-1, 1).at(-1), lado(1, 1).at(-1)];
  const muro = `M${r1(pi.x - 8)} ${presa + 2}Q${ancho / 2} ${presa - 14} ${r1(pd.x + 8)} ${presa + 2}`;
  encima.push(`<path class="presa negro" d="${muro}" stroke-width="${estrecho ? 11 : 17}"/><path class="presa" d="${muro}" stroke-width="${estrecho ? 6 : 10}"/>`);

  // Afluente del tramo 5.
  const junta = puntos[tramo(5).filas[0] ? filas.find((f) => f.n === 5).i - 6 : 0];
  const lejos = -margen - 12;
  const afluente = `M${r1(lejos)} ${r1(junta.y - 150)}C${r1(lejos * 0.55)} ${r1(junta.y - 205)} ${r1(lejos * 0.25)} ${r1(junta.y - 60)} ${r1(ancho * 0.08)} ${r1(junta.y - 112)}S${r1(junta.x - ancho * 0.2)} ${r1(junta.y - 56)} ${r1(junta.x)} ${r1(junta.y)}`;
  seco(afluente, junta.ancho * 0.6);
  if (tramo(5).filas[0].estado === 'hecho') mojado(afluente, junta.ancho * 0.6);

  // Brazos del delta.
  const orillaMar = tramo(8).arriba;
  const delDelta = filas.filter((f) => f.n === 7);
  const brazo = (f, x) => {
    const p = puntos[f.i];
    return `M${r1(p.x)} ${r1(p.y)}C${r1(p.x + (x - p.x) * 0.2)} ${r1(p.y + (orillaMar - p.y) * 0.35)} ${r1(x)} ${r1(p.y + (orillaMar - p.y) * 0.45)} ${r1(x)} ${orillaMar + 10}`;
  };
  [[delDelta[3], ancho * 0.1, 5], [delDelta[6], ancho * 0.9, 9]].forEach(([f, x, cuantos]) => {
    const d = brazo(f, x);
    seco(d, puntos[f.i].ancho * 0.5);
    if (hechosDe(7) >= cuantos) mojado(d, puntos[f.i].ancho * 0.5);
  });

  // El cauce, trozo a trozo: cada ejercicio hecho trae el agua hasta su estación.
  const boca = puntos.findIndex((p) => p.y >= orillaMar + 10);
  filas.forEach((f, k) => {
    const desde = k ? filas[k - 1].i : 0;
    if (f.n === 8) {
      const ruta = puntos.slice(Math.max(desde, boca - 3), f.i + 1);
      encima.unshift(`<path class="ruta" d="${une(ruta)}"/>`);
      if (k && filas[k - 1].n === 8) return;
    }
    const trozo = puntos.slice(desde, (f.n === 8 ? boca : f.i) + 1);
    const d = une(trozo);
    const w = trozo.reduce((s, p) => s + p.ancho, 0) / trozo.length;
    const conAgua = f.n === 8 ? filas[k - 1].estado === 'hecho' : f.estado === 'hecho';
    seco(d, w);
    if (conAgua) mojado(d, w, f.id === recien ? 'llega' : '');
    if (f.n === 3) {
      if (conAgua) for (const s of [-1, 1]) agua.push(`<path class="espuma" d="${une(trozo.map((p) => desvia(p, (s * w) / 4)))}"/>`);
      for (let j = 0; j < 3; j++) {
        const p = trozo[Math.floor(azar(k * 7 + j) * trozo.length)];
        const q = desvia(p, (j % 2 ? 1 : -1) * (w / 2 + 7 + azar(k + j * 3) * 6));
        encima.push(`<ellipse class="piedra" cx="${r1(q.x)}" cy="${r1(q.y)}" rx="${r1(4 + azar(k * 3 + j) * 4)}" ry="${r1(3.5 + azar(k * 5 + j) * 2.5)}"/>`);
      }
    }
  });
  encima.unshift(`<circle class="fuente" cx="${r1(fuente.x)}" cy="${r1(fuente.y)}" r="${estrecho ? 8 : 11}"/>`);

  // Estaciones, unidas a su fila de la lista.
  const radio = estrecho ? 9 : 13;
  const guias = [];
  const estaciones = filas.map((f) => {
    const p = puntos[f.i];
    guias.push(`M${r1(p.x + radio + 3)} ${r1(f.y)}H${ancho}`);
    const dentro = f.estado === 'hecho' ? `<path class="marca" d="M${-radio * 0.48} ${radio * 0.04}L${-radio * 0.12} ${radio * 0.42}L${radio * 0.5} ${-radio * 0.4}"/>` : `<text y="${r1(radio * 0.36)}">${f.id.split('-')[1]}</text>`;
    const aro = f.siguiente ? `<circle class="aro" r="${radio + 7}"/>` : '';
    return `<g class="estacion ${f.estado}${f.id === recien ? ' recien' : ''}" data-id="${f.id}" transform="translate(${r1(p.x)} ${r1(f.y)})">${aro}<circle r="${radio}"/>${dentro}</g>`;
  });

  // Banderas de cada jugador, clavadas en la orilla según sus puntos.
  let suma = 0;
  const cuenta = filas.map((f) => { const antes = suma; suma += f.puntos; return { antes, hasta: suma, i: f.i }; });
  const ocupadas = [];
  const clavadas = banderas.map((b) => {
    const k = Math.max(0, cuenta.findIndex((c) => b.puntos <= c.hasta));
    const desde = k ? cuenta[k - 1].i : 0;
    let j = Math.round(desde + ((cuenta[k].i - desde) * (b.puntos - cuenta[k].antes)) / (cuenta[k].hasta - cuenta[k].antes)) - 4;
    while (j > 0 && ocupadas.some((o) => Math.abs(o - puntos[Math.max(0, j)].y) < 24)) j -= 2;
    const p = puntos[Math.max(0, j)];
    ocupadas.push(p.y);
    const s = p.x > ancho * 0.42 || estrecho ? -1 : 1;
    const nombre = b.apodo.length > 13 ? `${b.apodo.slice(0, 12)}…` : b.apodo;
    const texto = estrecho ? '' : `<text x="${s * 25}" y="-16" text-anchor="${s < 0 ? 'end' : 'start'}">${b.esc(nombre)}</text>`;
    return `<g class="bandera${b.yo ? ' yo' : ''}" transform="translate(${r1(p.x + s * (p.ancho / 2 + 7))} ${r1(p.y)})"><title>${b.esc(b.apodo)}: ${b.puntos} puntos</title><path class="asta" d="M0 0V-28"/><path class="tela" d="M0 -29L${s * 20} -21.5L0 -14Z"/>${texto}</g>`;
  });

  svg.setAttribute('viewBox', `0 0 ${ancho} ${alto}`);
  svg.setAttribute('width', ancho);
  svg.setAttribute('height', alto);
  // Las bocas del río acaban justo en la costa.
  const playa = Array.from({ length: Math.ceil((margen + ancho + 60) / 6) }, (_, j) => `L${j * 6 - margen - 20} ${r1(orillaMar + costa(j * 6 - margen - 20))}`).join('');
  const tierra = `<clipPath id="tierra"><path d="M${-margen - 20} -20${playa}V-20Z"/></clipPath>`;
  svg.innerHTML = [tierra, `<path class="guia" d="${guias.join('')}"/>`, '<g clip-path="url(#tierra)">', ...negro, ...filo, ...lecho, ...agua, '</g>', ...encima, ...estaciones, ...clavadas].join('');
  svg.onclick = (ev) => { const g = ev.target.closest('.estacion'); if (g) alPulsar(g.dataset.id); };
}
