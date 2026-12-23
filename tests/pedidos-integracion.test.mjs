import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,copyFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {createServer} from 'node:http';
const require=createRequire(import.meta.url);

async function carpeta(t) {
    const dir=await mkdtemp(join(tmpdir(),'pedidos-'));
    t.after(()=>rm(dir,{recursive:true,force:true}));
    return dir;
}

test('PanelAPIs mantiene la configuración y no duplica servicios',async t=>{
    const dir=await carpeta(t);
    for (const archivo of ['pedidos_panel.js','sync_pedidos.js','servidor_imagenes.js'])
        await copyFile('tools/'+archivo,join(dir,archivo));
    const config=join(dir,'panel_config.json');
    await writeFile(config,JSON.stringify({node:null,servicios:[{id:'consulta',encendido:true}]}));
    for(const arg of ['--instalar-panel','--instalar-panel','--instalar-fotos'])
        await promisify(execFile)(process.execPath,['sync_pedidos.js',arg],{cwd:dir});
    const {servicios}=JSON.parse(await readFile(config,'utf8'));
    assert.deepEqual(servicios.map(s=>[s.id,s.encendido]),[['consulta',true],['pedidos',false],['fotos',false]]);
});

test('Fotos: restringe origen y credencial, genera WebP y no admite archivos inválidos', {skip:!process.env.PEDIDOS_MEDIA},async t=>{
    const dir=await carpeta(t);
    const {controlador}=require('../tools/servidor_imagenes.js');
    const sharp=require('sharp');
    const origin='https://ejemplo.test',token=crypto.randomUUID();
    const handler=controlador(dir,origin,async llave=>llave===token?new Date(Date.now()+50000):null);
    const server=createServer(handler);
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>server.close());
    const url=`http://127.0.0.1:${server.address().port}/productos/001/`;
    const headers={origin,authorization:'Bearer '+token};
    assert.equal((await fetch(url+'detalle')).status,403);
    assert.equal((await fetch(url+'detalle',{headers:{origin}})).status,401);
    const body=await sharp({create:{width:1200,height:900,channels:3,background:'red'}}).jpeg().toBuffer();
    assert.equal((await fetch(url+'detalle',{method:'PUT',headers,body})).status,204);
    assert.equal((await fetch(url+'detalle',{method:'PUT',headers,body:'texto'})).status,422);
    for (const [tipo,ancho] of [['miniatura',240],['detalle',960]]) {
        const r=await fetch(url+tipo,{headers});
        assert.equal(r.status,200);
        const meta=await sharp(Buffer.from(await r.arrayBuffer())).metadata();
        assert.equal(meta.width,ancho);assert.equal(meta.format,'webp');
    }
});

