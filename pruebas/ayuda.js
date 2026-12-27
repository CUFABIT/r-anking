// Solo para probar desde la consola del navegador: pega código y espera el resultado.
window.prueba = async (codigo, espera = 40000) => {
  const dt = new DataTransfer();
  dt.setData('text/plain', codigo);
  document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
  const t0 = performance.now();
  const caja = document.querySelector('#resultado');
  const antes = caja.innerHTML;
  do { await new Promise((r) => setTimeout(r, 50)); } while ((caja.innerHTML === antes || caja.classList.contains('espera')) && performance.now() - t0 < espera);
  return { ms: Math.round(performance.now() - t0), clase: caja.className, texto: caja.innerText, valor: document.querySelector('#valor').innerText };
};

// Pasa por el R del navegador todos los ejercicios y todos los casos de casos.txt.
// Uso, con la web abierta: await import('./pruebas/ayuda.js'); await bateria([1, 2])
window.bateria = async (solo) => {
  const { corrige, BASE_DATOS } = await import('../js/corrector.js');
  const { ARCHIVOS, leeNivel, conDatos } = await import('../js/ejercicios.js');
  const { plantilla } = await import('../js/texto.js');
  const { explica } = await import('../js/errores.js');
  const leer = async (r) => (await fetch(new URL(r, import.meta.url))).text();
  const casos = {};
  let caso = null;
  for (const l of (await leer('casos.txt')).split(/\r?\n/)) {
    const m = l.match(/^@(\d+-\d+) (vale|falla)\s*(.*)$/);
    if (m) (casos[m[1]] ||= []).push(caso = { modo: m[2], espera: m[3], codigo: [] });
    else if (caso && !l.startsWith('##')) caso.codigo.push(l);
  }
  const mal = [];
  const sinExplicar = new Set();
  let n = 0;
  const t0 = performance.now();
  for (const a of ARCHIVOS) {
    const nivel = leeNivel(await leer(`../ejercicios/${a}.txt`));
    if (!solo.includes(nivel.n)) continue;
    for (const e of nivel.ejercicios) {
      const vacia = await corrige(e, plantilla(e, BASE_DATOS));
      if (vacia.estado !== 'sin_tocar') mal.push(`${e.id}: plantilla ${vacia.estado}`);
      const r = await corrige(e, conDatos(e.solucion, BASE_DATOS));
      n += 2;
      if (!r.superado) mal.push(`${e.id}: solución ${r.estado} ${r.error?.mensaje ?? ''} ${r.pruebas.filter((p) => !p.ok).map((p) => p.texto).join(' / ')}`);
      if (/grafico\(/.test(e.comprueba) !== r.imagenes.length > 0) mal.push(`${e.id}: ${r.imagenes.length} imágenes`);
      for (const c of casos[e.id] ?? []) {
        const q = await corrige(e, conDatos(c.codigo.join('\n'), BASE_DATOS));
        n++;
        const textos = [q.estado, q.error?.mensaje ?? '', ...(q.pruebas ?? []).filter((p) => !p.ok).map((p) => p.texto)].join('\n');
        if (q.superado !== (c.modo === 'vale') || (c.modo === 'falla' && !textos.includes(c.espera))) mal.push(`${e.id} (${c.modo} ${c.espera}): ${textos.slice(0, 300)}`);
        if (q.error && !explica(q.error.mensaje, c.codigo.join('\n'), q.error.linea)) sinExplicar.add(q.error.mensaje);
      }
    }
  }
  return { n, s: Math.round((performance.now() - t0) / 1000), mal, sinExplicar: [...sinExplicar] };
};
