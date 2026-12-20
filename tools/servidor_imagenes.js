'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const https=require('node:https');
const {randomUUID}=require('node:crypto');
const sharp=require('sharp');
sharp.cache(false);
sharp.concurrency(1);
const limite=10*1024**2;
const valido=id=>/^[a-zA-Z0-9_-]{1,13}$/.test(id);
const base=id=>'p_'+Buffer.from(id).toString('hex');
const archivo=(dir,id,tipo)=>path.join(dir,base(id)+'_'+tipo+'.webp');

async function comprimir(dir,id,buffer) {
    if (!valido(id)||buffer.length>limite) throw Error('Entrada inválida');
    const original=sharp(buffer,{limitInputPixels:32000000,failOn:'warning'});
    const meta=await original.metadata();
    if (!['jpeg','png','webp'].includes(meta.format)||meta.pages>1) throw Error('Formato inválido');
    const disco=await fs.statfs(dir);
    if (disco.bavail*disco.bsize<15*1024**3+limite) throw Error('Espacio insuficiente');
    const salida=[];
    for (const [tipo,lado,calidad] of [['detalle',960,82],['miniatura',240,75]]) {
        const bytes=await original.clone().rotate().resize(lado,lado,{fit:'inside',withoutEnlargement:true})
            .webp({quality:calidad}).toBuffer();
        salida.push([archivo(dir,id,tipo),bytes]);
    }
    let total=0;
    for (const f of await fs.readdir(dir)) if (f.endsWith('.webp')) total+=(await fs.stat(path.join(dir,f))).size;
    if (total+salida[0][1].length+salida[1][1].length>5*1024**3) throw Error('Cuota agotada');
    for (const [destino,bytes] of salida) {
        const tmp=destino+'.'+randomUUID()+'.tmp';
        try {await fs.writeFile(tmp,bytes);await fs.rename(tmp,destino);}
        finally {await fs.rm(tmp,{force:true});}
    }
}

async function importar(dir,env) {
    const db=await require('mysql2/promise').createConnection({host:env.DB_HOST,user:env.DB_USER,password:env.DB_PASS,database:env.DB_NAME});
    let nuevas=0, omitidas=0;
    try {
        const [ids]=await db.query('select itemID from bstore.itemimage where octet_length(itemImage)>0');
        for (const {itemID} of ids) {
            const id=String(itemID).trim();
            if(!valido(id)||await fs.stat(archivo(dir,id,'detalle')).catch(()=>false)){omitidas++;continue;}
            const [[fila]]=await db.query('select itemImage from bstore.itemimage where itemID=? limit 1',[itemID]);
            try {await comprimir(dir,id,fila.itemImage);nuevas++;}
            catch(e){omitidas++;console.warn(id,e.message);}
        }
        console.log({nuevas,omitidas});
    } finally {await db.end();}
}

function controlador(dir,origen,validar) {
    const permisos=new Map();
    let escribiendo=false;
    return async (req,res)=>{
        const terminar=(estado,body)=>{res.writeHead(estado);res.end(body);};
        if (req.headers.origin!==origen) return terminar(403);
        res.setHeader('Access-Control-Allow-Origin',origen);
        res.setHeader('Vary','Origin, Authorization');
        res.setHeader('Cache-Control','private, no-store');
        res.setHeader('X-Content-Type-Options','nosniff');
        if (req.method==='OPTIONS') {
            res.setHeader('Access-Control-Allow-Methods','GET, PUT');
            res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
            res.setHeader('Access-Control-Allow-Private-Network','true');
            res.setHeader('Access-Control-Max-Age','600');
            return terminar(204);
        }
        try {
            const llave=/^Bearer ([\da-f-]{36})$/i.exec(req.headers.authorization||'')?.[1];
            if (!llave) return terminar(401);
            if (!(permisos.get(llave)>Date.now())) {
                const vence=Date.parse(await validar(llave));
                if (!(vence>Date.now())) return terminar(403);
                for (const [k,hasta] of permisos) if (hasta<=Date.now()) permisos.delete(k);
                permisos.set(llave,vence);
            }
            const match=/^\/productos\/([a-zA-Z0-9_-]{1,13})\/(miniatura|detalle)$/.exec(req.url);
            if (!match) return terminar(404);
            const [,id,tipo]=match;
            if (req.method==='GET') {
                const datos=await fs.readFile(archivo(dir,id,tipo));
                res.setHeader('Content-Type','image/webp');
                return terminar(200,datos);
            }
            if (req.method!=='PUT'||tipo!=='detalle') return terminar(405);
            if (escribiendo) return terminar(429);
            const tam=Number(req.headers['content-length']);
            if (!Number.isInteger(tam)||tam<=0||tam>limite) return terminar(413);
            escribiendo=true;
            try {
                const partes=[];
                for await (const chunk of req) partes.push(chunk);
                await comprimir(dir,id,Buffer.concat(partes));
                terminar(204);
            } finally {escribiendo=false;}
        } catch(e) {
            if (e.code!=='ENOENT') console.warn(e.message);
            terminar(e.code==='ENOENT'?404:422);
        }
    };
}

async function main() {
    require('dotenv').config({path:path.join(__dirname,'.env')});
    const env=process.env,dir=path.join(env.MEDIA_DIR||'C:\\GaleriasMedia','productos');
    await fs.mkdir(dir,{recursive:true});
    if(process.argv[2]==='--importar')return importar(dir,env);
    const origen=new URL(env.MEDIA_ORIGIN);
    if(origen.protocol!=='https:')throw Error('MEDIA_ORIGIN debe usar HTTPS');
    const sb=require('@supabase/supabase-js').createClient(env.SUPABASE_URL,env.SUPABASE_SERVICE_KEY,{
        auth:{autoRefreshToken:false,persistSession:false}
    });
    const handler=controlador(dir,origen.origin,async llave=>{
        const {data,error}=await sb.rpc('pedidos_permiso',{llave});
        if(error)throw error;
        return data;
    });
    const server=https.createServer({key:await fs.readFile(env.MEDIA_KEY),cert:await fs.readFile(env.MEDIA_CERT),
        requestTimeout:30000,headersTimeout:10000},handler);
    server.listen(8443,'192.168.1.247',()=>console.log('Fotos: https://192.168.1.247:8443'));
}
module.exports={controlador,comprimir};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
