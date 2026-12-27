// Página de un ejercicio: enunciado, entrega del archivo y resultado.

import * as progreso from './progreso.js';
import * as motor from './corrector.js';
import { esc, linea, html, pintaR, plantilla, nombreArchivo } from './texto.js';
import { explica, limpio } from './errores.js';

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const puntos = (n) => plural(n, 'punto', 'puntos');
export const estadoDe = (id) => { const p = progreso.de(id); return p.hecho ? 'hecho' : p.fallos || p.pistas || p.vista ? 'empezado' : 'nuevo'; };

const ARCHIVOS = {
  empresa: ['hoja_empresa.csv'], volcanes: ['volcano-events.csv'], archivos: ['piedras.txt', 'plant-data.txt'],
};
const archivosDe = (e) => e.datos.flatMap((d) => ARCHIVOS[d]).filter((a) => e.datos[0] !== 'archivos' || (e.plantilla + e.solucion).includes(a));

let actual = null;   // { e, raiz, siguiente, archivo, cambiado }

export function vista(e, nivel, siguiente) {
  const datos = archivosDe(e);
  return `
  <article class="ficha" style="--tinte: var(--nivel-${e.nivel})">
    <header class="ficha-cabeza">
      <div class="hoja-ficha">
        <p class="agua-nombre"><a href="#/">${nivel.nombre}</a></p>
        <nav class="tira" aria-label="Ejercicios de este tramo">${tira(e, nivel)}</nav>
        <h1>${esc(e.id)} ${linea(e.titulo)}</h1>
        <p class="origen">${{ corto: 'Ejercicio corto', medio: 'Ejercicio medio', largo: 'Ejercicio largo', simulacro: 'Simulacro de examen' }[e.tam]} de ${puntos(e.puntos)}. ${esc(e.origen)}.</p>
      </div>
    </header>
    <div class="hoja-ficha dos">
      <div class="enunciado">
        <section><h2>Lo que necesitas saber</h2>${html(e.aprende)}</section>
        <section class="tarea"><h2>Tu tarea</h2>${html(e.haz)}</section>
        <section class="pistas" id="pistas"></section>
      </div>
      <div class="entrega">
        <ol class="pasos">
          <li><h2>Descarga la plantilla</h2>
            <p><button class="boton" data-accion="descarga">Descargar ${nombreArchivo(e)}</button> <button class="enlace" data-accion="copia">Copiar el código</button></p>
            ${datos.length ? `<p class="menor">Lee los datos de internet. Si no tienes conexión, bájate ${datos.map((a) => `<a href="datos/${a}" download>${a}</a>`).join(' y ')}.</p>` : ''}
          </li>
          <li><h2>Resuélvela en R y guárdala</h2></li>
          <li><h2>Suelta aquí tu archivo</h2>
            <div class="zona" id="zona">
              <p><button class="boton hueco" data-accion="elige">Elegir archivo</button> <button class="boton hueco" data-accion="pega">Pegar código</button></p>
              <p class="menor">También puedes arrastrarlo a cualquier parte de la página o pegar el código con Ctrl+V.</p>
            </div>
            <form class="pegado" id="pegado" hidden>
              <label for="codigo">Tu código</label>
              <textarea id="codigo" rows="9" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>
              <p><button class="boton">Corregir</button> <button type="button" class="enlace" data-accion="cierra-pegado">Cancelar</button></p>
            </form>
            <p class="valor" id="valor"></p>
          </li>
        </ol>
        <section class="resultado" id="resultado" aria-live="polite" tabindex="-1" hidden></section>
      </div>
    </div>
    ${siguiente ? `<p class="hoja-ficha pie-ficha"><a href="#/e/${siguiente.id}">Siguiente ejercicio: ${linea(siguiente.titulo)}</a></p>` : ''}
  </article>`;
}

function tira(e, nivel) {
  return nivel.ejercicios.map((x) => {
    const estado = estadoDe(x.id);
    const dice = { hecho: 'hecho', empezado: 'empezado', nuevo: 'sin hacer' }[estado];
    return `<a href="#/e/${x.id}" class="${estado}" ${x.id === e.id ? 'aria-current="page"' : ''} title="${esc(x.titulo)}"><span class="punto" aria-hidden="true"></span><span>${x.id.split('-')[1]}</span><span class="oculto">: ${esc(x.titulo)}, ${dice}</span></a>`;
  }).join('');
}

