import { ARCHIVOS, leeNivel } from './ejercicios.js';
import { esc, linea, html, etiqueta } from './texto.js';
import { TABLA } from './errores.js';
import { costa, dibuja } from './mapa.js';
import { rayos, lineas, rotulo, estrella, cuenta, confeti, CORONA } from './adornos.js';
import * as progreso from './progreso.js';
import * as ranking from './ranking.js';
import * as ficha from './ficha.js';

const $ = (s, raiz = document) => raiz.querySelector(s);
const principal = $('#principal');

let niveles = [];
let todos = [];
let visto = null;      // último ejercicio abierto, para volver a su altura en el río
let vigila = null;     // observa el tamaño del mapa
let pintados = 0;      // ejercicios hechos que se ven en la portada

const busca = (id) => todos.find((e) => e.id === id);
const pendiente = () => todos.find((e) => !progreso.de(e.id).hecho);
const despuesDe = (e) => todos[todos.indexOf(e) + 1] ?? null;
const TOTAL = () => todos.reduce((s, e) => s + e.puntos, 0);

// ---- Portada: los niveles, bajando por el río ------------------------------------------

function fila(e, sigue) {
  const p = progreso.de(e.id);
  const estado = ficha.estadoDe(e.id);
  const vale = p.hecho ? p.puntos : progreso.calcula(e.puntos, p);
  return `<li><a class="parada ${estado}${sigue ? ' sigue' : ''}" href="#/e/${e.id}" data-id="${e.id}">
    <span class="num">${e.id}</span>
    <span class="que">${linea(e.titulo)}${sigue ? ` <em>¡${progreso.hechos() ? 'Sigue' : 'Empieza'} aquí!</em>` : ''}</span>
    <span class="tam">${e.tam}</span>
    <span class="pts"><span class="oculto">${p.hecho ? 'Hecho, ' : 'Vale '}</span>${p.hecho ? '' : '+'}${vale}<span class="oculto"> ${vale === 1 ? 'punto' : 'puntos'}</span></span></a></li>`;
}

function tramo(n, sigue) {
  const hechos = n.ejercicios.filter((e) => progreso.de(e.id).hecho).length;
  const cuantos = n.ejercicios.length;
  return `<section class="tramo n${n.n}" data-n="${n.n}" style="--fila: ${n.n}" aria-labelledby="tramo-${n.n}">
    <div class="suelo">${lineas(n.n)}</div>
    ${n.n === 1 ? '<span class="nacimiento" aria-hidden="true"><span class="relieve"></span></span>' : ''}
    <header><b class="chapa" aria-hidden="true">${n.n}</b><h2 id="tramo-${n.n}"><span class="oculto">Nivel ${n.n}: </span>${rotulo(n.nombre, 'oro')}</h2></header>
    <div class="caja">
      <div class="presenta"><p><strong>${n.tema}.</strong> ${n.texto}</p>
        <p class="avance${hechos === cuantos ? ' lleno' : ''}" style="--va: ${(100 * hechos) / cuantos}%"><span></span>${hechos === cuantos ? '¡Completo!' : `${hechos} de ${cuantos}`}</p></div>
      <ol>${n.ejercicios.map((e) => fila(e, e === sigue)).join('')}</ol>
    </div></section>`;
}

