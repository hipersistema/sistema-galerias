'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const hash = valor => createHash('sha256').update(JSON.stringify(valor)).digest('base64');
const texto = v => String(v ?? '').trim();
function numero(v) {
    if (v == null || v === '') return null;
    if (!Number.isFinite(+v)) throw Error('Cantidad inválida');
    return +v;
}

const movimientos = `historic.posTransaction pt join historic.posDetail pd
    on pt.transactionInvoiceDate=pd.detailInvoiceDate and pt.transactionPOSId=pd.detailPOSId
    and pt.operationid=pd.operationID`;
const cantidad = `sum(case pd.operationTypeID when '080' then pd.saleQuantity
    when '090' then -pd.saleQuantity when '100' then -pd.saleQuantity else 0 end)`;

async function catalogo(db) {
    const [productos] = await db.query(`select i.itemID id,i.longDescription nombre,
        u.unitDescription unidad,u.unitQuantity1 factor,i.stockMin minimo,i.stockMax maximo,i.reordenStock reorden,
        trim(i.departmentID) depto_id,trim(i.branchID) categoria_id,trim(i.familyID) familia_id,
        d.departmentDescription departamento,b.branchDescription categoria,f.familyDescription familia,m.brandDescription marca
        from bstore.item i left join bstore.unit u on u.unitID=i.unitID
        left join bstore.department d on d.departmentID=i.departmentID
        left join bstore.branch b on b.branchID=i.branchID and b.departmentID=i.departmentID
        left join bstore.family f on f.familyID=i.familyID and f.departmentID=i.departmentID and f.branchID=i.branchID
        left join bstore.brand m on m.brandID=i.brandID where i.itemStatus=1`);
    const [barras] = await db.query('select itemID,barItem from bstore.itembarcode order by itemID,barItem');
    const [ventas] = await db.query(`select pd.itemID,${cantidad} ventas from ${movimientos}
        where pt.transactionFlag in ('P','E') and pd.detailInvoiceDate>=curdate()-interval 30 day
        and pd.detailInvoiceDate<curdate() group by pd.itemID`);
    const indices = new Map(productos.map(p => [texto(p.id), {
        ...p,id:texto(p.id),nombre:texto(p.nombre),factor:numero(p.factor),minimo:numero(p.minimo),
        maximo:numero(p.maximo),reorden:numero(p.reorden),barras:[],ventas:0
    }]));
    if (indices.size !== productos.length) throw Error('Productos duplicados en el catálogo');
    for (const b of barras) if (texto(b.barItem)) indices.get(texto(b.itemID))?.barras.push(texto(b.barItem));
    for (const v of ventas) {
        const p = indices.get(texto(v.itemID));
        if (p) p.ventas = numero(v.ventas);
    }
    return [...indices.values()];
}

async function stock(db) {
    const [filas] = await db.query(`select wi.itemID id,wi.warehouseID wid,w.warehouseDescription almacen,
        round(wi.itemStock-ifnull(v.pendiente,0),3) cantidad
        from bstore.warehouseitem wi join bstore.item i on i.itemID=wi.itemID and i.itemStatus=1
        left join bstore.warehouse w on w.warehouseID=wi.warehouseID
        left join (select pos.wareHouseID wid,pd.itemID iid,${cantidad} pendiente
            from ${movimientos} join bstore.pos pos on pos.posID=pt.transactionPOSId
            where pt.transactionFlag<>'P' group by pos.wareHouseID,pd.itemID) v
        on v.wid=wi.warehouseID and v.iid=wi.itemID order by wi.itemID,wi.warehouseID`);
    const items = new Map();
    for (const f of filas) {
        const id = texto(f.id), n = numero(f.cantidad);
        const p = items.get(id) || {id,total:0,almacenes:[]};
        p.almacenes.push([texto(f.almacen)||texto(f.wid),n]);
        p.total = n == null || p.total == null ? null : Math.round((p.total+n)*1000)/1000;
        items.set(id,p);
    }
    return [...items.values()];
}