export function activa(raiz, e, nivel, siguiente) {
  actual = { e, raiz, nivel, siguiente, archivo: null };
  pintaPistas();
  pintaValor();
  motor.prepara().catch(() => {});   // va cargando R mientras se lee el enunciado
  raiz.onclick = (ev) => { const b = ev.target.closest('[data-accion]'); if (b) ACCIONES[b.dataset.accion]?.(b); };
  raiz.querySelector('#pegado').onsubmit = (ev) => {
    ev.preventDefault();
    entrega(raiz.querySelector('#codigo').value);
  };
}
export const enFicha = () => (actual && document.body.contains(actual.raiz) && actual.raiz.querySelector('.ficha') ? actual.e : null);

const $ = (s) => actual.raiz.querySelector(s);

const ACCIONES = {
  descarga() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([plantilla(actual.e, motor.BASE_DATOS)], { type: 'text/plain;charset=utf-8' }));
    a.download = nombreArchivo(actual.e);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  async copia(b) {
    await navigator.clipboard.writeText(plantilla(actual.e, motor.BASE_DATOS));
    b.textContent = 'Copiado: pégalo en un script nuevo';
  },
  elige: () => eligeArchivo().then((a) => a && entregaArchivo(a)).catch(() => {}),
  pega() { $('#pegado').hidden = false; $('#zona').hidden = true; $('#codigo').focus(); },
  'cierra-pegado'() { $('#pegado').hidden = true; $('#zona').hidden = false; },
  pista() { progreso.pidePista(actual.e); pintaPistas(); pintaValor(); },
  solucion() { $('#pistas .seguro').hidden = false; $('#pistas .seguro button').focus(); },
  'no-solucion'() { $('#pistas .seguro').hidden = true; },
  'si-solucion'() { progreso.veSolucion(actual.e); pintaPistas(); pintaValor(); },
  otravez: () => entregaArchivo({ asa: actual.archivo }),
};

// ---- Archivos ----------------------------------------------------------------------

export async function eligeArchivo() {
  if (window.showOpenFilePicker) {
    const [asa] = await window.showOpenFilePicker({ types: [{ description: 'Script de R', accept: { 'text/plain': ['.R', '.r', '.txt'] } }] });
    return { asa };
  }
  return new Promise((listo) => {
    const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.R,.r,.txt' });
    i.onchange = () => listo(i.files[0] ? { archivo: i.files[0] } : null);
    i.click();
  });
}

