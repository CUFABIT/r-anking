// Puntos y ejercicios hechos. Se guardan en este navegador y, si has entrado con tu
// apodo, también en el podio.

import * as ranking from './ranking.js';

const lee = (clave, si_no) => {
  try { return JSON.parse(localStorage.getItem(clave)) ?? si_no; } catch { return si_no; }
};
const guarda = (clave, valor) => {
  try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* navegación privada */ }
};

let sesion = lee('eqe:sesion', null);   // { apodo, token }
const clave = () => `eqe:progreso:${sesion?.apodo ?? ''}`;
let datos = lee(clave(), {});           // { '2-4': { fallos, pistas, vista, hecho, puntos, enviado } }

const VACIO = { fallos: 0, pistas: 0, vista: false, hecho: false, puntos: 0 };
export const de = (id) => ({ ...VACIO, ...datos[id] });
export const jugador = () => sesion?.apodo ?? null;

// Cada fallo resta un 10 % y cada pista un 15 %, sin bajar de la mitad. Ver la solución, todo.
// La misma cuenta está en supabase/esquema.sql.
export const calcula = (base, { fallos, pistas, vista }) =>
  vista ? 0 : Math.round((base * Math.max(50, 100 - 10 * fallos - 15 * pistas)) / 100);

export const total = () => Object.values(datos).reduce((s, p) => s + (p.hecho ? p.puntos : 0), 0);
export const hechos = () => Object.values(datos).filter((p) => p.hecho).length;

function cambia(id, cambios) {
  datos[id] = { ...de(id), ...cambios };
  guarda(clave(), datos);
}

export const falla = (e) => { const p = de(e.id); if (!p.hecho) cambia(e.id, { fallos: p.fallos + 1 }); };
export const pidePista = (e) => { const p = de(e.id); if (!p.hecho) cambia(e.id, { pistas: Math.min(2, p.pistas + 1) }); };
export const veSolucion = (e) => { if (!de(e.id).hecho) cambia(e.id, { vista: true }); };

// Devuelve los puntos ganados, o null si ya estaba hecho.
export function supera(e) {
  const p = de(e.id);
  if (p.hecho) return null;
  const puntos = calcula(e.puntos, p);
  cambia(e.id, { hecho: true, puntos, enviado: false });
  sincroniza();
  return puntos;
}

// ---- Podio --------------------------------------------------------------------

let enMarcha = null;
export function sincroniza() {
  if (!ranking.conectado || !sesion) return Promise.resolve();
  enMarcha = (enMarcha ?? Promise.resolve()).then(async () => {
    if (!sesion) return;
    const mio = await ranking.miProgreso(sesion.token);
    if (mio.error) { olvida(); return; }
    for (const { ejercicio, puntos } of mio.resueltos) cambia(ejercicio, { hecho: true, puntos, enviado: true });
    for (const [id, p] of Object.entries(datos)) {
      if (!p.hecho || p.enviado) continue;
      const r = await ranking.apunta(sesion.token, id, p);
      if (!r.error) cambia(id, { puntos: r.puntos, enviado: true });
    }
    document.dispatchEvent(new CustomEvent('eqe:puntos'));
  }).catch(() => { /* sin conexión: se vuelve a intentar la próxima vez */ });
  return enMarcha;
}

export async function entra(apodo, pin, codigo) {
  const r = await ranking.entra(apodo, pin, codigo);
  if (r.error) return r;
  const sueltos = sesion ? {} : datos;    // lo hecho antes de entrar se le suma a quien entra
  sesion = { apodo: r.apodo, token: r.token };
  guarda('eqe:sesion', sesion);
  datos = { ...sueltos, ...lee(clave(), {}) };
  guarda(clave(), datos);
  if (Object.keys(sueltos).length) localStorage.removeItem('eqe:progreso:');
  await sincroniza();
  return r;
}

function olvida() {
  sesion = null;
  localStorage.removeItem('eqe:sesion');
  datos = lee(clave(), {});
  document.dispatchEvent(new CustomEvent('eqe:puntos'));
}
export function sal() {
  if (sesion) ranking.sal(sesion.token).catch(() => {});
  olvida();
}
