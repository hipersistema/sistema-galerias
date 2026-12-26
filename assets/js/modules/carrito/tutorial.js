window.tourCarrito = (() => {
    'use strict';
    const dialogo=$('cartTour'), panel=$('tourPanel'), foco=$('tourSpot'), repetir=$('cartTutorial');
    const L=(es,zh)=>lang==='zh'?zh:es;
    const permitido=()=>canFeatures() && perfilTransfer?.solicitar;
    const pasos=()=>[
        [L('Novedades en el carrito','购物车新功能'),
         L('Ahora puedes pedir mercancía al almacén y solicitar habladores de precios desde el mismo carrito. Conoce los cambios en cinco pasos.',
           '现在可以在购物车中同时申请仓库调拨和打印价签。通过以下五步了解新功能。')],
        [L('Agrega un producto','添加商品'),
         L('Escanea el código de barras o busca el producto por código o nombre. Cada producto que agregues aparecerá en el carrito.',
           '扫描条形码，或按编码、名称搜索商品。添加的商品会显示在购物车中。')],
        [L('Revisa las existencias','查看库存'),
         L('Piso indica cuántas unidades hay en el área de venta. Depósito indica cuántas hay en el almacén.',
           '“卖场”显示销售区的库存数量，“仓库”显示仓库的库存数量。')],
        [L('Elige cómo pedir','选择规格'),
         L('Elige Unidad para pedir piezas sueltas. Si hay empaques, el número junto a Empaque indica cuántas unidades trae cada uno.',
           '选择“单件”按件申请。如果有整包选项，“包”旁的数字表示每包的件数。')],
        [L('Ajusta la cantidad','调整数量'),
         L('Usa − y + o escribe la cantidad. Revisa el total en unidades. Deja la cantidad en 0 si solo necesitas habladores.',
           '用 − 和 + 或直接输入数量，核对总件数。只需要价签时，请将数量设为 0。')],
        [L('Procesa el carrito','处理购物车'),
         L('Pulsa Procesar para revisar el pedido y decidir si también quieres habladores. Si todas las cantidades están en 0, irás directo a elegir las copias.',
           '点击“处理”核对调拨申请，并选择是否同时打印价签。如果数量全部为 0，将直接进入价签份数选择。')]
    ];
    let paso=0, estado='nuevo', objetivo, ejemplo, scrollInicial, anterior;

    function actualizar(){
        repetir.hidden=!permitido();
        repetir.textContent=L('Ver tutorial del carrito','查看购物车教程');
    }
    async function bienvenida(){
        if(!permitido() || dialogo.open || document.hidden || document.querySelector('dialog[open]'))return;
        if(estado==='nuevo'){
            const sesion=epoch;
            estado='consultando';
            try{
                const mostrar=await rpc('hg_bienvenida_carrito');
                if(sesion!==epoch || estado!=='consultando')return;
                estado=mostrar===true?'pendiente':'vista';
            }catch{
                if(sesion===epoch)estado='nuevo';
                return;
            }
        }
        if(estado!=='pendiente' || activeTab!=='cart' || document.hidden || busy || cartBusy ||
            scanning || openingCamera || document.querySelector('dialog[open]') ||
            document.activeElement?.matches('input,textarea,select'))return;
        abrir(0);
        estado='vista';
    }
    function abrir(inicio){
        anterior=document.activeElement;
        scrollInicial=window.scrollY;
        dialogo.showModal();
        mostrar(inicio);
    }
    function producto(){
        if(ejemplo)return ejemplo;
        const fila=document.querySelector('#cartList .basket-item');
        if(fila?.getClientRects().length)return fila;
        ejemplo=document.createElement('div');
        ejemplo.id='tourExample';
        ejemplo.inert=true;
        ejemplo.innerHTML=carrito.ejemplo();
        $('cartCurrent').before(ejemplo);
        return ejemplo;
    }
    function situar(){
        if(!dialogo.open)return;
        const alto=dialogo.clientHeight, ancho=dialogo.clientWidth;
        panel.style.maxHeight=`${alto-24}px`;
        let x=ancho/2, y=(alto-panel.offsetHeight)/2;
        foco.hidden=!objetivo?.getClientRects().length;
        if(!foco.hidden){
            const r=objetivo.getBoundingClientRect();
            Object.assign(foco.style,{left:`${r.left-5}px`,top:`${r.top-5}px`,width:`${r.width+10}px`,height:`${r.height+10}px`});
            const debajo=alto-r.bottom>=r.top;
            const espacio=(debajo?alto-r.bottom:r.top)-28;
            if(espacio>=145){
                panel.style.maxHeight=`${espacio}px`;
                x=r.left+r.width/2;
                y=debajo?r.bottom+16:r.top-panel.offsetHeight-16;
            }else if(ancho-panel.offsetWidth>r.width+48){
                x=r.left>ancho/2?12+panel.offsetWidth/2:ancho-12-panel.offsetWidth/2;
            }else foco.hidden=true;
        }
        panel.style.left=`${Math.max(12,Math.min(ancho-panel.offsetWidth-12,x-panel.offsetWidth/2))}px`;
        panel.style.top=`${Math.max(12,y)}px`;
    }
    function mostrar(indice){
        paso=indice;
        const textos=pasos(), ultimo=paso===textos.length-1;
        const fila=paso>=2?producto():null;
        objetivo=[null,document.querySelector('#tab-cart .cart-tools'),fila?.querySelector('.basket-stock'),
            fila?.querySelector('.basket-qty > :first-child'),fila?.querySelector('.basket-step'),
            ejemplo?.querySelector('.btn') || $('cartSend')][paso];
        $('tourProgress').textContent=paso?L(`Paso ${paso} de 5`,`第 ${paso} 步，共 5 步`):t('tCart');
        $('tourExit').textContent=paso?L('Salir del recorrido','退出教程'):L('Omitir','跳过');
        $('tourTitle').textContent=textos[paso][0];
        $('tourText').textContent=(ejemplo&&paso===2?L('Este producto es un ejemplo. ','这是示例商品。'):'')+textos[paso][1];
        $('tourBack').hidden=paso<2;
        $('tourBack').textContent=L('Anterior','上一步');
        $('tourNext').textContent=ultimo?L('Finalizar','完成'):paso?L('Siguiente','下一步'):L('Comenzar recorrido','开始教程');
        panel.scrollTop=0;
        if(objetivo){
            objetivo.scrollIntoView({block:'center',behavior:'instant'});
        }
        situar();
        $('tourTitle').focus({preventScroll:true});
    }
    function cerrar(){
        if(!dialogo.open)return;
        dialogo.close();
        ejemplo?.remove();
        ejemplo=objetivo=null;
        window.scrollTo({top:scrollInicial,behavior:'instant'});
        if(anterior?.getClientRects().length)anterior.focus({preventScroll:true});
        else document.querySelector('nav [data-tab="cart"]').focus({preventScroll:true});
        anterior=null;
    }
    repetir.onclick=()=>{
        if(!permitido())return;
        if(estado==='nuevo')rpc('hg_bienvenida_carrito').catch(()=>{});
        estado='vista';
        selectTab('cart');
        abrir(1);
    };
    $('tourNext').onclick=()=>paso===5?cerrar():mostrar(paso+1);
    $('tourBack').onclick=()=>mostrar(paso-1);
    $('tourExit').onclick=cerrar;
    dialogo.oncancel=e=>{e.preventDefault();cerrar();};
    document.addEventListener('visibilitychange',()=>{
        if(activeTab==='cart' && !document.hidden && estado!=='vista')bienvenida();
    });
    window.addEventListener('resize',situar);
    window.addEventListener('scroll',situar,{passive:true});
    return {actualizar,bienvenida,cerrar,limpiar(){cerrar();estado='nuevo';repetir.hidden=true;}};
})();
