'use strict';
(() => {
    const db=supabaseClient, $=id=>document.getElementById(id);
    const chino=localStorage.getItem('hipergalerias_lang')==='zh';
    const t=(es,zh)=>chino?zh:es;
    if (chino) {
        document.documentElement.lang='zh-CN';
        document.querySelectorAll('[data-zh]').forEach(el=>el.textContent=el.dataset.zh);
        $('q').placeholder='商品名称或条码';
        $('q').setAttribute('aria-label',$('q').placeholder);
        $('buscar').querySelector('button').setAttribute('aria-label','搜索');
        $('scan').setAttribute('aria-label','扫码');
    }
    new ResizeObserver(()=>{
        const alto=$('buscarPanel').offsetHeight;
        document.documentElement.style.setProperty('--toolbar',`${alto}px`);
        document.documentElement.style.setProperty('--top',`${alto+56}px`);
    }).observe($('buscarPanel'));
    const fecha=valor=>new Date(valor).toLocaleString(chino?'zh-CN':'es-VE');
    const formato=new Intl.NumberFormat(chino?'zh-CN':'es-VE',{maximumFractionDigits:3});
    const n=valor=>valor==null?'—':formato.format(valor);
    const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
    const aviso=m=>$('error').textContent=m;
    const estados={borrador:t('Borrador','草稿'),finalizado:t('Finalizado','已确认'),anulado:t('Anulado','已取消')};
    const tipos={UNIDAD:t('Unidad','件'),BULTO:t('Bulto','包'),CAJA:t('Caja','箱'),DISPLAY:t('Display','展示盒'),PAQUETE:t('Paquete','袋'),KG:t('Kilogramo','公斤')};
    const campos=['proveedor','comprador','notas'];
    let uid, nombre, vista='catalogo', pagina=0, generacion=0, filtros={}, corte, maestro, mas=false;
    let pedido, productos=[], pendientes=false, escritura, guardarTimer, ocupado=false, actividad=Date.now(),senal=0;
    let refrescando=false,ultimaLectura=0;
    const cache=new Map(), proveedores=new Map(), ajustes=new Map();
    const dias=()=>$('dias').validity.valid?Number($('dias').value):30;
    const vigente=(marca,ms=300000)=>Date.now()>=Date.parse(marca)&&Date.now()-Date.parse(marca)<ms;
    const editable=()=>pedido?.estado==='borrador';
    const fila=id=>pedido.lineas.find(l=>l.id===id);
    const kg=p=>p.unidad?.trim().toUpperCase()==='KG';
    const tipoBase=p=>kg(p)?'KG':p.factor>1?'BULTO':'UNIDAD';
    function error(e) {
        aviso(e.code==='42501'?t('Tu perfil no tiene acceso a Pedidos.','没有采购权限。'):
            e.code==='P0001'?e.message:t('No se pudo completar la operación. Revisa la conexión y vuelve a intentar.','操作失败，请检查网络后重试。'));
    }
    async function rpc(nombre,params={}) {
        const {data,error}=await db.rpc('pedidos_'+nombre,params);
        if (error) throw error;
        return data;
    }
    function cargar(doc={}) {
        ajustes.clear();
        pedido={id:crypto.randomUUID(),revision:0,estado:'borrador',lineas:[],comprador:nombre,proveedor:'',notas:'',
            fecha:new Date().toISOString(),dias:dias(),...doc};
        for (const k of campos) $(k).value=pedido[k]||'';
        $('dias').value=pedido.dias;
        $('cuenta').textContent=pedido.lineas.length;
        $('guardado').textContent='';
        pendientes=false;
    }
    function documento() {
        const {id,revision,estado,...doc}=pedido;
        return doc;
    }
    function cambio() {
        pendientes=true;
        resumenPedido();
        $('cuenta').textContent=pedido.lineas.length;
        $('guardado').textContent=t('Por guardar','待保存');
        clearTimeout(guardarTimer);
        guardarTimer=setTimeout(()=>guardar().catch(error),1100);
    }
    async function guardar() {
        while (escritura) await escritura;
        if (!pendientes) return;
        pendientes=false;
        const params={p_id:pedido.id,previa:pedido.revision,nuevo:'borrador',contenido:structuredClone(documento())};
        escritura=rpc('guardar',params).then(rev=>{
            pedido.revision=rev;
            if (!pendientes) $('guardado').textContent=t('Borrador guardado','草稿已保存');
        }).catch(e=>{
            pendientes=true;
            $('guardado').textContent=t('Sin guardar','未保存');
            throw e;
        }).finally(()=>{escritura=null;});
        await escritura;
        if (pendientes) await guardar();
    }
    async function proteger(fn) {
        if (ocupado) return;
        const foco=document.activeElement;
        ocupado=true;
        document.querySelector('main').inert=true;
        aviso('');
        try { await guardar(); await fn(); }
        catch (e) {error(e);}
        finally {
            ocupado=false;document.querySelector('main').inert=false;
            if(foco?.isConnected&&document.activeElement===document.body)foco.focus({preventScroll:true});
        }
    }
    function confirmar(titulo,texto,accion,destructivo=false) {
        const dialogo=$('confirmacion');
        $('pregunta').textContent=titulo;
        $('explicacion').textContent=texto;
        $('aceptar').textContent=accion;
        $('aceptar').classList.toggle('destructivo',destructivo);
        dialogo.returnValue='';
        return new Promise(resolve=>{
            dialogo.addEventListener('close',()=>resolve(dialogo.returnValue==='aceptar'),{once:true});
            dialogo.showModal();
        });
    }
    async function activar() {
        if (document.hidden || Date.now()-actividad>300000 || Date.now()-senal<240000) return;
        await rpc('activar');
        senal=Date.now();
    }
    async function consulta(params) {
        const key=JSON.stringify(params), anterior=cache.get(key);
        const resultado=await rpc('pagina',{...params,etiqueta:anterior?.etiqueta??null});
        $('administrar').hidden=resultado.admin!==true;
        resultado.filas??=anterior.filas;
        if (cache.size>=10) cache.delete(cache.keys().next().value);
        cache.set(key,resultado);
        return resultado;
    }
    function opciones(p) {
        const manual=fila(p.id)||ajustes.get(p.id);
        if (manual) return {tipo:manual.tipo,factor:manual.factor};
        return {tipo:tipoBase(p),factor:kg(p)||!p.factor?1:p.factor};
    }
    function sugerencia(p,factor) {
        const stock=p.stock?.total;
        if (!vigente(corte)||!vigente(maestro,7200000)||stock==null||stock<0||!factor||!(p.ventas>0)) return null;
        const falta=Math.round(p.ventas*1000)*dias()-Math.round(stock*1000)*30;
        return Math.max(0,kg(p)?Math.ceil(falta/30)/1000:Math.ceil(falta/(30000*factor)));
    }
    function resumenPedido() {
        const lineas=pedido.lineas, total=lineas.length;
        const cuenta=`${total} ${t(total===1?'producto':'productos','种商品')}`;
        $('cuenta').textContent=total;
        $('titulo').textContent=estados[pedido.estado]+' · '+cuenta;
        $('destino').textContent=pedido.proveedor||t('Proveedor por definir','待选供应商');
        $('seleccion').innerHTML=vista!=='catalogo'?'':lineas.map(l=>`<div class="bar"><span>${esc(l.nombre)}</span><b>${n(l.cantidad)} × ${esc(tipos[l.tipo])}</b></div>`).join('');
        const grupos=new Map();
        for(const l of lineas)grupos.set(l.tipo,(grupos.get(l.tipo)||0)+l.cantidad);
        $('totales').innerHTML=`<div class="bar"><strong>${t('Productos','商品种类')}</strong><strong>${total}</strong></div>`+
            [...grupos].map(([tipo,cant])=>`<div class="bar"><span>${esc(tipos[tipo])}</span><b>${n(cant)}</b></div>`).join('');
        $('flotante').hidden=vista!=='catalogo'||!total;
        $('flotante').innerHTML=`<span>${cuenta}</span><span>${t('Ver pedido','查看订单')} →</span>`;
        $('revisar').hidden=vista!=='catalogo';
        $('revisar').disabled=!total;
        $('acciones').hidden=vista!=='pedido';
        $('vaciar').hidden=!editable()||!total;
        $('duplicar').disabled=!total;
    }
    function disponibilidad(p,cantidad,factor,base) {
        const saldo=p.stock?.total;
        const historico=!editable();
        const conocido=saldo!=null&&(historico||vigente(corte));
        const ventas=historico||vigente(maestro,7200000);
        const calcula=conocido&&saldo>=0&&ventas&&p.ventas>0;
        let estilo='unknown', estado=t('Sin confirmar','未确认');
        if (conocido) {
            if(saldo<0){estilo='critical';estado=t('Saldo negativo','负库存');}
            else if(saldo===0){estilo='critical';estado=t('Agotado','缺货');}
            else if(!ventas||p.ventas==null)estado=t('Ventas sin confirmar','销量未知');
            else if(p.ventas<=0)estado=t('Sin ventas','无销量');
            else if(saldo*30<p.ventas*dias()){estilo='low';estado=t('Reponer','补货');}
            else {estilo='ok';estado=t('Suficiente','充足');}
        }
        const actual=calcula?saldo*30/p.ventas:0;
        const futura=calcula?(saldo+cantidad*factor)*30/p.ventas:0;
        const redondear=x=>n(Math.round(x*10)/10);
        const proyeccion=cantidad?` → ${redondear(futura)}`:'';
        const supera=calcula&&cantidad>0&&futura>dias();
        const almacenes=p.stock?.almacenes||[];
        const piso=/piso/i, deposito=/dep[oó]sito/i;
        const sumar=patron=>{
            const grupo=almacenes.filter(([a])=>patron.test(a));
            if(!grupo.length||grupo.some(([,valor])=>valor==null))return null;
            return grupo.reduce((s,[,valor])=>s+valor,0);
        };
        const celda=(nombre,valor,total=false)=>`<div class="${total?'total':''}"><span>${nombre}</span><b class="${valor<0?'negativo':''}">${n(valor)}</b></div>`;
        const otros=almacenes.filter(([a])=>!piso.test(a)&&!deposito.test(a));
        return `<div class="stock"><span>${t('Inventario','库存')} (${base})</span><span class="badge ${estilo}">${estado}</span></div>
            <div class="stock-grid">${celda(t('Piso','卖场'),sumar(piso))}${celda(t('Depósito','仓库'),sumar(deposito))}${celda(t('Total','合计'),saldo,true)}</div>`+
            (otros.length?`<small>${otros.map(([a,v])=>`${esc(a)}: ${n(v)}`).join(' · ')}</small>`:'')+
            (calcula?`<small class="projection">${t('Cobertura','库存天数')}: ${redondear(actual)}${proyeccion} ${t('días','天')}</small>`:'')+
            (supera?`<small class="attention">${t('Supera el objetivo de','超过目标')} ${dias()} ${t('días','天')}</small>`:'');
    }
    function dibujar(p) {
        const l=fila(p.id), {tipo,factor}=opciones(p), cantidad=l?.cantidad||0;
        const sugiere=sugerencia(p,factor), base=kg(p)?'kg':t('uds.','件');
        const nombre=esc(p.nombre), titulo=esc(p.id);
        const elegir=editable()?`<div class="pair"><select data-action="tipo" aria-label="${t('Presentación','包装')} ${titulo}">
          ${Object.entries(tipos).filter(([k])=>kg(p)===(k==='KG')).map(([k,v])=>`<option value="${k}" ${tipo===k?'selected':''}>${v}</option>`).join('')}</select>
          ${tipo==='UNIDAD'||tipo==='KG'?'':`<span>×</span><input data-action="factor" type="number" min="1" max="100000" aria-label="${t('Unidades por empaque','每包装件数')} ${titulo}" value="${esc(factor)}">`}</div>`:
          `<b>${esc(tipos[tipo])} ${factor>1?'× '+n(factor):''}</b>`;
        const equivalencia=factor>1?(cantidad?`${n(cantidad*factor)} ${base} ${t('en pedido','订购')}`:`${n(factor)} ${base} ${t('por empaque','每包')}`):'';
        return `<article class="row ${l?'selected':''}" data-id="${titulo}">
          <div class="product"><button data-action="foto" title="${t('Foto local','本地照片')} ${titulo}"><svg aria-hidden="true"><use href="#pic"/></svg></button>
          <div><strong>${nombre}</strong><small>${titulo} · ${esc(p.unidad||'—')}</small>
          <small>${t('Ventas 30 días','30天销量')}: ${n(p.ventas)} ${base}</small>
          ${vista==='catalogo'&&!$('administrar').hidden?`<button class="excluir" data-action="excluir">${t('Excluir de Pedidos','排除商品')}</button>`:''}
          ${l?.ausente&&editable()&&vista==='pedido'?`<span class="badge critical">${t('Fuera del catálogo. Quita esta línea.','商品已下架，请移除。')}</span>`:''}</div></div>
          <div class="inventory">${disponibilidad(p,cantidad,factor,base)}</div>
          <div class="presentation">${elegir}<small>${equivalencia}</small></div>
          <div>${editable()?`<div class="step"><button data-action="menos" aria-label="${t('Restar','减少')} ${titulo}" ${cantidad?'':'disabled'}>−</button>
          <input data-action="cantidad" aria-label="${t('Cantidad','订购数量')} ${titulo}" inputmode="decimal" value="${esc(cantidad)}">
          <button data-action="mas" aria-label="${t('Sumar','增加')} ${titulo}">+</button></div>
          ${sugiere>0?`<button class="suggest" data-action="sugerir">${t('Usar sugerido','建议订购')}: ${n(sugiere)}</button>`:''}`:`<strong>${n(cantidad)} ${esc(tipos[tipo])}</strong>`}</div>
          ${vista==='pedido'?`<div class="note"><span>${t('Nota','备注')}</span><input data-action="nota" placeholder="${t('Observación','备注')}" aria-label="${t('Nota','备注')} ${titulo}" maxlength="250" value="${esc(l.nota)}" ${editable()?'':'readonly'}>${editable()?`<button class="remove" data-action="quitar">${t('Quitar','移除')}</button>`:''}</div>`:''}
        </article>`;
    }
    function mostrarCorte() {
        const carrito=vista==='pedido';
        const hora=Number.isFinite(Date.parse(corte))?fecha(corte):'—';
        const sinVentas=!vigente(maestro,7200000);
        if(!editable()){
            $('estado').textContent=t('Inventario al finalizar: ','订单库存时间：')+hora;
            $('estado').classList.remove('warn');
            return;
        }
        $('estado').classList.toggle('warn',!vigente(corte)||sinVentas);
        $('estado').textContent=(productos.length?'':carrito?t('El pedido está vacío. ','订单为空。'):t('Sin resultados. ','没有结果。'))+
            (vigente(corte)?t('Stock: ','库存：'):t('Stock sin confirmar. Último corte: ','库存待更新：'))+hora+
            (sinVentas?t(' · Ventas sin actualizar',' · 销量待更新'):'');
        if(!vigente(corte)||sinVentas) {
            for(const b of document.querySelectorAll('.suggest')) b.disabled=true;
            for(const label of document.querySelectorAll('.inventory .badge')){
                label.className='badge unknown';label.textContent=t('Sin confirmar','未确认');
            }
            for(const info of document.querySelectorAll('.inventory .projection,.inventory .attention')) info.hidden=true;
        }
    }
    function pintar() {
        if (vista==='pedido') productos=pedido.lineas;
        $('records').innerHTML=productos.map(dibujar).join('');
        mostrarCorte();
        $('prev').disabled=!pagina;
        $('next').disabled=!mas;
        $('pagina').textContent=t('Página ','页 ')+(pagina+1);
        resumenPedido();
        for(const k of campos) $(k).readOnly=!editable();
        for(const k of ['excel','csv','pdf']) $(k).disabled=!pedido.lineas.length;
        $('finalizar').hidden=!editable();
        $('finalizar').disabled=!pedido.lineas.length;
    }
    async function revisar() {
        const actuales=new Map();
        let cortePedido, maestroPedido;
        for (let i=0;i<pedido.lineas.length;i+=50) {
            const r=await consulta({articulos:pedido.lineas.slice(i,i+50).map(l=>l.id),limite:50});
            if (i===0) {cortePedido=r.stock;maestroPedido=r.catalogo;}
            if (cortePedido!==r.stock||maestroPedido!==r.catalogo) throw Error('Cambió el corte');
            for(const p of r.filas) actuales.set(p.id,p);
        }
        if (pedido.lineas.length) {corte=cortePedido;maestro=maestroPedido;}
        for (const l of pedido.lineas) {
            const p=actuales.get(l.id);
            l.stock=p?.stock??null;
            l.ventas=p?.ventas??null;
            l.ausente=!p;
        }
        pedido.corte=corte;
        pedido.maestro=maestro;
    }
    async function mostrar(destino=vista,indice=pagina) {
        const turno=++generacion;
        vista=destino; pagina=indice;
        document.body.dataset.view=vista;
        document.querySelector('.layout').classList.toggle('folded',vista==='catalogo'&&$('plegar').getAttribute('aria-expanded')==='false');
        resumenPedido();
        for (const k of ['catalogo','pedido','historial']) $(k).setAttribute('aria-pressed',String(vista===k));
        $('buscarPanel').hidden=vista!=='catalogo';
        $('resumen').hidden=vista!=='pedido';
        $('paginacion').hidden=vista==='pedido';
        $('actualizar').hidden=vista==='pedido'&&!editable();
        $('estado').textContent=t('Consultando…','加载中…');
        $('records').replaceChildren();
        $('next').disabled=$('prev').disabled=true;
        try {
            if (vista==='historial') {
                const lista=await rpc('historial',{inicio:pagina*20});
                if(turno!==generacion)return;
                $('estado').textContent=lista.length?t('Mis pedidos','我的订单'):t('Sin pedidos.','没有订单。');
                $('records').innerHTML=lista.map(h=>`<div class="bar"><div><strong>${esc(h.proveedor||t('Sin proveedor','无供应商'))}</strong>
                    <small>${fecha(h.actualizado)} · ${h.productos} ${t('productos','商品')}</small></div>
                    <span class="badge ${h.estado==='borrador'?'low':h.estado==='anulado'?'unknown':'ok'}">${estados[h.estado]}</span>
                    <button data-open="${esc(h.id)}">${h.estado==='borrador'?t('Continuar','继续'):t('Ver','查看')}</button></div>`).join('');
                $('prev').disabled=!pagina; $('next').disabled=lista.length<20;
                $('pagina').textContent=String(pagina+1);
                return;
            }
            if (editable()) await activar();
            if(turno!==generacion)return;
            if(vista==='catalogo') {
                const r=await consulta({...filtros,inicio:pagina*25,dias:dias()});
                if(turno!==generacion)return;
                corte=r.stock; maestro=r.catalogo; productos=r.filas;mas=r.mas;ultimaLectura=Date.now();
            } else if(editable()) await revisar();
            else {corte=pedido.corte; maestro=pedido.maestro;}
            if(turno===generacion) pintar();
        } catch(e) { if(turno===generacion){$('estado').textContent='';error(e);} }
    }
    function modificar(el) {
        const row=el.closest('[data-id]');
        if(!row||!editable())return;
        const p=productos.find(x=>x.id===row.dataset.id), l=fila(p.id), accion=el.dataset.action;
        if(accion==='nota'){l.nota=el.value;cambio();return;}
        let {tipo,factor}=opciones(p), cantidad=l?.cantidad||0;
        if (accion==='tipo') {
            tipo=el.value;
            factor=tipo==='UNIDAD'||tipo==='KG'?1:p.factorBase||p.factor||1;
        } else if (accion==='factor') factor=Number(el.value);
        else if (accion==='mas') cantidad=Math.round((cantidad+1)*1000)/1000;
        else if (accion==='menos') cantidad=Math.max(0,Math.round((cantidad-1)*1000)/1000);
        else if (accion==='quitar') cantidad=0;
        else if (accion==='cantidad') cantidad=Number(el.value.trim().replace(',','.'));
        else if (accion==='sugerir') cantidad=sugerencia(p,factor);
        else return;
        if (!Number.isInteger(factor)||factor<1||factor>100000||!Number.isFinite(cantidad)||cantidad<0||cantidad>999999||
            (kg(p)?Number(cantidad.toFixed(3))!==cantidad:!Number.isInteger(cantidad))) {
            aviso(t('Revisa la cantidad y las unidades por empaque. Solo KG admite hasta tres decimales.','请检查数量和包装，仅公斤允许三位小数。'));
            row.outerHTML=dibujar(p);return;
        }
        ajustes.set(p.id,{tipo,factor});
        if (cantidad) {
            if (l) Object.assign(l,{tipo,factor,cantidad});
            else pedido.lineas.push({...p,tipo,factorBase:p.factor,factor,cantidad,nota:''});
        } else if(l) pedido.lineas.splice(pedido.lineas.indexOf(l),1);
        if (cantidad||l) cambio();
        if(vista==='pedido') {
            pintar();
            if(cantidad&&el.tagName==='BUTTON') {
                const nueva=[...$('records').children].find(e=>e.dataset.id===p.id);
                nueva?.querySelector(`[data-action="${accion}"]`)?.focus({preventScroll:true});
            }
        }
        else {
            row.outerHTML=dibujar(p);
            const foco=[...$('records').children].find(e=>e.dataset.id===p.id)?.querySelector(`[data-action="${accion}"]`);
            if(el.tagName==='BUTTON')foco?.focus({preventScroll:true});
        }
    }
    let permiso, renovar=0, codigoFoto, fotoUrl, solicitud;
    async function foto(archivo) {
        solicitud?.abort();
        const control=solicitud=new AbortController(), id=codigoFoto;
        const imagen=$('foto').querySelector('img');
        imagen.hidden=true;
        $('fotoEstado').textContent=t('Conectando con la red local…','连接本地网络…');
        $('fotoGuardar').disabled=true;
        try {
            if (!permiso||Date.now()>=renovar) {
                permiso=await rpc('fotos'); renovar=Date.now()+240000;
            }
            const url=`https://192.168.1.247:8443/productos/${encodeURIComponent(id)}/detalle`;
            const opciones={headers:{Authorization:`Bearer ${permiso}`},redirect:'error',
                signal:AbortSignal.any([control.signal,AbortSignal.timeout(18000)])};
            if (archivo) {
                const r=await fetch(url,{...opciones,method:'PUT',body:archivo});
                if(!r.ok)throw Error('foto');
            }
            const r=await fetch(url,opciones);
            if(r.status===404){$('fotoEstado').textContent=t('Sin fotografía.','暂无照片。');return;}
            if(!r.ok)throw Error('foto');
            const blob=await r.blob();
            if(control.signal.aborted)return;
            if(fotoUrl)URL.revokeObjectURL(fotoUrl);
            imagen.src=fotoUrl=URL.createObjectURL(blob);
            imagen.hidden=false;
            $('fotoEstado').textContent=archivo?t('Foto guardada.','已保存。'):'';
            $('fotoArchivo').value='';
        } catch {
            if(control.signal.aborted)return;
            renovar=0;
            $('fotoEstado').textContent=t('No se pudo acceder a la foto. Revisa la red local, el certificado y el formato.','请检查本地网络、证书和文件格式。');
        } finally {if(!control.signal.aborted)$('fotoGuardar').disabled=!$('fotoArchivo').files.length;}
    }
    $('foto').onclose=()=>{solicitud?.abort();if(fotoUrl)URL.revokeObjectURL(fotoUrl);};
    $('fotoArchivo').onchange=()=>{
        const archivo=$('fotoArchivo').files[0];
        $('fotoGuardar').disabled=!archivo||archivo.size>10485760;
        if(archivo?.size>10485760){$('fotoArchivo').value='';$('fotoEstado').textContent=t('Máximo 10 MB.','最大 10 MB。');}
    };
    $('fotoGuardar').onclick=()=>foto($('fotoArchivo').files[0]);
    $('records').onclick=e=>{
        const b=e.target.closest('button');
        if(!b)return;
        if(b.dataset.action==='excluir') {
            const id=b.closest('[data-id]').dataset.id;
            return editarRegla('producto:'+id,productos.find(p=>p.id===id).nombre,'excluir');
        }
        if(b.dataset.action==='foto') {
            codigoFoto=b.closest('[data-id]').dataset.id;
            $('fotoTitulo').textContent=productos.find(p=>p.id===codigoFoto).nombre;
            $('fotoArchivo').value='';$('foto').showModal();foto();return;
        }
        if (!b.dataset.open) return modificar(b);
        proteger(async()=>{
            const [h]=await rpc('historial',{p_id:b.dataset.open});
            cargar({...h.detalle,id:h.id,estado:h.estado,revision:h.revision});
            await mostrar('pedido',0);
        });
    };
    $('records').onchange=e=>{if(e.target.dataset.action!=='nota')modificar(e.target);};
    $('records').oninput=e=>{if(e.target.dataset.action==='nota')modificar(e.target);};
    for(const k of campos) $(k).oninput=()=>{if(editable()) {pedido[k]=$(k).value;cambio();}};
    let buscarTimer;
    for(const k of ['porProveedor','proveedor']) $(k).addEventListener('input',()=>{
        clearTimeout(buscarTimer);
        const buscar=$(k).value.trim();
        if(buscar.length<2||proveedores.has(buscar))return;
        buscarTimer=setTimeout(async()=>{
            try {
                const datos=await rpc('proveedores',{buscar});
                if ($(k).value.trim()!==buscar)return;
                $('proveedores').replaceChildren(...datos.map(p=>{
                    const valor=`${p.codigo} - ${p.nombre}`;
                    proveedores.set(valor,p.codigo);
                    return new Option(valor,valor);
                }));
            }catch(e){error(e);}
        },450);
    });
    function filtrar(e) {
        e?.preventDefault();
        const valor=$('porProveedor').value.trim();
        if(valor&&!proveedores.has(valor)){
            $('porProveedor').setCustomValidity(t('Selecciona el proveedor de la lista o borra el filtro.','请从列表中选择供应商或清除筛选。'));
            $('porProveedor').reportValidity();return;
        }
        if(!$('dias').reportValidity())return;
        aviso('');
        const anterior=filtros.proveedor;
        filtros={buscar:$('q').value.trim(),proveedor:proveedores.get(valor)||null,filtro:$('filtro').querySelector('[aria-pressed=true]').dataset.filter};
        for(const k of ['departamento','categoria','familia','marca']) filtros[k]=$(k).value.trim()||null;
        const cantidad=['proveedor','departamento','categoria','familia','marca'].filter(k=>filtros[k]).length;
        $('numeroFiltros').textContent=cantidad||'';
        if(!pedido.lineas.length&&(!pedido.proveedor||proveedores.get(pedido.proveedor)===anterior)) $('proveedor').value=pedido.proveedor=valor;
        $('filtros').close();
        window.scrollTo(0,0);
        pedido.dias=dias();
        if(pedido.lineas.length)cambio();
        mostrar('catalogo',0);
    }
    $('dias').required=true;
    $('buscar').onsubmit=$('avanzado').onsubmit=$('dias').onchange=filtrar;
    $('filtro').onclick=e=>{
        if(!e.target.dataset.filter)return;
        for(const b of $('filtro').children)b.setAttribute('aria-pressed',String(b===e.target));
        filtrar();
    };
    $('porProveedor').oninput=()=>$('porProveedor').setCustomValidity('');
    $('abrirFiltros').onclick=()=>{
        $('porProveedor').setCustomValidity('');
        $('filtros').showModal();
    };
    $('cerrar').onclick=()=>$('filtros').close();
    $('filtros').onclose=()=>{
        for(const k of ['departamento','categoria','familia','marca'])$(k).value=filtros[k]||'';
        $('porProveedor').value=[...proveedores].find(([,codigo])=>codigo===filtros.proveedor)?.[0]||'';
    };
    $('limpiar').onclick=()=>{
        $('avanzado').reset();$('porProveedor').setCustomValidity('');filtrar();
    };
    $('plegar').onclick=()=>{
        const plegado=document.querySelector('.layout').classList.toggle('folded');
        $('plegar').setAttribute('aria-expanded',String(!plegado));
        $('plegar').textContent=plegado?t('Mostrar resumen','显示摘要'):t('Ocultar resumen','隐藏摘要');
    };
    $('flotante').onclick=$('revisar').onclick=()=>$('pedido').click();
    const etiquetasRegla={producto:t('Producto','商品'),departamento:t('Departamento','部门'),categoria:t('Categoría','类别'),familia:t('Familia','系列')};
    const accionesRegla={quitar:t('Quitar regla','删除规则'),incluir:t('Incluir siempre','始终包含'),excluir:t('Excluir','排除')};
    const motivos=[t('Producto de prueba','测试商品'),t('Elaboración interna','内部制作'),t('Servicio administrativo','行政服务'),
        t('Producto descontinuado','停产商品'),t('Código duplicado','重复编号'),t('No corresponde a Compras','不属于采购'),t('Compra a proveedor','供应商采购')];
    $('motivos').replaceChildren(...motivos.map(m=>new Option(m,m)));
    if(chino){$('textoRegla').placeholder='编号或名称';$('textoRegla').setAttribute('aria-label','编号或名称');$('nivel').setAttribute('aria-label','规则类型');}
    let indiceRegla=0,consultaRegla=0;
    async function listarReglas(inicio=0){
        const turno=++consultaRegla;
        const tipo=$('nivel').value;
        $('infoReglas').textContent=t('Consultando…','加载中…');
        $('reglasLista').replaceChildren();
        $('reglasPrev').disabled=$('reglasNext').disabled=true;
        try {
            const {filas,resumen}=await rpc('reglas',{tipo,inicio,buscar:$('textoRegla').value.trim()});
            if(turno!==consultaRegla)return;
            if(!filas.length&&inicio>0)return listarReglas(inicio-20);
            indiceRegla=inicio;
            $('reglasPrev').disabled=!inicio;
            $('reglasNext').disabled=filas.length<=20;
            $('infoReglas').textContent=(resumen?`${t('Activos','有效')}: ${n(resumen.total)} · ${t('Excluidos','排除')}: ${n(resumen.total-resumen.visibles)} · ${t('Visibles','可见')}: ${n(resumen.visibles)} `:'')+
                (filas.length?'':t('Sin resultados.','没有结果。'));
            for(const r of filas.slice(0,20)){
                const [nivel,...id]=r.clave.split(':');
                const div=document.createElement('div');div.className='regla';
                const estado=r.incluir==null?'':r.incluir?t(' · Incluido siempre',' · 始终包含'):t(' · Excluido',' · 已排除');
                div.innerHTML=`<div><strong>${esc(r.nombre)}</strong><small>${etiquetasRegla[nivel]} ${esc(id.join(':'))}${estado}</small><small>${esc(r.motivo)}</small></div>`;
                const acciones=tipo==='reglas'?['quitar']:tipo==='producto'?['excluir','incluir']:['excluir'];
                for(const accion of acciones){
                    const boton=document.createElement('button');boton.textContent=accionesRegla[accion];
                    boton.onclick=()=>editarRegla(r.clave,r.nombre,accion);div.append(boton);
                }
                $('reglasLista').append(div);
            }
            $('gestion').scrollTop=0;
        }catch(e){$('infoReglas').textContent=t('No se pudieron obtener las reglas. Revisa tus permisos.','无法加载规则，请检查权限。');}
    }
    let editandoRegla=false;
    async function editarRegla(objetivo,nombre,accion){
        if(editandoRegla||$('administrar').hidden)return;
        editandoRegla=true;
        const dentro=$('gestion').open;
        try {
            let razon='';
            if(accion!=='quitar'){
                const d=$('motivoDialog');d.returnValue='';
                $('nombreRegla').textContent=accionesRegla[accion]+' · '+nombre;
                $('razon').value='';d.showModal();
                await new Promise(resolve=>d.addEventListener('close',resolve,{once:true}));
                razon=$('razon').value.trim();
                if(d.returnValue!=='revisar'||!razon)return;
            }
            const params={objetivo,accion,razon};
            const previo=await rpc('regla',params);
            const texto=`${previo.nombre}. ${t('Productos que cambiarán de visibilidad','可见性将变化的商品数')}: ${n(previo.cambios)}. `+
                t('Se aplicará a todos los usuarios de Pedidos.','对所有采购用户生效。');
            if(!await confirmar(accionesRegla[accion],texto,accionesRegla[accion],accion!=='incluir'))return;
            await rpc('regla',{...params,prevista:previo.firma});
            cache.clear();
            await mostrar('catalogo',0);
            if(dentro)await listarReglas(indiceRegla);
        }catch(e){
            const mensaje=t('No se pudo aplicar la regla. Actualiza y revisa su impacto.','规则未生效，请刷新后重试。');
            if($('gestion').open)$('infoReglas').textContent=mensaje;else aviso(mensaje);
        }finally{editandoRegla=false;}
    }
    $('administrar').onclick=()=>{$('gestion').showModal();listarReglas();};
    $('nivel').onchange=()=>{$('textoRegla').value='';listarReglas();};
    $('buscarReglas').onsubmit=e=>{e.preventDefault();listarReglas();};
    $('reglasPrev').onclick=()=>listarReglas(indiceRegla-20);
    $('reglasNext').onclick=()=>listarReglas(indiceRegla+20);
    const fueraCatalogo=()=>{
        if(!pedido.lineas.some(l=>l.ausente))return false;
        aviso(t('Quita los productos fuera del catálogo antes de continuar.','请先移除已下架商品。'));
        return true;
    };
    $('vaciar').onclick=async()=>{
        if(!editable()||!await confirmar(t('¿Vaciar el pedido?','清空订单？'),t('Se quitarán todos los productos del borrador.','将移除草稿中的全部商品。'),t('Vaciar','清空'),true))return;
        pedido.lineas=[];cambio();pintar();
    };
    $('q').onsearch=()=>{if(!$('q').value)filtrar();};
    let posicion=0, paginaAnterior=0;
    for (const k of ['catalogo','pedido','historial']) $(k).onclick=()=>proteger(async()=>{
        if(vista==='catalogo'){posicion=window.scrollY;paginaAnterior=pagina;}
        if(k==='catalogo'&&!editable()) cargar();
        await mostrar(k,k==='catalogo'?paginaAnterior:0);
        window.scrollTo(0,k==='catalogo'?posicion:0);
    });
    $('prev').onclick=()=>{window.scrollTo(0,0);mostrar(vista,pagina-1);};
    $('next').onclick=()=>{window.scrollTo(0,0);mostrar(vista,pagina+1);};
    $('actualizar').onclick=()=>proteger(async()=>{senal=0;await mostrar();});
    $('nuevo').onclick=()=>proteger(async()=>{cargar({proveedor:proveedores.has($('porProveedor').value)?$('porProveedor').value:''});await mostrar('catalogo',0);});
    $('duplicar').onclick=()=>proteger(async()=>{
        cargar({...structuredClone(documento()),fecha:new Date().toISOString(),comprador:nombre});
        await mostrar('pedido',0);cambio();
    });
    $('finalizar').onclick=()=>proteger(async()=>{
        if (!pedido.proveedor.trim()) return aviso(t('Escribe el proveedor del pedido.','请输入供应商。'));
        const anteriores=pedido.lineas.map(l=>l.stock?.total);
        await revisar();pintar();
        if(fueraCatalogo())return;
        if(!vigente(corte))return aviso(t('Falta un corte de stock vigente. Actualiza antes de finalizar.','请刷新库存后确认。'));
        if(pedido.lineas.some((l,i)=>anteriores[i]!==l.stock?.total))return aviso(t('Cambió el stock. Revisa las cantidades antes de volver a finalizar.','库存已变化，请核对数量。'));
        const desconocidos=pedido.lineas.filter(l=>l.stock?.total==null||l.stock.total<0).length;
        const advertencia=desconocidos?` ${t('Productos con saldo negativo o desconocido','负库存或未知库存')}: ${desconocidos}.`:'';
        if(!await confirmar(t('¿Finalizar el pedido?','确认订单？'),`${pedido.proveedor} · ${pedido.lineas.length} ${t('productos','种商品')}. ${t('El pedido quedará guardado sin opción de editarlo.','确认后无法编辑。')}${advertencia}`,t('Finalizar','确认')))return;
        if(!vigente(corte))return aviso(t('Actualiza las existencias y vuelve a confirmar.','请刷新库存后重新确认。'));
        pedido.revision=await rpc('guardar',{p_id:pedido.id,previa:pedido.revision,nuevo:'finalizado',contenido:documento()});
        pedido.estado='finalizado';$('guardado').textContent=estados.finalizado;
        await mostrar('pedido',0);
    });
    for(const tipo of ['excel','pdf','csv']) $(tipo).onclick=()=>proteger(async()=>{
        if(!pedido.proveedor.trim())return aviso(t('Escribe el proveedor del pedido.','请输入供应商。'));
        if(editable()){
            await revisar();pintar();
            if(fueraCatalogo())return;
        }
        await exportarPedido(tipo,structuredClone(documento()));
    });
    if (window.BarcodeDetector&&navigator.mediaDevices) {
        $('scan').hidden=false;
        const video=$('vista').querySelector('video');
        $('vista').onclose=()=>video.srcObject?.getTracks().forEach(track=>track.stop());
        $('scan').onclick=async()=>{
            try {
                const detector=new BarcodeDetector();
                video.srcObject=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
                $('vista').showModal();await video.play();
                while($('vista').open) {
                    const [codigo]=await detector.detect(video);
                    if(codigo&&$('vista').open){$('q').value=codigo.rawValue;$('vista').close();filtrar();break;}
                    await new Promise(r=>setTimeout(r,180));
                }
            }catch { $('vista').close();aviso(t('No se pudo escanear. Escribe el código.','无法扫描，请输入条码。')); }
        };
    }
    window.addEventListener('beforeunload',e=>{if(pendientes||escritura){e.preventDefault();e.returnValue='';}});
    for(const ev of ['pointerdown','keydown','scroll']) document.addEventListener(ev,()=>actividad=Date.now(),{passive:true});
    async function iniciar() {
        const {data:{session}}=await db.auth.getSession();
        if(!session)return location.replace('index.html');
        uid=session.user.id;
        nombre=session.user.user_metadata?.nombre||session.user.email?.split('@')[0]||'';
        db.auth.onAuthStateChange((_,s)=>{if (s?.user.id!==uid){pendientes=false;escritura=null;location.replace('index.html');}});
        cargar();
        await mostrar();
        setInterval(async()=>{
            if(document.hidden||vista==='historial'||!editable()||ocupado||refrescando)return;
            mostrarCorte();
            if(Date.now()-actividad>300000)return;
            refrescando=true;
            const turno=generacion;
            try {
                await activar();
                const escribiendo=()=>$('records').contains(document.activeElement)&&document.activeElement.matches('input,select');
                if(vista==='catalogo'&&!escribiendo()&&Date.now()-ultimaLectura>=(vigente(corte)?119000:29000)) {
                    const r=await consulta({...filtros,inicio:pagina*25,dias:dias()});
                    if(turno!==generacion||ocupado||escribiendo())return;
                    ultimaLectura=Date.now();
                    const redibujar=productos!==r.filas||!vigente(corte)||!vigente(maestro,7200000);
                    corte=r.stock;maestro=r.catalogo;productos=r.filas;mas=r.mas;
                    if(redibujar)pintar();else mostrarCorte();
                }
            }catch(e){error(e);}finally{refrescando=false;}
        },30000);
        document.addEventListener('visibilitychange',()=>{
            if(document.hidden) guardar().catch(error);
            else {actividad=Date.now();if(!ocupado&&vista!=='historial')mostrar();}
        });
    }
    iniciar().catch(error);
})();
