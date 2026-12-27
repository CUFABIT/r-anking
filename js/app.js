import { ARCHIVOS, leeNivel } from './ejercicios.js';
import { esc, linea, html, etiqueta } from './texto.js';
import { TABLA } from './errores.js';
import { costa, dibuja } from './mapa.js';
import * as progreso from './progreso.js';
import * as ranking from './ranking.js';
import * as ficha from './ficha.js';

const $ = (s, raiz = document) => raiz.querySelector(s);
const principal = $('#principal');
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

let niveles = [];
let todos = [];
let visto = null;      // último ejercicio abierto, para volver a su altura en el río
let vigila = null;     // observa el tamaño del mapa

const busca = (id) => todos.find((e) => e.id === id);
const pendiente = () => todos.find((e) => !progreso.de(e.id).hecho);
const despuesDe = (e) => todos[todos.indexOf(e) + 1] ?? null;
const TOTAL = () => todos.reduce((s, e) => s + e.puntos, 0);

// ---- Portada: el río -----------------------------------------------------------------

function fila(e, sigue) {
  const p = progreso.de(e.id);
  const estado = ficha.estadoDe(e.id);
  const vale = p.hecho ? `${p.puntos} de ${e.puntos}` : plural(progreso.calcula(e.puntos, p), 'punto', 'puntos');
  return `<li><a class="parada ${estado}${sigue ? ' sigue' : ''}" href="#/e/${e.id}" data-id="${e.id}">
    <span class="num">${e.id}</span>
    <span class="que">${linea(e.titulo)}${sigue ? ` <em>${progreso.hechos() ? 'Sigue' : 'Empieza'} por aquí</em>` : ''}</span>
    <span class="tam">${e.tam}</span>
    <span class="pts">${vale}${p.hecho ? '<span class="oculto"> puntos, hecho</span>' : ''}</span></a></li>`;
}

function inicio() {
  const sigue = pendiente();
  const llevas = progreso.hechos();
  principal.innerHTML = `
  <div class="mapa">
    <div class="mar" aria-hidden="true"><svg><path/><path class="orilla"/></svg></div>
    <div class="hoja">
      <svg class="rio" aria-hidden="true"></svg>
      <section class="portada">
        <span class="nacimiento" aria-hidden="true"><img class="relieve" src="img/relieve.svg" alt="" width="870" height="610"></span>
        <h1>Erre que erre</h1>
        <p class="lema">Aprende R bajando un río: ${todos.length} ejercicios, desde una suma en el manantial hasta un examen entero en el mar.</p>
        <p>Los haces en tu ordenador con R, sueltas aquí el archivo y se corrige al momento.</p>
        <p class="acciones">${sigue ? `<a class="boton grande" href="#/e/${sigue.id}">${llevas ? `Seguir por el ${sigue.id}` : 'Empezar por el 1-1'}</a>` : '<strong>Has llegado al mar. Ya puedes con el examen.</strong>'}
          <button class="enlace" id="elige">Corregir un archivo</button></p>
      </section>
      <aside class="clasificacion" id="clasificacion" aria-label="Podio"></aside>
      ${niveles.map((n) => {
        const hechos = n.ejercicios.filter((e) => progreso.de(e.id).hecho).length;
        return `<section class="tramo" data-n="${n.n}" aria-labelledby="tramo-${n.n}">
          <header><h2 id="tramo-${n.n}" style="--orden: ${n.n}">${n.nombre}</h2>
            <p><strong>${n.tema}.</strong> ${n.texto}</p>
            <p class="menor">${hechos === n.ejercicios.length ? 'Completo' : `${hechos} de ${n.ejercicios.length} hechos`}</p></header>
          <ol>${n.ejercicios.map((e) => fila(e, e === sigue)).join('')}</ol></section>`;
      }).join('')}
    </div>
  </div>`;
  $('#elige').onclick = () => ficha.eligeArchivo().then((a) => a && recibe(a)).catch(() => {});
  pintaClasificacion();
  // Lo último que se ha resuelto se llena de agua a la vista; si el mapa se redibuja
  // mientras tanto, la animación sigue por donde iba.
  const recien = sessionStorage.getItem('eqe:recien');
  sessionStorage.removeItem('eqe:recien');
  const empieza = performance.now();
  const dibujaRio = () => {
    const va = performance.now() - empieza;
    $('.rio')?.style.setProperty('--ya', `${Math.round(500 - va)}ms`);
    pintaRio(va < 3000 ? recien : null);
  };
  vigila = new ResizeObserver(dibujaRio);
  vigila.observe($('.hoja'));
  document.fonts?.ready.then(dibujaRio);
  ranking.podio().then((lista) => { jugadores = lista; dibujaRio(); pintaClasificacion(); }).catch(() => { sinPodio = true; pintaClasificacion(); });
}

