import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const {PGlite}=createRequire(import.meta.url)('@electric-sql/pglite');
const sql=nombre=>readFile(new URL(`../db/${nombre}.sql`,import.meta.url),'utf8');

export async function baseTemporal(){
  const db=new PGlite();
  const [admin,piso,uno,dos,otro]=Array.from({length:5},()=>crypto.randomUUID());
  await db.exec(`create role authenticated;create role anon;create role service_role;
    create schema auth;create table auth.users(id uuid primary key);
    create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
    create function auth.uid() returns uuid language sql as $$select current_setting('test.usuario')::uuid$$;
    create table perfiles(id uuid,rol text,nombre_visible text);
    create schema hg_pedidos; create table hg_pedidos.datos(id text,fuente text,dato jsonb);
    create table hg_pedidos.estado(fuente text primary key,corte timestamptz);
    insert into hg_pedidos.estado values('stock',now()-interval '1 minute');
    create table consulta_solicitudes(id uuid primary key,user_id uuid,creado_en timestamptz default now());
    create table consulta_respuestas(solicitud_id uuid primary key,datos jsonb);
    insert into hg_pedidos.datos values('111','catalogo','{"factor":1}'),('321','catalogo','{"factor":6}');
    insert into perfiles values('${admin}','admin','Admin'),('${piso}','empleado','Piso'),('${uno}','empleado','Uno'),('${dos}','empleado','Dos'),('${otro}','empleado','Otro');
    insert into auth.users select id from perfiles;
    create schema hg_push;create table hg_push.dispositivos(id uuid,usuario uuid,sesion uuid,endpoint text,p256dh text,auth_key text,transferencias boolean);
    create table hg_push.avisos(tipo text,evento text);
    create function hg_push.enviar(text,text) returns void language sql as $$insert into hg_push.avisos values($1,$2)$$;`);
  await db.exec(await sql('transferencias'));
  await db.exec(await sql('transferencias_avisos'));
  await db.exec(await sql('usuarios_roles'));
  await db.exec(await sql('transferencias_push'));
  await db.exec(`create function public.tiene_rol(text[]) returns boolean language sql as $$select exists(select from public.perfiles where id=auth.uid() and rol=any($1))$$;
    create table impresion_carrito(id uuid primary key default gen_random_uuid(),usuario_id uuid,codigo_producto text,codigo_barras text,nombre_producto text,presentacion text,
    precio_usd numeric,precio_bs numeric,tasa numeric,copias int check(copias between 1 and 999),agregado_en timestamptz default now(),actualizado_en timestamptz default now(),unique(usuario_id,codigo_producto));
    create table impresion_solicitudes(id uuid primary key default gen_random_uuid(),numero bigserial,solicitado_por uuid,estado text,total_productos int,total_copias bigint,orden_impresion text,observaciones text,creado_en timestamptz default now());
    create table impresion_solicitudes_detalle(solicitud_id uuid,codigo_producto text,codigo_barras text,nombre_producto text,presentacion text,precio_usd numeric,precio_bs numeric,tasa numeric,copias int,posicion int);`);
  await db.exec(await sql('carrito'));
  await db.exec(await sql('carrito_bienvenida'));
  await db.exec(await sql('tareas_destinatarios'));
  const ejecutar=(uid,consulta,args)=>db.transaction(async tx=>{
    await tx.query(`select set_config('test.usuario',$1,true)`,[uid]);
    await tx.exec('set local role authenticated');
    return (await tx.query(consulta,args)).rows[0].r;
  });
  const cesta=(uid,accion,datos={})=>accion==='agregar'
    ? ejecutar(uid,'select public.impresion_carrito_agregar($1,1) r',[datos.p_solicitud_id])
    : ejecutar(uid,'select public.hg_carrito($1,$2) r',[accion,datos]);
  const rpc=(uid,accion,datos={})=>ejecutar(uid,'select public.hg_transferencias($1,$2) r',[accion,datos]);
  const avisos=uid=>ejecutar(uid,'select public.hg_avisos_transferencias() r',[]);
  const bienvenida=uid=>ejecutar(uid,'select public.hg_bienvenida_carrito() r',[]);
  return {db,admin,piso,uno,dos,otro,rpc,cesta,avisos,bienvenida};
}
