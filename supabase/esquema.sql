-- Podio de «Erre que erre»
--
-- 1. Escribe entre las comillas de aquí abajo el código que repartirás a tu grupo.
-- 2. Copia todo este archivo en Supabase > SQL Editor y pulsa Run.
--
-- Se puede ejecutar más veces: no borra jugadores ni puntos. Sirve también para cambiar
-- el código del grupo.

select set_config('eqe.codigo', 'PON-AQUI-TU-CODIGO', false);


-- ---- Tablas -------------------------------------------------------------------------
-- Van en un esquema aparte, al que no se puede llegar desde internet. La web solo puede
-- usar las cinco funciones del final.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists privado;
revoke all on schema privado from public;

create table if not exists privado.jugadores (
  id bigint generated always as identity primary key,
  apodo text not null,
  pin text not null,                          -- cifrado, nunca tal cual
  fallos int not null default 0,
  espera_hasta timestamptz,
  creado timestamptz not null default now()
);
create unique index if not exists jugadores_apodo on privado.jugadores (lower(apodo));

create table if not exists privado.sesiones (
  token text primary key,                     -- también cifrado
  jugador bigint not null references privado.jugadores on delete cascade,
  creada timestamptz not null default now()
);

create table if not exists privado.ejercicios (
  id text primary key,
  puntos int not null
);

create table if not exists privado.resueltos (
  jugador bigint references privado.jugadores on delete cascade,
  ejercicio text references privado.ejercicios,
  puntos int not null,
  cuando timestamptz not null default now(),
  primary key (jugador, ejercicio)
);

create table if not exists privado.ajustes (
  unica boolean primary key default true check (unica),
  codigo text not null,
  fallos int not null default 0,
  desde timestamptz not null default now()
);

do $$
declare
  elegido text := lower(btrim(current_setting('eqe.codigo')));
begin
  if elegido = lower('PON-AQUI-' || 'TU-CODIGO') or length(elegido) < 4 then
    raise exception 'Cambia primero el código del grupo: está al principio, entre comillas, y tiene que tener 4 letras o más.';
  end if;
  insert into privado.ajustes (codigo) values (extensions.crypt(elegido, extensions.gen_salt('bf')))
  on conflict (unica) do update set codigo = excluded.codigo, fallos = 0;
end $$;

insert into privado.ejercicios (id, puntos) values
  -- ejercicios: empieza
  ('1-1', 10), ('1-2', 10), ('1-3', 10), ('1-4', 10), ('1-5', 10), ('1-6', 20), ('1-7', 20),
  ('2-1', 10), ('2-2', 10), ('2-3', 10), ('2-4', 10), ('2-5', 20), ('2-6', 10), ('2-7', 20), ('2-8', 20), ('2-9', 40),
  ('3-1', 10), ('3-2', 10), ('3-3', 10), ('3-4', 20), ('3-5', 20), ('3-6', 20), ('3-7', 20), ('3-8', 40),
  ('4-1', 10), ('4-2', 10), ('4-3', 10), ('4-4', 10), ('4-5', 20), ('4-6', 20), ('4-7', 20), ('4-8', 40),
  ('5-1', 10), ('5-2', 10), ('5-3', 10), ('5-4', 20), ('5-5', 20), ('5-6', 10), ('5-7', 40), ('5-8', 20), ('5-9', 40), ('5-10', 20),
  ('6-1', 10), ('6-2', 10), ('6-3', 20), ('6-4', 20), ('6-5', 10), ('6-6', 20), ('6-7', 20), ('6-8', 40), ('6-9', 10),
  ('7-1', 10), ('7-2', 10), ('7-3', 10), ('7-4', 20), ('7-5', 10), ('7-6', 10), ('7-7', 20), ('7-8', 20), ('7-9', 20), ('7-10', 40), ('7-11', 40),
  ('8-1', 80), ('8-2', 80), ('8-3', 80), ('8-4', 80), ('8-5', 80)
  -- ejercicios: acaba
on conflict (id) do update set puntos = excluded.puntos;


-- ---- Funciones ------------------------------------------------------------------------

create or replace function privado.quien(p_token text) returns bigint
language sql stable set search_path = '' as $$
  select jugador from privado.sesiones
  where token = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

-- Entra con apodo y PIN. Si el apodo no existe, lo crea con el código del grupo.
-- Con 5 PIN equivocados seguidos, ese apodo se cierra un cuarto de hora.
create or replace function public.entrar(p_apodo text, p_pin text, p_codigo text default '') returns json
language plpgsql security definer set search_path = '' as $$
declare
  j privado.jugadores;
  a privado.ajustes;
  v_token text;