let jugadores = [];
let sinPodio = false;

function pintaRio(recien) {
  const hoja = $('.hoja');
  if (!hoja) return;
  const caja = hoja.getBoundingClientRect();
  const y = (el, donde = 'top') => el.getBoundingClientRect()[donde] - caja.top;
  const ancho = Math.round(parseFloat(getComputedStyle(hoja).getPropertyValue('--rio')));
  const sigue = pendiente();
  const tramos = [...hoja.querySelectorAll('.tramo')].map((s) => ({
    n: Number(s.dataset.n), arriba: y(s), abajo: y(s, 'bottom'),
    filas: [...s.querySelectorAll('.parada')].map((a) => {
      const r = a.getBoundingClientRect();
      const e = busca(a.dataset.id);
      return { id: e.id, puntos: e.puntos, y: r.top + r.height / 2 - caja.top, estado: ficha.estadoDe(e.id), siguiente: e === sigue };
    }),
  }));
  const nace = $('.nacimiento').getBoundingClientRect();
  const yo = progreso.jugador();
  const banderas = jugadores.filter((j) => j.puntos > 0 && j.apodo !== yo).slice(0, 25)
    .map((j) => ({ ...j, esc, yo: false }));
  if (progreso.total() > 0) banderas.unshift({ apodo: yo ?? 'Tú', puntos: progreso.total(), esc, yo: true });
  dibuja($('.rio'), {
    tramos, ancho, alto: Math.round(caja.height), margen: caja.left, recien, banderas,
    fuente: { x: nace.left - caja.left, y: nace.top - caja.top },
    alPulsar: (id) => { location.hash = `#/e/${id}`; },
  });
  const orilla = tramos.at(-1).arriba;
  const total = document.documentElement.clientWidth;
  $('.mar').style.top = `${orilla}px`;
  $('.mar svg').setAttribute('viewBox', `${-caja.left} -40 ${total} 41`);
  const linea = Array.from({ length: Math.ceil(total / 6) + 2 }, (_, j) => `${j ? 'L' : 'M'}${j * 6 - caja.left} ${costa(j * 6 - caja.left).toFixed(1)}`).join('');
  const [agua, espuma] = $('.mar svg').children;
  agua.setAttribute('d', `${linea}V1H${-caja.left}Z`);
  espuma.setAttribute('d', linea);
}

function pintaClasificacion() {
  const caja = $('#clasificacion');
  if (!caja) return;
  const yo = progreso.jugador();
  const mio = progreso.total();
  const lista = jugadores.slice(0, 5);
  const fuera = yo && jugadores.findIndex((j) => j.apodo === yo) >= 5;
  caja.innerHTML = `
    <h2><a href="#/podio">Podio</a></h2>
    ${lista.length ? `<ol>${lista.map((j) => `<li${j.apodo === yo ? ' class="yo"' : ''}><span>${esc(j.apodo)}</span> <b>${j.puntos}</b></li>`).join('')}</ol>` : ''}
    ${fuera ? `<p>Vas en el puesto ${jugadores.findIndex((j) => j.apodo === yo) + 1}.</p>` : ''}
    ${ranking.conectado && !lista.length ? `<p>${sinPodio ? 'Ahora mismo no se puede leer el podio. Tus puntos no se pierden.' : 'Todavía no hay nadie. Estrénalo tú.'}</p>` : ''}
    <p>${yo ? `${esc(yo)}, llevas` : 'Llevas'} <strong>${mio}</strong> de ${TOTAL()} puntos.</p>
    ${ranking.conectado && !yo ? '<p><a class="boton hueco" href="#/entrar">Entrar al podio</a></p>' : ''}`;
}

// ---- Podio --------------------------------------------------------------------------

// Escala redonda para la regla: 100, 200, 250, 500…
function escala(maximo) {
  const bruto = Math.max(maximo, 20) / 4;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * base).find((p) => p >= bruto);
  return { paso, tope: Math.ceil(Math.max(maximo, 20) / paso) * paso };
}

