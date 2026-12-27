// Carga R en el navegador (webR) y corrige con r/corrector.R.

import { WEBR } from './config.js';
import { conDatos } from './ejercicios.js';

const DATOS = ['hoja_empresa.csv', 'volcano-events.csv', 'piedras.txt', 'plant-data.txt'];
const ESPERA = 25000;   // si R no contesta en este tiempo, se reinicia

export const BASE_DATOS = new URL('datos', document.baseURI).href;

let arranque = null;
let webR = null;

const baja = async (ruta) => {
  const r = await fetch(ruta);
  if (!r.ok) throw new Error(`No se ha podido descargar ${ruta}`);
  return new Uint8Array(await r.arrayBuffer());
};

async function arranca() {
  const { WebR } = await import(`${WEBR}webr.mjs`);
  webR = new WebR({ baseUrl: WEBR, interactive: false });
  const archivos = Promise.all([baja('r/corrector.R'), ...DATOS.map((d) => baja(`datos/${d}`))]);
  await webR.init();
  const [corrector, ...datos] = await archivos;
  await webR.FS.mkdir('/eqe');
  await webR.FS.mkdir('/eqe/datos');
  await webR.FS.writeFile('/eqe/corrector.R', corrector);
  for (const [i, d] of DATOS.entries()) await webR.FS.writeFile(`/eqe/datos/${d}`, datos[i]);
  await webR.evalRVoid(`
    EQE <- new.env(parent = globalenv())
    sys.source("/eqe/corrector.R", envir = EQE)
    EQE$prepara_datos("/eqe/datos")
  `);
}

// Se puede llamar muchas veces: solo arranca una.
export function prepara() {
  arranque ??= arranca().catch((e) => { arranque = null; throw e; });
  return arranque;
}

function reinicia() {
  try { webR?.close(); } catch { /* ya estaba parado */ }
  webR = arranque = null;
  prepara().catch(() => {});
}

export async function corrige(e, codigo) {
  await prepara();
  const refugio = await new webR.Shelter();
  const env = {
    codigo,
    plantilla: conDatos(e.plantilla, BASE_DATOS),
    solucion: conDatos(e.solucion, BASE_DATOS),
    comprueba: conDatos(e.comprueba, BASE_DATOS),
    variantes: e.variantes.join('\n'),
    datos: e.datos.join('\n'),
  };
  let reloj;
  const tarde = new Promise((_, no) => { reloj = setTimeout(() => no(new Error('tarde')), ESPERA); });
  try {
    const r = await Promise.race([tarde, refugio.captureR(`
      partes <- function(x) strsplit(x, "\\n", fixed = TRUE)[[1]]
      EQE$corrige_json(codigo, plantilla, solucion, comprueba, partes(variantes), partes(datos))
    `, { env, captureGraphics: { width: 560, height: 420 } })]);
    const resultado = JSON.parse(await r.result.toString());
    return { ...resultado, imagenes: r.images };
  } catch (error) {
    if (error.message !== 'tarde') throw error;
    reinicia();
    return { estado: 'error', superado: false, error: { tipo: 'tiempo', mensaje: 'reached elapsed time limit', linea: null }, avisos: [], pruebas: [], consola: [], imagenes: [] };
  } finally {
    clearTimeout(reloj);
    if (webR) refugio.purge().catch?.(() => {});
  }
}
