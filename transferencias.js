(() => {
  'use strict';
  const dlg = $('hgTransferDialog'), entrada = $('hgTransfers');
  if (!dlg || !entrada) return;
  const texto = (es, zh) => lang === 'zh' ? zh : es;
  const titulo = $('hgTransferTitle'), aviso = $('hgTransferInfo');
  titulo.tabIndex = -1;
  aviso.setAttribute('role','status');
  dlg.insertAdjacentHTML('beforeend','<div id="trVista"></div>');
  const vista = $('trVista');
  const css = document.createElement('style');
  css.textContent = `
    #trBadge:not(:empty){position:absolute;left:80%;top:-6px;background:var(--ac);color:white;font-size:12px;border-radius:12px;padding:2px 6px}
    #tab-transfer #hgTransferDialog{position:static;width:100%;max-width:none;max-height:none;overflow:visible;padding:0 0 80px;border:0;background:transparent;box-shadow:none}
    #tab-transfer #hgTransferDialog .hg-center-head{position:static;background:none}
    #tab-transfer .hg-center-actions,#tab-transfer #hgTransferDialog.cola .hg-center-head{display:none}
    #tab-transfer #trVista .foot{bottom:calc(62px + env(safe-area-inset-bottom));background:var(--bg)}
    #hgTransferDialog.amplio{width:min(970px,calc(100% - 16px))}
    #trVista summary{cursor:pointer;min-height:44px;padding:10px 0;font-weight:600;color:var(--ac)}
    #trVista [hidden]{display:none!important}
    #trVista .ajuste{display:grid;gap:12px}
    #trVista .tabs button{background:transparent;border-radius:0;border-bottom:2px solid var(--line);padding-inline:5px;font-size:14px}
    #trVista .tabs .activo{border-color:var(--ac);color:var(--ac)}
    #trVista .registro{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;border-top:1px solid var(--line);padding:10px 0;align-items:center}
    #trVista .registro button{width:auto}
    #trVista .registro label{display:flex;gap:10px;align-items:center;cursor:pointer;min-height:44px}
    #trVista .posline input[type=checkbox]{flex:none;width:20px;height:20px;min-height:20px;accent-color:var(--ac);cursor:pointer}
    #trVista .posline label.row{flex-wrap:nowrap;min-height:44px;cursor:pointer}
    #trVista .registro strong{font-variant-numeric:tabular-nums}
    #trVista .numero{font-size:28px;line-height:1.2;font-variant-numeric:tabular-nums}
    #trVista .codigo{font-family:var(--mono);color:var(--ac)}
    #trVista .posline{display:grid;grid-template-columns:1.3fr 3fr 1fr 1fr 1fr;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}
    #trVista .posline>*{min-width:0}
    #trVista .posline>:nth-child(n+3){text-align:right}
    @media(max-width:680px){#trVista .posline{grid-template-columns:repeat(3,1fr)}#trVista .posline>:nth-child(2){grid-column:span 2}#trVista .posline>:nth-child(n+3){text-align:left}#trVista .posline.cab{display:none}}
    @media(min-width:681px){#trVista .posline .movil{display:none}}
    #hgTransferDialog{width:min(560px,calc(100% - 16px));max-height:92dvh;padding:0 16px 16px;border-radius:var(--r);font-size:16px;line-height:1.45;overflow-wrap:anywhere;overscroll-behavior:contain;scroll-padding:72px 0}
    #hgTransferDialog .hg-center-head{position:sticky;top:0;z-index:2;background:var(--card);padding:10px 0;margin:0}
    #hgTransferTitle{font-size:19px}
    #hgTransferClose{font-size:24px}
    #hgTransferInfo{margin:0 0 12px;color:var(--ac);font-weight:600}
    #hgTransferInfo:empty{display:none}
    #hgTransferInfo.error,#trVista .error{color:var(--bad)}
    #trVista{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
    #trVista :is(input,select,button){position:static;width:100%;min-width:0;min-height:46px;padding:10px 12px;border:1px solid var(--mut);border-radius:10px;background:var(--card);font:inherit;color:inherit}
    #trVista button{cursor:pointer;border-color:transparent;background:var(--fill);font-weight:600}
    #trVista .primary{color:white;background:#146331}
    #trVista .row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;border:0;padding:0;font-size:16px}
    #trVista .row>*{width:auto;flex:1 1 auto}
    #trVista .row input{flex:1 1 100px;width:100px;font-size:16px}
    #trVista label{display:grid;gap:6px}
    #trVista .line{border-top:1px solid var(--line);padding-top:8px;display:grid;gap:6px}
    #trVista .item{display:flex;justify-content:space-between;align-items:center;gap:8px;text-align:left;background:none;padding:8px 0;font-weight:500}
    #trVista .qty{flex:none;max-width:42%;font-variant-numeric:tabular-nums;text-align:right}
    #trVista small{display:block;font-size:14px;color:var(--mut);font-weight:400}
    #trVista .foot{position:sticky;bottom:-16px;background:var(--card);padding:10px 0 max(16px,env(safe-area-inset-bottom))}
    #trVista video{width:100%;max-height:30dvh;object-fit:cover;border-radius:8px}
    #trVista button:hover{box-shadow:inset 0 0 0 2px var(--mut)}
    #trVista button:active{opacity:.8}
    #trVista :focus-visible{outline:3px solid var(--ac);outline-offset:2px}
    #trVista button:disabled{opacity:.6;cursor:wait}
    #trVista .late{color:var(--warn);font-weight:700}
    #trVista .units button[aria-pressed=true]{background:var(--ac2);box-shadow:inset 0 0 0 2px var(--ac);color:var(--ac)}
    #trVista .step input{text-align:center;font-weight:bold}
    #trVista .step button{flex:0 0 46px;font-size:20px;padding:6px}
    @media(max-width:400px){#hgTransferDialog{padding-inline:12px}#trVista button{padding-inline:9px}}
  `;
  document.head.append(css);
  const unidades = {empaque:['empaques','包'],unidad:['unidades','件'],caja:['cajas','箱'],bulto:['bultos','大包'],display:['displays','展示盒'],paquete:['paquetes','包']};
  const total=p=>p.cantidad*(p.unidad==='unidad'?1:p.factor||1);
  const motivos={insuficiente:['Existencia insuficiente','库存不足'],agotado:['Sin existencia','无库存'],no_localizado:['No localizado','未找到'],averiado:['Mercancía averiada','商品损坏'],otro:['Otro motivo','其他原因']};
  const unidad = (u,n) => texto(n===1 ? u : unidades[u][0],unidades[u][1]);
  const estado = e => ({pendiente:texto('Pendiente','待处理'),preparando:texto('En preparación','备货中'),
    entregado:texto('Entregado','已交付'),agotado:texto('Sin existencia','无库存'),cancelado:texto('Cancelado','已取消')})[e];
  const boton = (accion, label, clase='') => `<button type="button" data-tr="${accion}" class="${clase}">${label}</button>`;
  const principal = (accion,label) => `<div class="foot">${boton(accion,label,'primary')}</div>`;
  const volver = () => boton('volver',texto('Volver','返回'));
  const fecha = valor => new Date(valor).toLocaleString(texto('es-VE','zh-CN'),{dateStyle:'short',timeStyle:'short'});
  const leer = (key,def) => {try{return JSON.parse(localStorage.getItem(key)) ?? def;}catch{return def;}};
  function guardar(key,value){
    try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(value));}
    catch{if(value!==null)falloLocal=true;}
  }
  function mensaje(s='',error=false){aviso.classList.toggle('error',error);aviso.textContent=s;}
  function pantalla(tituloVista,html){
    if(lectorExterno)stopCam();
    titulo.textContent=tituloVista;
    vista.innerHTML=html;
    dlg.scrollTop=0;
    dlg.classList.toggle('cola',html.includes('id="trLista"'));
    if(esAlmacen()&&activeTab==='transfer')window.scrollTo(0,0);
    titulo.focus({preventScroll:true});
  }
  const llamar = (accion,datos={}) => rpc('hg_transferencias',{accion,datos});
  let sesionActual=null, falloLocal=false;
  function sesion(u){
    if(u&&sesionActual?.uid===u.id)return;
    if(dlg.open)dlg.close();
    sesionActual?.limpiar();
    entrada.hidden=$('pushFilaTransferencias').hidden=true;
    $('trBadge').textContent='';
    (u&&esAlmacen()?$('tab-transfer'):document.body).append(dlg);
    dlg.classList.toggle('amplio',!!perfilTransfer?.administrador);
    sesionActual=u ? iniciar(u.id) : null;
  }
  window.hgTransfer={sesion, abrir:()=>sesionActual?.abrir(),
    get visible(){return !!sesionActual?.visible;},get preparar(){return !!sesionActual?.preparar;}};

  function iniciar(uid){
    const vigente=()=>user?.id===uid && sesionActual===api;
    const key=`hg.transfer.${uid}`;
    let permisos, borrador=leer(key,null), pedido, cantidades, producto, indice, enDespacho=false;
    let ajustes=[],saldos={},filtro='pendiente',panel;
    let historial=false, filas=[], pagina='cola', ocupado=false, timer, version=0;
    const api={uid,abrir,visible:false,preparar:false,limpiar};
    const listo=Promise.resolve(perfilTransfer).then(p=>{
      if(!vigente()||p?.id!==uid)return;
      permisos=p;
      api.visible=!p.preparar&&(p.solicitar||p.supervisar);
      api.preparar=p.preparar;
      entrada.hidden=!api.visible;
      $('pushFilaTransferencias').hidden=!p.preparar;
      panel=window.hgPanelTransfer({permisos,uid,texto,boton,principal,fecha,pantalla,vista,llamar,ejecutar,lista,validar:()=>{const v=version;return ()=>comprobar(v);}});
      if(p.preparar)queueMicrotask(abrir);
    }).catch(e=>console.warn('Transferencias:',e.message));

    function limpiar(){
      ++version;clearInterval(timer);
      if(lectorExterno)stopCam();
      vista.replaceChildren();mensaje();ocupado=false;vista.inert=false;$('hgTransferClose').disabled=false;
    }
    dlg.onclose=()=>{if(!dlg.open)limpiar();};
    dlg.oncancel=e=>{if(ocupado||permisos.preparar)e.preventDefault();};
    async function abrir(){
      await listo;
      if(!vigente()||!permisos||(!api.visible&&!api.preparar))return;
      if(api.preparar&&activeTab!=='transfer')selectTab('transfer');
      if(dlg.open){if(pagina==='cola'&&!ocupado)ejecutar(()=>lista());return;}
      await stopCam();
      if(!vigente()||dlg.open)return;
      if(api.preparar)dlg.show();else dlg.showModal();
      historial=false;
      ejecutar(()=>permisos.administrador?abrirPanel(permisos.sistemas?'pendientes':'movimientos'):lista());
      timer=setInterval(()=>{
        if(!document.hidden&&!ocupado&&((pagina==='cola'&&!historial)||api.preparar))refrescar();
      },12000);
    }
    async function ejecutar(fn){
      if(ocupado||!vigente()||!dlg.open)return;
      const v=++version;
      ocupado=true;falloLocal=false;mensaje(t('loading'));
      $('hgTransferClose').disabled=true;
      vista.inert=true;
      try{
        const avisoFinal=await fn();
        if(vigente()&&v===version){
          if(falloLocal)mensaje(texto('El teléfono no pudo guardar el borrador.','无法在手机上保存草稿。'),true);
          else mensaje(typeof avisoFinal==='string'?avisoFinal:'');
        }
      }catch(e){
        if(!vigente()||v!==version)return;
        if(!vista.childElementCount)pantalla(texto('Transferencias','调拨申请'),boton('lista',texto('Abrir solicitudes','打开订单')));
        const conflicto=['actualizado','acceso'].includes(e.message);
        const errores={factor:texto('Revisa la equivalencia del empaque antes de continuar.','请核对包装规格。'),saldo:texto('Cambió el saldo en resguardo. Vuelve a abrir el pedido.','库存已变更，请重新打开订单。'),liquidacion:texto('Primero liquida la salida original.','请先结算原调拨。'),motivo:texto('Indica el motivo del faltante.','请选择原因。')};
        mensaje(e.local || errores[e.message] || (e.code==='23505'?texto('Ese registro ya existe. Actualiza la lista.','记录已存在。'):conflicto?texto('Los datos cambiaron. Actualiza la lista.','数据已变更，请刷新。'):texto('No se pudo completar la operación. Intenta de nuevo.','操作失败，请重试。')),true);
        dlg.scrollTop=0;
      }finally{
        if(vigente()&&v===version){ocupado=false;vista.inert=false;$('hgTransferClose').disabled=false;}
      }
    }
    const comprobar=v=>{if(!vigente()||v!==version||!dlg.open)throw Error('sesión');};
    async function refrescar(){
      const v=version;
      try{
        const nuevas=await llamar('cola');comprobar(v);
        contador(nuevas);
        if(pagina!=='cola'||historial||!$('trLista'))return;
        if(!!nuevas.length&&!nuevas.some(p=>p.estado===filtro)&&!filas.length)filtro=nuevas[0].estado;
        const foco=document.activeElement?.dataset.tr;
        filas=nuevas;
        $('trLista').innerHTML=contenido();
        if(foco)vista.querySelector(`[data-tr="${foco}"]`)?.focus({preventScroll:true});
      }catch{if(vigente()&&v===version)mensaje(texto('No se pudo actualizar la lista.','无法刷新列表。'),true);}
    }
    function contador(rows){
      if(permisos.preparar)$('trBadge').textContent=rows.filter(p=>p.estado==='pendiente'||p.preparador===uid).length||'';
    }
    function abrirPanel(seccion){pagina='panel';return panel.abrir(seccion);}
    function contenido(){
      const separar=permisos.preparar&&!historial;
      const listaVisible=separar?filas.filter(p=>p.estado===filtro):filas;
      const tabs=separar?`<div class="row tabs">${['pendiente','preparando'].map(e=>boton('filtro:'+e,`${e==='pendiente'?texto('Pendientes','待处理'):texto('En curso','备货中')} (${filas.filter(p=>p.estado===e).length})`,filtro===e?'activo':'')).join('')}</div>`:'';
      if(!listaVisible.length)return tabs+`<small>${historial?texto('Sin pedidos anteriores.','没有历史记录。'):texto('No hay solicitudes en esta sección.','没有订单。')}</small>`;
      return tabs+listaVisible.map(p=>{
        const min=Math.max(0,Math.floor((Date.now()-Date.parse(p.creado))/60000));
        const tiempo=historial?fecha(p.terminado):`${min} min`;
        const tomar=permisos.preparar&&p.estado==='pendiente';
        return `<div class="line">${boton('ver:'+p.id,`<span><b>#${p.id} · ${esc(p.nombre)}</b>
          <small>${estado(p.estado)}${p.encargado?' · '+esc(p.encargado):''} · ${p.total} ${texto(p.total===1?'producto':'productos','项')}</small></span>
          <small class="qty ${historial?'':min>=15?'error':min>=10?'late':''}">${tiempo}</small>`,'item')}
          ${tomar?boton('tomar:'+p.id,texto('Tomar pedido','接单')):''}</div>`;
      }).join('');
    }
    async function lista(mas=false){
      const v=version;
      if(!mas){
        pagina='cola';filas=[];pedido=null;
        const extra=permisos.preparar?`${boton('crear',borrador?.productos.length?texto('Continuar despacho','继续发货'):texto('Despacho directo','直接发货'))}${boton('panel:devolver',texto('Registrar reempaque','登记退货'))}${boton('panel:reempaques',texto('En resguardo','暂存商品'))}`:'';
        pantalla(texto('Transferencias','调拨申请'),`<div class="row">
          ${!historial&&permisos.solicitar?boton('crear',borrador?.productos.length?texto('Continuar pedido','继续申请'):texto('Nueva solicitud','新申请'),'primary'):''}
          ${permisos.administrador||permisos.perfil==='supervisor'?boton('panel:movimientos',texto('Movimientos','流转记录')):''}</div>
          <div id="trLista"></div><div class="row">${boton('lista',texto('Actualizar','刷新'))}${boton('historia',historial?texto('Activas','当前订单'):texto('Historial','历史'))}</div>
          ${extra?`<details><summary>${texto('Otras operaciones','其他操作')}</summary><div class="ajuste">${extra}</div></details>`:''}`);
      }
      const nuevas=await llamar(historial?'historial':'cola',mas?{antes:filas.at(-1).terminado}:{});
      comprobar(v);
      filas=filas.concat(nuevas);
      if(!historial){contador(filas);if(!filas.some(p=>p.estado===filtro)&&filas.length)filtro=filas[0].estado;}
      $('trLista').innerHTML=contenido()+(historial&&nuevas.length===40?boton('mas',texto('Ver anteriores','更早记录')):'');
    }
    function linea(p,i,cantidad,editable){
      const falta=cantidad!==total(p),a=pagina==='detalle'?ajustes[i]:null;
      const solicitud=`${p.cantidad} ${unidad(p.unidad,p.cantidad)}`;
      const label=`<span>${esc(p.nombre)}<small>${esc(p.codigo)}${p.factor>1?' · × '+Number(p.factor):''}</small>
        ${a?.motivo?`<small>${texto(...motivos[a.motivo])} ${esc(a.nota)}</small>`:''}
        ${a?.piso?`<small>${texto('De piso','卖场暂存')}: ${Number(a.piso)}</small>`:''}
        ${editable&&enDespacho&&saldos[p.codigo]?`<small class="late">${texto('En resguardo','暂存')}: ${Number(saldos[p.codigo])} ${texto('uds.','件')}</small>`:''}</span>
        <b class="qty ${falta?'error':''}">${falta?`${cantidad} ${unidad('unidad',cantidad)}<small>${texto('Pedido','申请')}: ${solicitud}</small>`:solicitud}
        ${!falta&&p.unidad!=='unidad'?`<small>${total(p)} ${texto('uds.','件')}</small>`:''}</b>`;
      return `<div class="line">${editable?boton('editar:'+i,label,'item'):`<div class="item">${label}</div>`}</div>`;
    }
    const camara=()=>`<video id="trVideo" playsinline muted hidden></video>`;
    function carrito(){
      pagina='carrito';enDespacho=false;
      borrador??={clave:crypto.randomUUID(),productos:[]};
      pantalla(permisos.preparar?texto('Despacho directo','直接发货'):texto('Nueva solicitud','新申请'),`<div class="row">${volver()}${boton('cam',t('startCam'),'primary')}</div>
        ${permisos.preparar?`<label>${texto('Solicitado por','申请人')}<input id="trSolicitado" maxlength="120" value="${esc(borrador.solicitado)}"></label>`:''}
        ${camara()}<form id="trBuscar"><label>${t('manual')}<span class="row"><input id="trCodigo" required maxlength="100" autocomplete="off"><button>${t('go')}</button></span></label></form>
        <div>${borrador.productos.map((p,i)=>linea(p,i,total(p),true)).join('')}</div>
        <details ${borrador.nota?'open':''}><summary>${texto('Observación','备注')}</summary><input id="trNota" aria-label="${texto('Observación','备注')}" maxlength="500" value="${esc(borrador.nota)}"></details>
        ${borrador.productos.length?principal('enviar',permisos.preparar?texto('Revisar despacho','核对发货'):texto('Enviar al almacén','发送至仓库')):''}`);
      for(const [id,k] of [['trNota','nota'],['trSolicitado','solicitado']])if($(id))$(id).oninput=e=>{borrador[k]=e.target.value;guardar(key,borrador);};
    }
    function editar(p,i){
      pagina='editar';indice=i;producto={...p};
      const a=ajustes[i]||{};
      const empaques=p.factor>1&&p.unidad!=='unidad'&&(!enDespacho||cantidades[i]%p.factor===0);
      const cantidad=enDespacho?cantidades[i]/(empaques?p.factor:1):p.cantidad;
      const max=enDespacho?total(p):99999;
      pantalla(enDespacho?texto('Cantidad a entregar','交付数量'):texto('Producto','商品'),`
        <div><strong>${esc(p.nombre)}</strong><small>${esc(p.codigo)}</small></div>
        ${enDespacho?`<span>${texto('Solicitado','申请')}: ${p.cantidad} ${unidad(p.unidad,p.cantidad)}</span>`:''}
        ${p.factor>1?`<div class="row units">${boton('unidad:empaque',texto('Empaque','包')+' × '+Number(p.factor))}${boton('unidad:unidad',texto('Unidad','单件'))}</div>`:`<small>${texto('Unidades','单件')}</small>`}
        <div><label for="trCantidad">${texto('Cantidad','数量')}</label><span class="row step">${boton('menos','−')}
          <input id="trCantidad" type="number" inputmode="numeric" min="${enDespacho?0:1}" max="${max}" required value="${cantidad}">${boton('masUno','+')}</span></div>
        <output id="trTotal"></output>
        ${enDespacho?`${boton('cero',texto('Sin existencia','无库存'))}
          <div id="trDiferencia" class="ajuste"><label>${texto('Motivo del faltante','缺货原因')}
          <select id="trMotivo"><option value="">${texto('Seleccionar','请选择')}</option>${Object.entries(motivos).map(([k,m])=>`<option value="${k}" ${a.motivo===k?'selected':''}>${texto(...m)}</option>`).join('')}</select></label>
          <label>${texto('Observación','备注')}<input maxlength="500" id="trObservacion" value="${esc(a.nota)}"></label></div>
          ${saldos[p.codigo]?`<label>${texto('Unidades tomadas del resguardo de piso','使用卖场暂存数量')} (${saldos[p.codigo]})<input type="number" id="trPiso" min="0" max="${saldos[p.codigo]}" value="${Number(a.piso||0)}"></label>`:''}`:i>=0?boton('quitar',texto('Quitar producto','删除商品'),'error'):''}
        <div class="row">${volver()}${boton('guardar',i<0?texto('Agregar','添加'):texto('Guardar','保存'),'primary')}</div>`);
      $('trCantidad').oninput=recalcular;
      marcarUnidad(empaques?'empaque':'unidad');
    }
    function recalcular(){
      const f=producto.unidad==='unidad'?1:producto.factor;
      const n=$('trCantidad').valueAsNumber*f;
      $('trTotal').textContent=Number.isFinite(n)?`${n} ${unidad('unidad',n)}`:'';
      if(enDespacho){
        const limite=total(pedido.productos[indice]);
        $('trCantidad').max=Math.floor(limite/f);
        $('trDiferencia').hidden=n>=limite;
      }
      return n;
    }
    function marcarUnidad(u){
      producto.unidad=u;
      recalcular();
      for(const b of vista.querySelectorAll('.units button'))b.setAttribute('aria-pressed',b.dataset.tr==='unidad:'+u);
    }
    function modificar(quitar=false){
      const campo=$('trCantidad');
      if(!quitar&&!campo.checkValidity())throw {local:campo.validationMessage};
      if(enDespacho){
        const n=recalcular(),piso=$('trPiso')?.valueAsNumber||0;
        const ajuste={piso};
        if(n<total(pedido.productos[indice])){
          ajuste.motivo=$('trMotivo').value;ajuste.nota=$('trObservacion').value.trim();
          if(!ajuste.motivo||ajuste.motivo==='otro'&&!ajuste.nota)throw Error('motivo');
        }
        if(piso>n||$('trPiso')&&!$('trPiso').checkValidity())throw Error('saldo');
        cantidades[indice]=n;ajustes[indice]=ajuste;
        guardar(claveEntrega(),{cantidades,ajustes});detalle();return;
      }
      const items=borrador.productos.slice();
      if(indice>=0)items.splice(indice,1);
      if(!quitar){
        producto.cantidad=campo.valueAsNumber;
        const otro=items.find(x=>x.codigo===producto.codigo&&x.unidad===producto.unidad);
        if(otro){
          if(otro.cantidad+producto.cantidad>99999)throw {local:texto('La cantidad total supera 99999.','总数超过99999。')};
          otro.cantidad+=producto.cantidad;
        }else items.splice(indice<0?items.length:indice,0,producto);
        guardar(key+'.'+producto.codigo,producto.unidad);
      }
      borrador={...borrador,clave:crypto.randomUUID(),productos:items};
      guardar(key,borrador);carrito();
    }
    async function buscar(codigo){
      const v=version, actual=epoch;
      let r=await pedir(codigo,actual);comprobar(v);
      if(r.estado==='no_encontrado')for(const alt of variantes(codigo)){
        r=await pedir(alt,actual);comprobar(v);if(r.estado!=='no_encontrado')break;
      }
      if(r.estado!=='lista')throw {local:t(r.estado==='no_encontrado'?'notFound':'noReply')};
      const c=String(r.datos.codigo||codigo);
      if(enDespacho){
        const coincide=pedido.productos.filter(p=>p.codigo===c);
        if(!coincide.length)throw {local:texto('Este producto no pertenece al pedido.','此商品不在订单中。')};
        return texto('Verificado: ','已核对：')+coincide[0].nombre+' · '+coincide.map(p=>`${p.cantidad} ${unidad(p.unidad,p.cantidad)}`).join(', ');
      }
      if(borrador.productos.length>=200)throw {local:texto('Máximo 200 productos por solicitud.','每单最多200项。')};
      const {factor}=await llamar('factor',{codigo:c});comprobar(v);
      const u=factor>1&&leer(key+'.'+c,'empaque')!=='unidad'?'empaque':'unidad';
      editar({codigo:c,nombre:r.datos.nombre,unidad:u,factor,cantidad:1},-1);
    }
    const claveEntrega=()=>`${key}.entrega.${pedido.id}.${pedido.revision}`;
    async function mostrar(p){
      const v=version;
      saldos=permisos.preparar&&!p.terminado?await llamar('saldos'):{};comprobar(v);
      pedido=p;
      enDespacho=permisos.preparar&&p.preparador===uid&&p.estado==='preparando';
      const copia=enDespacho&&leer(claveEntrega(),null);
      cantidades=p.cantidades||copia?.cantidades||p.productos.map(total);
      ajustes=p.ajustes||copia?.ajustes||p.productos.map(()=>({}));
      detalle();
    }
    function detalle(){
      pagina='detalle';const p=pedido;
      const pendiente=p.estado==='pendiente';
      const cancelar=!p.terminado&&(permisos.supervisar||(pendiente&&p.solicitante===uid));
      pantalla(`${texto('Solicitud','申请')} #${p.id}`,`
        <div class="row">${volver()}${enDespacho?boton('cam',texto('Verificar código','扫码核对')):''}
        ${!p.terminado&&permisos.supervisar?boton('personal',texto('Asignar','分配')):''}</div>
        ${camara()}<div><b>${esc(p.nombre)}</b><small>${estado(p.estado)} ${esc(p.encargado)} · ${fecha(p.creado)}</small>
        ${p.nota?`<p>${esc(p.nota)}</p>`:''}
        ${p.iniciado?`<small>${texto('Inicio','开始')}: ${fecha(p.iniciado)}</small>`:''}
        ${p.terminado?`<small>${texto('Cierre','结束')}: ${fecha(p.terminado)}</small>`:''}</div>
        ${enDespacho?`<small>${texto('Toca un producto solo si cambia la cantidad.','仅在数量有变化时点选商品。')}</small>`:''}
        <div>${p.productos.map((x,i)=>linea(x,i,cantidades[i],enDespacho)).join('')}</div>
        ${cancelar?boton('cancelar',texto('Cancelar solicitud','取消申请'),'error'):''}
        ${enDespacho?principal('entregar',cantidades.some(Boolean)?texto('Confirmar entrega','确认交付'):texto('Confirmar sin existencia','确认无库存')):
          pendiente&&permisos.preparar?principal('tomar:'+p.id,texto('Tomar pedido','接单')):''}`);
    }
    async function accion(a,arg){
      const v=version;
      if(a==='panel')return abrirPanel(arg);
      if(a==='filtro'){filtro=arg;$('trLista').innerHTML=contenido();return;}
      if(a==='crear'){
        for(const p of borrador?.productos||[]){
          if(p.unidad!=='unidad'&&!p.factor){
            const r=await llamar('factor',{codigo:p.codigo});comprobar(v);
            p.factor=r.factor;
          }
        }
        return carrito();
      }
      if(a==='volver'){
        if(pagina==='editar')return enDespacho?detalle():carrito();
        if(pagina==='personal')return detalle();
        return lista();
      }
      if(a==='historia'){historial=!historial;return lista();}
      if(a==='lista'||a==='mas')return lista(a==='mas');
      if(a==='enviar'){
        if(permisos.preparar&&!borrador.solicitado?.trim())throw {local:texto('Indica quién solicitó el despacho.','请填写申请人。')};
        const p=await llamar(permisos.preparar?'directo':a,borrador);comprobar(v);
        guardar(key,null);borrador=null;pagina='enviada';
        if(permisos.preparar)return mostrar(p);
        pantalla(texto(`Solicitud #${p.id} enviada`,`申请 #${p.id} 已发送`),`${permisos.administrador?'':`<strong>${texto('Espera en el pasillo de servicio.','请在服务通道等候。')}</strong>`}${boton('cerrar',texto('Cerrar','关闭'),'primary')}`);
        return;
      }
      if(a==='cerrar')return dlg.close();
      if(a==='editar')return editar((enDespacho?pedido:borrador).productos[arg],Number(arg));
      if(a==='unidad')return marcarUnidad(arg);
      if(a==='menos'||a==='masUno'){if(a==='menos')$('trCantidad').stepDown();else $('trCantidad').stepUp();recalcular();return;}
      if(a==='cero'){$('trCantidad').value='0';$('trMotivo').value='agotado';if($('trPiso'))$('trPiso').value=0;}
      if(['guardar','quitar','cero'].includes(a))return modificar(a==='quitar');
      if(a==='ver'||a==='tomar'){
        const p=pedido||filas.find(x=>x.id===Number(arg));
        const r=await llamar(a==='ver'?'detalle':a,{id:p.id,revision:p.revision});comprobar(v);return mostrar(r);
      }
      if(a==='personal'){
        const gente=await llamar(a);comprobar(v);pagina='personal';
        pantalla(texto('Asignar pedido','分配订单'),volver()+gente.map(p=>boton('asignar:'+p.id,esc(p.nombre))).join(''));return;
      }
      if(a==='cancelar'&&!confirm(texto('¿Cancelar esta solicitud?','取消此申请？')))return;
      if(['entregar','asignar','cancelar'].includes(a)){
        const r=await llamar(a,{id:pedido.id,revision:pedido.revision,usuario:arg,cantidades,ajustes});comprobar(v);
        guardar(claveEntrega(),null);
        await lista();return `#${r.id} · ${estado(r.estado)} ${r.encargado||''}`;
      }
    }
    vista.onsubmit=e=>{e.preventDefault();const c=$('trCodigo').value.trim();if(c)ejecutar(()=>buscar(c));};
    vista.onclick=e=>{
      const control=e.target.closest('[data-tr]');if(!control||ocupado)return;
      const [a,arg]=control.dataset.tr.split(':');
      if(a.startsWith('op-'))return ejecutar(()=>panel.accion(a.slice(3),arg));
      if(['unidad','menos','masUno'].includes(a)){accion(a,arg);return;}
      if(a==='cam'){
        if(lectorExterno){stopCam();return;}
        const video=$('trVideo');video.hidden=false;mensaje();
        startCam({video,codigo:c=>{if(video.isConnected)ejecutar(()=>buscar(c));},error:s=>{if(video.isConnected)mensaje(s,true);}});
      }else ejecutar(()=>accion(a,arg));
    };
    return api;
  }
  if(user)sesion(user);
})();
