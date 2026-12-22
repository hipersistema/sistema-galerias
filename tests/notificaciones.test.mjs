import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {baseTemporal} from './transferencias-base.mjs';

test('Almacén: solicitudes, tareas y prueba por dispositivo', async t=>{
  const {db,admin,piso,uno,dos,rpc}=await baseTemporal();
  t.after(()=>db.close());
  await db.exec(`
    drop schema hg_push cascade;
    create table tareas_notificaciones(id bigint,usuario_id uuid,leida boolean);
    create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',auth.uid())$$;
    insert into auth.sessions select id,id,null from perfiles;
    create schema vault;
    create table vault.decrypted_secrets(name text,decrypted_secret text);
    insert into vault.decrypted_secrets values('hg_push_url','https://test.local'),('hg_push_public','YQ'),('hg_push_token',repeat('x',32));
    create schema net;
    create table net.cola(id bigserial,datos jsonb);
    create table net._http_response(id bigint,status_code int,content text,timed_out boolean,error_msg text);
    create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int) returns bigint
      language sql as $$insert into net.cola(datos) values(body) returning id$$;
  `);
  const sql=(await readFile('db/notificaciones_push.sql','utf8')).replace('create extension if not exists pg_net;','');
  await db.exec(sql);
  await db.exec(await readFile('db/transferencias_push.sql','utf8'));
  for(const [usuario,perfil] of [[piso,'pasillero'],[uno,'almacen'],[dos,'jefe_almacen']])
    await rpc(admin,'permisos',{usuario,perfil});
  const push=(uid,accion,extra={},tareas=true,transferencias=true)=>db.transaction(async tx=>{
    await tx.query(`select set_config('test.usuario',$1,true)`,[uid]);
    await tx.exec('set local role authenticated');
    const sub={endpoint:'https://fcm.googleapis.com/fcm/send/'+uid,keys:{auth:'a'.repeat(22),p256dh:'b'.repeat(87)},...extra};
    return (await tx.query('select hg_push_dispositivo($1,$2,$3,false,$4) r',[accion,sub,tareas,transferencias])).rows[0].r;
  });
  for(const uid of [uno,dos])assert.equal((await push(uid,'guardar')).activo,true);
  await db.exec(`update hg_push.dispositivos set tareas=false,preferencias_v2=false where usuario='${uno}'`);
  await db.exec(sql);
  assert.equal((await push(uno,'estado')).tareas,true);
  const destinos=async tipo=>(await db.query(`select d.usuario from public.${tipo==='transferencia'?'hg_transfer_destinos':'hg_push_destinos'}
    ($1,(select datos->>'evento' from net.cola where datos->>'tipo'=$1 order by id desc limit 1)) x
    join hg_push.dispositivos d using(id)`,[tipo])).rows.map(r=>r.usuario).sort();
  await rpc(piso,'enviar',{clave:crypto.randomUUID(),productos:[{codigo:'111',nombre:'Harina',unidad:'bulto',cantidad:2}]});
  assert.deepEqual(await destinos('transferencia'),[uno,dos].sort());
  await db.exec(`insert into tareas_notificaciones values(1,'${uno}',false)`);
  assert.deepEqual(await destinos('tareas'),[uno]);
  await push(uno,'guardar',{},false,true);
  await push(dos,'guardar',{},true,false);
  await db.exec(sql);
  assert.deepEqual(await destinos('tareas'),[]);
  assert.deepEqual(await destinos('transferencia'),[uno]);
  await db.exec(`insert into tareas_notificaciones values(2,'${dos}',false)`);
  assert.deepEqual(await destinos('tareas'),[dos]);
  const {prueba}=await push(dos,'prueba');
  assert.deepEqual(await destinos('prueba'),[dos]);
  assert.equal((await push(uno,'resultado',{prueba})).resultado,'otra');
  assert.equal((await push(dos,'resultado',{prueba})).resultado,'pendiente');
  await db.exec(`insert into net._http_response select max(id),200,'{"total":1,"fallos":0}',false,null from net.cola`);
  assert.equal((await push(dos,'resultado',{prueba})).resultado,'aceptado');
  await db.exec(`update net._http_response set content='{"total":0,"fallos":0}'`);
  assert.equal((await push(dos,'resultado',{prueba})).resultado,'sin_destino');
  await db.exec(`update net._http_response set status_code=403,content='Forbidden'`);
  assert.equal((await push(dos,'resultado',{prueba})).resultado,'acceso');
  await db.exec(`update net._http_response set status_code=502`);
  assert.equal((await push(dos,'resultado',{prueba})).resultado,'proveedor');
  await db.exec(`select hg_push_caducado(id) from hg_push.dispositivos where usuario='${dos}'`);
  assert.equal((await push(dos,'resultado',{prueba})).resultado,'inactivo');
});