async function publicar(rpc, origen, filas, fecha, cache, confirmar) {
    if (!filas.length) throw Error('Lectura vacía; se conserva el último corte');
    const anterior = new Map(cache?.huellas);
    const huellas = new Map(), cambios = [];
    for (const fila of filas) {
        if (!fila.id || huellas.has(fila.id)) throw Error('Código vacío o repetido');
        const firma = hash(fila);
        huellas.set(fila.id,firma);
        if (anterior.get(fila.id)!==firma) cambios.push(fila);
        anterior.delete(fila.id);
    }
    if (anterior.size > cache?.huellas.length * 0.2) throw Error('Más del 20% de bajas; revisar antes de usar --completo');
    for (const id of anterior.keys()) cambios.push({id,baja:true});
    const ciclo_id = randomUUID();
    let paquetes = 0;
    for (let i=0; i+400<cambios.length; i+=400) {
        await rpc('pedidos_lote',{ciclo_id,indice:paquetes++,cambios:cambios.slice(i,i+400)});
    }
    await rpc('pedidos_publicar',{origen,ciclo_id,anterior:cache?.version??null,fecha,paquetes,
        total:filas.length,completo:!cache,ultimo:cambios.slice(paquetes*400)});
    await confirmar({version:ciclo_id,huellas:[...huellas]});
    return {cambios:cambios.length,peticiones:paquetes+1};
}

function planificar(ahora, hasta, siguienteStock, siguienteCatalogo) {
    if (ahora<hasta && ahora>=siguienteStock) return 'stock';
    if (ahora>=siguienteCatalogo) return 'catalogo';
    return null;
}

async function instalarPanel(fotos=false) {
    const servicio=fotos?{id:'fotos',nombre:'Fotos de productos',desc:'Galerías Media HTTPS',archivo:'servidor_imagenes.js'}:
        {id:'pedidos',nombre:'Pedidos de Compras',desc:'Catálogo y stock bajo demanda',archivo:'pedidos_panel.js'};
    const archivo=path.join(__dirname,'panel_config.json');
    const config=JSON.parse((await fs.readFile(archivo,'utf8')).replace(/^\uFEFF/,''));
    if (!Array.isArray(config.servicios)) throw Error('Configuración de PanelAPIs incompatible');
    if (config.servicios.some(s=>s.id===servicio.id||s.archivo===servicio.archivo)) {
        console.log('Servicio ya registrado.');
        return;
    }
    await fs.access(path.join(__dirname,servicio.archivo));
    const copia=archivo+'.'+Date.now()+'.bak';
    await fs.copyFile(archivo,copia);
    config.servicios.push({...servicio,cwd:'.',encendido:false});
    await fs.writeFile(archivo+'.tmp',JSON.stringify(config,null,2)+'\n',{flag:'wx'});
    await fs.rename(archivo+'.tmp',archivo);
    console.log(servicio.nombre,'registrado y apagado. Respaldo:',copia);
}

async function servicio(env,ciclo) {
    const {createClient}=require('@supabase/supabase-js');
    const sb=createClient(env.SUPABASE_URL,env.SUPABASE_SERVICE_KEY,{
        auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
    });
    let hasta=0, proximoStock=0, proximoCatalogo=0, verificar=0, conectado=false;
    const activar=f=>{ const t=Date.parse(f?.hasta); if(Number.isFinite(t)) hasta=Math.max(hasta,t); };
    sb.channel('pedidos-pc').on('postgres_changes',{
        event:'UPDATE',schema:'public',table:'pedidos_demanda'
    },evento=>activar(evento.new)).subscribe(estado=>{
        conectado=estado==='SUBSCRIBED';
        verificar=0;
        console.log('Pedidos Realtime:',estado);
    });
    for (;;) {
        if (Date.now()>=verificar) {
            verificar=Date.now()+(conectado?600000:60000);
            try {
                const {data,error}=await sb.from('pedidos_demanda').select('hasta').eq('id',1)
                    .abortSignal(AbortSignal.timeout(15000)).single();
                if (error) throw error;
                activar(data);
            } catch(e) { console.error('Demanda:',e.message); verificar=Date.now()+60000; }
        }
        const inicio=Date.now();
        const tarea=planificar(inicio,hasta,proximoStock,proximoCatalogo);
        if (!tarea) { await new Promise(resolve=>setTimeout(resolve,1000)); continue; }
        try {
            await ciclo(tarea,tarea==='stock'?stock:catalogo);
            if (tarea==='stock') proximoStock=Math.max(inicio+120000,Date.now()+10000);
            else proximoCatalogo=Date.now()+3600000;
        } catch(e) {
            console.error(tarea,e.message);
            if (tarea==='stock') proximoStock=Date.now()+60000;
            else proximoCatalogo=Date.now()+600000;
        }
    }
}