function inicio() {
  const sigue = pendiente();
  const llevas = progreso.hechos();
  const yo = progreso.jugador();
  pintados = llevas;
  const grito = !sigue ? '¡Has llegado al mar!' : llevas ? `¡A por el siguiente${yo ? `, ${yo}` : ''}!` : '¡Llega lo más moderno para aprender R!';
  const placas = llevas
    ? [[`${llevas} de ${todos.length}`, 'ejercicios'], [`${progreso.total()} de ${TOTAL()}`, 'puntos']]
    : [[todos.length, 'ejercicios'], [niveles.length, 'niveles'], [TOTAL(), 'puntos']];
  const estreno = !sessionStorage.getItem('eqe:visto');
  sessionStorage.setItem('eqe:visto', '1');
  principal.innerHTML = `
  <section class="portada${estreno ? ' estreno' : ''}">
    <div class="suelo">${rayos()}</div>
    <div class="dentro">
      <p class="grito">${rotulo(grito, 'oro parte')}</p>
      <h1><img src="img/logo.svg" alt="R-anking" width="1120" height="320"></h1>
      ${llevas ? '' : estrella('¡Nuevo!')}
      <ul class="placas">${placas.map(([n, que]) => `<li><b>${n}</b> ${que}</li>`).join('')}</ul>
      <p class="lema">${sigue ? 'Haz cada ejercicio en tu ordenador con R, suelta aquí el archivo y… ¡corrección turbo!' : 'Los 67 hechos. Ya puedes con el examen.'}</p>
      <p class="acciones">${sigue ? `<a class="boton grande" href="#/e/${sigue.id}">¡${llevas ? 'Seguir' : 'Empezar'} por el ${sigue.id}!</a>` : ''}
        <button class="boton hueco" id="elige">Corregir un archivo</button></p>
    </div>
  </section>
  <div class="hoja">
    <svg class="rio" aria-hidden="true"></svg>
    <aside class="clasificacion" id="clasificacion" aria-label="Podio"></aside>
    ${niveles.map((n) => tramo(n, sigue)).join('')}
    <div class="mar" aria-hidden="true"><svg><path class="borde"/><path class="agua"/><path class="orilla"/></svg></div>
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
  vigila?.disconnect();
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
  const alto = hoja.getBoundingClientRect();
  const izquierda = $('.rio').getBoundingClientRect().left;
  const y = (el, donde = 'top') => el.getBoundingClientRect()[donde] - alto.top;
  const ancho = Math.round(parseFloat(getComputedStyle(hoja).getPropertyValue('--rio')));
  const sigue = pendiente();
  const tramos = [...hoja.querySelectorAll('.tramo')].map((s) => ({
    n: Number(s.dataset.n), arriba: y(s), abajo: y(s, 'bottom'),
    filas: [...s.querySelectorAll('.parada')].map((a) => {
      const r = a.getBoundingClientRect();
      const e = busca(a.dataset.id);
      return { id: e.id, puntos: e.puntos, y: r.top + r.height / 2 - alto.top, estado: ficha.estadoDe(e.id), siguiente: e === sigue };
    }),
  }));
  const nace = $('.nacimiento').getBoundingClientRect();
  const yo = progreso.jugador();
  const banderas = jugadores.filter((j) => j.puntos > 0 && j.apodo !== yo).slice(0, 25)
    .map((j) => ({ ...j, esc, yo: false }));
  if (progreso.total() > 0) banderas.unshift({ apodo: yo ?? 'Tú', puntos: progreso.total(), esc, yo: true });
  dibuja($('.rio'), {
    tramos, ancho, alto: Math.round(alto.height), margen: izquierda, recien, banderas,
    fuente: { x: nace.left - izquierda, y: nace.top - alto.top },
    alPulsar: (id) => { location.hash = `#/e/${id}`; },
  });
  const orilla = tramos.at(-1).arriba;
  const total = document.documentElement.clientWidth;
  $('.mar').style.top = `${orilla}px`;
  $('.mar svg').setAttribute('viewBox', `${-izquierda} -40 ${total} 41`);
  const ola = Array.from({ length: Math.ceil(total / 6) + 2 }, (_, j) => `${j ? 'L' : 'M'}${j * 6 - izquierda} ${costa(j * 6 - izquierda).toFixed(1)}`).join('');
  const [borde, agua, espuma] = $('.mar svg').children;
  borde.setAttribute('d', ola);
  agua.setAttribute('d', `${ola}V1H${-izquierda}Z`);
  espuma.setAttribute('d', ola);
}

function pintaClasificacion() {
  const caja = $('#clasificacion');
  if (!caja) return;
  const yo = progreso.jugador();
  // La lista se pide como mucho una vez por minuto: tus puntos se ponen al día aquí.
  const todos = jugadores.map((j) => (j.apodo === yo ? { ...j, puntos: Math.max(j.puntos, progreso.total()) } : j)).sort((x, y) => y.puntos - x.puntos);
  const lista = todos.slice(0, 5);
  const puesto = todos.findIndex((j) => j.apodo === yo) + 1;
  caja.innerHTML = `
    <h2><a href="#/podio">${CORONA} Podio</a></h2>
    ${lista.length ? `<ol>${lista.map((j) => `<li${j.apodo === yo ? ' class="yo"' : ''}><span>${esc(j.apodo)}</span> <b>${j.puntos}</b></li>`).join('')}</ol>` : ''}
    ${yo && puesto > 5 ? `<p>Vas en el puesto ${puesto}.</p>` : ''}
    ${ranking.conectado && !lista.length ? `<p>${sinPodio ? 'Ahora mismo no se puede leer el podio. Tus puntos no se pierden.' : 'Todavía no hay nadie. ¡Estrénalo tú!'}</p>` : ''}
    <p>${yo ? `${esc(yo)}, llevas` : 'Llevas'} <strong>${progreso.total()}</strong> de ${TOTAL()} puntos.</p>
    ${ranking.conectado && !yo ? '<p><a class="boton" href="#/entrar">Entrar al podio</a></p>' : ''}`;
}

