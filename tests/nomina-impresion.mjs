// Prueba manual en PostgreSQL desechable de Docker Desktop. Sin puertos ni credenciales comerciales.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {setTimeout as pausa} from 'node:timers/promises';
import assert from 'node:assert/strict';
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8'}).trim();
assert.equal(docker('context','show'),'desktop-linux');assert(!process.env.DOCKER_HOST);
const db=docker('run','-d','--network','none','--rm','-e','POSTGRES_PASSWORD='+randomUUID(),'public.ecr.aws/supabase/postgres:17.12.0.006');
const sql=(input,usuario='postgres')=>execFileSync('docker',['exec','-i',db,'psql','-XqAt','-U',usuario,'-d','postgres','-v','ON_ERROR_STOP=1'],{input,encoding:'utf8'}).trim();
try {
  for(let i=0;i<60;i++){
    try{if(docker('exec',db,'pg_isready','-h','127.0.0.1','-U','postgres').includes('accepting connections'))break;}catch{}
    await pausa(1000);
  }
  sql(`create or replace function auth.jwt() returns jsonb language sql stable as $$select '{}'::jsonb$$;`,'supabase_admin');
  const uid=randomUUID(), solicitud=randomUUID(), original=randomUUID(), clave=randomUUID();
  sql(`create table perfiles(id uuid, nombre_visible text);
    create function tiene_rol(text[]) returns boolean language sql stable as $$ select current_setting('lab.rol')=any($1) $$;
    create table descuento_empleados(id bigint primary key,cedula text,total_deuda numeric,monto_abonado numeric,saldo_pendiente numeric);
    create table historial_descuentos(id uuid default gen_random_uuid(),cedula text,nombre_empleado text,cargo text,nomina_pago date,monto_total numeric,saldo_despues numeric,detalle jsonb,usuario_email text,usuario_nombre text,anulado bool);
    create table impresion_dispositivos(id int,codigo text,habilitado bool);
    create table impresion_solicitudes(id uuid,estado text);
    create table impresion_trabajos(id uuid default gen_random_uuid(),clave_operacion uuid unique,solicitud_id uuid unique,dispositivo_id int,autorizado_por uuid,origen text,estado text,orden_impresion text,total_productos int,total_copias bigint,parametros_operacion jsonb);
    create table impresion_trabajos_detalle(trabajo_id uuid,codigo_producto text,codigo_barras text,nombre_producto text,presentacion text,precio_usd numeric,precio_bs numeric,tasa numeric,copias int,posicion int);
    grant select,insert,update on descuento_empleados,historial_descuentos,perfiles to authenticated;
    insert into descuento_empleados values(1,'LAB',100,0,100);
    insert into impresion_dispositivos values(1,'POS80-INVENTARIO',true);
    insert into impresion_solicitudes values('${solicitud}','impresa');
    insert into impresion_trabajos(id,solicitud_id,dispositivo_id,estado,total_productos,total_copias,orden_impresion) values('${original}','${solicitud}',1,'confirmado',1,4,'agrupado');
    insert into impresion_trabajos_detalle(trabajo_id,codigo_producto,copias,precio_usd,posicion) values('${original}','ABC',4,5.50,1);`);
  sql(readFileSync('db/nomina_impresion.sql','utf8'));
  const sesion=`set role authenticated;set "request.jwt.claim.sub"='${uid}';set lab.rol='admin';`;
  const pago=`perform aplicar_descuento_nomina('2026-12-15','LAB','[{"id":1,"antes":0,"saldo":100,"monto":20}]',20,'Empleado','Caja');`;
  assert.equal(sql(`${sesion} do $$begin ${pago} begin ${pago} raise exception 'Duplicado permitido';exception when unique_violation then null; end; end$$;
    select monto_abonado,saldo_pendiente,(select count(*) from historial_descuentos) from descuento_empleados;`),'20|80.00|1');
  const reimprimir=`select impresion_reimprimir_solicitud('${solicitud}','${clave}');`;
  const id=sql(sesion+reimprimir);
  assert.equal(sql(sesion+reimprimir),id);
  assert.equal(sql(`select copias,precio_usd from impresion_trabajos_detalle where trabajo_id='${id}'`),'4|5.50');
  assert.equal(sql(`select count(*) from impresion_trabajos where estado='en_cola'`),'1');
  console.log('OK: saldo, historial único, reimpresión idempotente con copias y precios originales');
} finally {docker('stop','-t','2',db);}