async function main(argv=process.argv.slice(2)) {
    if (argv.length===1 && argv[0]==='--instalar-panel') return instalarPanel();
    if (argv.length===1 && argv[0]==='--instalar-fotos') return instalarPanel(true);
    require('dotenv').config({path:path.join(__dirname,'.env')});
    const env = process.env;
    const [modo,...args] = argv;
    if (!['--diagnostico','--una-vez','--servicio'].includes(modo) || args.some(a=>a!=='--completo') ||
        (args.length && modo!=='--una-vez')) throw Error('Usa --diagnostico, --una-vez [--completo] o --servicio');
    const local = modo==='--diagnostico';
    if (!local && (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY)) throw Error('Falta configuración de Supabase');
    const mysql = require('mysql2/promise');
    const db = mysql.createPool({host:env.DB_HOST,user:env.DB_USER,password:env.DB_PASS,
        database:env.DB_NAME,connectionLimit:1,connectTimeout:10000});
    const proyecto = hash([env.SUPABASE_URL,env.DB_HOST,env.DB_NAME,'v1']).replace(/\W/g,'').slice(0,16);
    async function ciclo(origen, leer) {
        const inicio=Date.now();
        const metricas={origen,peticiones:0,bytesRespuesta:0,bytesEnviados:0};
        try { await procesar(origen,leer,metricas); metricas.ok=true; }
        finally {
            const {rss,heapUsed}=process.memoryUsage();
            console.log(JSON.stringify({...metricas,fecha:new Date().toISOString(),totalMs:Date.now()-inicio,
                ramMiB:Math.ceil(rss/1048576),heapMiB:Math.ceil(heapUsed/1048576),
                picoProcesoMiB:Math.ceil(process.resourceUsage().maxRSS/1024)}));
        }
    }
    async function procesar(origen,leer,metricas) {
        const archivo = path.join(__dirname,`.cache_pedidos_${proyecto}_${origen}.json`);
        let cache;
        if (!local && !args.length) {
            try { cache = JSON.parse(await fs.readFile(archivo,'utf8')); }
            catch (e) { if (e.code!=='ENOENT') throw e; }
        }
        const inicio = Date.now();
        const filas = await leer(db);
        if (!filas.length) throw Error(`Sin datos: ${origen}`);
        Object.assign(metricas,{productos:filas.length,lecturaMs:Date.now()-inicio});
        if (local) return;
        const rpc = async (nombre,body) => {
            const key = env.SUPABASE_SERVICE_KEY;
            const headers = {apikey:key,'Content-Type':'application/json',Prefer:'return=minimal'};
            if (!key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`;
            const payload=JSON.stringify(body);
            metricas.bytesEnviados+=Buffer.byteLength(payload);
            metricas.peticiones++;
            const r = await fetch(new URL(`/rest/v1/rpc/${nombre}`,env.SUPABASE_URL),{
                method:'POST',headers,body:payload,signal:AbortSignal.timeout(90000)
            });
            const respuesta = await r.text();
            metricas.bytesRespuesta += Buffer.byteLength(respuesta);
            if (!r.ok) {
                if (respuesta.includes('P4001')) throw Error('Versión desfasada; ejecutar --una-vez --completo');
                throw Error(`${nombre}: HTTP ${r.status}`);
            }
        };
        const resultado = await publicar(rpc,origen,filas,new Date(inicio).toISOString(),cache,async nuevo=>{
            const tmp = archivo+'.'+nuevo.version+'.tmp';
            await fs.writeFile(tmp,JSON.stringify(nuevo));
            await fs.rename(tmp,archivo);
        });
        metricas.cambios=resultado.cambios;
        metricas.publicacionMs=Date.now()-inicio-metricas.lecturaMs;
    }
    try {
        if (modo!=='--servicio') {
            await ciclo('catalogo',catalogo);
            await ciclo('stock',stock);
            if (local) {
                const [imagenes] = await db.query(`select count(*) registros,
                    sum(octet_length(itemImage)>0) con_bytes from bstore.itemimage`);
                console.log(imagenes[0]);
            }
            return;
        }
        await servicio(env,ciclo);
    } finally { await db.end(); }
}
module.exports = {catalogo,stock,publicar,planificar,main};
if (require.main===module) main().catch(e=>{ console.error(e.message); process.exitCode=1; });
