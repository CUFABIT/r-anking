// Vuelve a escribir en esquema.sql la lista de ejercicios con sus puntos.
// Úsalo si añades o quitas ejercicios:  node supabase/genera.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ARCHIVOS, leeNivel } from '../js/ejercicios.js';

const ruta = (r) => fileURLToPath(new URL(r, import.meta.url));
export const filas = () => ARCHIVOS.map((a) => {
  const nivel = leeNivel(readFileSync(ruta(`../ejercicios/${a}.txt`), 'utf8'));
  return `  ${nivel.ejercicios.map((e) => `('${e.id}', ${e.puntos})`).join(', ')}`;
}).join(',\n');

const BLOQUE = /(-- ejercicios: empieza\n)([^]*?)( {2}-- ejercicios: acaba)/;
export const escrito = () => readFileSync(ruta('esquema.sql'), 'utf8').match(BLOQUE)?.[2].trimEnd();

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sql = readFileSync(ruta('esquema.sql'), 'utf8');
  if (!BLOQUE.test(sql)) throw new Error('No encuentro en esquema.sql las marcas «ejercicios: empieza» y «ejercicios: acaba»');
  writeFileSync(ruta('esquema.sql'), sql.replace(BLOQUE, (_, a, viejo, b) => `${a}${filas()}\n${b}`));
  console.log('esquema.sql al día');
}
