import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {baseTemporal} from './transferencias-base.mjs';

const require=createRequire(import.meta.url);
const archivo=nombre=>readFile(new URL(`../${nombre}`,import.meta.url),'utf8');
const recursos=new Set(['services/consulta-datos','cache/rol-cache','modules/notificaciones/alarmas',
  'modules/impresion/habladores','modules/impresion/impresion-admin','modules/carrito/carrito',
  'modules/transferencias/transferencias-panel','modules/transferencias/transferencias',
  'pages/consulta/tema','pages/consulta/principal','pages/consulta/inicio','pages/consulta/eventos'
].map(ruta=>`assets/js/${ruta}.js`));
const catalogo=[
  {codigo:'005050',nombre:'PEPSI 1.5 L',factor:6,venta_usd:2,barras:['005050','7591031003250'],piso:8,deposito:1200},
  {codigo:'005043',nombre:'GOLDEN 1.5 L',factor:6,venta_usd:2,barras:['005043','7590000000043'],piso:0,deposito:4},
  {codigo:'005059',nombre:'AGUA MINERAL',factor:1,venta_usd:1,barras:['005059','7590000000059'],piso:10,deposito:36}
].map(x=>({...x,solicitudId:crypto.randomUUID(),activo:true,tasa:50,venta_bs:50*x.venta_usd,stock:[{almacen:'Piso de Venta',cantidad:x.piso},{almacen:'Depósito',cantidad:x.deposito}]}));

async function preparar(){
  const {db,admin,piso,uno,dos,rpc,cesta,avisos}=await baseTemporal();
  const cuentas={
    pedro:{id:piso,nombre_visible:'Pedro González',perfil:'pasillero'},
    maria:{id:dos,nombre_visible:'María Pérez',perfil:'pasillero'},
    almacen:{id:uno,nombre_visible:'Almacén de prueba',perfil:'almacen'},
    sistemas:{id:admin,nombre_visible:'Sistemas de prueba',perfil:'sistemas'}
  };
  for(const cuenta of Object.values(cuentas)){
    cuenta.rol=cuenta.id===admin?'admin':'empleado';
    await db.query('update perfiles set nombre_visible=$1 where id=$2',[cuenta.nombre_visible,cuenta.id]);
    if(cuenta.id===admin)await db.query(`insert into hg_transfer.permisos values($1,true,false,false,'sistemas')`,[admin]);
    else await rpc(admin,'permisos',{usuario:cuenta.id,perfil:cuenta.perfil});
  }
  await db.exec(`delete from hg_pedidos.datos;
    create function public.impresion_carrito_agregar(uuid,int) returns uuid language sql security definer as $$
      insert into public.impresion_carrito(usuario_id,codigo_producto,nombre_producto,precio_usd,precio_bs,tasa,copias)
      select auth.uid(),id,dato->>'nombre',(dato->>'venta_usd')::numeric,(dato->>'venta_bs')::numeric,50,$2
      from hg_pedidos.datos where dato->>'solicitudId'=$1::text
      on conflict(usuario_id,codigo_producto) do update set actualizado_en=now() returning id$$;`);
  for(const item of catalogo)await db.query(`insert into hg_pedidos.datos values($1,'catalogo',$2),($1,'stock',$3)`,
    [item.codigo,item,{almacenes:item.stock.map(x=>[x.almacen,x.cantidad])}]);
  async function solicitar({id,nombre,args={}}){
    if(!Object.values(cuentas).some(c=>c.id===id))throw Error('Prueba reiniciada. Recarga la página.');
    if(nombre==='hg_transferencias')return rpc(id,args.accion,args.datos);
    if(nombre==='hg_avisos_transferencias')return avisos(id);
    if(nombre==='hg_carrito')return cesta(id,args.accion,args.datos);
    if(nombre==='impresion_carrito_agregar')return cesta(id,'agregar',args);
    if(nombre==='impresion_carrito_eliminar')await db.query('delete from impresion_carrito where usuario_id=$1 and id=$2',[id,args.p_carrito_id]);
    if(nombre==='impresion_carrito_vaciar')await db.query('delete from impresion_carrito where usuario_id=$1',[id]);
    return [];
  }
  return {cuentas,solicitar,db};
}

