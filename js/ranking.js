// Habla con Supabase. Las tablas están cerradas: solo se puede llamar a estas funciones,
// definidas en supabase/esquema.sql.

import { SUPABASE } from './config.js';

export const conectado = Boolean(SUPABASE.url && SUPABASE.clave);

async function llama(funcion, datos = {}) {
  const r = await fetch(`${SUPABASE.url}/rest/v1/rpc/${funcion}`, {
    method: 'POST',
    headers: { apikey: SUPABASE.clave, 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw new Error(`El podio ha respondido ${r.status}`);
  return r.json();
}

export const entra = (apodo, pin, codigo) => llama('entrar', { p_apodo: apodo, p_pin: pin, p_codigo: codigo });
export const sal = (token) => llama('salir', { p_token: token });
export const miProgreso = (token) => llama('mi_progreso', { p_token: token });
export const apunta = (token, ejercicio, { fallos, pistas, vista }) =>
  llama('apuntar', { p_token: token, p_ejercicio: ejercicio, p_fallos: fallos, p_pistas: pistas, p_vista: vista });

// Se guarda un minuto para no preguntar en cada cambio de página.
let memoria = null;
export function podio(fresco = false) {
  if (!conectado) return Promise.resolve([]);
  if (fresco || !memoria || Date.now() - memoria.cuando > 60000) {
    memoria = { cuando: Date.now(), lista: llama('podio') };
    memoria.lista.catch(() => { memoria = null; });
  }
  return memoria.lista;
}