async function podio() {
  principal.innerHTML = '<article class="pagina podio"><h1>Podio</h1><div id="tabla"><p>Leyendo los niveles…</p></div></article>';
  const caja = $('#tabla');
  if (!ranking.conectado) {
    caja.innerHTML = `<p>El podio todavía no está conectado. Mientras tanto, tus puntos se guardan en este navegador: llevas <strong>${progreso.total()}</strong> de ${TOTAL()}.</p>`;
    return;
  }
  let lista;
  try { lista = await ranking.podio(true); } catch {
    if (document.body.contains(caja)) caja.innerHTML = '<p>Ahora mismo no se puede leer el podio. Tus puntos están a salvo en este navegador y se sumarán en cuanto vuelva.</p>';
    return;
  }
  jugadores = lista;
  if (!document.body.contains(caja)) return;
  const yo = progreso.jugador();
  const entrar = yo ? '' : '<p><a class="boton" href="#/entrar">Entrar al podio</a></p>';
  if (!lista.length) { caja.innerHTML = `<p>Todavía no hay nadie. El primero que resuelva algo estrena el podio.</p>${entrar}`; return; }
  const { paso, tope } = escala(lista[0].puntos);
  const marcas = Array.from({ length: tope / paso + 1 }, (_, i) => i * paso);
  const tres = [lista[1], lista[0], lista[2]].filter(Boolean);
  caja.innerHTML = `
    <div class="limnimetro" role="img" aria-label="Los tres primeros: ${lista.slice(0, 3).map((j) => `${esc(j.apodo)} con ${j.puntos}`).join(', ')}">
      <div class="regla">${marcas.map((m) => `<span style="bottom:${(100 * m) / tope}%">${m}</span>`).join('')}</div>
      <div class="columnas">${marcas.map((m) => `<i style="bottom:${(100 * m) / tope}%"></i>`).join('')}
        ${tres.map((j) => `<div class="columna${j.apodo === yo ? ' yo' : ''}" style="--alto:${(100 * j.puntos) / tope}%"><b>${esc(j.apodo)}<small>${j.puntos}</small></b><span></span></div>`).join('')}</div>
    </div>
    ${entrar}
    <table><caption class="oculto">Clasificación completa</caption>
      <thead><tr><th scope="col">Puesto</th><th scope="col">Apodo</th><th scope="col">Ejercicios</th><th scope="col">Puntos</th></tr></thead>
      <tbody>${lista.map((j, i) => `<tr${j.apodo === yo ? ' class="yo"' : ''}><td>${i + 1}</td><td>${esc(j.apodo)}</td><td>${j.resueltos} de ${todos.length}</td><td>${j.puntos}</td></tr>`).join('')}</tbody></table>
    ${yo ? '<p><button class="enlace" id="salir">Salir en este ordenador</button></p>' : ''}`;
  if (yo) $('#salir').onclick = () => { progreso.sal(); podio(); };
}

const FALLOS = {
  pin: 'Ese apodo ya existe y el PIN no es ese. Si no eres tú, elige otro apodo.',
  codigo: 'Ese no es el código del grupo. Pídeselo a quien te pasó la web.',
  espera: 'Demasiados intentos seguidos. Prueba otra vez dentro de un cuarto de hora.',
  apodo: 'El apodo tiene que tener entre 2 y 16 letras o números.',
  formato: 'El PIN son 4 cifras.',
};

