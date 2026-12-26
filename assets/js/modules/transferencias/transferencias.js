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
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = 'assets/css/components/transferencias.css';
  document.head.append(css);
  const unidades = {empaque:['empaques','包'],unidad:['unidades','件'],caja:['cajas','箱'],bulto:['bultos','大包'],display:['displays','展示盒'],paquete:['paquetes','包']};
  const total=p=>p.cantidad*(p.unidad==='unidad'?1:p.factor||1);
  const motivos={insuficiente:['Existencia insuficiente','库存不足'],agotado:['Sin existencia','无库存'],no_localizado:['No localizado','未找到'],averiado:['Mercancía averiada','商品损坏'],otro:['Otro motivo','其他原因']};
  const unidad = (u,n) => texto(n===1 ? u : unidades[u][0],unidades[u][1]);
  const estado = e => ({pendiente:texto('Pendiente','待处理'),preparando:texto('En preparación','备货中'),
    entregado:texto('Entregado','已交付'),agotado:texto('Sin existencia','无库存'),cancelado:texto('Cancelado','已取消')})[e];
  const boton = (accion, label, clase='') => `<button type="button" data-tr="${accion}" class="${clase}">${label}</button>`;
  const menuInferior=document.querySelector('#app > nav');
  if(menuInferior&&window.ResizeObserver)new ResizeObserver(()=>{
    $('tab-transfer').style.setProperty('--trNav',menuInferior.offsetHeight+'px');
  }).observe(menuInferior);
  const iconosCola={
    'calendar-clock':'<path d="M16 2v3"/><path d="M17 15.5v1.7l1 .625"/><path d="M21 8.936V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.935"/><path d="M3 9h9.873"/><path d="M8 2v3"/><circle cx="17" cy="17" r="5"/>',
    'arrow-left':'<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    scan:'<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>',
    'refresh-cw':'<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    groceries:'<path d="M10 15h4"/><path d="M19.424 11.095a2.5 2.5 0 0 0 .471-2.309 2 2 0 0 0 .424-3.286 2 2 0 0 0-2.143-3.322 2 2 0 0 0-.676.502 2 2 0 0 0-3.287.424 2.5 2.5 0 0 0-3.189 2.06A3 3 0 0 0 12 11l4-4"/><path d="M4 12.006A1 1 0 0 1 4.994 11H19a1 1 0 0 1 1 1v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M7 11a4 4 0 0 1-4-4V5a1 1 0 0 1 1-1h2a4 4 0 0 1 3.584 2.222"/>'
  };
  const iconoCola=nombre=>`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#32d627" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-${nombre} preview-icon" aria-hidden="true">${iconosCola[nombre]}</svg>`;
  const botonIcono=(accion,nombre,icono)=>`<button type="button" class="trIconoAccion" data-tr="${accion}" aria-label="${nombre}" title="${nombre}">${icono}</button>`;
  const actualizar=accion=>botonIcono(accion,texto('Actualizar','刷新'),iconoCola('refresh-cw'));
  const principal = (accion,label) => `<div class="foot">${boton(accion,label,'primary')}</div>`;
  const volver = () => `<button type="button" data-tr="volver" class="trVolver" aria-label="${texto('Volver','返回')}">${iconoCola('arrow-left')}</button>`;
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
    if($('trSolicitudesCount'))window.hgAvisosTransfer?.pintar();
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
    let ajustes=[],saldos={},filtro='pendiente',panel,notaEntrega='';
    let historial=false, filas=[], pagina='cola', ocupado=false, timer, version=0;
    const api={uid,abrir,visible:false,preparar:false,limpiar};
    const listo=Promise.resolve(perfilTransfer).then(p=>{
      if(!vigente()||p?.id!==uid)return;
      permisos=p;
      api.visible=!p.preparar&&(p.administrador||p.supervisar);
      api.preparar=p.preparar;
      entrada.hidden=!api.visible;
      $('pushFilaTransferencias').hidden=!p.preparar;
      panel=window.hgPanelTransfer({permisos,uid,texto,boton,botonIcono,actualizar,principal,fecha,pantalla,vista,llamar,ejecutar,lista,validar:()=>{const v=version;return ()=>comprobar(v);}});
      if(p.preparar)queueMicrotask(()=>abrir(false));
    }).catch(e=>console.warn('Transferencias:',e.message));

    function limpiar(){
      ++version;clearInterval(timer);
      if(lectorExterno)stopCam();
      $('trDetalleEmpleado')?.close();
      vista.replaceChildren();mensaje();ocupado=false;vista.inert=false;dlg.removeAttribute('aria-busy');$('hgTransferClose').disabled=false;
    }
    dlg.onclose=()=>{if(!dlg.open)limpiar();};
    dlg.oncancel=e=>{if(ocupado||permisos.preparar)e.preventDefault();};
    async function abrir(navegar=true){
      await listo;
      if(!vigente()||!permisos||(!api.visible&&!api.preparar))return;
      if(navegar&&api.preparar&&activeTab!=='transfer')selectTab('transfer');
      if(dlg.open){if(pagina==='cola'&&!ocupado)ejecutar(()=>lista());return;}
      await stopCam();
      if(!vigente()||dlg.open)return;
      if(permisos.administrador){
        pagina='panel';
        panel.prepararConsolidado();
      }
      if(api.preparar)dlg.show();else dlg.showModal();
      window.hgAvisosTransfer?.alAbrir();
      historial=false;
      ejecutar(()=>permisos.administrador?panel.abrir('pendientes',true):lista(),permisos.administrador);
      timer=setInterval(()=>{
        if(!document.hidden&&!ocupado&&((pagina==='cola'&&!historial)||api.preparar||pagina==='panel'))refrescar();
      },12000);
    }
    async function ejecutar(fn,lectura=false){
      if(ocupado||!vigente()||!dlg.open)return;
      const v=++version;
      ocupado=true;falloLocal=false;mensaje();dlg.setAttribute('aria-busy','true');
      $('hgTransferClose').disabled=!lectura;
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
        if(vigente()&&v===version){ocupado=false;vista.inert=false;dlg.removeAttribute('aria-busy');$('hgTransferClose').disabled=false;}
      }
    }
    const comprobar=v=>{if(!vigente()||v!==version||!dlg.open)throw Error('sesión');};
    async function refrescar(){
      const v=version;
      try{
        if(pagina==='panel'&&!api.preparar){await panel.refrescar();return;}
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
      if(permisos.administrador&&!historial)window.hgAvisosTransfer?.vistas(rows);
      if(permisos.preparar)$('trBadge').textContent=rows.filter(p=>p.estado==='pendiente'||p.preparador===uid).length||'';
    }
    function abrirPanel(seccion){pagina='panel';return panel.abrir(seccion);}
    function contenido(){
      const separar=permisos.preparar&&!historial;
      const listaVisible=separar?filas.filter(p=>p.estado===filtro):filas;
      const tabs=separar?`<div class="row tabs trEstados">${['pendiente','preparando'].map(e=>
        `<button type="button" data-tr="filtro:${e}" aria-pressed="${filtro===e}" class="${filtro===e?'activo':''}">
          ${iconoCola(e==='pendiente'?'groceries':'clock')}<span>${e==='pendiente'?texto('Pendientes','待处理'):texto('En curso','备货中')} (${filas.filter(p=>p.estado===e).length})</span>
        </button>`).join('')}</div>`:'';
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
        pantalla(texto('Transferencias','调拨申请'),`<div class="row">
          ${!historial&&permisos.solicitar?boton('crear',borrador?.productos.length?texto('Continuar pedido','继续申请'):texto('Nueva solicitud','新申请'),'primary'):''}
          ${permisos.administrador?boton('panel:solicitudes',texto('Volver a solicitudes','返回申请')):''}</div>
          <div id="trLista"></div><div class="row trAcciones">
            ${actualizar('lista')}
            <button type="button" data-tr="historia" aria-label="${historial?texto('Volver a solicitudes activas','返回当前订单'):texto('Historial','历史')}">${iconoCola(historial?'arrow-left':'calendar-clock')}</button>
          </div>`);
      }
      const nuevas=await llamar(historial?'historial':'cola',mas?{antes:filas.at(-1).terminado}:{});
      comprobar(v);
      filas=filas.concat(nuevas);
      if(!historial){contador(filas);if(!filas.some(p=>p.estado===filtro)&&filas.length)filtro=filas[0].estado;}
      $('trLista').innerHTML=contenido()+(historial&&nuevas.length===40?boton('mas',texto('Ver anteriores','更早记录')):'');
    }
    function barraProducto(p){
      const barra=String(p.codigo_barras??'').trim();
      return barra&&barra!==String(p.codigo)?esc(barra):texto('Sin código de barras','无条码');
    }
    function linea(p,i,cantidad,editable){
      const falta=cantidad!==total(p),a=pagina==='detalle'?ajustes[i]:null;
      const solicitud=`${p.cantidad} ${unidad(p.unidad,p.cantidad)}`;
      const label=`<span>${esc(p.nombre)}<small>${barraProducto(p)}${p.factor>1?' · × '+Number(p.factor):''}</small>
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
        ${borrador.nota?`<label>${texto('Observación del borrador','草稿备注')}<input id="trNota" maxlength="500" value="${esc(borrador.nota)}"></label>`:''}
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
        <div><strong>${esc(p.nombre)}</strong><small>${barraProducto(p)}</small></div>
        ${enDespacho?`<span>${texto('Solicitado','申请')}: ${p.cantidad} ${unidad(p.unidad,p.cantidad)}</span>`:''}
        ${p.factor>1?`<div class="row units">${boton('unidad:empaque',texto('Empaque','包')+' × '+Number(p.factor))}${boton('unidad:unidad',texto('Unidad','单件'))}</div>`:`<small>${texto('Unidades','单件')}</small>`}
        <div><label for="trCantidad">${texto('Cantidad','数量')}</label><span class="row step">${boton('menos','−')}
          <input id="trCantidad" type="number" inputmode="numeric" min="${enDespacho?0:1}" max="${max}" required value="${cantidad}">${boton('masUno','+')}</span></div>
        <output id="trTotal"></output>
        ${enDespacho?`<div id="trDiferencia" class="ajuste"><label>${texto('Motivo del faltante','缺货原因')}
          <select id="trMotivo"><option value="">${texto('Seleccionar','请选择')}</option>${Object.entries(motivos).map(([k,m])=>`<option value="${k}" ${a.motivo===k?'selected':''}>${texto(...m)}</option>`).join('')}</select></label>
          <label>${texto('Observación','备注')}<input maxlength="500" id="trObservacion" placeholder="${texto('Ej.: Solo quedaban 15 unidades en depósito.','例如：仓库只剩15件。')}" value="${esc(a.nota)}"></label></div>
          ${saldos[p.codigo]?`<label>${texto('Unidades tomadas del resguardo de piso','使用卖场暂存数量')} (${saldos[p.codigo]})<input type="number" id="trPiso" min="0" max="${saldos[p.codigo]}" value="${Number(a.piso||0)}"></label>`:''}`:i>=0?boton('quitar',texto('Quitar producto','删除商品'),'error'):''}
        <div class="row">${volver()}${boton('guardar',i<0?texto('Agregar','添加'):texto('Guardar','保存'),'primary')}</div>`);
      $('trCantidad').oninput=actualizarCantidad;
      marcarUnidad(empaques?'empaque':'unidad');
    }
    function actualizarCantidad(){
      const n=recalcular();
      if(!enDespacho)return;
      const motivo=$('trMotivo');
      if(n===0){
        motivo.value='agotado';
        if($('trPiso'))$('trPiso').value=0;
      }else if(n>0&&motivo.value==='agotado'){
        motivo.value='';
      }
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
        guardarEntrega();detalle();return;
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
    const guardarEntrega=()=>guardar(claveEntrega(),{cantidades,ajustes,notaEntrega});
    async function mostrar(p){
      const v=version;
      saldos=permisos.preparar&&!p.terminado?await llamar('saldos'):{};comprobar(v);
      pedido=p;
      enDespacho=permisos.preparar&&p.preparador===uid&&p.estado==='preparando';
      const copia=enDespacho&&leer(claveEntrega(),null);
      notaEntrega=copia?.notaEntrega||'';
      cantidades=p.cantidades||copia?.cantidades||p.productos.map(total);
      ajustes=p.ajustes||copia?.ajustes||p.productos.map(()=>({}));
      detalle();
    }
    function detalle(){
      pagina='detalle';const p=pedido;
      const pendiente=p.estado==='pendiente';
      const cancelar=!p.terminado&&(enDespacho||permisos.supervisar||(pendiente&&p.solicitante===uid));
      pantalla(`${texto('Solicitud','申请')} #${p.id}`,`
        <div class="row">${volver()}${enDespacho?boton('cam',iconoCola('scan')+texto('Comprobar','扫码核对'),'trComprobar'):''}
        ${!p.terminado&&permisos.supervisar?boton('personal',texto('Asignar','分配')):''}</div>
        ${camara()}<div><b>${esc(p.nombre)}</b><small>${estado(p.estado)} ${esc(p.encargado)} · ${fecha(p.creado)}</small>
        ${p.nota?`<p>${esc(p.nota)}</p>`:''}
        ${p.nota_entrega?`<p class="trMotivoTexto">${p.estado==='cancelado'?texto('Motivo de cancelación','取消原因'):texto('Observaciones de Almacén','仓库备注')}: ${esc(p.nota_entrega)}</p>`:''}
        ${p.iniciado?`<small>${texto('Inicio','开始')}: ${fecha(p.iniciado)}</small>`:''}
        ${p.terminado?`<small>${texto('Cierre','结束')}: ${fecha(p.terminado)}</small>`:''}</div>
        ${enDespacho?`<small>${texto('Toca el producto para ajustar la cantidad','点按商品调整数量')}</small>`:''}
        <div>${p.productos.map((x,i)=>linea(x,i,cantidades[i],enDespacho)).join('')}</div>
        ${enDespacho?`<label>${texto('Observaciones (opcional)','备注（选填）')}<textarea id="trNotaEntrega" maxlength="500" rows="2" placeholder="${texto('Ej.: Entregué 6 unidades de un reempaque.','例如：从重新包装的商品中交付了6件。')}">${esc(notaEntrega)}</textarea></label>`:''}
        ${enDespacho?`<div class="trCierre">
          ${boton('entregar',cantidades.some(Boolean)?texto('Confirmar entrega','确认交付'):texto('Confirmar sin existencia','确认无库存'),'primary')}
          ${boton('cancelar',texto('Cancelar pedido','取消订单'),'error')}</div>`:
          (cancelar?boton('cancelar',pendiente?texto('Cancelar solicitud','取消申请'):texto('Cancelar pedido','取消订单'),'error'):'')+
          (pendiente&&permisos.preparar?principal('tomar:'+p.id,texto('Tomar pedido','接单')):'')}`);
      if(enDespacho)$('trNotaEntrega').oninput=e=>{notaEntrega=e.target.value;guardarEntrega();};
    }
    async function accion(a,arg){
      const v=version;
      if(a==='panel')return abrirPanel(arg);
      if(a==='filtro'){filtro=arg;$('trLista').innerHTML=contenido();return;}
      if(a==='crear'){
        if(!permisos.preparar){
          dlg.close();
          selectTab('cart');
          setCartPanel(null);
          return;
        }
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
        if(pagina==='personal'||pagina==='cancelacion')return detalle();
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
      if(a==='menos'||a==='masUno'){if(a==='menos')$('trCantidad').stepDown();else $('trCantidad').stepUp();actualizarCantidad();return;}
      if(a==='guardar'||a==='quitar')return modificar(a==='quitar');
      if(a==='ver'||a==='tomar'){
        const p=pedido||filas.find(x=>x.id===Number(arg));
        const r=await llamar(a==='ver'?'detalle':a,{id:p.id,revision:p.revision});comprobar(v);return mostrar(r);
      }
      if(a==='personal'){
        const gente=await llamar(a);comprobar(v);pagina='personal';
        pantalla(texto('Asignar pedido','分配订单'),volver()+gente.map(p=>boton('asignar:'+p.id,esc(p.nombre))).join(''));return;
      }
      let motivo;
      if(a==='cancelar'&&pedido.estado==='preparando'){
        if(pagina!=='cancelacion'){
          pagina='cancelacion';
          pantalla(texto(`Cancelar pedido #${pedido.id}`,`取消订单 #${pedido.id}`),`
            <strong>${esc(pedido.nombre)}</strong>
            <label>${texto('Motivo de cancelación (obligatorio)','取消原因（必填）')}
              <textarea id="trMotivoCancelacion" required maxlength="500" rows="4"></textarea>
            </label>
            <div class="row">${volver()}${boton('cancelar',texto('Confirmar cancelación','确认取消'),'trCancelar')}</div>`);
          const campo=$('trMotivoCancelacion'),confirmar=vista.querySelector('.trCancelar');
          campo.oninput=()=>{confirmar.disabled=!campo.value.trim();};
          campo.oninput();
          requestAnimationFrame(()=>campo.focus());
          return;
        }
        motivo=$('trMotivoCancelacion').value.trim();
        if(!motivo||motivo.length>500)throw {local:texto('Escribe un motivo de hasta 500 caracteres.','请输入取消原因，最多500字。')};
      }else if(a==='cancelar'&&!confirm(texto('¿Cancelar esta solicitud?','取消此申请？')))return;
      if(['entregar','asignar','cancelar'].includes(a)){
        const r=await llamar(a,{id:pedido.id,revision:pedido.revision,usuario:arg,
          ...(a==='entregar'?{cantidades,ajustes,nota_entrega:notaEntrega.trim()||null}:{}),
          ...(motivo?{motivo}:{})});comprobar(v);
        guardar(claveEntrega(),null);
        await lista();return `#${r.id} · ${estado(r.estado)} ${r.encargado||''}`;
      }
    }
    vista.onsubmit=e=>{e.preventDefault();const c=$('trCodigo').value.trim();if(c)ejecutar(()=>buscar(c));};
    vista.onclick=e=>{
      const control=e.target.closest('[data-tr]');if(!control||ocupado)return;
      const [a,arg]=control.dataset.tr.split(':');
      if(a.startsWith('op-'))return ejecutar(()=>panel.accion(a.slice(3),arg,control));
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
