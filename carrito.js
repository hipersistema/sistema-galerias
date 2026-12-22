const carrito = (() => {
    'use strict';
    const L=(es,zh)=>lang==='zh'?zh:es;
    Object.assign(T.es,{myOrders:'Mis solicitudes',allOrders:'Todas las solicitudes',cartPrint:'Impresión',cartTransfer:'Transferencia',reuseCart:'Reutilizar',recoverDraft:'Recuperar borrador de transferencia'});
    Object.assign(T.zh,{myOrders:'我的申请',allOrders:'全部申请',cartPrint:'打印',cartTransfer:'调拨',reuseCart:'再次使用',recoverDraft:'恢复调拨草稿'});
    const dialog=$('cartConfirm'), body=$('cartReview'), footer=$('cartBottom'), list=$('cartList');
    const receipt=$('cartReceipt'), historyFilter=$('cartHistoryFilter');
    const call=(accion,datos={})=>rpc('hg_carrito',{accion,datos});
    const dual=()=>!!perfilTransfer?.solicitar;
    const name=tipo=>t(tipo==='impresion'?'cartPrint':'cartTransfer');
    const units=n=>`${n} ${L(n===1?'unidad':'unidades','件')}`;
    const count=n=>`${n} ${L(n===1?'producto':'productos','项')}`;
    const total=x=>Number(x.cantidad)*(x.unidad==='empaque'?x.factor:1);
    const draftKey=()=>`hg.transfer.${user.id}`;
    let saving=null, sending=false, review=[], mode='', hideTimer, lastReceipt, key;
    const style=document.createElement('style');
    style.textContent=`
      #cartList:not(:empty){background:var(--card);border:1px solid var(--line);border-radius:12px;padding:0 12px}
      .basket-item{padding:10px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
      .basket-item:last-child{border:0}
      .basket-head,.cart-heading,.basket-qty,.basket-step,#cartReceipt:not([hidden]),#cartBottom:not(:empty){display:flex;align-items:center;gap:8px;justify-content:space-between}
      .basket-head>div,.basket-head label,.basket-qty>*{min-width:0}
      .basket-head strong{display:block;line-height:1.3;font-size:16px;color:var(--tx)}
      .basket-item small,.basket-option small,#cartBottom small,#sentList small{display:block;color:var(--mut);font:400 14px/1.45 var(--sans);margin-top:3px}
      .basket-qty{margin-top:6px;flex-wrap:wrap}
      .basket-qty select{flex:1 1 125px;max-width:250px}
      .basket-step{gap:4px;flex:none}
      .basket-step input[type=number]{width:70px;padding:6px 2px;text-align:center;font-weight:650;appearance:textfield}
      .basket-step input::-webkit-inner-spin-button{appearance:none}
      .basket-item :is(input:not([type=checkbox]),select),.cart-field,#cartReview textarea{border:1px solid var(--mut);background:var(--card);color:var(--tx);border-radius:8px;padding:7px;font:inherit;font-size:16px;min-height:44px}
      #cartReview textarea,.cart-field{display:block;width:100%;margin:6px 0}
      .basket-item button,#cartClose,#cartReceipt button,#cartBottom button,#cartReview .basket-option,#sentList button{background:var(--fill);color:var(--ac);font:600 15px/1.3 var(--sans);border:0;min-height:44px;min-width:44px;padding:8px;border-radius:8px;cursor:pointer}
      .basket-item .basket-remove{background:transparent;color:var(--mut);font-size:23px}
      .basket-item button[data-step]{font-size:20px}
      #cartConfirm{width:min(560px,calc(100% - 16px));max-height:92dvh;border-radius:16px;padding:0 16px;overscroll-behavior:contain;scroll-padding:74px 0 110px;font-size:16px}
      #cartConfirm .cart-heading,#cartBottom:not(:empty){position:sticky;background:var(--card);padding:12px 0;z-index:1}
      #cartConfirm .cart-heading{top:0;border-bottom:1px solid var(--line)}
      #cartConfirmTitle{margin:0}
      #cartBottom:not(:empty){bottom:0;border-top:1px solid var(--line);padding-bottom:max(env(safe-area-inset-bottom),12px);flex-wrap:wrap}
      #cartBottom button.primary{background:var(--ac);color:white;flex:1 1 auto}
      #cartReview{padding:10px 0 14px}
      #cartReview .basket-option{display:flex;align-items:center;gap:14px;padding:14px;width:100%;text-align:left;margin:8px 0;font-size:16px}
      #cartReview .basket-option svg{width:25px;height:25px;flex:none;stroke:currentColor;fill:none;stroke-width:1.7}
      #cartReview label.pick{display:flex;align-items:center;gap:12px;min-height:44px;cursor:pointer}
      #cartReview .pick input[type=checkbox]{width:21px;height:21px;margin:0;flex:none;accent-color:var(--ac)}
      #cartReviewError:not(:empty){padding:12px 0;color:var(--bad)}
      #cartReviewError:empty,#cartBottom:empty,[hidden]#cartReceipt,[hidden]#cartRecover,[hidden]#cartHistoryFilter{display:none}
      #cartReceipt{background:var(--card);border:1px solid var(--ac);padding:10px 12px;border-radius:12px;color:var(--tx);font-size:15px;scroll-margin-top:90px}
      #sentList details{padding:10px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
      #sentList summary{min-height:44px;cursor:pointer;font-weight:650}
      #sentList .basket-item{padding:8px 0}
      #sentList button{margin:8px 8px 0 0}
      #cartCurrent .cart-actions{position:sticky;bottom:calc(61px + env(safe-area-inset-bottom));background:var(--bg);padding:8px 0;z-index:3}
      :is(#cartConfirm,#cartList,#sentList,#cartReceipt) :focus-visible{outline:3px solid var(--ac);outline-offset:2px}
      :is(#cartConfirm,#cartList,#sentList) button:disabled{opacity:.55;cursor:default}
      @media(hover:hover){:is(#cartConfirm,#cartList,#sentList,#cartReceipt) button:hover{box-shadow:inset 0 0 0 1px currentColor}}
      @media(max-width:600px){#cartConfirm{margin:auto auto 0;width:100%;border-radius:18px 18px 0 0;padding-inline:12px}}
      @media(max-width:370px){.basket-step{gap:2px}.basket-step input[type=number]{width:54px}.basket-qty select{flex-basis:115px}.basket-qty{gap:4px}}
    `;
    document.head.append(style);

    function line(x){
        const {id,actualizado_en,factor,cantidad,unidad,copias}=x;
        return {id,actualizado_en,factor,cantidad:Number(cantidad),unidad,copias:Number(copias)};
    }
    function qty(x,print=false){
        const field=print?'copias':'cantidad';
        const label=print?t('copies'):L('Cantidad','数量');
        const unit=x.factor>1||x.unidad==='empaque'?`<select aria-label="${L('Presentación','规格')} · ${esc(x.nombre_producto)}" data-field="unidad">
          <option value="empaque" ${x.factor>1?'':'disabled'} ${x.unidad==='empaque'?'selected':''}>${L('Empaque','包')} × ${x.factor>1?x.factor:'?'}</option>
          <option value="unidad" ${x.unidad==='unidad'?'selected':''}>${L('Unidad','单件')}</option></select>`:`<span>${L('Unidad','单件')}</span>`;
        return `<div class="basket-qty">${print?`<span>${label}</span>`:unit}
            <div class="basket-step"><button type="button" data-step="-1" aria-label="${L('Restar','减少')}">−</button>
            <input type="number" inputmode="numeric" required min="1" max="${print?999:99999}" data-field="${field}" aria-label="${label} · ${esc(x.nombre_producto)}" value="${esc(x[field])}">
            <button type="button" data-step="1" aria-label="${L('Sumar','增加')}">+</button></div></div>
            ${print?'':`<small data-total>${x.unidad==='empaque'&&!(x.factor>1)?'':units(total(x))}</small>
              ${x.cambio_empaque?`<small>${L('Cambió el empaque. Revisa la cantidad y la presentación.','包装规格已变更，请核对数量和规格。')}</small>`:''}`}`;
    }
    function product(x){
        return `<strong>${esc(x.nombre_producto)}</strong><small>${esc(x.codigo_producto)}${x.codigo_barras?' · '+esc(x.codigo_barras):''}</small>`;
    }
    function legacy(){
        try{return JSON.parse(localStorage.getItem(draftKey()));}catch{return null;}
    }
    function render(){
        $('cartSend').textContent=dual()?`${L('Procesar','处理')} (${cart.length})`:t('sendCart');
        $('cartRecover').hidden=!dual()||!legacy()?.productos?.length||!$('sentPanel').hidden;
        historyFilter.hidden=!dual();
        const html=cart.map(row=>{
            const x={...row,...cartDraft.get(row.id)};
            return `<div class="basket-item" data-key="${esc(x.id)}"><div class="basket-head">
              <div>${product(x)}</div><button class="basket-remove" data-action="remove" data-id="${esc(x.id)}" aria-label="${t('remove')} ${esc(x.nombre_producto)}">×</button></div>
              ${dual()?qty(x):`<small>$ ${fmt(x.precio_usd)} · Bs ${fmt(x.precio_bs)}</small>${qty(x,true)}`}</div>`;
        }).join('');
        if(list.dataset.content!==html&&(!list.contains(document.activeElement)||cartBusy||!cartReady)){
            list.innerHTML=html;list.dataset.content=html;
        }
    }
    const valid=x=>Number.isInteger(x.cantidad)&&x.cantidad>0&&x.cantidad<=99999&&Number.isInteger(x.copias)&&x.copias>0&&x.copias<=999;
    async function save(){
        clearTimeout(cartSaveTimer);
        if(saving){await saving;if(saving)return save();}
        const current=epoch;
        if(!cartDraft.size)return true;
        const edits=[...cartDraft.values()].filter(valid);
        if(!edits.length)return false;
        saving=call('guardar',{seleccion:edits}).then(result=>{
            if(current!==epoch)return;
            if(cartReady)++cartSeq;
            for(const [i,{id,actualizado_en}] of result.entries()){
                const row=cart.find(x=>x.id===id);
                if(row)Object.assign(row,edits[i],{actualizado_en,cambio_empaque:false});
                const next=cartDraft.get(id);
                if(next===edits[i])cartDraft.delete(id);
                else if(next)next.actualizado_en=actualizado_en;
            }
            msg('cartMsg','');
        }).catch(async e=>{
            if(current!==epoch)return;
            if(e.message==='actualizado'){
                await loadCart();
                for(const [id,edit] of cartDraft){
                    if(cart.find(x=>x.id===id)?.actualizado_en!==edit.actualizado_en)cartDraft.delete(id);
                }
                list.dataset.content='';renderCart();
            }
            if(current===epoch)msg('cartMsg',e.message==='actualizado'?t('cartChanged'):e.message==='factor'?L('Selecciona Unidad o revisa el empaque.','请选择单件或检查包装规格。'):L('No se guardaron los cambios. Revisa la conexión y vuelve a intentar.','保存失败，请检查连接。'),true);
        }).finally(()=>{if(current===epoch)saving=null;});
        await saving;
        return current===epoch&&!cartDraft.size;
    }
    function edit(e){
        const el=e.target, row=el.closest('[data-key]');
        if(!row||!el.dataset.field)return;
        const modal=dialog.contains(row);
        const x=(modal?review:cart).find(p=>p.id===row.dataset.key);
        if(!x)return;
        const value=el.tagName==='SELECT'?el.value:el.valueAsNumber;
        const changes={...line(x),...(!modal&&cartDraft.get(x.id)),[el.dataset.field]:value};
        const out=row.querySelector('[data-total]');
        if(out)out.textContent=valid(changes)?units(total(changes)):'';
        if(modal){Object.assign(x,changes);summary();return;}
        cartDraft.set(x.id,changes);list.dataset.content='';
        clearTimeout(cartSaveTimer);cartSaveTimer=setTimeout(save,400);
    }
    for(const box of [list,body]){
        box.addEventListener('input',edit);
        box.addEventListener('click',e=>{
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
        mode='';heading(L('Procesar carrito','处理购物车'));
        const option=(tipo,icon,label,desc)=>`<button class="basket-option" data-mode="${tipo}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}"/></svg><span>${label}<small>${desc}</small></span></button>`;
        body.innerHTML=`<small>${count(review.length)}</small>`+
            option('impresion','M6 9V3H18V9M6 18H3V9H21V18H18M6 14H18V21H6Z',t('sendCart'),L('Habladores de precios','商品价签'))+
            option('transferencia','M3 8H21L16 3M21 16H3L8 21',L('Solicitar transferencia','申请调拨'),L('Mercancía del depósito','仓库补货'));
    }
    function revision(tipo){
        mode=tipo;
        const print=mode==='impresion';
        heading(print?t('sendCart'):L('Solicitar transferencia','申请调拨'));
        body.innerHTML=`<label class="pick"><input id="cartAll" type="checkbox" checked>${L('Seleccionar todos','全选')}</label>`+
          review.map(x=>`<div class="basket-item" data-key="${x.id}"><label class="pick"><input type="checkbox" data-pick checked>
            <span>${product(x)}</span></label><div data-controls>${print?`<small>$ ${fmt(x.precio_usd)} · Bs ${fmt(x.precio_bs)}</small>`:''}${qty(x,print)}</div></div>`).join('')+
          (perfilTransfer?.perfil==='pasillero'?'':`<label>${t('notes')}<textarea rows="2" maxlength="500" id="cartNote"></textarea></label>`);
        footer.innerHTML=`<small id="cartSummary" role="status"></small>${dual()?`<button id="cartBack">${L('Volver','返回')}</button>`:''}
          <button class="primary" id="cartSubmit">${print?t('sendCart'):L('Enviar al almacén','发送至仓库')}</button>`;
        if(!print&&$('cartNote')&&!legacy()?.productos?.length)$('cartNote').value=legacy()?.nota||'';
        if(dual())$('cartBack').onclick=choose;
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
    body.addEventListener('click',e=>{
        const b=e.target.closest('[data-mode]');if(b)revision(b.dataset.mode);
    });
    $('cartClose').onclick=()=>dialog.close();
    dialog.oncancel=e=>{if(sending)e.preventDefault();};
    $('cartSend').onclick=async()=>{
        if(!canSendCart()||dialog.open||activeTab!=='cart')return;
        const current=epoch;
        if(scanning||openingCamera)await stopCam();
        if(!await save()){
            list.querySelector(':invalid')?.reportValidity();return;
        }
        if(current!==epoch||!canSendCart()||activeTab!=='cart'||dialog.open)return;
        key=crypto.randomUUID();review=cart.map(x=>({...x}));
        dialog.showModal();
        if(dual())choose();else revision('impresion');
    };
    async function submit(){
        if(sending||!canSendCart())return;
        const sel=selected();
        if(!sel.length)return;
        if(!sel.every(valid)){
            body.querySelector('[data-controls]:not([hidden]) input:invalid')?.reportValidity();return;
        }
        const current=epoch,print=mode==='impresion';
        const datos={tipo:mode,clave:key,seleccion:sel.map(line)};
        if($('cartNote'))datos.nota=$('cartNote').value;
        sending=true;dialog.inert=true;
        $('cartSubmit').textContent=t('loading');
        try{
            const result=await call('enviar',datos);
            if(current!==epoch)return;
            dialog.close();
            const label=`${name(result.tipo)} #${result.numero||result.referencia} · ${count(sel.length)}`;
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
                if($('cartSubmit'))$('cartSubmit').textContent=print?t('sendCart'):L('Enviar al almacén','发送至仓库');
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
            if(conflicts.length||old.nota&&perfilTransfer?.perfil!=='pasillero')localStorage.setItem(draftKey(),JSON.stringify({...old,productos:conflicts}));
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
              ${detail.nota_entrega?`<p>${L('Observaciones de Almacén','仓库备注')}: ${esc(detail.nota_entrega)}</p>`:''}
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
        clearTimeout(hideTimer);clearTimeout(cartSaveTimer);
        lastReceipt=null;receipt.hidden=true;historyFilter.value='';
        sending=false;saving=null;dialog.inert=false;review=[];
        list.dataset.content='';body.replaceChildren();footer.replaceChildren();
    }
    return {rpc:call,render,historial,limpiar};
})();