function cliente(cuenta,productos){
  function consulta(tabla){
    let data=[];
    const q=new Proxy({
      then:resolve=>resolve({data}),
      maybeSingle:async()=>({data:tabla==='perfiles'?cuenta:null}),
      ilike(_,patron){
        data=productos.filter(p=>p.nombre.toLowerCase().includes(patron.slice(1,-1).toLowerCase()))
          .map(p=>({codigoInterno:p.codigo,codigoBarras:p.codigo,descripcion:p.nombre}));
        return q;
      }
    },{get:(obj,k)=>obj[k]||(()=>q)});
    return q;
  }
  window.supabase={createClient:()=>({
    auth:{
      getSession:async()=>{
        if(document.readyState==='loading')await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
        return {data:{session:{user:{id:cuenta.id,email:'prueba@local.invalid'}}}};
      },
      onAuthStateChange:()=>({data:{}}),signOut:()=>location.reload()
    },
    from:consulta,channel:consulta,removeChannel(){},
    rpc:async(nombre,args)=>{
      const r=await fetch('/rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:cuenta.id,nombre,args})});
      return r.json();
    }
  })};
  window.iniciarPrueba=async()=>{
    document.title='Prueba local · '+cuenta.nombre_visible;
    pedir=async codigo=>{
      const item=productos.find(p=>p.codigo===codigo);
      return item?{estado:'lista',datos:item,solicitudId:item.solicitudId}:{estado:'no_encontrado'};
    };
    if(cuenta.perfil==='pasillero'){
      selectTab('cart');
      setCartPanel('cartCodePanel');
      window.agregarPrueba=async codigo=>{
        if(busy||cartBusy||document.querySelector('dialog[open]'))return;
        if(activeTab!=='cart')selectTab('cart');
        setCartPanel('cartCodePanel');
        await consultar(codigo);
        document.getElementById('cartList').scrollIntoView({block:'nearest'});
      };
    }
    if(cuenta.perfil==='sistemas')await window.hgTransfer.abrir();
  };
}

async function pagina(cuenta){
  const sdk=`<script>(${cliente.toString()})(${JSON.stringify(cuenta)},${JSON.stringify(catalogo)})</script>`;
  return (await archivo('pages/consulta.html'))
    .replace(/<link\b(?![^>]*stylesheet)[^>]*>/g,'')
    .replace(/<script[^>]*src="([^"]+)"[^>]*><\/script>/g,(tag,src)=>
      src.includes('supabase.min.js')?sdk:recursos.has(src.split('?')[0])?tag:'')
    .replace('</head>',`<style>body::before{content:"PRUEBA LOCAL · ${cuenta.nombre_visible}";display:block;text-align:center;background:#fff2c2;color:#5e4400;padding:4px;font:600 12px system-ui}</style></head>`);
}

export async function iniciar(puerto=4178){
  let entorno=await preparar(),reiniciando=false;
  const host='127.0.0.1';
  const server=createServer(async(req,res)=>{
    const origen=`http://${host}:${server.address().port}`;
    const enviar=(data,tipo='application/json',estado=200)=>{
      res.writeHead(estado,{'Content-Type':tipo+'; charset=utf-8','Cache-Control':'no-store',
        'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; form-action 'none'; base-uri 'none'"});
      res.end(tipo==='application/json'?JSON.stringify(data):data);
    };
    try{
      if(req.headers.host!==new URL(origen).host)return enviar({},undefined,403);
      const {pathname,searchParams}=new URL(req.url,origen);
      if(req.method==='POST'){
        if(req.headers.origin!==origen||req.headers['content-type']!=='application/json')return enviar({},undefined,403);
        if(reiniciando)return enviar({error:{message:'Reiniciando'}},undefined,409);
        if(pathname==='/reiniciar'){
          reiniciando=true;
          try{
            const anterior=entorno;
            entorno=await preparar();
            await anterior.db.close();
          }finally{reiniciando=false;}
          return enviar({ok:true});
        }
        if(pathname==='/rpc'){
          let raw='';
          req.setEncoding('utf8');
          for await(const part of req){raw+=part;if(raw.length>128000)return enviar({},undefined,413);}
          return enviar({data:await entorno.solicitar(JSON.parse(raw))});
        }
      }else if(req.method==='GET'){
        if(pathname==='/')return enviar(await archivo('tests/transferencias-local.html'),'text/html');
        if(pathname==='/transferencias-local.css')return enviar(await archivo('tests/transferencias-local.css'),'text/css');
        if(pathname==='/transferencias-local.js')return enviar(await archivo('tests/transferencias-local.js'),'text/javascript');
        if(/^\/assets\/css\/[\w/-]+\.css$/.test(pathname))return enviar(await archivo(pathname.slice(1)),'text/css');
        if(/^\/assets\/icons\/actions\/Excel%20(50|100)\.png$/.test(pathname)){
          return enviar(await readFile(new URL('..'+pathname,import.meta.url)),'image/png');
        }
        if(pathname==='/assets/images/logos/logo-habladores.png'||pathname==='/favicon.ico'){
          return enviar(await readFile(new URL('../assets/images/logos/logo-habladores.png',import.meta.url)),'image/png');
        }
        const rol=searchParams.get('rol');
        if(pathname==='/consulta.html'&&Object.hasOwn(entorno.cuentas,rol))return enviar(await pagina(entorno.cuentas[rol]),'text/html');
        const nombre=pathname.slice(1);
        if(nombre==='exceljs.js')return enviar(await readFile(require.resolve('exceljs/dist/exceljs.min.js'),'utf8'),'text/javascript');
        if(recursos.has(nombre)){
          const js=(await archivo(nombre)).replace('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js','/exceljs.js')
            .replace(/const SUPABASE_URL = .*;/,"const SUPABASE_URL = location.origin;")
            .replace(/const SUPABASE_KEY = .*;/,"const SUPABASE_KEY = 'prueba';")
            .replace('await entrar(data.session.user);','{await entrar(data.session.user);await window.iniciarPrueba();}');
          return enviar(js,'text/javascript');
        }
      }
      enviar({},undefined,404);
    }catch(e){enviar({error:{message:e.message,code:e.code}},undefined,400);}
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(puerto,host,resolve));
  return {url:`http://${host}:${server.address().port}`,cerrar:async()=>{server.close();await entorno.db.close();}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {url}=await iniciar();
  console.log(`Prueba local de Transferencias: ${url}`);
}