begin
  p_apodo := btrim(regexp_replace(coalesce(p_apodo, ''), '\s+', ' ', 'g'));
  if char_length(p_apodo) not between 2 and 16 or p_apodo ~ '[[:cntrl:]<>]' then
    return json_build_object('error', 'apodo');
  end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then
    return json_build_object('error', 'formato');
  end if;

  select * into j from privado.jugadores where lower(apodo) = lower(p_apodo) for update;
  if found then
    if j.espera_hasta > now() then
      return json_build_object('error', 'espera');
    end if;
    if j.pin <> extensions.crypt(p_pin, j.pin) then
      update privado.jugadores
      set fallos = case when fallos >= 4 then 0 else fallos + 1 end,
          espera_hasta = case when fallos >= 4 then now() + interval '15 minutes' end
      where id = j.id;
      return json_build_object('error', 'pin');
    end if;
    update privado.jugadores set fallos = 0, espera_hasta = null where id = j.id;
  else
    if btrim(coalesce(p_codigo, '')) = '' then
      return json_build_object('error', 'nuevo');
    end if;
    select * into a from privado.ajustes for update;
    if a.desde < now() - interval '15 minutes' then
      update privado.ajustes set fallos = 0, desde = now() where unica;
      a.fallos := 0;
    end if;
    if a.fallos >= 20 then
      return json_build_object('error', 'espera');
    end if;
    if a.codigo <> extensions.crypt(lower(btrim(p_codigo)), a.codigo) then
      update privado.ajustes set fallos = fallos + 1 where unica;   -- Supabase exige el where
      return json_build_object('error', 'codigo');
    end if;
    insert into privado.jugadores (apodo, pin)
    values (p_apodo, extensions.crypt(p_pin, extensions.gen_salt('bf')))
    returning * into j;
  end if;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into privado.sesiones (token, jugador)
  values (encode(extensions.digest(v_token, 'sha256'), 'hex'), j.id);
  return json_build_object('apodo', j.apodo, 'token', v_token);
end $$;

create or replace function public.salir(p_token text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  delete from privado.sesiones where token = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  return json_build_object('ok', true);
end $$;

-- Apunta un ejercicio hecho. Los puntos los calcula la base de datos, no la web, y cada
-- ejercicio cuenta una sola vez. La misma cuenta está en js/progreso.js.
create or replace function public.apuntar(p_token text, p_ejercicio text, p_fallos int, p_pistas int, p_vista boolean) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_jugador bigint := privado.quien(p_token);
  v_resta int := 10 * least(greatest(p_fallos, 0), 9) + 15 * least(greatest(p_pistas, 0), 9);
  v_puntos int;
begin
  if v_jugador is null then
    return json_build_object('error', 'sesion');
  end if;
  select case when p_vista then 0 else round(puntos * greatest(50, 100 - v_resta) / 100.0) end
  into v_puntos from privado.ejercicios where id = p_ejercicio;
  if not found then
    return json_build_object('error', 'ejercicio');
  end if;
  insert into privado.resueltos (jugador, ejercicio, puntos)
  values (v_jugador, p_ejercicio, v_puntos) on conflict do nothing;
  select puntos into v_puntos from privado.resueltos where jugador = v_jugador and ejercicio = p_ejercicio;
  return json_build_object('puntos', v_puntos);
end $$;

create or replace function public.mi_progreso(p_token text) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_jugador bigint := privado.quien(p_token);
begin
  if v_jugador is null then
    return json_build_object('error', 'sesion');
  end if;
  return json_build_object('resueltos', (
    select coalesce(json_agg(json_build_object('ejercicio', ejercicio, 'puntos', puntos)), '[]'::json)
    from privado.resueltos where jugador = v_jugador));
end $$;

-- A igualdad de puntos va delante quien llegó antes.
create or replace function public.podio() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('apodo', apodo, 'puntos', puntos, 'resueltos', resueltos)
                           order by puntos desc, ultimo, apodo), '[]'::json)
  from (
    select j.apodo, coalesce(sum(r.puntos), 0) as puntos, count(r.ejercicio) as resueltos, max(r.cuando) as ultimo
    from privado.jugadores j left join privado.resueltos r on r.jugador = j.id
    group by j.id
    order by 2 desc
    limit 200
  ) t
$$;

-- ---- Permisos: solo se pueden llamar estas cinco funciones --------------------------------

alter table privado.jugadores enable row level security;
alter table privado.sesiones enable row level security;
alter table privado.ejercicios enable row level security;
alter table privado.resueltos enable row level security;
alter table privado.ajustes enable row level security;
revoke all on all tables in schema privado from public, anon, authenticated;
revoke all on function privado.quien(text) from public;
revoke all on function public.entrar(text, text, text), public.salir(text), public.podio(), public.mi_progreso(text),
  public.apuntar(text, text, int, int, boolean) from public, anon, authenticated;
grant usage on schema public to anon;
grant execute on function public.entrar(text, text, text), public.salir(text), public.podio(), public.mi_progreso(text),
  public.apuntar(text, text, int, int, boolean) to anon;
notify pgrst, 'reload schema';


-- ---- Para llevar el grupo (cópialo aparte cuando te haga falta) -----------------------------
--
-- Alguien ha olvidado su PIN (le pones el 1234):
--   update privado.jugadores set pin = extensions.crypt('1234', extensions.gen_salt('bf')), fallos = 0, espera_hasta = null
--   where apodo = 'Fulano';
-- Quitar a alguien del podio:
--   delete from privado.jugadores where apodo = 'Fulano';
-- Poner el podio a cero:
--   truncate privado.resueltos;