function entrar() {
  if (!ranking.conectado) { location.hash = '#/podio'; return; }
  principal.innerHTML = `
  <article class="pagina estrecha"><h1>Entrar al podio</h1>
    <p>La primera vez eliges apodo y PIN y te pide el código del grupo. Después, con el apodo y el PIN sigues desde cualquier ordenador.</p>
    <form id="acceso">
      <label for="apodo">Apodo</label>
      <input id="apodo" required minlength="2" maxlength="16" autocomplete="username" autocapitalize="off" spellcheck="false">
      <p class="menor">Lo verá todo el mundo: mejor que no sea tu nombre completo.</p>
      <label for="pin">PIN de 4 cifras</label>
      <input id="pin" type="password" required inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="current-password">
      <p class="menor">Invéntate uno para esto; no uses el del móvil ni el de la tarjeta.</p>
      <div id="nuevo" hidden><label for="codigo-grupo">Código del grupo</label>
        <input id="codigo-grupo" autocomplete="off" autocapitalize="off" spellcheck="false">
        <p class="menor">Ese apodo está libre. Con el código del grupo te lo quedas.</p></div>
      <p class="fallo" role="alert" id="fallo"></p>
      <button class="boton">Entrar</button>
    </form></article>`;
  $('#acceso').onsubmit = async (ev) => {
    ev.preventDefault();
    const boton = $('#acceso .boton');
    boton.disabled = true;
    $('#fallo').textContent = '';
    try {
      const r = await progreso.entra($('#apodo').value.trim(), $('#pin').value, $('#codigo-grupo').value.trim());
      if (r.error === 'nuevo') { $('#nuevo').hidden = false; $('#codigo-grupo').required = true; $('#codigo-grupo').focus(); } else if (r.error) $('#fallo').textContent = FALLOS[r.error] ?? 'No se ha podido entrar.';
      else location.hash = '#/podio';
    } catch { $('#fallo').textContent = 'No hay conexión con el podio. Prueba dentro de un momento.'; } finally { boton.disabled = false; }
  };
}

// ---- Chuleta -------------------------------------------------------------------------

function chuleta() {
  principal.innerHTML = `
  <article class="pagina chuleta"><h1>Chuleta</h1>
    <p>Lo que explica cada ejercicio, todo junto, y los errores que más salen en R.</p>
    <p><label for="busca">Buscar</label> <input id="busca" type="search" placeholder="tapply, which, else…" autocomplete="off" spellcheck="false"></p>
    <p id="nada" hidden>No hay nada con esas letras.</p>
    ${niveles.filter((n) => n.n < 8).map((n) => `<section><h2 class="agua-nombre">${n.nombre}: ${n.tema.toLowerCase()}</h2>
      ${n.ejercicios.map((e) => `<div class="nota"><h3><a href="#/e/${e.id}">${e.id} ${linea(e.titulo)}</a></h3>${html(e.aprende)}</div>`).join('')}</section>`).join('')}
    <section><h2 class="agua-nombre">Errores de R</h2>
      ${TABLA.map((t) => `<div class="nota error-r"><h3><code>${esc(t.en)}</code></h3>${t.es ? `<p class="menor">En español: ${esc(t.es)}</p>` : ''}<p>${linea(t.explica)}</p></div>`).join('')}</section>
  </article>`;
  const llano = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const notas = [...principal.querySelectorAll('.nota')].map((el) => [el, llano(el.textContent)]);
  $('#busca').oninput = (ev) => {
    const q = llano(ev.target.value.trim());
    for (const [el, t] of notas) el.hidden = !t.includes(q);
    for (const s of principal.querySelectorAll('.chuleta section')) s.hidden = !s.querySelector('.nota:not([hidden])');
    $('#nada').hidden = notas.some(([el]) => !el.hidden);
  };
}

// ---- Un ejercicio ----------------------------------------------------------------------

function ejercicio(id) {
  const e = busca(id);
  if (!e) return perdido();
  visto = id;
  const nivel = niveles[e.nivel - 1];
  principal.innerHTML = ficha.vista(e, nivel, despuesDe(e));
  ficha.activa(principal, e, nivel, despuesDe(e));
  return `${e.id} ${e.titulo}`;
}

function perdido() {
  principal.innerHTML = '<article class="pagina"><h1>Aquí no hay nada</h1><p>Esa dirección no lleva a ningún ejercicio. <a href="#/">Vuelve al río</a>.</p></article>';
}

// ---- Archivos soltados o pegados en cualquier parte ---------------------------------------

async function recibe(origen) {
  let leido;
  try { leido = await ficha.leeArchivo(origen); } catch (error) { avisa(error.message); return; }
  const id = etiqueta(leido.texto);
  const abierto = ficha.enFicha();
  if (id && busca(id) && abierto?.id !== id) {
    location.hash = `#/e/${id}`;
    pinta();
  } else if (!abierto) {
    avisa(`No sé de qué ejercicio es «${leido.nombre}»: le falta la primera línea de la plantilla. Abre el ejercicio y suéltalo allí.`);
    return;
  }
  ficha.entregaArchivo(origen);
}

let quita;
function avisa(texto) {
  const caja = $('#soltar');
  caja.firstElementChild.textContent = texto;
  caja.className = 'soltar mensaje';
  caja.hidden = false;
  clearTimeout(quita);
  quita = setTimeout(() => { caja.hidden = true; }, 7000);
}

