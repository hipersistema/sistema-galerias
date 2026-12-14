import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { publicar } from '../tools/pages.mjs';

const anterior='a'.repeat(40), nueva='b'.repeat(40);
const gestor=await readFile('version-manager.js','utf8');
const monitor=await readFile('egress-monitor.js','utf8');

test('Pages genera versión coherente y publica sólo recursos de la web',async t=>{
    const dir=await mkdtemp(join(tmpdir(),'galerias-pages-'));
    t.after(()=>rm(dir,{recursive:true,force:true}));
    const destino=join(dir,'web');
    await publicar(destino,nueva,42);
    const archivos=await readdir(destino);
    assert(archivos.every(a=>/^[^./][^/]*\.(js|html|png)$/.test(a)||a==='version.json'));
    assert.deepEqual(JSON.parse(await readFile(join(destino,'version.json'))),{sha:nueva,numero:42});
    const html=await readFile(join(destino,'consulta.html'),'utf8');
    assert(html.includes(`name="hg-version" content="${nueva}" data-build="42"`));
    for(const js of ['version-manager','egress-monitor','consulta-datos','rol-cache','habladores','impresion-admin']){
        assert(html.includes(`src="${js}.js?v=${nueva}"`));
        new vm.Script(await readFile(join(destino,js+'.js'),'utf8'));
    }
    for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
});

const datos=vm.runInNewContext(await readFile('consulta-datos.js','utf8')+';window.hgConsultaDatos',
    {window:{},setTimeout,clearTimeout});
function simularEscaner(estado='SUBSCRIBED'){
    const registro={lecturas:0,fichas:0,altas:0};
    let enviar;
    const canal={on(tipo,filtro,cb){assert.equal(filtro.filter,'user_id=eq.uno');enviar=cb;return this;},subscribe(fn){fn(estado);}};
    const db={channel:()=>canal,removeChannel(){registro.cerrado=true;},from(tabla){
        let alta=false,id;
        return {insert(){alta=true;return this;},select(){return this;},eq(_,valor){id=valor;return this;},single(){
            if(alta)return {data:{id:String(++registro.altas)}};
            if(tabla==='consulta_solicitudes'){registro.lecturas++;return {data:{estado:'lista'}};}
            assert.equal(tabla,'consulta_respuestas');registro.fichas++;return {data:{datos:{id}}};
        }};
    }};
    const servicio=datos.escaner(db,'uno');
    return {registro,servicio,evento:(id,estado,user_id='uno')=>enviar({new:{id,estado,user_id}})};
}

test('Escáner: separar usuarios e IDs concurrentes incluso si el evento llega antes del INSERT',async()=>{
    const {registro,servicio,evento}=simularEscaner();
    const a=servicio.pedir('A',()=>true), b=servicio.pedir('B',()=>true);
    evento('2','no_encontrado');evento('1','error','otro');
    await new Promise(r=>setImmediate(r));evento('1','lista');
    assert.equal((await a).datos.id,'1');assert.equal((await b).estado,'no_encontrado');
    assert.equal(registro.lecturas,0);assert.equal(registro.fichas,1);servicio.cerrar();
});

test('Escáner: recuperar un aviso perdido y cancelar al salir sin repetir INSERT',async()=>{
    const {registro,servicio}=simularEscaner('CHANNEL_ERROR');
    assert.equal((await servicio.pedir('A',()=>true,1000)).estado,'lista');
    assert.equal(registro.lecturas,1);assert.equal(registro.altas,1);
    const pendiente=servicio.pedir('B',()=>true);
    await new Promise(r=>setImmediate(r));servicio.cerrar();
    await assert.rejects(pendiente,/Sesión finalizada/);assert.equal(registro.fichas,1);assert(registro.cerrado);
});

test('Tareas: reconciliar altas, bajas y modificaciones sin volver a descargar las que no cambiaron',async()=>{
    const previas=[1,2,3].map(n=>({id:String(n),actualizado_en:'antes',estado:'pendiente'}));
    const actuales=[previas[0],{...previas[1],actualizado_en:'ahora'}, {...previas[2],id:'4'}];
    const pedidos=[];
    const db={from:()=>({select(){return this},or(){return this},order(){return this},range(){return {data:actuales}},
        in(_,ids){pedidos.push(...ids);return {data:actuales.filter(x=>ids.includes(x.id))};}})};
    const lista=await datos.activas(db,'uno',previas,null);
    assert.deepEqual(pedidos,['2','4']);assert.deepEqual(Array.from(lista,x=>x.id),['1','2','4']);
    assert.equal(lista[0],previas[0]);assert.equal(lista[1].actualizado_en,'ahora');
    const trasBaja=await datos.activas(db,'uno',previas,['3']);assert.equal(trasBaja.length,2);
});

