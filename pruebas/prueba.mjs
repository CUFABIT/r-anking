// Comprueba todos los ejercicios con el R instalado en este ordenador.
// Uso: node pruebas/prueba.mjs [ruta de Rscript] [niveles, por ejemplo 1,2,7]
// Lanza un R por tramo, cuatro a la vez.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARCHIVOS, leeNivel, conDatos } from '../js/ejercicios.js';
import { escrito, filas } from '../supabase/genera.mjs';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const rscript = process.argv[2] || 'Rscript';
const solo = process.argv[3]?.split(',').map(Number);
const dir = join(tmpdir(), 'erre-que-erre-pruebas');
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

// Casos de alumno: @2-5 vale | @2-5 falla texto que debe aparecer
const casos = {};
let caso = null;
for (const l of readFileSync(join(raiz, 'pruebas', 'casos.txt'), 'utf8').split('\n')) {
  const m = l.match(/^@(\d+-\d+) (vale|falla)\s*(.*)$/);
  if (m) (casos[m[1]] ||= []).push(caso = { modo: m[2], espera: m[3], codigo: [] });
  else if (caso && !l.startsWith('##')) caso.codigo.push(l);
}

let fallos = 0;
if (escrito() !== filas()) { fallos++; console.log('Los puntos de supabase/esquema.sql no coinciden con los ejercicios: node supabase/genera.mjs'); }
const grupos = [];
for (const a of ARCHIVOS) {
  const nivel = leeNivel(readFileSync(join(raiz, 'ejercicios', a + '.txt'), 'utf8'));
  if (solo && !solo.includes(nivel.n)) continue;
  const ids = nivel.ejercicios.map((e) => e.id);
  for (const e of nivel.ejercicios) {
    const d = join(dir, e.id);
    mkdirSync(d);
    const base = (t) => conDatos(t, 'https://ejemplo.org/datos') + '\n';
    for (const s of ['plantilla', 'solucion', 'comprueba']) writeFileSync(join(d, s + '.R'), base(e[s]));
    writeFileSync(join(d, 'variantes.txt'), e.variantes.join('\n') + '\n');
    writeFileSync(join(d, 'datos.txt'), e.datos.join('\n') + '\n');
    (casos[e.id] || []).forEach((c, i) => {
      writeFileSync(join(d, `caso${i + 1}.R`), base(c.codigo.join('\n')));
      writeFileSync(join(d, `caso${i + 1}.txt`), `${c.modo}\n${c.espera}\n`);
    });
    for (const s of ['titulo', 'origen', 'aprende', 'haz']) if (!e[s]) { fallos++; console.log(`${e.id}: falta ${s}`); }
    if (e.pistas.length !== 2) { fallos++; console.log(`${e.id}: tiene ${e.pistas.length} pistas`); }
  }
  writeFileSync(join(dir, `ids${nivel.n}.txt`), ids.join('\n') + '\n');
  grupos.push(nivel.n);
}

const corre = (n) => new Promise((listo) => {
  const p = spawn(rscript, ['--vanilla', join(raiz, 'pruebas', 'prueba.R'), raiz, dir, String(n)]);
  let sale = '';
  p.stdout.on('data', (d) => { sale += d; });
  p.stderr.on('data', (d) => { sale += d; });
  p.on('close', (codigo) => { console.log(sale.trimEnd()); if (codigo) fallos++; listo(); });
});
const cola = [...grupos];
await Promise.all([1, 2, 3, 4].map(async () => { while (cola.length) await corre(cola.shift()); }));
console.log(fallos ? 'HAY FALLOS' : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