let dentro = 0;
const traeArchivo = (ev) => ev.dataTransfer?.types.includes('Files');
document.addEventListener('dragenter', (ev) => {
  if (!traeArchivo(ev)) return;
  dentro++;
  const caja = $('#soltar');
  caja.className = 'soltar';
  caja.firstElementChild.textContent = 'Suelta el archivo y lo corrijo';
  caja.hidden = false;
});
document.addEventListener('dragleave', (ev) => { if (traeArchivo(ev) && --dentro <= 0) { dentro = 0; $('#soltar').hidden = true; } });
document.addEventListener('dragover', (ev) => { if (traeArchivo(ev)) ev.preventDefault(); });
document.addEventListener('drop', async (ev) => {
  if (!traeArchivo(ev)) return;
  ev.preventDefault();
  dentro = 0;
  $('#soltar').hidden = true;
  if (ev.dataTransfer.files.length > 1) { avisa('Suelta los archivos de uno en uno.'); return; }
  const archivo = ev.dataTransfer.files[0];
  const asa = await ev.dataTransfer.items[0].getAsFileSystemHandle?.().catch(() => null);
  if (archivo) recibe(asa?.kind === 'file' ? { asa } : { archivo });
});
document.addEventListener('paste', (ev) => {
  if (!ficha.enFicha() || ev.target.closest?.('input, textarea')) return;
  const texto = ev.clipboardData.getData('text/plain');
  if (!texto.trim()) return;
  const id = etiqueta(texto);
  if (id && busca(id) && id !== ficha.enFicha().id) { location.hash = `#/e/${id}`; pinta(); }
  ficha.entrega(texto);
});

// ---- Navegación ----------------------------------------------------------------------------

const RUTAS = [
  [/^$/, inicio, ''],
  [/^e\/([\w-]+)$/, ejercicio, ''],
  [/^podio$/, podio, 'Podio'],
  [/^entrar$/, entrar, 'Entrar al podio'],
  [/^chuleta$/, chuleta, 'Chuleta'],
];

function pintaQuien() {
  const yo = progreso.jugador();
  $('#quien').innerHTML = yo ? `<a href="#/podio">${esc(yo)}, ${plural(progreso.total(), 'punto', 'puntos')}</a>`
    : ranking.conectado ? '<a href="#/entrar">Entrar</a>' : plural(progreso.total(), 'punto', 'puntos');
}

let pintada = null;
function pinta() {
  if (location.hash && !location.hash.startsWith('#/')) return;
  const ruta = location.hash.slice(2);
  if (ruta === pintada) return;
  const primera = pintada === null;
  pintada = ruta;
  vigila?.disconnect();
  principal.onclick = null;
  const [, vista, nombre] = RUTAS.find(([r]) => r.test(ruta)) ?? [null, perdido, 'No encontrado'];
  const resultado = vista(ruta.match(/^e\/(.+)$/)?.[1]);
  const titulo = typeof resultado === 'string' ? resultado : nombre;
  document.title = titulo ? `${titulo} | Erre que erre` : 'Erre que erre';
  document.body.className = ruta === '' ? 'en-rio' : '';
  for (const a of document.querySelectorAll('.barra nav a')) {
    if (a.dataset.ruta === ruta) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  if (primera) return;
  const parada = ruta === '' && visto && $(`.parada[data-id="${visto}"]`);
  if (parada) { parada.scrollIntoView({ block: 'center', behavior: 'instant' }); parada.focus({ preventScroll: true }); } else { scrollTo({ top: 0, behavior: 'instant' }); principal.focus({ preventScroll: true }); }
}

document.addEventListener('eqe:puntos', () => { pintaQuien(); pintaClasificacion(); });

try {
  const textos = await Promise.all(ARCHIVOS.map(async (a) => {
    const r = await fetch(`ejercicios/${a}.txt`);
    if (!r.ok) throw new Error(`${a}: ${r.status}`);
    return r.text();
  }));
  niveles = textos.map(leeNivel);
  todos = niveles.flatMap((n) => n.ejercicios);
  addEventListener('hashchange', pinta);
  pintaQuien();
  pinta();
  progreso.sincroniza();
} catch (error) {
  console.error(error);
  principal.innerHTML = '<p class="cargando">No se han podido cargar los ejercicios. Comprueba la conexión y recarga la página.</p>';
}