// Lee un archivo de texto. Si no es UTF-8, prueba con la codificación antigua de Windows.
export async function leeArchivo({ asa, archivo }) {
  const f = asa ? await asa.getFile() : archivo;
  if (!/\.(r|txt)$/i.test(f.name)) throw new Error(`«${f.name}» no es un script de R. Tiene que ser el archivo .R que guardas desde RStudio.`);
  if (f.size > 200000) throw new Error('Ese archivo es demasiado grande para ser uno de estos ejercicios.');
  const bytes = await f.arrayBuffer();
  let texto;
  try { texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { texto = new TextDecoder('windows-1252').decode(bytes); }
  return { texto, nombre: f.name, cuando: f.lastModified };
}

export async function entregaArchivo(origen) {
  try {
    const { texto, nombre, cuando } = await leeArchivo(origen);
    actual.archivo = origen.asa ?? null;
    actual.cuando = cuando;
    await entrega(texto, nombre);
  } catch (error) {
    muestra('aviso', error.name === 'NotFoundError' ? 'Ya no encuentro ese archivo. Vuelve a soltarlo aquí.' : error.message);
  }
}

// Al volver a la ventana, avisa si se ha guardado el archivo desde la última corrección.
window.addEventListener('focus', async () => {
  if (!enFicha() || !actual.archivo) return;
  const f = await actual.archivo.getFile().catch(() => null);
  const b = $('[data-accion=otravez]');
  if (b && f && f.lastModified !== actual.cuando) { b.classList.remove('hueco'); b.textContent = 'Has guardado cambios: corregir otra vez'; }
});

// ---- Corregir ------------------------------------------------------------------------

let ocupado = false;
export async function entrega(codigo, nombre = null) {
  if (ocupado) return;
  ocupado = true;
  const { e } = actual;
  const listo = motor.prepara().then(() => true);
  const rapido = await Promise.race([listo.catch(() => true), new Promise((r) => setTimeout(() => r(false), 60))]);
  muestra('espera', rapido ? 'Corrigiendo…' : 'Cargando R en tu navegador. La primera vez tarda un poco…');
  try {
    const r = await motor.corrige(e, codigo);
    if (enFicha() !== e) return;
    let ganados = null;
    const antes = progreso.de(e.id);
    if (r.superado) ganados = progreso.supera(e);
    else if (['sintaxis', 'error', 'a_medias'].includes(r.estado)) progreso.falla(e);
    if (ganados !== null) sessionStorage.setItem('eqe:recien', e.id);
    pintaResultado(r, codigo, nombre, ganados, antes);
    pintaPistas();
    pintaValor();
    $('.tira').innerHTML = tira(e, actual.nivel);
    document.dispatchEvent(new CustomEvent('eqe:puntos'));
  } catch (error) {
    console.error(error);
    if (enFicha() === e) muestra('aviso', 'No se ha podido cargar R. Comprueba la conexión y vuelve a soltar el archivo; no cuenta como fallo.');
  } finally {
    ocupado = false;
  }
}

function muestra(tipo, texto) {
  const caja = $('#resultado');
  caja.hidden = false;
  caja.className = `resultado ${tipo}`;
  caja.innerHTML = `<p>${linea(texto)}</p>`;
}

function pintaValor() {
  const { e } = actual;
  const p = progreso.de(e.id);
  const ahora = progreso.calcula(e.puntos, p);
  const culpa = [p.fallos && plural(p.fallos, 'fallo', 'fallos'), p.pistas && plural(p.pistas, 'pista', 'pistas')].filter(Boolean).join(' y ');
  $('#valor').textContent = p.hecho ? `Hecho, con ${puntos(p.puntos)}. Puedes repetirlo cuando quieras: los puntos ya no cambian.`
    : p.vista ? 'Has visto la solución, así que ya no da puntos. Hazlo igualmente: es como se aprende.'
      : ahora < e.puntos ? `Ahora vale ${ahora} de ${puntos(e.puntos)} (${culpa}).`
        : `Vale ${puntos(e.puntos)}. Cada fallo resta un 10 % y cada pista un 15 %, pero nunca baja de la mitad.`;
}

function pintaPistas() {
  const { e } = actual;
  const p = progreso.de(e.id);
  const libre = p.hecho || p.vista;
  const vistas = libre ? e.pistas.length : p.pistas;
  const lista = e.pistas.slice(0, vistas).map((t) => `<li>${linea(t)}</li>`).join('');
  let extra = '';
  if (libre) {
    extra = `<h3>Una solución</h3><pre><code>${pintaR(plantilla({ ...e, plantilla: e.solucion, haz: '' }, motor.BASE_DATOS).split('\n').slice(6).join('\n').trim())}</code></pre>`;
  } else {
    if (vistas < e.pistas.length) extra += `<button class="enlace" data-accion="pista">${vistas ? 'Otra pista' : 'Dame una pista'} (resta un 15 %)</button> `;
    extra += `<button class="enlace" data-accion="solucion">Ver la solución</button>
      <p class="seguro" hidden>Si la ves, este ejercicio ya no te dará puntos. <button class="boton hueco" data-accion="si-solucion">Verla</button> <button class="enlace" data-accion="no-solucion">Mejor no</button></p>`;
  }
  $('#pistas').innerHTML = `<h2>${libre ? 'Pistas y solución' : '¿Atascado?'}</h2>${lista ? `<ul>${lista}</ul>` : ''}${extra}`;
}

function trozoDeCodigo(codigo, n) {
  const lineas = codigo.replace(/\r\n?/g, '\n').split('\n');
  const desde = Math.max(1, n - 2);
  return `<pre class="trozo">${lineas.slice(desde - 1, n + 1).map((l, i) => `<span class="${desde + i === n ? 'aqui' : ''}"><b>${desde + i}</b>${esc(l) || ' '}</span>`).join('')}</pre>`;
}

function pintaPrueba(p, codigo) {
  const m = p.texto.match(/^(.*da error: )(.*)$/s);
  const ayuda = !p.ok && m ? explica(m[2], codigo) : null;
  return `<li class="${p.ok ? 'bien' : 'mal'}"><span class="oculto">${p.ok ? 'Bien: ' : 'Mal: '}</span>${linea(p.texto)}${ayuda ? ` ${linea(ayuda)}` : ''}</li>`;
}

function pintaResultado(r, codigo, nombre, ganados, antes) {
  const { e, siguiente } = actual;
  const pruebas = r.pruebas ?? [];
  const cortadas = pruebas.filter((p) => p.cortada);
  const visibles = pruebas.filter((p) => !cortadas.includes(p));
  const bien = pruebas.filter((p) => p.ok).length;
  const n = r.error?.linea;
  let titulo;
  let texto = '';
  if (r.superado) {
    titulo = ganados ? `Superado: ${puntos(ganados)} más` : 'Superado';
    texto = ganados === null ? 'Ya lo tenías hecho, así que tus puntos no cambian.'
      : antes.vista ? 'Sin puntos, porque habías visto la solución. Lo que cuenta es que ya te sale.'
        : ganados === e.puntos ? 'Todos los puntos, y a la primera.' : '';
  } else if (r.estado === 'sin_tocar') {
    titulo = 'La plantilla está sin rellenar';
    texto = 'Complétala en R, guárdala y vuelve a soltarla. Esto no cuenta como fallo.';
  } else if (r.estado === 'vacio') {
    titulo = 'No hay código';
    texto = 'El archivo está vacío o solo tiene comentarios. ¿Lo has guardado en RStudio? No cuenta como fallo.';
  } else if (r.error?.tipo === 'tiempo') titulo = 'Tu script no termina';
  else if (r.estado === 'sintaxis') titulo = n ? `R no entiende la línea ${n}` : 'R no entiende el script';
  else if (r.error) titulo = n ? `R se para en la línea ${n}` : 'R se ha parado';
  else titulo = bien ? `${bien} de ${pruebas.length} bien` : 'Todavía no';

  let error = '';
  if (r.error) {
    const mensaje = limpio(r.error.mensaje);
    const ayuda = explica(r.error.mensaje, codigo, n);
    error = `${n ? trozoDeCodigo(codigo, n) : ''}${ayuda ? `<p>${linea(ayuda)}</p>` : ''}${r.error.tipo === 'tiempo' ? '' : `<p class="menor">En R: <code>${esc(mensaje)}</code></p>`}`;
  }
  const avisos = [...new Map((r.avisos ?? []).map((a) => [a.mensaje, a])).values()].slice(0, 3).map((a) => {
    const ayuda = explica(a.mensaje, codigo, a.linea);
    return `<li><strong>Aviso en la línea ${a.linea}.</strong> ${ayuda ? linea(ayuda) : esc(limpio(a.mensaje))}</li>`;
  }).join('');

  const caja = $('#resultado');
  caja.hidden = false;
  caja.className = `resultado ${r.superado ? 'superado' : ['sin_tocar', 'vacio'].includes(r.estado) ? 'aviso' : 'fallado'}`;
  caja.innerHTML = `
    <h2>${titulo}</h2>
    ${texto ? `<p>${texto}</p>` : ''}
    ${error}
    ${visibles.length ? `<ul class="pruebas">${visibles.map((p) => pintaPrueba(p, codigo)).join('')}</ul>` : ''}
    ${cortadas.length ? '<p class="menor">El resto se podrá comprobar cuando arregles eso.</p>' : ''}
    ${avisos ? `<ul class="avisos">${avisos}</ul>` : ''}
    <div class="graficas"></div>
    ${r.consola?.length ? `<details><summary>Ver la consola</summary><pre class="consola">${esc(r.consola.join('\n'))}</pre></details>` : ''}
    <p class="acciones">
      ${r.superado && siguiente ? `<a class="boton" href="#/e/${siguiente.id}">Siguiente: ${siguiente.id}</a>` : ''}
      ${!r.superado && actual.archivo ? `<button class="boton hueco" data-accion="otravez">Corregir otra vez ${esc(nombre ?? '')}</button>` : ''}
    </p>`;
  const marco = caja.querySelector('.graficas');
  (r.imagenes ?? []).slice(0, 8).forEach((img, i) => {
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', `Gráfica ${i + 1} de tu script`);
    c.getContext('2d').drawImage(img, 0, 0);
    marco.append(c);
  });
  caja.focus({ preventScroll: true });
  const arriba = caja.getBoundingClientRect().top;
  if (arriba < 0 || arriba > innerHeight * 0.6) caja.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
