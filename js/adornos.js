// Piezas del estilo de anuncio: rayos, líneas de velocidad, letras con borde, estrella y confeti.

import { esc } from './texto.js';

const azar = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const dibujo = (clase, caja, ajuste, tonos) => `<svg class="${clase}" viewBox="${caja}" preserveAspectRatio="${ajuste}" aria-hidden="true">${tonos.map((d, i) => `<path class="t${i + 1}" d="${d}"/>`).join('')}</svg>`;

// Rayos que salen del centro. Cada tono va en un solo trazado.
export function rayos(semilla = 0, n = 78) {
  const tonos = ['', '', '', ''];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.8 * azar(i + 40 + semilla)) / n) * 2 * Math.PI;
    const ancho = 0.012 + 0.03 * azar(i + 70 + semilla);
    const desde = 330 + 380 * azar(i + 90 + semilla);
    const p = (q, r) => `${Math.round(800 + Math.cos(q) * r * 1.15)} ${Math.round(450 + Math.sin(q) * r * 0.8)}`;
    tonos[i % 4] += `M${p(a, desde)}L${p(a - ancho, 1500)}L${p(a + ancho, 1500)}Z`;
  }
  return dibujo('rayos', '0 0 1600 900', 'xMidYMid slice', tonos);
}

// Líneas de velocidad.
export function lineas(semilla = 0, n = 64) {
  const tonos = ['', '', ''];
  for (let i = 0; i < n; i++) {
    const s = i + semilla * 100;
    const alto = 2 + 13 * azar(s + 0.8) ** 2;
    const largo = Math.round(220 + 950 * azar(s + 0.3));
    tonos[i % 3] += `M${Math.round(-200 + 1800 * azar(s + 0.6))} ${Math.round(1000 * azar(s))}h${largo}v${alto.toFixed(1)}h-${largo}Z`;
  }
  return dibujo('lineas', '0 0 1600 1000', 'none', tonos);
}

// Letras con borde blanco y negro. Las capas de atrás las pinta el CSS con el mismo texto.
export const rotulo = (texto, clase = '') => `<span class="rotulo ${clase}" data-t="${esc(texto)}"><b data-t="${esc(texto)}"><i>${esc(texto)}</i></b></span>`;

export function estrella(texto, debajo = '', clase = '') {
  const puntas = (r) => `${Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * 2 * Math.PI;
    const R = r * (i % 2 ? 0.82 : 1);
    return `${i ? 'L' : 'M'}${(Math.cos(a) * R).toFixed(1)} ${(Math.sin(a) * R).toFixed(1)}`;
  }).join('')}Z`;
  return `<svg class="estrella ${clase}" viewBox="-200 -200 400 400" aria-hidden="true"><path class="e1" d="${puntas(198)}"/><path class="e2" d="${puntas(186)}"/><path class="e3" d="${puntas(164)}"/><text y="${debajo ? 12 : 20}">${esc(texto)}</text>${debajo ? `<text class="debajo" y="62">${esc(debajo)}</text>` : ''}</svg>`;
}

export const CORONA = '<svg class="corona" viewBox="-4 -4 72 52" aria-hidden="true"><path d="M7 42L1 11L18 22L32 2L46 22L63 11L57 42Z"/><path class="joyas" d="M18 34h6M29 34h6M40 34h6"/></svg>';

// Un número que sube hasta su valor.
export function cuenta(el, desde, hasta, ms = 600) {
  if (quieto() || desde === hasta) { el.textContent = hasta; return; }
  const empieza = performance.now();
  (function paso(t) {
    const u = Math.min(1, Math.max(0, (t - empieza) / ms));
    el.textContent = Math.round(desde + (hasta - desde) * (1 - (1 - u) ** 3));
    if (u < 1 && el.isConnected) requestAnimationFrame(paso);
  })(empieza);
}

// Confeti que salta desde un punto de la ventana. Se borra solo.
export function confeti(x, y, n = 120) {
  if (quieto()) return;
  const lona = Object.assign(document.createElement('canvas'), { className: 'confeti', width: innerWidth, height: innerHeight });
  const g = lona.getContext('2d');
  const colores = ['#ffd21a', '#ff3ea5', '#22b4ff', '#57e02e', '#ff7a1a', '#ffffff'];
  const trozos = Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
    const v = 350 + 750 * Math.random();
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, giro: Math.random() * 6, lado: 6 + Math.random() * 7, color: colores[i % colores.length] };
  });
  document.body.append(lona);
  const empieza = performance.now();
  let antes = empieza;
  requestAnimationFrame(function paso(t) {
    if (!lona.isConnected) return;
    const dt = Math.min(0.04, Math.max(0, (t - antes) / 1000));
    antes = t;
    g.clearRect(0, 0, lona.width, lona.height);
    for (const p of trozos) {
      p.vx *= 1 - 1.1 * dt;
      p.vy = p.vy * (1 - 1.1 * dt) + 1250 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.giro += 7 * dt;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.giro);
      g.scale(1, Math.cos(p.giro * 1.7));
      g.fillStyle = p.color;
      g.fillRect(-p.lado / 2, -p.lado / 3, p.lado, p.lado * 0.66);
      g.restore();
    }
    if (t - empieza < 2400) requestAnimationFrame(paso); else lona.remove();
  });
}