// ---- Podio --------------------------------------------------------------------------

async function podio() {
  principal.innerHTML = `<article class="podio"><div class="suelo">${rayos(7)}</div>
    <div class="dentro"><h1>${rotulo('Podio', 'oro')}</h1><div id="tabla"><p class="aviso-podio">Leyendo los puntos…</p></div></div></article>`;
  const caja = $('#tabla');
  if (!ranking.conectado) {
    caja.innerHTML = `<p class="aviso-podio">El podio todavía no está conectado. Mientras tanto, tus puntos se guardan en este navegador: llevas <strong>${progreso.total()}</strong> de ${TOTAL()}.</p>`;
    return;
  }
  let lista;
  try { lista = await ranking.podio(true); } catch {
    if (document.body.contains(caja)) caja.innerHTML = '<p class="aviso-podio">Ahora mismo no se puede leer el podio. Tus puntos están a salvo en este navegador y se sumarán en cuanto vuelva.</p>';
    return;
  }
  jugadores = lista;
  if (!document.body.contains(caja)) return;
  const yo = progreso.jugador();
  const entrar = yo ? '' : '<p class="acciones"><a class="boton grande" href="#/entrar">Entrar al podio</a></p>';
  if (!lista.length) { caja.innerHTML = `<p class="aviso-podio">Todavía no hay nadie. El primero que resuelva algo estrena el podio.</p>${entrar}`; return; }
  const alto = (j) => (100 * j.puntos) / Math.max(1, lista[0].puntos);
  const tres = [[lista[1], 2], [lista[0], 1], [lista[2], 3]].filter(([j]) => j);
  caja.innerHTML = `
    <div class="columnas" role="img" aria-label="Los tres primeros: ${lista.slice(0, 3).map((j) => `${esc(j.apodo)} con ${j.puntos}`).join(', ')}">
      ${tres.map(([j, n]) => `<div class="columna c${n}${j.apodo === yo ? ' yo' : ''}" style="--alto: ${alto(j)}%">
        <div class="bloque">${n === 1 ? CORONA : ''}<b>${esc(j.apodo)}</b><strong>${j.puntos}</strong></div></div>`).join('')}
    </div>
    ${entrar}
    <div class="caja"><table><caption class="oculto">Clasificación completa</caption>
      <thead><tr><th scope="col">Puesto</th><th scope="col">Apodo</th><th scope="col">Ejercicios</th><th scope="col">Puntos</th></tr></thead>
      <tbody>${lista.map((j, i) => `<tr${j.apodo === yo ? ' class="yo"' : ''}><td><span class="puesto">${i + 1}</span></td><td>${esc(j.apodo)}</td><td>${j.resueltos} de ${todos.length}</td><td>${j.puntos}</td></tr>`).join('')}</tbody></table></div>
    ${yo ? '<p class="salida"><button class="enlace" id="salir">Salir en este ordenador</button></p>' : ''}`;
  if (yo) $('#salir').onclick = () => { progreso.sal(); podio(); };
  if (lista[0].puntos > 0) {
    const oro = $('.columna.c1').getBoundingClientRect();
    setTimeout(() => { if (caja.isConnected) confeti(oro.left + oro.width / 2, Math.max(120, oro.top + 40), 140); }, 750);
  }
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
  <article class="acceso"><div class="suelo">${lineas(3)}</div>
    <div class="dentro"><h1>${rotulo('¡Entra al podio!', 'oro parte')}</h1>
    <form id="acceso" class="caja">
      <p>La primera vez eliges apodo y PIN y te pide el código del grupo. Después, con el apodo y el PIN sigues desde cualquier ordenador.</p>
      <label for="apodo">Apodo</label>
      <input id="apodo" required minlength="2" maxlength="16" autocomplete="username" autocapitalize="off" spellcheck="false">
      <p class="menor">Lo verá todo el mundo: mejor que no sea tu nombre completo.</p>
      <label for="pin">PIN de 4 cifras</label>
      <input id="pin" type="password" required inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="current-password">
      <p class="menor">Invéntate uno para esto; no uses el del móvil ni el de la tarjeta.</p>
      <div id="nuevo" hidden><label for="codigo-grupo">Código del grupo</label>
        <input id="codigo-grupo" autocomplete="off" autocapitalize="off" spellcheck="false">
        <p class="menor">¡Ese apodo está libre! Con el código del grupo te lo quedas.</p></div>
      <p class="fallo" role="alert" id="fallo"></p>
      <button class="boton grande">Entrar</button>
    </form></div></article>`;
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
  <article class="chuleta">
    <header class="cabecera"><div class="suelo">${lineas(4)}</div>
      <div class="dentro"><h1>${rotulo('Chuleta', 'oro')}</h1>
        <p class="lema">Lo que explica cada ejercicio, todo junto, y los errores que más salen en R.</p>
        <p class="buscador"><label for="busca">Buscar</label> <input id="busca" type="search" placeholder="tapply, which, else…" autocomplete="off" spellcheck="false"></p></div></header>
    <div class="cuerpo">
    <p id="nada" hidden>No hay nada con esas letras.</p>
    ${niveles.filter((n) => n.n < 8).map((n) => `<section class="n${n.n}"><h2><b class="chapa">${n.n}</b> ${n.nombre}: ${n.tema.toLowerCase()}</h2>
      ${n.ejercicios.map((e) => `<div class="nota"><h3><a href="#/e/${e.id}">${e.id} ${linea(e.titulo)}</a></h3>${html(e.aprende)}</div>`).join('')}</section>`).join('')}
    <section class="errores"><h2><b class="chapa">!</b> Errores de R</h2>
      ${TABLA.map((t) => `<div class="nota error-r"><h3><code>${esc(t.en)}</code></h3>${t.es ? `<p class="menor">En español: ${esc(t.es)}</p>` : ''}<p>${linea(t.explica)}</p></div>`).join('')}</section>
    </div>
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
  principal.innerHTML = `<article class="acceso"><div class="suelo">${lineas(6)}</div><div class="dentro"><h1>${rotulo('Aquí no hay nada', 'oro parte')}</h1>
    <div class="caja"><p>Esa dirección no lleva a ningún ejercicio.</p><p><a class="boton" href="#/">Volver a los niveles</a></p></div></div></article>`;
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

// El marcador de arriba. Al ganar puntos, el número corre y salta un «+10», como en el anuncio.
function pintaQuien(ganados = 0) {
  const yo = progreso.jugador();
  const ahora = progreso.total();
  const antes = ahora - ganados;
  $('#quien').innerHTML = `${yo || ahora || !ranking.conectado ? `<a class="marcador" href="#/podio">${yo ? `<span class="nombre">${esc(yo)}</span> ` : ''}<small>Puntos</small> <b>${antes}</b></a>` : ''}
    ${ranking.conectado && !yo ? '<a class="boton" href="#/entrar">Entrar</a>' : ''}`;
  if (!ganados) return;
  cuenta($('.marcador b'), antes, ahora, 900);
  $('.marcador').insertAdjacentHTML('beforeend', `<span class="sube" aria-hidden="true">+${ganados}</span>`);
}

let pintada = null;
function pinta() {
  if (location.hash && !location.hash.startsWith('#/')) return;
  const ruta = location.hash.slice(2);
  if (ruta === pintada) return;
  const primera = pintada === null;
  pintada = ruta;
  $('.confeti')?.remove();
  vigila?.disconnect();
  principal.onclick = null;
  const [, vista, nombre] = RUTAS.find(([r]) => r.test(ruta)) ?? [null, perdido, 'No encontrado'];
  const resultado = vista(ruta.match(/^e\/(.+)$/)?.[1]);
  const titulo = typeof resultado === 'string' ? resultado : nombre;
  document.title = titulo ? `${titulo} | R-anking` : 'R-anking';
  document.body.className = ruta === '' ? 'en-portada' : '';
  for (const a of document.querySelectorAll('.barra nav a')) {
    if (a.dataset.ruta === ruta) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  if (primera) return;
  const parada = ruta === '' && visto && $(`.parada[data-id="${visto}"]`);
  if (parada) { parada.scrollIntoView({ block: 'center', behavior: 'instant' }); parada.focus({ preventScroll: true }); } else { scrollTo({ top: 0, behavior: 'instant' }); principal.focus({ preventScroll: true }); }
}

document.addEventListener('eqe:puntos', (ev) => {
  pintaQuien(ev.detail);
  if (pintada === '' && progreso.hechos() !== pintados) inicio(); else pintaClasificacion();
});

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
