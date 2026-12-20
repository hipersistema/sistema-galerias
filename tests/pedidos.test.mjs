import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import sync from '../tools/sync_pedidos.js';

test('el stock solo se procesa durante la ventana de demanda y respeta el intervalo compartido',()=>{
    assert.equal(sync.planificar(100,0,0,0),'catalogo');
    assert.equal(sync.planificar(100,100,0,500),null);
    assert.equal(sync.planificar(100,300,110,500),null);
    assert.equal(sync.planificar(110,300,110,500),'stock');
});

test('30.618 productos: sin cambios solo se confirma el corte; una baja no reenvía el catálogo', async () => {
    const productos = Array.from({length:30618},(_,i)=>({id:String(i).padStart(6,'0'),factor:12}));
    let cache;
    const cargas=[];
    const ciclo = () => sync.publicar(async (_,p)=>{ cargas.push(...(p.cambios??p.ultimo)); },
        'catalogo',productos,new Date(),cache,c=>cache=c);
    assert.equal((await ciclo()).cambios,30618);
    cargas.length=0;
    assert.deepEqual(await ciclo(),{cambios:0,peticiones:1});
    const version=cache.version;
    productos[1].factor=24;
    productos.shift();
    await assert.rejects(sync.publicar(async (_,p)=>{ if (!p.cambios) throw Error('interrumpido'); },
        'catalogo',productos,new Date(),cache,c=>cache=c),/interrumpido/);
    assert.equal(cache.version,version);
    assert.deepEqual(await ciclo(),{cambios:2,peticiones:1});
    assert.deepEqual(cargas,[productos[0],{id:'000000',baja:true}]);
});

test('stock: conserva milésimas, negativos y cantidades desconocidas',async()=>{
    const filas=await sync.stock({query:async()=>[[{id:'01',cantidad:'0.101'},{id:'01',cantidad:'-1.002'},
        {id:'02',cantidad:null},{id:'02',cantidad:'4.00'}]]});
    assert.deepEqual(filas.map(p=>p.total),[-0.901,null]);
});

