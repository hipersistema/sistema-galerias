import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { publicar } from '../tools/pages.mjs';

const anterior='a'.repeat(40), nueva='b'.repeat(40);
const gestor=await readFile('assets/js/core/version-manager.js','utf8');
const monitor=await readFile('assets/js/services/egress-monitor.js','utf8');

test('Las páginas mantienen el CSS y los eventos fuera del HTML',async ()=>{
    const paginas=(await readdir('pages')).filter(f=>f.endsWith('.html')).map(f=>'pages/'+f);
    for(const pagina of ['index.html','tests/transferencias-local.html',...paginas]){
        const html=await readFile(pagina,'utf8');
        assert.doesNotMatch(html,/<style\b|\s(?:style|on\w+)\s*=|<script\b(?![^>]*\bsrc=)|<script\b[^>]*>\s*[^<\s]/i,pagina);
    }
});

test('Pages genera versión coherente y publica sólo recursos de la web',async t=>{
    const dir=await mkdtemp(join(tmpdir(),'galerias-pages-'));
    t.after(()=>rm(dir,{recursive:true,force:true}));
    const destino=join(dir,'web');
    await publicar(destino,nueva,42);
    const archivos=await readdir(destino);
    assert(archivos.every(a=>a.endsWith('.html')||['version.json','manifest.webmanifest','sw.js','assets'].includes(a)));
    assert.deepEqual((await readdir(join(destino,'assets/icons/actions'))).sort(),['Excel 100.png','Excel 50.png']);
    const manifest=JSON.parse(await readFile(join(destino,'manifest.webmanifest')));
    assert.equal(manifest.start_url,'./index.html');
    assert.equal(manifest.scope,'./');
    assert.equal(manifest.display,'standalone');
    for(const icono of [...manifest.icons,{src:'assets/icons/pwa/galerias-180.png',sizes:'180x180'}]){
        const png=await readFile(join(destino,icono.src));
        assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`,icono.sizes);
    }
    const paginas=archivos.filter(a=>a.endsWith('.html') && a!=='offline.html');
    assert.equal(paginas.length,11);
    assert(paginas.includes('inventarioalertas.html'));
    assert(paginas.includes('pedidos.html'));
    const instalador=await readFile(join(destino,'instalar.html'),'utf8');
    assert(instalador.includes(`src="assets/js/pwa/instalar.js?v=${nueva}"`));
    assert.doesNotMatch(instalador,/supabase|conexion\.js/i);
    for(const pagina of paginas){
        const contenido=await readFile(join(destino,pagina),'utf8');
        assert(contenido.includes('rel="manifest" href="manifest.webmanifest"'),pagina);
        assert(contenido.includes(`src="assets/js/pwa/pwa.js?v=${nueva}"`),pagina);
    }
    assert((await readFile(join(destino,'sw.js'),'utf8')).includes(nueva));
    assert((await readFile(join(destino,'offline.html'),'utf8')).includes('Conexión perdida.'));
    assert.deepEqual(JSON.parse(await readFile(join(destino,'version.json'))),{sha:nueva,numero:42});
    const html=await readFile(join(destino,'consulta.html'),'utf8');
    assert(html.includes(`name="hg-version" content="${nueva}" data-build="42"`));
    for(const js of ['version-manager','egress-monitor','consulta-datos','rol-cache','habladores','impresion-admin','transferencias-panel','transferencias','carrito']){
        assert(html.includes(`/${js}.js?v=${nueva}"`));
    }
    for(const pagina of [...paginas,'offline.html']) {
        const fuente=await readFile(join(destino,pagina),'utf8');
        for(const [,ruta,version] of fuente.matchAll(/(?:src|href)="(assets\/[^"?]+)(?:\?v=([^"]+))?"/g)) {
            const datos=await readFile(join(destino,decodeURIComponent(ruta)));
            if(/\.(js|css)$/.test(ruta))assert.equal(version,nueva,ruta);
            if(ruta.endsWith('.js'))new vm.Script(datos.toString(),{filename:ruta});
        }
    }
});

test('PWA: sólo la página offline y sus dependencias en caché',async ()=>{
    const scope='https://ejemplo.test/galerias/';
    const eventos={}, recursos=[];
    let conectado=false;
    const self={registration:{scope},skipWaiting(){},addEventListener(tipo,fn){eventos[tipo]=fn;}};
    const caches={
        async open(){return {addAll(lista){for(const r of lista) recursos.push(r.url);}};},
        async match(url){return recursos.includes(url)?url:undefined;}
    };
    vm.runInNewContext(await readFile('sw.js','utf8'),{self,caches,URL,Request,
        async fetch(r){if(!conectado) throw Error('offline'); return r.url;}});
    let listo;
    eventos.install({waitUntil(p){listo=p;}});
    await listo;
    assert.deepEqual(recursos,[scope+'offline.html',scope+'assets/icons/pwa/galerias-180.png',
        scope+'assets/css/pages/offline.css',scope+'assets/js/pages/offline/eventos.js']);
    function pedir(url,mode='navigate',method='GET'){
        let respuesta;
        eventos.fetch({request:{url,mode,method},respondWith(p){respuesta=p;}});
        return respuesta;
    }
    const modulo=scope+'consulta.html?hg_build=abc';
    assert.equal(await pedir(modulo),scope+'offline.html');
    for(const recurso of recursos.slice(1))assert.equal(await pedir(recurso,'no-cors'),recurso);
    assert.equal(pedir(scope+'version.json','cors'),undefined);
    assert.equal(pedir('https://ejemplo.supabase.co/rest/v1/productos','cors'),undefined);
    assert.equal(pedir(scope+'index.html','navigate','POST'),undefined);
    conectado=true;
    assert.equal(await pedir(modulo),modulo);
});

test('Push: aviso sonoro en segundo plano, silencioso en Consulta visible y apertura sin recargar',async ()=>{
    const scope='https://ejemplo.test/galerias/';
    const eventos={}, avisos=[], abiertas=[], mensajes=[];
    let ventanas=[], fin, entrega;
    const self={registration:{scope,showNotification(titulo,opciones){avisos.push(opciones);}},
        addEventListener(tipo,fn){eventos[tipo]=fn;},
        clients:{matchAll:async()=>ventanas,openWindow:url=>abiertas.push(url)}};
    vm.runInNewContext(await readFile('sw.js','utf8'),{self,URL,MessageChannel,setTimeout,clearTimeout});
    const push=async tipo=>{
        eventos.push({data:{json:()=>({tipo,evento:'23'})},waitUntil(p){fin=p;}});
        await fin;
    };
    const click=async()=>{
        eventos.notificationclick({notification:{...avisos.at(-1),close(){}},waitUntil(p){fin=p;}});
        await fin;
    };
    await push('impresion');
    assert.equal(avisos[0].silent,false);
    await click();
    assert.deepEqual(abiertas,[scope+'consulta.html?aviso=impresion']);
    ventanas=[{url:scope+'consulta.html?hg_build=1',visibilityState:'visible',focused:false,focus(){},postMessage(m,ports){
        if(m.avisoHG)mensajes.push(m.avisoHG);
        if(m.entregaHG)entrega=m.entregaHG;
        if(m.comprobarAlarma)ports[0].postMessage(true);
    }}];
    await push('tareas');
    assert.equal(avisos.at(-1).silent,false);
    ventanas[0].focused=true;
    await push('tareas');
    assert.equal(avisos.at(-1).silent,true);
    await click();
    assert.deepEqual(mensajes,['tareas']);
    assert.equal(abiertas.length,1);
    ventanas[0].visibilityState='hidden';
    await push('tareas');
    assert.equal(avisos.at(-1).silent,false);
    assert.equal(avisos[1].tag,avisos[2].tag);
    await push('prueba');
    assert.equal(entrega.prueba,'23');
    await push('transferencia');
    assert.equal(entrega.prueba,null);
    assert.equal(avisos.at(-1).silent,false);
});

test('PWA: avisa al desconectar, retira el aviso al volver y usa una sola invitación de instalación',async ()=>{
    const eventos={}, boton={}, aviso={style:{},setAttribute(){},remove(){this.visible=false;}};
    const document={createElement:()=>aviso,body:{append(el){el.visible=true;}},getElementById:()=>boton};
    const navigator={onLine:true,userAgent:'Chrome',serviceWorker:{register:async()=>{}}};
    const window={isSecureContext:true,addEventListener(tipo,fn){eventos[tipo]=fn;}};
    boton.addEventListener=window.addEventListener;
    vm.runInNewContext(await readFile('assets/js/pwa/pwa.js','utf8'),{window,document,navigator,URL,location:{href:'https://test.local/'},matchMedia:()=>({matches:false})});
    navigator.onLine=false;
    eventos.offline();
    assert(aviso.visible);
    navigator.onLine=true;
    eventos.online();
    assert(!aviso.visible);
    assert(!boton.hidden);
    eventos.appinstalled();
    assert(boton.hidden);
});

test('Push: recupera sólo las preferencias de la misma cuenta y respeta el opt-out',async()=>{
    const datos=new Map(), guardados=[];
    let auth,sub=null;
    const localStorage={getItem:k=>datos.get(k),setItem:(k,v)=>datos.set(k,v),removeItem:k=>datos.delete(k)};
    const registro={pushManager:{getSubscription:async()=>sub,subscribe:async()=>{
        sub={toJSON:()=>({endpoint:'local'}),unsubscribe:async()=>{sub=null;}};return sub;
    }}};
    const sb={auth:{onAuthStateChange(fn){auth=fn;}},from(){return {select(){return this;},eq(){return this;},maybeSingle:async()=>({data:{rol:'admin'}})};},
        async rpc(_,args){if(args.accion==='guardar')guardados.push(args);return {data:{...args,activo:args.accion==='guardar',clave:'YQ'}};}};
    const navigator={onLine:true,serviceWorker:{register:async()=>registro,getRegistration:async()=>registro}};
    const window={isSecureContext:true,Notification:{permission:'granted'},addEventListener(){}};
    const document={getElementById:()=>null,createElement:()=>({style:{},remove(){},setAttribute(){}})};
    vm.runInNewContext(await readFile('assets/js/pwa/pwa.js','utf8'),{sb,localStorage,navigator,window,document,URL,atob,location:{href:'https://test.local/'}});
    const dispositivo=window.hgPushDispositivo;
    const entrar=async id=>{auth('SIGNED_IN',{user:{id}});await dispositivo.listo();};
    dispositivo.guardar('uno',{impresion:true,tareas:false});
    await entrar('dos');
    assert.equal(guardados.length,0);
    await entrar('uno');
    assert.equal(guardados.length,1);
    assert.equal(guardados[0].impresion,true);
    assert.equal(guardados[0].tareas,false);
    auth('SIGNED_OUT',null);await dispositivo.listo();
    assert.equal(sub,null);
    await entrar('uno');
    assert.equal(guardados.length,2);
    await dispositivo.olvidar('uno');
    auth('SIGNED_OUT',null);await entrar('uno');
    assert.equal(guardados.length,2);
    dispositivo.guardar('uno',{tareas:true,transferencias:true});
    let caducada=false;
    sub={toJSON:()=>({endpoint:'anterior'}),unsubscribe:async()=>{caducada=true;sub=null;}};
    auth('SIGNED_IN',{user:{id:'otro'}});
    await dispositivo.listo();
    assert(caducada);
    assert.equal(guardados.length,2);
    await entrar('uno');
    assert(guardados.at(-1).transferencias && guardados.at(-1).tareas);
    const vieja=sub;
    vieja.expirationTime=Date.now()-1000;
    assert.notEqual(await dispositivo.suscribir(registro,'YQ'),vieja);
});

test('Push: almacén distingue la aceptación del proveedor de la entrega de su prueba',async()=>{
    const elementos={}, timers=[];
    const $=id=>elementos[id]??={dataset:{},setAttribute(){},removeAttribute(){},
        classList:{toggle(clase,activo){this[clase]=activo;}}};
    let mensaje,registro,renovada=false,resultado='aceptado';
    const sub={endpoint:'local',toJSON:()=>({endpoint:'local'})};
    const navigator={serviceWorker:{
        addEventListener(_,fn){mensaje=fn;},
        getRegistration:async()=>({pushManager:{getSubscription:async()=>sub}})
    }};
    const window={Notification:{permission:'granted'},PushManager:{},hgPushDispositivo:{
        listo:async()=>{},guardar(){},suscribir:async(_reg,_clave,renovar)=>{renovada=renovar;return sub;}
    }};
    let numero=0,activo=false;
    const sb={rpc:async(_,args)=>{
        if(args.accion==='resultado')return {data:{resultado}};
        registro=args;
        return {data:{clave:'YQ',activo,tareas:true,transferencias:true,
            prueba:args.accion==='prueba'?String(++numero):null}};
    }};
    vm.runInNewContext(await readFile('assets/js/services/avisos.js','utf8'),{window,navigator,sb,URL,$,t:x=>x,
        location:{href:'https://test.local/'},user:{id:'uno'},epoch:1,isAdmin:false,
        esAlmacen:()=>true,canTasks:()=>true,setTimeout:fn=>timers.push(fn)});
    const avanzar=async()=>{timers.shift()();await new Promise(resolve=>setImmediate(resolve));};
    await new Promise(resolve=>setImmediate(resolve));
    assert($('cuentaNav').classList.pushPendiente);
    activo=true;
    await window.hgAvisos.cargar();
    assert(!$('cuentaNav').classList.pushPendiente);
    window.Notification.permission='denied';
    await window.hgAvisos.revisar();
    assert($('cuentaNav').classList.pushPendiente);
    window.Notification.permission='granted';
    await window.hgAvisos.revisar();
    assert($('pushTareas').checked && $('pushTransferencias').checked);
    $('pushTareas').checked=false;
    await $('pushTareas').onchange();
    assert(!registro.tareas && registro.transferencias);
    await $('pushPrueba').onclick();
    await avanzar();
    assert.equal($('pushEstado').textContent,'pushAccepted');
    const entrega=prueba=>mensaje({data:{entregaHG:{prueba,recibido:Date.now()}}});
    entrega('anterior');
    assert.equal($('pushEstado').textContent,'pushAccepted');
    entrega('1');
    await avanzar();
    assert.equal($('pushEstado').textContent,'pushReceived');
    resultado='inactivo';
    await $('pushPrueba').onclick();
    await avanzar();
    assert(renovada);
    assert.equal($('pushEstado').textContent,'pushRenewed');
    await $('pushPrueba').onclick();
    window.hgAvisos.limpiar();
    assert(!$('cuentaNav').classList.pushPendiente);
    await avanzar();
    assert.equal(registro.accion,'prueba');
});

test('Instalador: ofrece ayuda sin invitación y consume cada invitación una sola vez',async()=>{
    let veces=0;
    const eventos={},boton={},ayuda={showModal(){this.open=true;},close(){this.open=false;}};
    const window={addEventListener(tipo,fn){eventos[tipo]=fn;}};
    const document={getElementById:id=>({instalar:boton,ayuda}[id]||{})};
    vm.runInNewContext(await readFile('assets/js/pwa/instalar.js','utf8'),{window,document,navigator:{userAgent:'Chrome'},matchMedia:()=>({matches:false})});
    await boton.onclick();
    assert(ayuda.open);
    eventos.beforeinstallprompt({preventDefault(){},async prompt(){veces++;}});
    assert(!ayuda.open);
    await boton.onclick();
    await boton.onclick();
    assert.equal(veces,1);
    assert(ayuda.open);
});

const datos=vm.runInNewContext(await readFile('assets/js/services/consulta-datos.js','utf8')+';window.hgConsultaDatos',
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

test('Tareas: la referencia se conserva al pasar al historial y no se inventa antes de migrar',async()=>{
    let migrado=false;
    const db={from:()=>({select(columnas){this.columnas=columnas.split(',');return this},or(){return this},order(){return this},range(){
        const numero=this.columnas.includes('numero_tarea');
        if(numero&&!migrado)return {error:{code:'42703',message:'column tareas.numero_tarea does not exist'}};
        return {data:[{id:'abc',...(numero?{numero_tarea:42}:{})}]};
    }})};
    assert.equal((await datos.activas(db,'uno',[],null))[0].numero_tarea,undefined);
    migrado=true;
    assert.equal((await datos.activas(db,'uno',[],null))[0].numero_tarea,42);
    assert.equal((await datos.historial(db,'uno',true,1)).data[0].numero_tarea,42);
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