test('Compras en móvil: sugerencia, borrador, revisión, exportación y cierre', {skip:!process.env.PEDIDOS_UI},async t=>{
    const {chromium}=require('playwright');
    const browser=await chromium.launch();
    t.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width:375,height:760},acceptDownloads:true});
    const errores=[];
    page.on('pageerror',e=>errores.push(e.message));
    page.setDefaultTimeout(6000);
    await page.route('**/*',async route=>{
        const url=new URL(route.request().url());
        const file=url.pathname.slice(1);
        if (file==='pedidos.html') return route.fulfill({path:'pages/pedidos.html'});
        if (['assets/css/pages/pedidos.css','assets/js/modules/pedidos/pedidos.js','assets/js/modules/pedidos/pedidos-export.js'].includes(file)) return route.fulfill({path:file});
        if (url.pathname.endsWith('/exceljs.min.js')) return route.fulfill({path:require.resolve('exceljs/dist/exceljs.min.js')});
        if (file==='assets/js/core/conexion.js') return route.fulfill({contentType:'application/javascript',body:`
            let guardado,revision=0;
            const supabaseClient={auth:{onAuthStateChange(){},getSession:async()=>({data:{session:{user:{id:'01'}}}})},
            rpc:async (fn,p)=>{
                if(fn==='pedidos_reglas')return {data:{filas:[{clave:'producto:008073',nombre:'%BERNICE%',incluir:false}],resumen:{total:5,visibles:1}}};
                if(fn==='pedidos_regla'){
                    if(p.prevista==='preview') window.oculto=true;
                    return {data:{nombre:'AXE BLACK',firma:'preview',cambios:1}};
                }
                if(fn==='pedidos_pagina')return {data:{admin:!!window.admin,stock:new Date(),catalogo:new Date(),etiqueta:'1',filas:window.oculto?[]:[
                    {id:'028902',nombre:'AXE BLACK 152ML',ventas:120,unidad:'Unidad 12',factor:12,stock:{total:25,almacenes:[['Piso de Venta',25],['Depósito',0]]}},
                    {id:'004',nombre:'Sin existencia confirmada',ventas:30,unidad:'Unidad',factor:1,stock:null}
                ]}};
                if(fn==='pedidos_guardar'){guardado=p;return {data:++revision};}
                if(fn==='pedidos_historial')return {data:[{id:guardado.p_id,estado:guardado.nuevo,revision,detalle:guardado.contenido,productos:1}]};
                return {data:null};
            }};`});
        return route.fulfill({body:'',contentType:'application/javascript'});
    });
    await page.goto('https://prueba.test/pedidos.html');
    await page.locator('.suggest').waitFor();
    assert.equal(await page.isVisible('#administrar'),false);
    await page.evaluate(()=>window.admin=true);
    await page.click('#actualizar');
    await page.click('#administrar');
    await page.locator('.regla').waitFor();
    assert.match(await page.textContent('#reglasLista'),/008073/);
    await page.keyboard.press('Escape');
    assert.deepEqual(await page.locator('.stock-grid').first().locator('b').allTextContents(),['25','0','25']);
    assert.deepEqual(await page.locator('.stock-grid').last().locator('b').allTextContents(),['—','—','—']);
    const medidas=[[320,568],[375,812],[412,915],[844,390],[768,1024],[1024,768],[1366,768],[1920,1080]];
    for(const [width,height] of medidas){
        await page.setViewportSize({width,height});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`catálogo ${width}`);
        assert(await page.locator('.step').first().evaluate(el=>el.scrollWidth<=el.clientWidth),`selector ${width}`);
    }
    await page.setViewportSize({width:375,height:812});
    await page.click('#abrirFiltros');
    await page.fill('#departamento','HOGAR');
    await page.click('#aplicar');
    assert.equal(await page.textContent('#numeroFiltros'),'1');
    await page.locator('.suggest').click();
    assert.equal(await page.locator('[data-action=cantidad]').first().inputValue(),'8');
    assert.match(await page.textContent('.projection'),/6,3 → 30,3/);
    await page.click('#flotante');
    await page.click('#vaciar');
    await page.keyboard.press('Escape');
    await page.locator('#confirmacion').waitFor({state:'hidden'});
    assert.equal(await page.textContent('#cuenta'),'1');
    await page.fill('#proveedor','826 - ISHOSU');
    await page.fill('[data-action=nota]','=1+1');
    await page.click('#historial');
    await page.click('[data-open]');
    assert.equal(await page.inputValue('#proveedor'),'826 - ISHOSU');
    for(const [width,height] of medidas) {
        await page.setViewportSize({width,height});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    for(const tipo of ['csv','excel']) {
        const descarga=page.waitForEvent('download');
        await page.click('#'+tipo);
        const contenido=await readFile(await (await descarga).path());
        if(tipo==='csv') assert.match(contenido.toString(),/"'=1\+1"/);
        else {
            const libro=new (require('exceljs').Workbook)();
            await libro.xlsx.load(contenido);
            assert.equal(libro.worksheets[0].getCell('C5').value,8);
        }
    }
    await page.evaluate(()=>{window.print=()=>{};});
    await page.click('#pdf');
    assert.match(await page.textContent('#impresion'),/AXE BLACK/);
    assert.doesNotMatch(await page.textContent('#impresion'),/Piso/);
    await page.click('#finalizar');
    await page.click('#aceptar');
    await page.locator('#finalizar').waitFor({state:'hidden'});
    await page.click('#duplicar');
    await page.click('#catalogo');
    await page.locator('[data-action=excluir]').first().click();
    await page.fill('#razon','Producto de prueba');
    await page.click('#motivoDialog .primary');
    await page.locator('#confirmacion[open]').waitFor();
    assert.match(await page.textContent('#explicacion'),/visibilidad: 1/);
    await page.click('#aceptar');
    await page.locator('.row').first().waitFor({state:'detached'});
    await page.click('#pedido');
    await page.evaluate(()=>window.print=()=>window.impreso=true);
    await page.click('#pdf');
    await page.locator('#error:not(:empty)').waitFor();
    assert.match(await page.textContent('#error'),/fuera del catálogo/);
    assert.equal(await page.evaluate(()=>!!window.impreso),false);
    assert.deepEqual(errores,[]);
});
