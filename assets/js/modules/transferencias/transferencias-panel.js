'use strict';
window.hgPanelTransfer = function({permisos,uid,texto:L,boton,botonIcono,actualizar,principal,fecha,pantalla,vista,llamar,ejecutar,validar}) {
  const sistemas=permisos.sistemas;
  const b=(a,label,clase)=>boton('op-'+a,label,clase);
  const botonExcel=()=>botonIcono('op-exportar',L('Exportar a Excel','导出 Excel'),
    '<img src="assets/icons/actions/Excel%2050.png" srcset="assets/icons/actions/Excel%20100.png 2x" width="20" height="20" alt="">');
  const nombres={pendientes:['Artículos','商品'],solicitudes:['Solicitudes','申请'],movimientos:['Por empleados','按员工'],historial:['Historial','历史'],reempaques:['Devoluciones','退回'],devolver:['Registrar reempaque','登记退货']};
  const trazos={
    calendario:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/>',
    buscar:'<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
    pendientes:'<path d="M10 15h4"/><path d="M19.424 11.095a2.5 2.5 0 0 0 .471-2.309 2 2 0 0 0 .424-3.286 2 2 0 0 0-2.143-3.322 2 2 0 0 0-.676.502 2 2 0 0 0-3.287.424 2.5 2.5 0 0 0-3.189 2.06A3 3 0 0 0 12 11l4-4"/><path d="M4 12.006A1 1 0 0 1 4.994 11H19a1 1 0 0 1 1 1v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M7 11a4 4 0 0 1-4-4V5a1 1 0 0 1 1-1h2a4 4 0 0 1 3.584 2.222"/>',
    solicitudes:'<path d="M12 22V12"/><path d="M20.27 18.27 22 20"/><path d="M21 10.498V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.729l7 4a2 2 0 0 0 2 .001l.98-.559"/><path d="M3.29 7 12 12l8.71-5"/><path d="m7.5 4.27 8.997 5.148"/><circle cx="18.5" cy="16.5" r="2.5"/>',
    movimientos:'<path d="M18 21a8 8 0 0 0-16 0"/><circle cx="10" cy="8" r="5"/><path d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3"/>',
    historial:'<path d="M3 11a9 9 0 1 1 3 8M3 5v6h6M12 7v5l3 2"/>'
  };
  const icono=k=>`<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${trazos[k]}</svg>`;
  const etiqueta=k=>icono(k)+L(...nombres[k])+(k==='solicitudes'?'<span class="hg-transfer-count" id="trSolicitudesCount"></span>':'');
  const observacion=p=>p.nota_entrega?`<small>${p.estado==='cancelado'?L('Motivo de cancelación','取消原因'):L('Observaciones de Almacén','仓库备注')}: ${esc(p.nota_entrega)}</small>`:'';
  const estados={preparacion:['En preparación','准备中'],proceso:['En proceso','处理中'],liquidada:['Liquidada','已结算'],anulada:['Anulada','已取消']};
  const eventos={crear_tanda:['Creada','新建'],asumir:['Reasignada','接手'],proceso:estados.proceso,liquidar:estados.liquidada,anular:estados.anulada};
  const rutas=[L('02 Depósito → 01 Piso de Venta','02 仓库 → 01 卖场'),L('01 Piso de Venta → 02 Depósito','01 卖场 → 02 仓库')];
  const ruta=i=>rutas[Number(!!i)];
  const estado=t=>L(...estados[t.estado]);
  const vacio=()=>`<small>${L('Sin registros para esta selección.','没有匹配记录。')}</small>`;
  const medida=p=>p.factor&&p.total%p.factor===0?p.factor:1;
  const hoy=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas'}).format(new Date());
  let dia=hoy();
  let seccion,filas=[],activas=[],devoluciones,inversa=false,lote,grupos=[],clave,orden='codigo',signo=1;
  const encabezado=()=>permisos.preparar?boton('lista',L('Volver a solicitudes','返回订单')):
    seccion==='reempaques'?boton('panel:movimientos',L('Volver','返回')):
    `<div class="row tabs trTabs">${['pendientes','solicitudes','movimientos','historial'].map(k=>boton('panel:'+k,etiqueta(k),k===seccion?'activo':'')).join('')}</div>`;
  const buscador=()=>`<div class="trSearch"><button type="button" id="trLupa" aria-label="${L('Buscar','搜索')}" aria-controls="trFiltro" aria-expanded="false">${icono('buscar')}</button>
    <input hidden type="search" id="trFiltro" aria-label="${L('Buscar','搜索')}" placeholder="${seccion==='historial'&&!lote?L('Número o responsable','编号或负责人'):L('Producto, código o persona','商品、编码或姓名')}"></div>`;
  function abrirBuscador(abierto){
    const input=$('trFiltro'),btn=$('trLupa');
    input.hidden=!abierto;
    btn.setAttribute('aria-expanded',String(abierto));
    btn.parentElement.classList.toggle('abierto',abierto);
    const valor=input.value.trim();
    btn.classList.toggle('filtrado',!!valor);
    btn.title=abierto?L('Ocultar búsqueda','收起搜索'):valor?L('Filtro: ','筛选：')+valor:L('Buscar','搜索');
    btn.setAttribute('aria-label',btn.title);
  }
  function selectorFecha(){
    const titulo=L('Fecha: '+dia.split('-').reverse().join('/'),'日期：'+dia);
    return `<div class="trDate"><button type="button" id="trCalendario" class="${dia===hoy()?'':'filtrado'}" title="${titulo}" aria-label="${titulo}" aria-controls="trFecha" aria-expanded="false">${icono('calendario')}</button>
      <input hidden type="date" aria-label="${L('Fecha','日期')}" value="${dia}" id="trFecha"></div>`;
  }
  const acciones=()=>`<div class="row trTools">${seccion==='movimientos'?selectorEmpleado():''}${selectorFecha()}${buscador()}${actualizar('op-actualizar')}</div>`;
  function motivoAjuste(ajuste){
    const motivos={insuficiente:L('Existencia insuficiente','库存不足'),agotado:L('Sin existencia','无库存'),no_localizado:L('No localizado','未找到'),averiado:L('Mercancía averiada','商品损坏'),otro:L('Otro motivo','其他原因')};
    return [motivos[ajuste.motivo],ajuste.nota].filter(Boolean).join(' · ');
  }
  function detalleMov(m){
    const ajuste=m.ajuste||{};
    return `<small>${fecha(m.creado)} · ${m.directo?L('Despacho directo','直接发货'):L('Pasillero','理货员')}: ${esc(m.solicitante)} · ${L('Almacén','仓库')}: ${esc(m.encargado)}</small>
      ${m.solicitado?`<small>${L('Solicitado','申请数量')}: ${m.solicitado.cantidad} ${m.solicitado.unidad==='unidad'?L('ud.','件'):L('emp.','包')+' × '+(m.solicitado.factor||'?')}</small>`:''}
      ${m.nota?`<small>${esc(m.nota)}</small>`:''}
      ${observacion(m)}
      ${ajuste.motivo?`<small class="late">${L('Faltante','缺货')}: ${esc(motivoAjuste(ajuste))}</small>`:''}
      ${m.de_piso?`<small>${L('Del resguardo','暂存')}: ${m.de_piso} · ${(m.resguardos||[]).map(id=>'#'+id).join(', ')}</small>`:''}
      ${b('original:'+m.pedido,L('Solicitud','申请')+' #'+m.pedido,'trLink')}<div class="trOriginal"></div>`;
  }
  function agrupar(movs){
    const mapa=new Map();
    for(const m of movs){
      let g=mapa.get(m.codigo);
      if(!g){g={codigo:m.codigo,nombre:m.nombre,factor:m.factor,total:0,movimientos:[]};mapa.set(m.codigo,g);}
      if(g.factor!==m.factor)g.factor=null;
      g.total+=m.neto;g.movimientos.push(m);
    }
    return [...mapa.values()].sort((a,b)=>a.codigo.localeCompare(b.codigo));
  }
  const editable=()=>sistemas&&lote&&!lote.cerrado&&lote.operador===uid;
  const solicitudes=()=>seccion==='solicitudes'&&!lote;
  const campos=()=>[L('Código artículo','商品编码'),L('Descripción','商品'),L('Unidad de medida','规格'),L('Cantidad','数量'),L('Total uds.','总件数')];
  const esTabla=()=>!lote&&['pendientes','solicitudes'].includes(seccion);
  function tabla(){
    const pedidos=solicitudes(),seleccion=sistemas&&!lote&&!pedidos, camposTabla=campos();
    if(pedidos)camposTabla.push(L('Estado','状态'));
    return `<div class="trScroll trSheet ${pedidos?'trOrders':''}" tabindex="0"><div class="posline cab" data-orden="${L('Ordenar por','排序')}">
      ${['codigo','nombre'].map((k,i)=>b('orden:'+k,camposTabla[i]+(orden===k?(signo===1?' ↑':' ↓'):''),'trLink')).join('')}
      ${pedidos?`<small>${L('Pasillero','理货员')}</small>`:''}
      ${camposTabla.slice(2).map(s=>`<small>${s}</small>`).join('')}</div><div id="trRows">`+grupos.map((g,i)=>{
      const f=pedidos?g.factor:medida(g), marcado=lote?.marcados?.includes(i);
      const cantidad=pedidos?g.cantidad:g.factor?g.total/f:null;
      const check=seleccion?`data-grupo="${i}" ${g.factor?'checked':'disabled'}`:`data-marca="${i}" ${marcado?'checked':''}`;
      return `<div class="posline ${marcado?'transcrito':''}" data-index="${i}" data-producto="${esc(g.codigo)}">
        <div class="trCode">${seleccion||editable()?`<label><input type="checkbox" ${check} aria-label="${seleccion?L('Seleccionar','选择'):L('Transcrito','已录入')} ${esc(g.nombre)}"></label>`:''}
        ${b('copiar:'+i,esc(g.codigo),'codigo trLink')}</div>
        <details><summary>${esc(g.nombre)}</summary>
        ${pedidos?`<small>${L('Solicitud','申请')} #${g.pedido} · ${fecha(g.creado)}${g.encargado?' · '+L('Almacén','仓库')+': '+esc(g.encargado):''}</small>`:
          g.movimientos.map(m=>`<div class="trSource"><b>${m.neto??m.unidades} ${L('uds.','件')}</b>${detalleMov({...m,...lote?.origenes?.[m.id]})}</div>`).join('')}</details>
        ${pedidos?`<span class="trSolicitante">${esc(g.solicitante)}${g.directo?`<small>${L('Despacho directo','直接发货')}</small>`:''}</span>`:''}
        ${[f,pedidos?g.cantidad:g.total/f,g.total].map((n,j)=>`<strong><small class="movil">${camposTabla[j+2]}</small>${j===0&&g.factor?`<span>${n} - ${L('Unidad','件')}</span>`:n==null||(!g.factor&&!pedidos&&j<2)?'?':n}</strong>`).join('')}
        ${pedidos?`<span class="trEstadoPedido">${g.estado==='pendiente'?L('Pendiente','待处理'):L('Preparando','备货中')}</span>`:''}
        <div class="trMedidaMovil">${g.factor&&f>1&&cantidad!=null?`<span>${cantidad} × ${f}</span>`:''}<b>${g.total??'—'} ${L(g.total===1?'ud.':'uds.','件')}</b></div>
        ${!g.factor?`<small class="error">${L('Verificar equivalencia','需核对规格')}</small>`:''}</div>`;
    }).join('')+`</div><p class="trSinFilas">${L('No hay artículos para mostrar.','暂无商品。')}</p></div><div class="row trTotals"><b id="trTotal" aria-live="polite"></b>${lote?botonExcel():''}</div>`;
  }
  const visibles=()=>[...vista.querySelectorAll('[data-index]:not([hidden])')];
  const elegidos=()=>visibles().filter(row=>!row.querySelector('[data-grupo]')||row.querySelector('[data-grupo]:checked'));
  function resumen(inicial=false){
    if(!$('trTotal'))return;
    const rows=elegidos(),items=rows.map(row=>grupos[row.dataset.index]);
    const total=items.some(g=>g.total==null)?'?':items.reduce((n,g)=>n+g.total,0);
    const cantidad=new Set(items.map(g=>g.codigo)).size;
    $('trTotal').innerHTML=`<span>${L('Cantidad de unidades','总件数')}: ${inicial===true?'—':total}</span><span>${L('Total artículos','商品种类')}: ${inicial===true?'—':cantidad}</span>`+
      (editable()?`<span>${lote.marcados.length}/${grupos.length} ${L(grupos.length===1?'transcrito':'transcritos','已录入')}</span>`:'');
    const excel=vista.querySelector('[data-tr="op-exportar"]');
    if(excel)excel.disabled=!rows.length;
    const registrar=vista.querySelector('[data-tr="op-registrar"]');
    if(registrar)registrar.disabled=!rows.length;
    const todos=$('trTodos');
    if(todos){
      todos.disabled=!visibles().length;
      todos.checked=rows.length>0&&rows.length===visibles().filter(row=>row.querySelector('[data-grupo]:enabled')).length;
      todos.indeterminate=rows.length>0&&!todos.checked;
    }
  }
  function ordenar(){
    if(!$('trRows'))return;
    const rows=[...$('trRows').children];
    rows.sort((a,b)=>signo*grupos[a.dataset.index][orden].localeCompare(grupos[b.dataset.index][orden]));
    $('trRows').append(...rows);
    vista.querySelectorAll('.cab button').forEach((btn,i)=>{
      btn.setAttribute('aria-pressed',String(btn.dataset.tr==='op-orden:'+orden));
      btn.textContent=campos()[i]+(btn.dataset.tr==='op-orden:'+orden?(signo===1?' ↑':' ↓'):'');
    });
  }
  function documento(t){
    return `<div class="line">${b('tanda:'+t.id,`<span>${t.posline?'Posline #'+esc(t.posline):L('Transferencia','调拨')+' #'+t.id} · ${esc(t.responsable)}
      <small>${ruta(t.inversa)} · ${fecha(t.cerrado||t.creado)}</small></span><b class="qty">${!t.cerrado&&t.operador===uid?L('Continuar','继续'):estado(t)}</b>`,'item')}</div>`;
  }
  function pendientes(){
    if(solicitudes()){
      grupos=filas.flatMap(({productos,...p})=>productos.map(x=>{
        const factor=x.unidad==='unidad'?1:x.factor;
        return {...p,codigo:x.codigo,nombre:x.nombre,cantidad:x.cantidad,factor,total:factor?factor*x.cantidad:null,movimientos:[p]};
      }));
      return `<div id="trResultados">${tabla()}</div><div class="row trSubmit">${buscador()}${actualizar('op-actualizar')}${boton('lista',L('Gestionar solicitudes','管理申请'))}</div>`;
    }
    const hayInversas=filas.some(m=>m.origen),haySalidas=filas.some(m=>!m.origen);
    if(!hayInversas||!haySalidas)inversa=hayInversas;
    grupos=agrupar(filas.filter(m=>!!m.origen===inversa));
    return (hayInversas?`<div class="row"><strong>${ruta(inversa)}</strong>${haySalidas?b('sentido',ruta(!inversa)):''}</div>`:'')+
      `<div id="trResultados">${tabla()}</div><div class="row trSubmit">
        ${sistemas?`<label><input type="checkbox" id="trTodos" checked>${L('Todos','全选')}</label>`:''}
        ${buscador()}${actualizar('op-actualizar')}${botonExcel()}
        ${sistemas?b('registrar',L('Registrar transferencia','登记调拨'),'primary'):''}</div>`+
      (activas.length?`<section><strong>${L('En curso','处理中')}</strong>${activas.map(documento).join('')}</section>`:'');
  }
  function registro(m){
    const tipo=m.origen?L('Reempaque','退回'):L('Salida','出库');
    const destino=m.decision==='piso'?L(`Piso de Venta · ${m.saldo} en resguardo`,`卖场暂存 ${m.saldo}`):m.decision==='inversa'?ruta(true):m.decision==='ajuste'?L('Salida ajustada','已调整出库'):L('Pendiente de Sistemas','待系统处理');
    const devolver=seccion==='devolver';
    return `<div class="line"><div><strong>${esc(m.nombre)}</strong> · ${esc(m.codigo)}<small>${tipo} #${m.id} · ${m.unidades} ${L('unidades','件')}${m.factor>1&&m.unidades%m.factor===0?` · ${m.unidades/m.factor} ${L('emp.','包')} × ${m.factor}`:''}</small>
      ${detalleMov(m)}${m.origen?`<small>${esc(m.responsable)} · ${destino}</small>`:''}
      ${m.tanda?b('tanda:'+m.tanda,`${m.posline?'Posline #'+esc(m.posline):L('Transferencia','调拨')+' #'+m.tanda} · ${esc(m.operador)}`,'trLink'):''}</div>
      ${devolver?b('devolver:'+m.id,L(`Devolver hasta ${m.unidades-m.devuelto} uds.`,`可退 ${m.unidades-m.devuelto} 件`)):''}
      ${seccion==='reempaques'&&sistemas&&!m.decision?`<div class="row">${b('piso:'+m.id,L('Mantener en piso','保留在卖场'))}
        ${m.tanda_original==null&&m.disponible>=m.unidades?b('ajuste:'+m.id,L('Ajustar pendiente','调整待录入')):''}
        ${m.estado_original==='liquidada'||m.disponible===0?b('inversa:'+m.id,L('Piso a Depósito','退回仓库')):''}</div>`:''}
      ${m.saldo?`<small class="late">${L('Identificar con marcador: PISO DE VENTA','标记为 PISO DE VENTA')}</small>`:''}</div>`;
  }
  let porAlmacen=false,jornada=[];
  const hora=valor=>new Date(valor).toLocaleTimeString(L('es-VE','zh-CN'),{timeZone:'America/Caracas',hour:'2-digit',minute:'2-digit'});
  const estadoPedido=e=>({
    pendiente:L('Pendiente','待处理'),preparando:L('En preparación','备货中'),entregado:L('Entregada','已交付'),
    agotado:L('Sin existencia','无库存'),cancelado:L('Cancelada','已取消')
  })[e];
  function selectorEmpleado(){
    return `<div class="trPeople" role="group" aria-label="${L(...nombres.movimientos)}">
      <button type="button" data-persona="pasillero" aria-pressed="${!porAlmacen}">${L('Pasillero','理货员')}</button>
      <button type="button" data-persona="almacen" aria-pressed="${porAlmacen}">${L('Almacén','仓库')}</button>
      </div>`;
  }
  function pedidosEmpleado(){
    if(lote){
      const pedidos=new Map();
      for(const g of lote.detalle)for(const m of g.movimientos){
        const origen=lote.origenes[m.id];
        if(!pedidos.has(m.pedido))pedidos.set(m.pedido,{...origen,pedido:m.pedido,momento:origen.creado,items:[]});
        pedidos.get(m.pedido).items.push({codigo:g.codigo,nombre:g.nombre,entregado:m.unidades});
      }
      return [...pedidos.values()];
    }
    const salidas=new Map(filas.filter(m=>!m.origen).map(m=>[`${m.pedido}:${m.linea}`,m]));
    return jornada.filter(p=>porAlmacen?p.almacen_hoy&&p.almacen_id:p.enviado_hoy).map(p=>({
      ...p,momento:porAlmacen?p.actividad:p.creado,
      items:p.productos.map((x,i)=>{
        const f=x.unidad==='unidad'?1:x.factor;
        const cantidad=p.cantidades?.[i];
        const entregado=cantidad==null?0:p.por_unidades?cantidad:f?cantidad*f:null;
        const mov=salidas.get(`${p.pedido}:${i}`);
        return {codigo:x.codigo,nombre:x.nombre,solicitado:f?x.cantidad*f:null,entregado,ajuste:p.ajustes?.[i],mov};
      })
    }));
  }
  const suma=(a,b)=>a==null||b==null?null:a+b;
  function consolidar(items){
    const mapa=new Map();
    for(const x of items){
      const actual=mapa.get(x.codigo)||{codigo:x.codigo,nombre:x.nombre,solicitado:0,entregado:0};
      actual.solicitado=suma(actual.solicitado,x.solicitado);
      actual.entregado=suma(actual.entregado,x.entregado);
      mapa.set(x.codigo,actual);
    }
    return [...mapa.values()].sort((a,b)=>a.codigo.localeCompare(b.codigo));
  }
  const unidadesDia=items=>items.reduce((n,x)=>suma(n,x.entregado),0)??'—';
  function empleados(){
    const q=$('trFiltro').value.trim().toLowerCase();
    const mapa=new Map();
    for(const p of pedidosEmpleado()){
      const nombre=porAlmacen?p.encargado:p.solicitante;
      const directo=!porAlmacen&&p.directo;
      const id=directo?'directo:'+nombre:porAlmacen?p.almacen_id:p.pasillero_id;
      if(!mapa.has(id))mapa.set(id,{nombre,directo,pedidos:[]});
      mapa.get(id).pedidos.push(p);
    }
    const lista=[...mapa.values()].filter(e=>e.nombre.toLowerCase().includes(q)||
      e.pedidos.some(p=>p.items.some(x=>[x.codigo,x.nombre].join(' ').toLowerCase().includes(q))));
    lista.sort((a,b)=>a.nombre.localeCompare(b.nombre));
    const tarjetas=lista.map(({nombre,directo,pedidos},i)=>{
      pedidos.sort((a,b)=>Date.parse(b.momento)-Date.parse(a.momento)||b.pedido-a.pedido);
      const items=consolidar(pedidos.flatMap(p=>p.items));
      const ultima=porAlmacen?L('Última actividad','最近操作'):L('Última solicitud','最近申请');
      return `<button type="button" class="trPerson" data-persona-id="${i}" aria-haspopup="dialog">
        <strong>${esc(nombre)}</strong>
        <span>${pedidos.length} ${L(pedidos.length===1?'solicitud':'solicitudes','份申请')} · ${items.length} ${L(items.length===1?'artículo':'artículos','项商品')}</span>
        <span><b>${unidadesDia(items)}</b> ${lote?L('uds. registradas','登记件数'):L('uds. entregadas','已交付件数')}</span>
        <small>${directo?L('Despacho directo','直接发货')+' · ':''}${ultima}: ${hora(pedidos[0].momento)}</small></button>`;
    }).join('');
    const retornos=lote?[]:filas.filter(m=>m.origen&&[m.nombre,m.codigo,m.solicitante,m.encargado].join(' ').toLowerCase().includes(q));
    $('trResultados').innerHTML=`<div class="trScroll"><div class="trCards">${tarjetas||vacio()}</div>
      ${retornos.length?`<details><summary>${L('Devoluciones','退回')} (${retornos.length})</summary>${retornos.map(registro).join('')}</details>`:''}</div>
      <dialog id="trDetalleEmpleado" aria-labelledby="trEmpleadoTitulo"></dialog>`;
    for(const btn of vista.querySelectorAll('.trPerson'))btn.onclick=()=>detalleEmpleado(lista[btn.dataset.personaId],btn);
  }
  function tablaEmpleado(items){
    const solicitado=L('Pedidas','申请件数'),entregado=lote?L('Registradas','登记件数'):L('Entregadas','交付件数');
    return `<table><thead><tr><th>${L('Artículo','商品')}</th>${lote?'':`<th>${solicitado}</th>`}<th>${entregado}</th></tr></thead>
      <tbody>${items.map(x=>`<tr><td>${esc(x.nombre)}<small>${esc(x.codigo)}</small>
        ${x.mov?.tanda?b('tanda:'+x.mov.tanda,x.mov.posline?'Posline #'+esc(x.mov.posline):L('Transferencia','调拨')+' #'+x.mov.tanda,'trLink'):''}
        ${x.ajuste?.motivo?`<small class="late">${esc(motivoAjuste(x.ajuste))}</small>`:''}</td>
        ${lote?'':`<td>${x.solicitado??'—'}</td>`}<td>${x.entregado??'—'}</td></tr>`).join('')}</tbody></table>`;
  }
  function detalleEmpleado({nombre,pedidos,directo},btn){
    const modal=$('trDetalleEmpleado'),items=consolidar(pedidos.flatMap(p=>p.items));
    const contexto=lote?(lote.posline?'Posline #'+esc(lote.posline):L('Transferencia','调拨')+' #'+lote.id):dia.split('-').reverse().join('/');
    modal.innerHTML=`<header><div><h2 id="trEmpleadoTitulo">${esc(nombre)}</h2>
      <small>${directo?L('Despacho directo','直接发货'):porAlmacen?L('Almacén','仓库'):L('Pasillero','理货员')} · ${contexto}</small></div>
      <button type="button" autofocus aria-label="${L('Cerrar','关闭')}">×</button></header>
      <div class="row tabs"><button type="button" aria-pressed="true" class="activo">${etiqueta('pendientes')}</button>
      <button type="button" aria-pressed="false">${L('Por solicitud','按申请')} (${pedidos.length})</button></div>
      <div class="trDetalleLista" tabindex="0"></div>
      <footer>${lote?L('Unidades registradas','登记件数'):L('Unidades entregadas','交付件数')}: ${unidadesDia(items)}</footer>`;
    const body=modal.querySelector('.trDetalleLista');
    const tabs=modal.querySelectorAll('.tabs button');
    function mostrar(individual){
      tabs.forEach((b,i)=>{b.classList.toggle('activo',i===individual);b.setAttribute('aria-pressed',String(i===individual));});
      body.innerHTML=individual?pedidos.map(p=>`<section><strong>${L('Solicitud','申请')} #${p.pedido} · ${hora(p.momento)}${lote?'':`<span class="trEstadoDia">${estadoPedido(p.estado)}</span>`}</strong>
        <small>${porAlmacen?`${p.directo?L('Despacho directo','直接发货'):L('Pasillero','理货员')}: ${esc(p.solicitante)}`:p.encargado?`${L('Almacén','仓库')}: ${esc(p.encargado)}`:''}</small>
        ${p.nota?`<small>${esc(p.nota)}</small>`:''}${observacion(p)}${tablaEmpleado(p.items)}</section>`).join(''):tablaEmpleado(items);
      body.scrollTop=0;
    }
    tabs.forEach((b,i)=>b.onclick=()=>mostrar(i));
    modal.querySelector('header button').onclick=()=>modal.close();
    modal.onclose=()=>btn.focus({preventScroll:true});
    mostrar(0);modal.showModal();
  }
  function movimientos(){
    if(seccion==='movimientos')return '';
    return filas.map(seccion==='historial'?documento:registro).join('')||vacio();
  }
  function prepararConsolidado(){
    seccion='pendientes';filas=[];activas=[];jornada=[];lote=null;inversa=false;
    render();
    resumen(true);
  }
  async function abrir(s,actualizar=false){
    const comprobar=validar();
    const data=await llamar('panel',{seccion:s,dia});comprobar();
    if(s==='solicitudes')window.hgAvisosTransfer?.vistas(data.filas);
    if(actualizar&&esTabla()&&s===seccion&&$('trRows')&&!$('trRegistro')){
      if(JSON.stringify([filas,activas])===JSON.stringify([data.filas,data.activas||[]])){resumen();return;}
      const filtro=$('trFiltro'),scroll=$('trRows').parentElement;
      const valores=[filtro.value,filtro.selectionStart,filtro.selectionEnd],foco=document.activeElement===filtro;
      const [top,left]=[scroll.scrollTop,scroll.scrollLeft];
      const checks=new Map([...vista.querySelectorAll('[data-grupo]')].map(c=>[grupos[c.dataset.grupo].codigo,c.checked]));
      const abiertos=new Set([...vista.querySelectorAll('[data-index] details[open]')].map(d=>d.parentElement.dataset.producto));
      const seleccionParcial=[...checks.values()].includes(false);
      filas=data.filas;activas=data.activas||[];
      $('trPanelTabla').innerHTML=pendientes();
      for(const c of vista.querySelectorAll('[data-grupo]:enabled'))c.checked=checks.get(grupos[c.dataset.grupo].codigo)??!seleccionParcial;
      for(const row of vista.querySelectorAll('[data-index]'))if(abiertos.has(row.dataset.producto))row.querySelector('details').open=true;
      vincular();
      $('trFiltro').value=valores[0];$('trFiltro').dispatchEvent(new Event('input'));
      abrirBuscador(!filtro.hidden);
      if(foco){$('trFiltro').focus({preventScroll:true});$('trFiltro').setSelectionRange(valores[1],valores[2]);}
      $('trRows').parentElement.scrollTo(left,top);return;
    }
    seccion=s;filas=data.filas;activas=data.activas||[];devoluciones=data.devoluciones;jornada=data.jornada||[];lote=null;
    render();
  }
  let refrescando=false;
  async function refrescar(){
    if(refrescando||!esTabla()||!$('trPanelTabla')||$('trRegistro'))return;
    refrescando=true;
    try{await abrir(seccion,true);}finally{refrescando=false;}
  }
  function render(){
    const extra=seccion==='movimientos'&&sistemas&&devoluciones?boton('panel:reempaques',L(`Revisar devoluciones (${devoluciones})`,`查看退回 (${devoluciones})`)):'';
    pantalla(permisos.preparar||seccion==='reempaques'?L(...nombres[seccion]):L('Transferencias','调拨'),encabezado()+
      (esTabla()?`<div id="trPanelTabla">${pendientes()}</div>`:acciones()+`<div id="trResultados">${movimientos()}</div>`+extra));
    vincular();
  }
  function vincular(){
    const lupa=$('trLupa'),input=$('trFiltro');
    const calendario=$('trCalendario'),fecha=$('trFecha');
    function mostrarFecha(abierto){
      fecha.hidden=!abierto;
      calendario.setAttribute('aria-expanded',String(abierto));
      if(!abierto)fecha.value=dia;
    }
    if(calendario){
      calendario.onclick=()=>{
        abrirBuscador(false);
        mostrarFecha(fecha.hidden);
        if(!fecha.hidden)fecha.focus();
      };
      fecha.onkeydown=e=>{
        if(e.key==='Escape'){
          e.preventDefault();e.stopPropagation();mostrarFecha(false);calendario.focus();
        }
      };
      fecha.onchange=()=>{
        if(!fecha.value||fecha.value===dia){mostrarFecha(false);calendario.focus();return;}
        const anterior=dia;
        ejecutar(async()=>{
          dia=fecha.value;
          try{await abrir(seccion);}
          catch(error){dia=anterior;fecha.value=dia;throw error;}
          $('trFiltro').value=input.value;
          $('trFiltro').dispatchEvent(new Event('input'));
          $('trCalendario').focus({preventScroll:true});
        });
      };
    }
    if(lupa){
      lupa.onclick=()=>{
        if(calendario)mostrarFecha(false);
        abrirBuscador(input.hidden);
        if(!input.hidden)input.focus();
      };
      input.addEventListener('input',()=>abrirBuscador(!input.hidden));
      input.onkeydown=e=>{
        if(e.key==='Escape'){
          e.preventDefault();e.stopPropagation();abrirBuscador(false);lupa.focus();
        }
      };
    }
    const selector=vista.querySelector('.trPeople');
    if(selector){
      selector.querySelectorAll('[data-persona]').forEach(btn=>btn.onclick=()=>{
        porAlmacen=btn.dataset.persona==='almacen';
        selector.querySelectorAll('[data-persona]').forEach(el=>el.setAttribute('aria-pressed',String(el===btn)));
        empleados();
      });
      $('trFiltro').oninput=empleados;
      empleados();return;
    }
    ordenar();resumen();
    if($('trFiltro'))$('trFiltro').oninput=e=>{
      const q=e.target.value.trim().toLowerCase();
      for(const row of $('trResultados').querySelectorAll('.line,[data-index]')){
        if(row.dataset.index===undefined){row.hidden=!row.textContent.toLowerCase().includes(q);continue;}
        const g=grupos[row.dataset.index];
        const personas=g.movimientos.map(m=>{
          const origen=lote?.origenes?.[m.id]||m;
          return [origen.solicitante,origen.encargado].join(' ');
        });
        row.hidden=![g.codigo,g.nombre,...personas].join(' ').toLowerCase().includes(q);
      }
      resumen();
    };
    if($('trTodos'))$('trTodos').onchange=e=>{
      for(const row of visibles()){
        const check=row.querySelector('[data-grupo]:enabled');
        if(check)check.checked=e.target.checked;
      }
      resumen();
    };
    vista.querySelectorAll('[data-grupo]').forEach(c=>c.onchange=resumen);
    vista.querySelectorAll('[data-marca]').forEach(c=>c.onchange=()=>ejecutar(async()=>{
      const comprobar=validar();
      try{
        const t=await llamar('paso',{id:lote.id,revision:lote.revision,paso:Number(c.dataset.marca),marcado:c.checked});
        comprobar();Object.assign(lote,t);c.closest('.posline').classList.toggle('transcrito',c.checked);resumen();
      }catch(e){c.checked=!c.checked;throw e;}
    }));
  }
  function ficha(t,porEmpleado=false){
    lote=t;grupos=t.detalle;
    pantalla(t.posline?`Posline #${t.posline}`:`${L('Transferencia','调拨')} #${t.id}`,`<div class="row">${boton('panel:'+seccion,L('Volver','返回'))}${buscador()}</div>
      <div><strong>${ruta(t.inversa)}</strong><small>${estado(t)} · ${esc(t.responsable)} · ${fecha(t.creado)}</small>
         <small>${L('Envía','发货人')}: ${esc(t.envia)} · ${L('Recibe','收货人')}: ${esc(t.recibe)}</small></div>
      ${t.cerrado?`<div class="row tabs">${b('consolidado',etiqueta('pendientes'),porEmpleado?'':'activo')}${b('empleados',etiqueta('movimientos'),porEmpleado?'activo':'')}</div>`:''}
      ${porEmpleado?selectorEmpleado():''}<div id="trResultados">${porEmpleado?'':tabla()}</div>
      ${editable()?(t.posline?b('liquidar',L('Confirmar liquidación en Posline','确认已在 Posline 结算'),'primary'):
        `<div class="row"><label>${L('Número de transferencia Posline','Posline 调拨编号')}<input id="trPosline" inputmode="numeric" maxlength="18"></label>${b('proceso',L('Guardar número','保存编号'),'primary')}</div>`):
         sistemas&&!t.cerrado?b('asumir',L('Asumir transferencia','接手调拨')):''}
      <details><summary>${L('Registro de cambios','变更记录')}</summary>${t.eventos.map(e=>`<small>${fecha(e.momento)} · ${esc(e.nombre)} · ${L(...eventos[e.accion])} ${esc(e.motivo)}</small>`).join('')}
        ${editable()?b('anular',L('Anular transferencia','取消调拨'),'error'):''}</details>`);
    vincular();
  }
  async function exportar(){
    const comprobar=validar(),items=elegidos().map(row=>grupos[row.dataset.index]);
    if(!items.length)throw {local:L('Selecciona al menos un producto.','请至少选择一项。')};
    if(!window.ExcelJS)await new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
      script.onload=resolve;script.onerror=()=>reject({local:L('No se pudo cargar Excel. Revisa la conexión.','无法加载 Excel，请检查网络。')});
      document.head.append(script);
    });
    comprobar();
    const libro=new ExcelJS.Workbook(),hoja=libro.addWorksheet('Posline');
    hoja.columns=[18,55,14,14,16].map(width=>({width}));
    hoja.addRow(campos()).font={bold:true};
    for(const g of items)hoja.addRow([String(g.codigo),g.nombre,g.factor?medida(g):null,g.factor?g.total/medida(g):null,g.total]);
    hoja.addRow(['',L('Total','总计'),'','',items.reduce((n,g)=>n+g.total,0)]).font={bold:true};
    hoja.views=[{state:'frozen',ySplit:1}];
    const bytes=await libro.xlsx.writeBuffer();comprobar();
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes]));
    a.download=`Posline-${lote?.posline||lote?.id||'pendientes'}.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  async function accion(a,arg,control){
    const comprobar=validar();
    const enviar=async(nombre,d)=>{const r=await llamar(nombre,d);comprobar();return r;};
    const id=Number(arg);
    if(a==='actualizar')return abrir(seccion,true);
    if(a==='empleados'||a==='consolidado')return ficha(lote,a==='empleados');
    if(a==='exportar')return exportar();
    if(a==='copiar'){await navigator.clipboard.writeText(grupos[id].codigo);return L('Código copiado','编码已复制');}
    if(a==='sentido'){inversa=!inversa;render();return;}
    if(a==='orden'){signo=orden===arg?-signo:1;orden=arg;ordenar();return;}
    if(a==='original'){
      const box=control.nextElementSibling;
      if(box.childElementCount){box.hidden=!box.hidden;return;}
      const p=await enviar('detalle',{id});
      box.innerHTML=`<small>${fecha(p.creado)} · ${esc(p.nombre)}</small>${observacion(p)}`+p.productos.map((x,i)=>
        `<div class="registro"><span>${esc(x.codigo)} · ${esc(x.nombre)}</span><b>${x.cantidad}${x.unidad==='unidad'?'':' × '+(x.factor||'?')} → ${p.cantidades?.[i]??0} ${L('uds.','件')}</b></div>`).join('');
      return;
    }
    if(a==='devolver'){
      const m=filas.find(x=>x.id===id);clave=crypto.randomUUID();
      pantalla(L('Registrar reempaque','登记退货'),`<strong>${esc(m.nombre)}</strong>${detalleMov(m)}
        <label>${L('Unidades recibidas','退回件数')}<input id="trDev" type="number" inputmode="numeric" min="1" max="${m.unidades-m.devuelto}" required></label>
        <div class="row">${boton('panel:devolver',L('Volver','返回'))}${b('recibir:'+id,L('Registrar','登记'),'primary')}</div>`);return;
    }
    if(a==='recibir'){
      if(!$('trDev').checkValidity())throw {local:$('trDev').validationMessage};
      await enviar('devolver',{id,unidades:$('trDev').valueAsNumber,devuelto:filas.find(x=>x.id===id).devuelto,clave});
      await abrir('devolver');return L('Reempaque registrado. Sistemas decidirá el destino.','已登记退回，等待系统处理。');
    }
    if(['piso','inversa','ajuste'].includes(a)){
      if(!confirm(L('¿Confirmar el destino de este reempaque?','确认处理方式？')))return;
      await enviar('resolver',{id,decision:a});return abrir(seccion);
    }
    if(a==='registrar'){
      const items=elegidos();
      if(!items.length)return;
      $('trRegistro')?.remove();
      const form=document.createElement('div');form.id='trRegistro';form.className='ajuste';
      form.innerHTML=`<strong>${ruta(inversa)} · ${esc($('trTotal').textContent)}</strong>
        <div class="row"><label>${L('Responsable de depósito','仓库负责人')}<input id="trAlmacen" maxlength="120" required></label>
        <label>${L('Responsable de piso de venta','卖场负责人')}<input id="trResponsablePiso" maxlength="120" required></label></div>
        <small>${L('Al comenzar, las cantidades quedan reservadas. Los nuevos despachos se verán en Artículos.','开始后数量将锁定，新出库商品将列在商品中。')}</small>
        <div class="row">${b('cancelar',L('Volver','返回'))}${b('crear_tanda',L('Comenzar registro','开始录入'),'primary')}</div>`;
      for(const el of vista.children)el.hidden=true;
      vista.append(form);$('trAlmacen').focus();return;
    }
    if(a==='cancelar'){
      $('trRegistro').remove();for(const el of vista.children)el.hidden=false;return;
    }
    if(a==='crear_tanda'){
      const seleccion={};
      const marcados=elegidos();
      if(!marcados.length)throw {local:L('Selecciona al menos un producto.','请至少选择一项。')};
      for(const c of marcados)for(const m of grupos[c.dataset.index].movimientos)seleccion[m.id]=m.neto;
      const almacen=$('trAlmacen').value.trim(),piso=$('trResponsablePiso').value.trim();
      if(!almacen||!piso)throw {local:L('Indica los dos responsables.','请填写双方负责人。')};
      const t=await enviar(a,{inversa,seleccion,almacen,piso});return ficha(await enviar('ver_tanda',{id:t.id}));
    }
    if(a==='tanda'){
      $('trDetalleEmpleado')?.close();
      return ficha(await enviar('ver_tanda',{id}));
    }
    const datos={id:lote.id,revision:lote.revision};
    if(a==='asumir'&&!confirm(L('¿Asumir esta transferencia? El operador anterior perderá el acceso de edición.','接手此调拨？原操作员将无法再编辑。')))return;
    if(a==='proceso'){
      datos.posline=$('trPosline').value.trim();
      if(!/^[1-9]\d{0,17}$/.test(datos.posline))throw {local:L('Indica el número de transferencia de Posline.','请输入 Posline 编号。')};
    }
    if(a==='liquidar'){
      if(!confirm(L(`¿Guardaste la transferencia ${lote.posline} como Liquidada en Posline?`,`已在 Posline 结算 ${lote.posline}？`)))return;
      datos.posline=lote.posline;
    }
    if(a==='anular'){
      datos.motivo=prompt(L('Verifica que no se haya liquidado en Posline. Motivo de anulación:','请确认尚未结算。取消原因：'))?.trim();if(!datos.motivo)return;
    }
    await enviar(a,datos);return ficha(await enviar('ver_tanda',{id:lote.id}));
  }
  return {abrir,accion,refrescar,prepararConsolidado};
};
