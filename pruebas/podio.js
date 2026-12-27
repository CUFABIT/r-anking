// Prueba el podio sin Supabase: monta PostgreSQL en el navegador (PGlite), ejecuta
// supabase/esquema.sql y contesta a las llamadas de la web como lo haría el servidor.
// Se usa desde la consola del navegador, con la web abierta en local:
//   await import('/pruebas/podio.js'); await monta(); await repasa()

window.monta = async () => {
  const base = 'https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.3/dist/';
  const { PGlite } = await import(`${base}index.js`);
  const { pgcrypto } = await import(`${base}contrib/pgcrypto.js`);
  const db = new PGlite({ extensions: { pgcrypto } });
  // Lo que Supabase ya trae puesto.
  await db.exec('create schema extensions; create role anon; create role authenticated; revoke all on schema public from public;');
  const sql = await (await fetch('/supabase/esquema.sql')).text();
  const sinCodigo = await db.exec(sql).then(() => 'NO SE HA QUEJADO', (e) => e.message);
  await db.exec('rollback').catch(() => {});
  const listo = sql.replace("'eqe.codigo', 'PON-AQUI-TU-CODIGO'", "'eqe.codigo', 'Guadalquivir'");
  await db.exec(listo);
  await db.exec(listo);   // tiene que poder repetirse
  window.db = db;
  window.rpc = async (f, args = {}) => {
    const claves = Object.keys(args);
    await db.exec('set role anon');
    try {
      const r = await db.query(`select public.${f}(${claves.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, Object.values(args));
      return r.rows[0].r;
    } finally { await db.exec('reset role'); }
  };
  return sinCodigo;
};

// Recorre las reglas del podio y devuelve lo que no cumple. Tiene que salir una lista vacía.
window.repasa = async () => {
  const mal = [];
  const es = (que, sale, debe) => { if (JSON.stringify(sale) !== JSON.stringify(debe)) mal.push(`${que}: ${JSON.stringify(sale)} en vez de ${JSON.stringify(debe)}`); };
  const entra = (apodo, pin, codigo = '') => rpc('entrar', { p_apodo: apodo, p_pin: pin, p_codigo: codigo });
  const apunta = (token, id, fallos = 0, pistas = 0, vista = false) =>
    rpc('apuntar', { p_token: token, p_ejercicio: id, p_fallos: fallos, p_pistas: pistas, p_vista: vista });

  es('apodo nuevo sin código', await entra('Ana', '1111'), { error: 'nuevo' });
  es('código equivocado', await entra('Ana', '1111', 'nilo'), { error: 'codigo' });
  const ana = await entra(' Ana ', '1111', ' guadalquivir');
  es('apodo nuevo con código', ana.apodo, 'Ana');
  es('apodo ocupado', await entra('ANA', '2222', 'guadalquivir'), { error: 'pin' });
  es('volver a entrar', (await entra('ana', '1111')).apodo, 'Ana');
  es('PIN corto', await entra('Leo', '12'), { error: 'formato' });
  es('apodo con etiquetas', await entra('<i>x</i>', '1234', 'guadalquivir'), { error: 'apodo' });
  es('apodo largo', await entra('x'.repeat(17), '1234', 'guadalquivir'), { error: 'apodo' });
  const leo = await entra('Leo Ñoño', '3333', 'guadalquivir');
  es('apodo con eñe', leo.apodo, 'Leo Ñoño');

  es('un fallo y una pista', await apunta(ana.token, '1-1', 1, 1), { puntos: 8 });
  es('no se puede mejorar repitiendo', await apunta(ana.token, '1-1'), { puntos: 8 });
  es('nunca baja de la mitad', await apunta(ana.token, '8-5', 2000000000, 5), { puntos: 40 });
  es('fallos negativos', await apunta(leo.token, '1-1', -50, -3), { puntos: 10 });
  es('solución vista', await apunta(leo.token, '1-2', 0, 0, true), { puntos: 0 });
  es('ejercicio inventado', await apunta(leo.token, '9-9'), { error: 'ejercicio' });
  es('sin sesión', await apunta('falso', '1-1'), { error: 'sesion' });
  es('progreso sin sesión', await rpc('mi_progreso', { p_token: null }), { error: 'sesion' });
  es('progreso', await rpc('mi_progreso', { p_token: ana.token }), { resueltos: [{ ejercicio: '1-1', puntos: 8 }, { ejercicio: '8-5', puntos: 40 }] });
  es('podio', await rpc('podio'), [{ apodo: 'Ana', puntos: 48, resueltos: 2 }, { apodo: 'Leo Ñoño', puntos: 10, resueltos: 2 }]);
  await rpc('salir', { p_token: leo.token });
  es('después de salir', await rpc('mi_progreso', { p_token: leo.token }), { error: 'sesion' });

  const intentos = [];
  for (let i = 0; i < 6; i++) intentos.push((await entra('Ana', '9999')).error);
  es('seis PIN equivocados', intentos, ['pin', 'pin', 'pin', 'pin', 'pin', 'espera']);
  es('PIN bueno con el apodo cerrado', await entra('Ana', '1111'), { error: 'espera' });
  await db.exec("update privado.jugadores set espera_hasta = now() - interval '1 minute' where apodo = 'Ana'");
  es('pasado el cuarto de hora', (await entra('Ana', '1111')).apodo, 'Ana');
  let ultimo;
  for (let i = 0; i < 21; i++) ultimo = await entra('Nuevo', '1234', `mal${i}`);
  es('muchos códigos equivocados', ultimo, { error: 'espera' });
  es('quien ya está sigue entrando', (await entra('Ana', '1111')).apodo, 'Ana');

  // Desde internet solo se llega a las cinco funciones, nunca a las tablas.
  for (const rol of ['anon', 'authenticated']) {
    await db.exec(`set role ${rol}`);
    for (const q of ['select * from privado.jugadores', 'select * from privado.ajustes', "select privado.quien('x')",
      "insert into privado.resueltos values (1, '1-3', 9999)", 'create table public.x (a int)']) {
      if (await db.query(q).then(() => true, () => false)) mal.push(`${rol} puede hacer: ${q}`);
    }
    await db.exec('reset role');
  }
  const { pines } = (await db.query("select string_agg(pin, ' ') as pines from privado.jugadores")).rows[0];
  if (/1111|3333/.test(pines)) mal.push('los PIN se guardan sin cifrar');
  es('ejercicios y puntos', (await db.query('select count(*)::int as n, sum(puntos)::int as s from privado.ejercicios')).rows[0], { n: 67, s: 1500 });
  return mal;
};

// Con el servidor en modo --podio: desvía las llamadas de la web a esta base de datos.
window.desvia = () => {
  const real = window.fetch;
  window.fetch = async (a, b) => {
    const m = String(a).match(/\/falso\/rest\/v1\/rpc\/(\w+)$/);
    if (!m) return real(a, b);
    if (window.cortado) throw new TypeError('sin red');
    return new Response(JSON.stringify(await window.rpc(m[1], JSON.parse(b.body))), { status: 200 });
  };
};