function navegador(){
    const eventos={},guardado=new Map(),recargas=[],consultas=[];
    let reloj=0;
    const pagina={sha:nueva,numero:42,html:nueva,seguro:false};
    const escuchar=(tipo,fn)=>{eventos[tipo]=fn;};
    const contexto={URL,AbortController,setTimeout,clearTimeout,Date:{now:()=>reloj},
        setInterval(fn){eventos.tick=fn;},navigator:{onLine:true},
        document:{querySelector:()=>({content:anterior,dataset:{build:'41'}}),addEventListener:escuchar},
        window:{addEventListener:escuchar,hgConsultaPuedeActualizar:()=>pagina.seguro},
        location:{pathname:'/sitio/consulta.html',href:'https://example.org/sitio/consulta.html?uno=1#dos',replace:u=>recargas.push(u)},
        sessionStorage:{getItem:k=>guardado.get(k),setItem:(k,v)=>guardado.set(k,v)},
        fetch:async url=>{consultas.push(String(url));return {ok:true,text:async()=>String(url).startsWith('version.json')?
            JSON.stringify(pagina):`name="hg-version" content="${pagina.html}" data-build="${pagina.numero}"`};}};
    return {pagina,contexto,eventos,recargas,consultas,avanzar:async ms=>{reloj+=ms;await eventos.tick();},
        abrir:async()=>{vm.runInNewContext(gestor,contexto);await new Promise(r=>setImmediate(r));}};
}

test('No interrumpir operaciones, respetar inactividad, no entrar en bucle y preservar ruta',async()=>{
    const b=navegador(); await b.abrir();await b.avanzar(100000);
    assert.equal(b.consultas.length,1); b.pagina.seguro=true; b.eventos.input();
    await b.avanzar(80000);assert.equal(b.recargas.length,0);
    await b.avanzar(15000); assert.deepEqual(b.recargas,[`https://example.org/sitio/consulta.html?uno=1&hg_build=${nueva}#dos`]);
    await b.abrir();await b.avanzar(100000);assert.equal(b.recargas.length,1);
});

test('No recargar con HTML antiguo, en segundo plano, sin conexión o con versión anterior',async()=>{
    const b=navegador(); b.pagina.seguro=true;b.pagina.html=anterior;await b.abrir();await b.avanzar(100000);
    assert.equal(b.consultas.length,2);b.pagina.html=nueva;
    b.contexto.document.hidden=true;await b.avanzar(900000);b.contexto.document.hidden=false;
    b.contexto.navigator.onLine=false;await b.avanzar(900000);assert.equal(b.consultas.length,2);
    b.contexto.navigator.onLine=true;b.pagina.numero=40;await b.avanzar(15000);assert.equal(b.recargas.length,0);
});

test('Monitor: sin contenido sensible, HEAD sin cuerpo, respuestas originales y limpieza al salir',async()=>{
    const celdas=[];
    const tabla={replaceChildren(){celdas.length=0;},insertRow(){return {insertCell(){const c={};celdas.push(c);return c;}}}};
    const panel={addEventListener(){},querySelector:()=>({})};
    const elementos={hgDiagnostico:panel,hgMediciones:tabla,hgResumen:{},hgNota:{},hgArea:{},hgPeticiones:{}};
    const contexto={window:{},URL,document:{getElementById:k=>elementos[k],querySelector:()=>({content:nueva})},
        fetch:async(_url,o)=>new Response(o?.method==='HEAD'?null:'ñ'.repeat(512))};
    vm.runInNewContext(monitor,contexto);
    const m=contexto.window.hgEgress, request=m.cliente('https://db.example');
    m.iniciar(true);panel.open=true;m.traducir('es');
    const url='https://db.example/rest/v1/tareas?dato=privado';
    const r=await request(url); assert.equal((await r.text()).length,512);
    await request(url,{method:'HEAD'});await request('https://db.example/auth/v1/user');
    await new Promise(r=>setTimeout(r,30));
    assert.deepEqual(celdas.slice(-3).map(c=>c.textContent),['Total',2,'1.00']);
    assert(!JSON.stringify(celdas).includes('privado'));m.iniciar(false);
    assert(panel.hidden);assert.equal(celdas.length,0);
});