test('PostgreSQL: publicación, permisos, caché de página y versión de borrador', {skip:!process.env.PEDIDOS_PG},async t=>{
    const {PGlite}=createRequire(import.meta.url)(process.env.PEDIDOS_PG);
    const db=new PGlite();
    t.after(()=>db.close());
    await db.exec(`create role authenticated;create role anon;create role service_role;
        create schema auth;create function auth.uid() returns uuid language sql as $$select '00000000-0000-0000-0000-000000000001'::uuid$$;
        create table perfiles(id uuid,rol text);insert into perfiles values(auth.uid(),'compras');
        create function tiene_rol(text[]) returns boolean language sql as $$select rol=any($1) from public.perfiles where id=auth.uid()$$;
        create table proveedores(supply_id text,nombre text);insert into proveedores values('826','ISHOSU');
        create table articulo_proveedor(item_id text,supply_id text);`);
    await db.exec(await readFile(new URL('../db/pedidos_compras.sql',import.meta.url),'utf8'));
    await db.exec('set role service_role');
    let cache;
    const rpc=(nombre,p)=>db.query(`select public.${nombre}(${Object.keys(p).map((k,i)=>`${k}=>$${i+1}`).join(',')})`,
        Object.values(p).map(x=>Array.isArray(x)?JSON.stringify(x):x));
    const filas=[{id:'01',nombre:'A',barras:['007']},{id:'02',nombre:'B'}];
    const general={categoria:'GENERAL',categoria_id:'001',familia:'GENERAL',familia_id:'001'};
    filas.push({id:'008073',nombre:'%BERNICE%',barras:['test00']},
        {...general,id:'007607',nombre:'ALFOMBRA BERNICE',departamento:'HOGAR',depto_id:'10'},
        {...general,id:'048718',nombre:'POLLO',departamento:'GOURMET',depto_id:'16'},
        {...general,id:'031807',nombre:'EMPANADA',departamento:'GOURMET',depto_id:'16'});
    for(let i=0;i<400;i++) filas.push({id:`p${i}`,nombre:`Producto ${i}`});
    await sync.publicar(rpc,'catalogo',filas,'2026-01-01',cache,c=>cache=c);
    filas[0].nombre='Nuevo';
    filas.pop();
    await sync.publicar(rpc,'catalogo',filas,'2026-01-02',cache,c=>cache=c);
    await assert.rejects(rpc('pedidos_publicar',{origen:'catalogo',ciclo_id:crypto.randomUUID(),anterior:cache.version,
        fecha:'2026-01-03',paquetes:1,total:2,completo:false}),/incompleta/);
    await db.exec('reset role;set role authenticated');
    await rpc('pedidos_activar',{});
    const permiso=(await rpc('pedidos_fotos',{})).rows[0].pedidos_fotos;
    await assert.rejects(rpc('pedidos_permiso',{llave:permiso}),e=>e.code==='42501');
    await db.exec('reset role;set role service_role');
    assert.ok((await rpc('pedidos_permiso',{llave:permiso})).rows[0].pedidos_permiso);
    assert.equal((await rpc('pedidos_permiso',{llave:crypto.randomUUID()})).rows[0].pedidos_permiso,null);
    await db.exec('reset role;set role authenticated');
    assert.equal((await rpc('pedidos_proveedores',{buscar:'ish'})).rows[0].pedidos_proveedores,'(826,ISHOSU)');
    const pagina=async etiqueta=>(await rpc('pedidos_pagina',{buscar:'007',etiqueta})).rows[0].pedidos_pagina;
    const primera=await pagina(null);
    assert.equal(primera.filas[0].nombre,'Nuevo');
    assert.equal((await pagina(primera.etiqueta)).filas,null);
    const guardar={p_id:crypto.randomUUID(),previa:0,nuevo:'borrador',contenido:{proveedor:'826',lineas:[{id:'01',cantidad:3}]}};
    await rpc('pedidos_guardar',guardar);
    await rpc('pedidos_guardar',{...guardar,previa:1,nuevo:'finalizado'});
    await assert.rejects(rpc('pedidos_guardar',{...guardar,previa:1}),/versión/);
    assert.equal((await rpc('pedidos_historial',{})).rows[0].pedidos_historial[0].detalle,null);
    const buscar=async buscar=>(await rpc('pedidos_pagina',{buscar})).rows[0].pedidos_pagina.filas.map(p=>p.id);
    assert.deepEqual(await buscar('BERNICE'),['007607']);
    assert.deepEqual(await buscar('test00'),[]);
    assert.deepEqual(await buscar('048718'),[]);
    const regla=async (objetivo,accion,prevista=null)=>(await rpc('pedidos_regla',{objetivo,accion,razon:'Prueba',prevista})).rows[0].pedidos_regla;
    for(const rol of ['compras','sistemas']){
        await db.exec(`reset role; update perfiles set rol='${rol}'; set role authenticated`);
        await assert.rejects(rpc('pedidos_reglas',{}),e=>e.code==='42501');
        await assert.rejects(regla('producto:01','excluir'),e=>e.code==='42501');
        assert.equal((await pagina(null)).admin,false);
    }
    await db.exec("reset role;update perfiles set rol='admin';set role authenticated");
    for(const tipo of ['reglas','producto','departamento','categoria','familia']){
        const listado=(await rpc('pedidos_reglas',{tipo})).rows[0].pedidos_reglas;
        assert.ok(listado.filas.length);
    }
    const aplicar=async(obj,accion,num)=>{
        const {firma,cambios}=await regla(obj,accion);
        assert.equal(cambios,num);
        await regla(obj,accion,firma);
    };
    await aplicar('familia:16/001/001','excluir',1);
    assert.deepEqual(await buscar('EMPANADA'),[]);
    assert.deepEqual(await buscar('BERNICE'),['007607']);
    await aplicar('producto:031807','incluir',1);
    assert.deepEqual(await buscar('EMPANADA'),['031807']);
    await aplicar('producto:031807','quitar',1);
    await aplicar('familia:16/001/001','quitar',1);
    await aplicar('producto:01','excluir',1);
    const copia={...guardar,p_id:crypto.randomUUID()};
    await rpc('pedidos_guardar',copia);
    await assert.rejects(rpc('pedidos_guardar',{...copia,previa:1,nuevo:'finalizado'}),/catálogo/);
    assert.equal((await rpc('pedidos_historial',{p_id:guardar.p_id})).rows[0].pedidos_historial[0].detalle.lineas[0].id,'01');
    await assert.rejects(db.exec('select * from hg_pedidos.datos'),/permission denied/);
    await db.exec("reset role;update perfiles set rol='empleado';set role authenticated");
    await assert.rejects(pagina(null),e=>e.code==='42501');
    await assert.rejects(rpc('pedidos_activar',{}),e=>e.code==='42501');
});
