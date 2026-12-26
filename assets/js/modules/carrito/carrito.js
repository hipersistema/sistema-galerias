const carrito = (() => {
    'use strict';
    const L=(es,zh)=>lang==='zh'?zh:es;
    Object.assign(T.es,{myOrders:'Mis solicitudes',allOrders:'Todas las solicitudes',cartPrint:'Impresión',cartTransfer:'Transferencia',reuseCart:'Reutilizar',recoverDraft:'Recuperar borrador de transferencia'});
    Object.assign(T.zh,{myOrders:'我的申请',allOrders:'全部申请',cartPrint:'打印',cartTransfer:'调拨',reuseCart:'再次使用',recoverDraft:'恢复调拨草稿'});
    const dialog=$('cartConfirm'), body=$('cartReview'), footer=$('cartBottom'), list=$('cartList');
    const receipt=$('cartReceipt'), historyFilter=$('cartHistoryFilter');
    const call=(accion,datos={})=>rpc('hg_carrito',{accion,datos});
    const dual=()=>!!perfilTransfer?.solicitar;
    const pedidos=new Map();
    const pedido=x=>({...x,cantidad:x.cantidad_pedido??0,...pedidos.get(x.id)});
    const mercancia=()=>review.filter(x=>x.cantidad>0);
    let notaAlmacen='',notaImpresion='';
    const admiteNotaImpresion=()=>!['pasillero','asist_farmacia','supervisora_caja','seguridad'].includes(perfilTransfer?.perfil);
    const name=tipo=>t(tipo==='impresion'?'cartPrint':'cartTransfer');
    const units=n=>`${n} ${L(n===1?'unidad':'unidades','件')}`;
    const count=n=>`${n} ${L(n===1?'producto':'productos','项')}`;
    const total=x=>Number(x.cantidad)*(x.unidad==='empaque'?x.factor:1);
    const draftKey=()=>`hg.transfer.${user.id}`;
    let sending=false, review=[], mode='', hideTimer, lastReceipt, key;
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = 'assets/css/components/carrito.css';
    document.head.append(style);

    function line(x){
        const {id,actualizado_en,factor,cantidad,unidad,copias}=x;
        return {id,actualizado_en,factor,cantidad:Number(cantidad),unidad,copias:Number(copias)};
    }
    function qty(x,print=false,inline=false){
        const field=print?'copias':'cantidad';
        const label=print?t('copies'):L('Cantidad','数量');
        const unit=x.factor>1||x.unidad==='empaque'?`<select aria-label="${L('Presentación','规格')} · ${esc(x.nombre_producto)}" data-field="unidad">
          <option value="empaque" ${x.factor>1?'':'disabled'} ${x.unidad==='empaque'?'selected':''}>${L('Empaque','包')} × ${x.factor>1?x.factor:'?'}</option>
          <option value="unidad" ${x.unidad==='unidad'?'selected':''}>${L('Unidad','单件')}</option></select>`:`<span>${L('Unidad','单件')}</span>`;
        return `<div class="basket-qty">${print?`<span>${label}</span>`:unit}
            <div class="basket-step"><button type="button" data-step="-1" aria-label="${L('Restar','减少')}">−</button>
            <input type="number" inputmode="numeric" required min="${inline?0:1}" max="${print?999:99999}" data-field="${field}" aria-label="${label} · ${esc(x.nombre_producto)}" value="${esc(x[field]??'')}">
            <button type="button" data-step="1" aria-label="${L('Sumar','增加')}">+</button></div></div>
            ${print?'':`<small data-total>${cantidadTexto(x)}</small>
              ${x.cambio_empaque?`<small>${L('Cambió el empaque. Revisa la cantidad y la presentación.','包装规格已变更，请核对数量和规格。')}</small>`:''}`}`;
    }
    function cantidadTexto(x){
        if(x.cantidad===0)return L('Solo habladores','仅打印价签');
        return !x.cantidad||x.unidad==='empaque'&&!(x.factor>1)?'':L('Pedir: ','申请：')+units(total(x));
    }
    function product(x){
        return `<strong>${esc(x.nombre_producto)}</strong><small><span>${esc(x.codigo_producto)}</span>${x.codigo_barras&&x.codigo_barras!==x.codigo_producto?' · <span>'+esc(x.codigo_barras)+'</span>':''}</small>`;
    }
    function existencias(x){
        const valores=Array.isArray(x.stock)?x.stock:[];
        const cantidad=patron=>{
            const fila=valores.find(f=>patron.test(f?.almacen??f?.[0]??''));
            const n=fila?.cantidad??fila?.[1];
            return n==null||!Number.isFinite(Number(n))?'—':Number(n).toLocaleString(lang==='zh'?'zh-CN':'es-VE');
        };
        return `<div class="basket-stock"><span>${L('Piso','卖场')}</span><b>${cantidad(/piso/i)}</b>
          <span>${L('Depósito','仓库')}</span><b>${cantidad(/dep[oó]sito/i)}</b></div>`;
    }
    function legacy(){
        try{return JSON.parse(localStorage.getItem(draftKey()));}catch{return null;}
    }
    function render(){
        if(cartReady)for(const id of pedidos.keys())if(!cart.some(x=>x.id===id))pedidos.delete(id);
        $('cartSend').textContent=dual()?`${L('Procesar','处理')} (${cart.length})`:t('sendCart');
        $('cartRecover').hidden=!dual()||!legacy()?.productos?.length||!$('sentPanel').hidden;
        historyFilter.hidden=!dual();
        const fechas=cart.filter(x=>x.stock_fecha&&x.stock?.length).map(x=>Date.parse(x.stock_fecha));
        const corte=Math.min(...fechas);
        const aviso=corte<Date.now()-300000?`<div class="basket-date">${L('Stock más antiguo','最早库存时间')}: ${new Date(corte).toLocaleString(lang==='zh'?'zh-CN':'es-VE',{dateStyle:'short',timeStyle:'short',timeZone:'America/Caracas'})}</div>`:'';
        const html=aviso+cart.map(x=>{
            return `<div class="basket-item" data-key="${esc(x.id)}"><div class="basket-head">
              <div>${product(x)}</div>${existencias(x)}<button class="basket-remove" data-action="remove" data-id="${esc(x.id)}" aria-label="${t('remove')} ${esc(x.nombre_producto)}">×</button></div>
              ${dual()?qty(pedido(x),false,true):''}</div>`;
        }).join('');
        if(list.dataset.content!==html&&(!list.contains(document.activeElement)||cartBusy||!cartReady)){
            list.innerHTML=html;list.dataset.content=html;
        }
    }
    const valid=(x,min=1)=>Number.isInteger(x.cantidad)&&x.cantidad>=min&&x.cantidad<=99999&&Number.isInteger(x.copias)&&x.copias>=min&&x.copias<=999;
    function edit(e){
        const el=e.target, row=el.closest('[data-key]');
        if(!row||!el.dataset.field)return;
        const inline=e.currentTarget===list;
        const x=(inline?cart:review).find(p=>p.id===row.dataset.key);
        if(!x)return;
        const value=el.tagName==='SELECT'?el.value:el.valueAsNumber;
        if(inline){
            const changes={...pedidos.get(x.id),[el.dataset.field]:Number.isNaN(value)?null:value};
            pedidos.set(x.id,changes);
            row.querySelector('[data-total]').textContent=cantidadTexto(pedido(x));
            list.dataset.content='';
            return;
        }
        const changes={...line(x),[el.dataset.field]:value};
        const out=row.querySelector('[data-total]');
        if(out)out.textContent=valid(changes)?units(total(changes)):'';
        Object.assign(x,changes);summary();
    }
    for(const container of [list,body]){
        container.addEventListener('input',edit);
        container.addEventListener('click',e=>{
            const b=e.target.closest('[data-step]');if(!b)return;
            const input=b.parentElement.querySelector('input');
            if(b.dataset.step==='1')input.stepUp();else input.stepDown();
            input.dispatchEvent(new Event('input',{bubbles:true}));
        });
    }
    function heading(label){
        $('cartConfirmTitle').textContent=label;
        $('cartReviewError').textContent='';footer.replaceChildren();
        dialog.scrollTop=0;
        $('cartConfirmTitle').focus({preventScroll:true});
    }
    function choose(){
        if(dual()&&mercancia().length){
            mode='transferencia';
            heading(L('Pedido al almacén','仓库申请'));
            body.innerHTML=`<strong>${count(mercancia().length)}</strong>`+
                mercancia().map(x=>`<div class="basket-item">${product(x)}<small>${units(total(x))}</small></div>`).join('')+
                `<label>${L('Observaciones para el almacén (opcional)','仓库备注（选填）')}<textarea rows="2" maxlength="500" id="cartNote" placeholder="${L('Ej.: Llevar al pasillo 3.','例如：请送到3号通道。')}"></textarea></label>`;
            $('cartNote').value=notaAlmacen;
            $('cartNote').oninput=e=>notaAlmacen=e.target.value;
            footer.innerHTML=`<strong>${L('¿Deseas solicitar también habladores de precios?','是否同时申请打印价签？')}</strong>
                <button id="cartSubmit">${L('No, enviar solo mercancía','仅提交调拨')}</button>
                <button class="primary" id="cartPrintNext">${L('Sí, elegir habladores','选择价签')}</button>`;
            $('cartSubmit').onclick=submit;
            $('cartPrintNext').onclick=revision;
            return;
        }
        revision();
    }
    function revision(){
        mode='impresion';
        const combined=dual()&&mercancia().length>0;
        heading(dual()?L('Habladores de precios','商品价签'):t('sendCart'));
        body.innerHTML=`<label class="pick"><input id="cartAll" type="checkbox" checked>${L('Seleccionar todos','全选')}</label>`+
          review.map(x=>`<div class="basket-item" data-key="${x.id}"><label class="pick"><input type="checkbox" data-pick ${combined&&x.checked===false?'':'checked'}>
            <span>${product(x)}</span></label><div data-controls><small>$ ${fmt(x.precio_usd)} · Bs ${fmt(x.precio_bs)}</small>${qty(x,true)}</div></div>`).join('')+
          (admiteNotaImpresion()?`<label>${L('Observaciones para impresión (opcional)','打印备注（选填）')}<textarea rows="2" maxlength="500" id="cartNote" placeholder="${L('Ej.: Para la exhibición de entrada.','例如：用于入口陈列。')}"></textarea></label>`:'');
        footer.innerHTML=`<small id="cartSummary" role="status"></small>${dual()?`<button id="cartBack">${L('Volver','返回')}</button>`:''}
          <button class="primary" id="cartSubmit">${combined?L('Enviar pedido y habladores','提交调拨和价签'):t('sendCart')}</button>`;
        if($('cartNote')){
            $('cartNote').value=notaImpresion;
            $('cartNote').oninput=e=>notaImpresion=e.target.value;
        }
        if(dual())$('cartBack').onclick=combined?choose:()=>dialog.close();
        $('cartSubmit').onclick=submit;
        summary();
    }
    const selected=()=>review.filter(x=>x.checked);
    function summary(){
        const picks=body.querySelectorAll('[data-pick]');
        picks.forEach((box,i)=>{
            review[i].checked=box.checked;
            box.closest('[data-key]').querySelector('[data-controls]').hidden=!box.checked;
        });
        const sel=selected();
        $('cartAll').checked=sel.length===review.length;
        $('cartAll').indeterminate=!!sel.length&&sel.length!==review.length;
        $('cartSummary').textContent=count(sel.length)+(mode==='impresion'?` · ${sel.reduce((n,x)=>n+(x.copias||0),0)} ${t('copies')}`:'');
        $('cartSubmit').disabled=!sel.length;
    }
    body.addEventListener('change',e=>{
        if(e.target.id==='cartAll')body.querySelectorAll('[data-pick]').forEach(c=>c.checked=e.target.checked);
        if(e.target.matches('#cartAll,[data-pick]'))summary();
    });
    $('cartClose').onclick=()=>dialog.close();
    dialog.oncancel=e=>{if(sending)e.preventDefault();};
    $('cartSend').onclick=async()=>{
        if(!canSendCart()||dialog.open||activeTab!=='cart')return;
        const current=epoch;
        if(scanning||openingCamera)await stopCam();
        if(current!==epoch||!canSendCart()||activeTab!=='cart'||dialog.open)return;
        if(dual()&&list.querySelector('input:invalid')?.reportValidity()===false)return;
        key=crypto.randomUUID();review=cart.map(x=>dual()?pedido(x):{...x});
        if(dual()&&mercancia().length>200){
            msg('cartMsg',L('Selecciona hasta 200 productos por transferencia.','每次最多调拨200项。'),true);return;
        }
        notaAlmacen=legacy()?.productos?.length?'':legacy()?.nota||'';
        notaImpresion='';
        dialog.showModal();
        choose();
    };
    async function submit(){
        if(sending||!canSendCart())return;
        const combined=dual()&&mode==='impresion'&&mercancia().length>0;
        const sel=dual()?review.filter(x=>x.cantidad>0||(mode==='impresion'&&x.checked)):selected();
        if(!sel.length)return;
        const seleccion=sel.map(x=>{
            const item=line(x);
            if(dual()){
                if(!x.cantidad){item.unidad='unidad';if(!combined)item.cantidad=1;}
                if(mode==='transferencia')item.copias=1;
                else if(!x.checked)item.copias=0;
            }
            return item;
        });
        if(body.querySelector('[data-controls]:not([hidden]) input:invalid')?.reportValidity()===false)return;
        if(!seleccion.every(x=>valid(x,combined?0:1)))return;
        const current=epoch,print=mode==='impresion'&&!combined;
        const datos={tipo:combined?'mixto':mode,clave:key,seleccion};
        if(combined){datos.nota=notaAlmacen;datos.nota_impresion=notaImpresion;}
        else if($('cartNote'))datos.nota=$('cartNote').value;
        const buttonText=$('cartSubmit').textContent;
        sending=true;dialog.inert=true;
        $('cartSubmit').textContent=t('loading');
        try{
            const result=await call('enviar',datos);
            if(current!==epoch)return;
            dialog.close();
            const label=`${name(result.tipo)} #${result.numero||result.referencia} · ${count(combined?mercancia().length:sel.length)}`+
                (combined?` · ${t('cartPrint')} #${result.impresion} · ${count(selected().length)}`:'');
            showReceipt(result,label);
            if(!print&&datos.nota!==undefined&&legacy()?.nota&&!legacy().productos?.length){
                try{localStorage.removeItem(draftKey());}catch{}
            }
            if(!print&&!isAdmin)msg('cartMsg',L('Espera en el pasillo de servicio.','请在服务通道等候。'));
            else msg('cartMsg','');
            cart=cart.filter(x=>!sel.some(s=>x.id===s.id));renderCart();
            await loadCart();
        }catch(e){
            if(current!==epoch)return;
            if(e.message==='actualizado'||e.message==='duplicado'||e.message==='factor'){
                dialog.close();await loadCart();
                if(current===epoch)msg('cartMsg',e.message==='factor'?L('Revisa la presentación. Si no aparece el empaque, selecciona Unidad.','请检查包装规格，必要时选择单件。'):t('cartChanged'),true);
            }else{
                $('cartReviewError').textContent=sel.length>200&&!print?L('Selecciona hasta 200 productos por transferencia.','每次最多调拨200项。'):t('sendUnknown');
                $('cartReviewError').scrollIntoView({block:'center'});
            }
        }finally{
            if(current===epoch){
                sending=false;dialog.inert=false;
                if($('cartSubmit'))$('cartSubmit').textContent=buttonText;
            }
        }
    }
    function showReceipt(data,label){
        clearTimeout(hideTimer);lastReceipt=data;
        receipt.querySelector('span').textContent=label;receipt.hidden=false;
        receipt.scrollIntoView({block:'center'});
        hideTimer=setTimeout(()=>receipt.hidden=true,10000);
    }
    async function importItems(items,current){
        const seleccion=[];
        for(const p of items){
            if(current!==epoch)throw Error('Sesión finalizada');
            if(cart.some(x=>x.codigo_producto===p.codigo))continue;
            const r=await pedir(p.codigo,current);
            if(current!==epoch||r.estado!=='lista')throw Error(`${t('notFound')}: ${p.codigo}`);
            seleccion.push({consulta:r.solicitudId,codigo:p.codigo,cantidad:p.cantidad,unidad:p.unidad==='unidad'?'unidad':'empaque',factor:p.factor,copias:1});
        }
        if(seleccion.length&&current===epoch)await call('importar',{seleccion});
    }
    async function reuse(data){
        if(cartBusy||busy||!canFeatures())return;
        const current=epoch;
        receipt.hidden=true;
        const ok=await cartOp(async()=>{
            try{await call('reutilizar',data);}
            catch(e){
                if(e.message!=='consultar'||current!==epoch)throw e;
                const detalle=await call('detalle',data);
                await importItems(detalle.productos,current);
            }
        });
        if(ok&&current===epoch){
            if(activeTab!=='cart')selectTab('cart');
            setCartPanel(null);renderCart();
            msg('cartMsg',L('Productos en el carrito. Antes de imprimir, verifica los precios guardados.','商品已加入购物车。打印前请核对保存的价格。'));
        }
    }
    receipt.querySelector('button').onclick=()=>reuse(lastReceipt);
    $('cartRecover').onclick=async()=>{
        const old=legacy(),current=epoch;
        if(!old?.productos?.length||!dual())return;
        const conflicts=old.productos.filter(p=>cart.some(x=>x.codigo_producto===p.codigo));
        if(await cartOp(()=>importItems(old.productos,current))&&current===epoch){
            if(JSON.stringify(legacy())!==JSON.stringify(old))return;
            if(conflicts.length||old.nota)localStorage.setItem(draftKey(),JSON.stringify({...old,productos:conflicts}));
            else localStorage.removeItem(draftKey());
            renderCart();
            msg('cartMsg',conflicts.length?L('Los productos repetidos siguen en el borrador. Se conservaron las cantidades del carrito.','重复商品仍在草稿中，已保留购物车数量。'):L('Borrador recuperado. Revisa las cantidades y la presentación.','已恢复草稿，请核对数量和规格。'));
        }
    };
    function historial(rows){
        const states={preparando:L('En preparación','备货中'),entregado:L('Entregada','已交付'),agotado:L('Sin existencia','无库存'),cancelado:L('Cancelada','已取消')};
        return rows.map((x,i)=>`<details data-order="${i}"><summary>${name(x.tipo)} #${x.numero} · ${esc(states[x.estado]||t(x.estado))}
          <small>${esc(dateTime(x.creado_en))} · ${count(x.total_productos)}${x.total_copias?' · '+x.total_copias+' '+t('copies'):''}</small></summary><div></div></details>`).join('')||emptyCard();
    }
    historyFilter.onchange=()=>{sentPage=0;loadSent();};
    $('sentList').addEventListener('toggle',async e=>{
        if(!e.target.open||!e.target.matches('[data-order]'))return;
        const box=e.target.querySelector('div'),row=sent[e.target.dataset.order],current=epoch;
        const data={tipo:row.tipo,referencia:row.referencia};
        box.textContent=t('loading');
        try{
            const detail=await call('detalle',data);
            if(current!==epoch||!box.isConnected)return;
            box.innerHTML=detail.productos.map((p,i)=>{
                const ajuste=detail.ajustes?.[i],entrega=detail.cantidades?.[i];
                const label=p.copias?`${p.copias} ${t('copies')} · $ ${fmt(p.precio)}`:
                    `${p.cantidad} ${p.unidad==='unidad'?L('ud.','件'):L('emp.','包')+(p.factor?' × '+p.factor:'')}`;
                return `<div class="basket-item">${esc(p.nombre)}<small>${esc(p.codigo)} · ${label}</small>
                  ${entrega!=null?`<small>${L('Entregado','交付')}: ${detail.por_unidades?units(entrega):entrega+' '+esc(p.unidad)}</small>`:''}
                  ${ajuste?.motivo?`<small>${esc(ajuste.motivo.replaceAll('_',' '))} ${esc(ajuste.nota)}</small>`:''}</div>`;
            }).join('')+`${detail.nota?`<p>${esc(detail.nota)}</p>`:''}${detail.encargado?`<small>${L('Almacén','仓库')}: ${esc(detail.encargado)}</small>`:''}
              ${detail.nota_entrega?`<p>${detail.estado==='cancelado'?L('Motivo de cancelación','取消原因'):L('Observaciones de Almacén','仓库备注')}: ${esc(detail.nota_entrega)}</p>`:''}
              <button type="button">${t('reuseCart')}</button>`;
            box.querySelector('button').onclick=()=>reuse(data);
            if(detail.estado==='pendiente'&&row.tipo==='transferencia'){
                const cancel=document.createElement('button');cancel.textContent=L('Cancelar solicitud','取消申请');
                cancel.onclick=async()=>{
                    if(!confirm(L('¿Cancelar esta solicitud?','取消此申请？')))return;
                    try{await rpc('hg_transferencias',{accion:'cancelar',datos:{id:row.numero,revision:detail.revision}});if(current===epoch)loadSent();}
                    catch{box.textContent=L('El pedido cambió. Actualiza la lista.','订单已变更，请刷新。');}
                };
                box.append(cancel);
            }
        }catch{box.textContent=t('error');}
    },true);
    function limpiar(){
        pedidos.clear();notaAlmacen='';notaImpresion='';
        clearTimeout(hideTimer);
        lastReceipt=null;receipt.hidden=true;historyFilter.value='';
        sending=false;dialog.inert=false;review=[];
        list.dataset.content='';body.replaceChildren();footer.replaceChildren();
    }
    function ejemplo(){
        const x={nombre_producto:L('Agua mineral 1 L','矿泉水 1 升'),codigo_producto:'005050',codigo_barras:'7590000000001',
            stock:[['Piso',12],['Depósito',48]],factor:6,unidad:'empaque',cantidad:1};
        return `<div class="basket-item"><small>${L('Producto de ejemplo','示例商品')}</small>
            <div class="basket-head"><div>${product(x)}</div>${existencias(x)}</div>
            ${qty(x,false,true)}</div><button class="btn" type="button">${L('Procesar (1)','处理 (1)')}</button>`;
    }
    return {rpc:call,render,historial,limpiar,ejemplo};
})();
