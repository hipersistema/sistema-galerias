        // === CONFIG: copia estos dos valores de otro módulo (ej. recepcionyfechas.html) ===
        const SUPABASE_URL = 'https://dsnihbjwhmzfgzqtvqyz.supabase.co';
        const SUPABASE_KEY = 'sb_publishable_i1ITZ86VPmkQ6uJ_N0gmGw_-1GSyGTT';
        // =================================================================================

        // Mantiene la sesión existente de Supabase y permite una sesión de pestaña si no se marca Recordarme.
        const rememberUserKey='hg_consulta_remember_user_v1', tabAuthKey='hg_consulta_auth_tab_v1';
        let tabAuth=false;
        try { tabAuth=sessionStorage.getItem(tabAuthKey)==='1'; } catch(_) {}
        const authStorage={
            getItem(key){ return (tabAuth?sessionStorage:localStorage).getItem(key); },
            setItem(key,value){ (tabAuth?sessionStorage:localStorage).setItem(key,value); },
            removeItem(key){ (tabAuth?sessionStorage:localStorage).removeItem(key); }
        };
        const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY,{
            auth:{storage:authStorage}, global:{fetch:window.hgEgress?.cliente(SUPABASE_URL) || window.fetch.bind(window)}
        });
        function selectAuthStorage(remember){
            tabAuth=!remember;
            if(tabAuth) sessionStorage.setItem(tabAuthKey,'1');
            else sessionStorage.removeItem(tabAuthKey);
        }
        const $ = id => document.getElementById(id);
        const versionConsulta = '1.5';
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const store = {
            get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
            set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
        };

        /* ---------- Idiomas ---------- */
        const T = {
            es: {
                installApp:'Instalar aplicación',
                alarmVolume:'Volumen de alarmas en la app', alarmTest:'Probar sonido', pushInfo:'Diagnóstico de notificaciones', pushPermission:'Permiso', pushBrowser:'Suscripción local', pushServer:'Registro en servidor', pushLast:'Último aviso', pushDelay:'Entrega estimada', pushGranted:'Concedido', pushBlocked:'Bloqueado', pushDefault:'Sin solicitar', pushYes:'Sí', pushNo:'No',
                pushTitle:'Notificaciones', pushPrint:'Solicitudes de habladores', pushTasks:'Tareas', pushTransferencias:'Pedidos de almacén', pushTest:'Enviar notificación de prueba',
                pushOn:'Activar en este dispositivo', pushOff:'Desactivar en este dispositivo', pushActive:'Activadas en este dispositivo.', pushInactive:'Desactivadas en este dispositivo.',
                pushDenied:'Permiso bloqueado. Habilita las notificaciones en los ajustes del dispositivo o del navegador.', pushUnsupported:'Instala Galerías y ábrela desde la pantalla de inicio o usa un navegador compatible.',
                pushError:'No se pudo actualizar la configuración. Comprueba la conexión e inténtalo de nuevo.', pushUnavailable:'El servicio de notificaciones aún no está configurado.', pushRetry:'Reintentar', pushSent:'Prueba solicitada. Revisa tus notificaciones.', pushFail:'No se pudo solicitar la prueba. Espera 15 segundos y vuelve a intentarlo.',
                loginIntro: 'Ingresa con tu usuario de la tienda.',
                moduleVersion: 'Versión ' + versionConsulta,
                cameraHint: 'Coloca el código de barras en el recuadro', lookupTitle: 'Por código',
                cartEmptyHint:'El carrito está vacío. Escanea un producto o ingresa su código para agregarlo.',
                commercial:'Costos y rentabilidad',missing:'Sin datos',
                readyTitle: 'Listo para consultar', readyDesc: 'Activa la cámara o escribe un código para ver el precio y la disponibilidad del producto.',
                historyHint: 'Tus últimas 10 consultas. Selecciona un producto para actualizar sus datos.',
                inventory: 'Inventario actual', stockTotalShort:'Total', stockUnits:'uds.', estimatedCoverage:'Cobertura estimada', code: 'Código', inactive: 'Producto inactivo', coverFormula: 'Inventario ÷ ventas de los últimos 30 días',
                title: 'Consulta de productos', scanTitle: 'Consultar producto', email: 'Usuario', pass: 'Contraseña', login: 'Iniciar sesión', loginErr: 'Usuario o contraseña incorrectos',
                langBtn: '中文', tScan: 'Escanear', tHist: 'Historial', tMe: 'Mi cuenta', startCam: 'Escanear producto', manual: 'Código de barras o interno', go: 'Buscar',
                sale: 'Precio venta (USD)', saleBs: 'Precio venta (Bs)', rate: 'Tasa', floor: 'Piso de venta', store: 'Depósito', total: 'Inventario total',
                sold30: 'Ventas 30 días', cover: 'Cobertura', months: 'meses', supplier: 'Último proveedor', lastEntry: 'Última entrada',
                cost: 'Costo (USD)', costBs: 'Costo (Bs)', margin: 'Margen', markupCost: 'Utilidad sobre costo', suggested: 'Pedido sugerido', admin: 'Solo administrador',
                loading: 'Consultando…', notFound: 'Producto no encontrado', noReply: 'La PC no responde. Intenta de nuevo en un momento.', error: 'Error',
                logout: 'Cerrar sesión', account: 'Cuenta', role: 'Rol', rAdmin: 'Administrador', rCompras: 'Compras', rEmp: 'Empleado', empty: 'Sin consultas todavía',
                negNote: 'sistema:', camErr: 'No se pudo abrir la cámara', stopCam: 'Finalizar escaneo'
            },
            zh: {
                installApp:'安装应用',
                alarmVolume:'应用内提醒音量', alarmTest:'测试声音', pushInfo:'通知诊断', pushPermission:'权限', pushBrowser:'本地订阅', pushServer:'服务器注册', pushLast:'最近通知', pushDelay:'预计送达时间', pushGranted:'已允许', pushBlocked:'已阻止', pushDefault:'尚未请求', pushYes:'是', pushNo:'否',
                pushTitle:'通知', pushPrint:'价签打印申请', pushTasks:'任务', pushTransferencias:'仓库订单', pushTest:'发送测试通知',
                pushOn:'在此设备上启用', pushOff:'在此设备上停用', pushActive:'已在此设备上启用。', pushInactive:'已在此设备上停用。',
                pushDenied:'通知权限已被阻止。请在设备或浏览器设置中允许通知。', pushUnsupported:'请安装应用并从主屏幕打开，或使用支持通知的浏览器。',
                pushError:'无法更新设置。请检查网络并重试。', pushUnavailable:'通知服务尚未配置。', pushRetry:'重试', pushSent:'已请求测试，请查看通知。', pushFail:'测试失败，请等待15秒后重试。',
                loginIntro: '使用门店账号登录。',cartEmptyHint:'购物车为空。扫描商品或输入编码即可添加。',commercial:'成本与利润',missing:'暂无数据',
                moduleVersion: '版本 ' + versionConsulta,
                cameraHint: '将条形码放入框内', lookupTitle: '输码查询',
                readyTitle: '准备查询', readyDesc: '开启摄像头或输入编码，查看商品价格和库存。',
                historyHint: '最近10条查询记录。点击商品以更新数据。',
                inventory: '当前库存', stockTotalShort:'总计', stockUnits:'件', estimatedCoverage:'预计可售时间', code: '编码', inactive: '商品已停用', coverFormula: '库存 ÷ 近30天销量',
                title: '商品查询', scanTitle: '查询商品', email: '用户名', pass: '密码', login: '登录', loginErr: '账号或密码错误',
                langBtn: 'Español', tScan: '扫描', tHist: '历史', tMe: '我的', startCam: '扫描商品', manual: '条码或内部编码', go: '查询',
                sale: '售价（美元）', saleBs: '售价（Bs）', rate: '汇率', floor: '售场库存', store: '仓库库存', total: '总库存',
                sold30: '近30天销量', cover: '可售月数', months: '个月', supplier: '最近供应商', lastEntry: '最近进货日期',
                cost: '进货价（美元）', costBs: '进货价（Bs）', margin: '利润率', markupCost: '成本加价率', suggested: '建议订货量', admin: '仅管理员',
                loading: '查询中…', notFound: '未找到该商品', noReply: '电脑无响应，请稍后重试。', error: '出错了',
                logout: '退出登录', account: '账号', role: '角色', rAdmin: '管理员', rCompras: '采购', rEmp: '员工', empty: '暂无记录',
                negNote: '系统：', camErr: '无法打开相机', stopCam: '结束扫描'
            }
        };
        Object.assign(T.es, {"rSup": "Supervisor", "rRec": "Recepción", "personName": "Nombre", "roleError": "No se pudo verificar el perfil. Intenta nuevamente.", "denied": "Tu rol no tiene acceso a la consulta.", "tCart": "Carrito", "tTasks": "Tareas", "printTitle": "¿El precio no coincide? Guárdalo para reimprimir", "printDesc": "Agrega este producto al carrito y solicita la impresión de los habladores.", "printAdd": "+ Carrito", "searchName": "Buscar por nombre", "backTop": "Volver arriba", "products": "Productos", "copies": "Copias", "refresh": "Actualizar", "emptyCart": "Vaciar carrito", "notes": "Observaciones", "sendCart": "Solicitar impresión", "sent": "Solicitudes enviadas", "recentLookups": "Últimas consultas", "recentRequests": "Últimas solicitudes", "recentRequestsHint": "Tus solicitudes más recientes. Abre una para ver su detalle.", "addCart": "Agregar al carrito", "added": "Producto guardado en el carrito.", "remove": "Eliminar", "save": "Guardar", "cancel": "Cancelar", "confirmEmpty": "¿Vaciar el carrito personal?", "confirmSend": "¿Enviar este lote a sistemas?", "sendOk": "Solicitud enviada.", "sendUnknown": "No se pudo confirmar el envío. Revisa las solicitudes antes de volver a enviar.", "emptyList": "No hay registros.", "newTask": "Nueva tarea", "archive": "Historial", "recent": "Recientes", "assigned": "Asignar a", "taskTitle": "Título", "description": "Descripción", "type": "Tipo", "priority": "Prioridad", "product": "Producto", "parent": "Tarea principal (opcional)", "none": "Ninguna", "notifications": "Notificaciones", "markRead": "Marcar leídas", "start": "Iniciar", "report": "Reportar", "verify": "Verificar", "correct": "Devolver", "cancelTask": "Cancelar tarea", "comment": "Comentario o motivo", "history": "Ver historial", "noRecipients": "No hay destinatarios disponibles", "saved": "Cambios guardados.", "pendiente": "Pendiente", "recibida": "Recibida", "en_impresion": "En impresión", "impresa": "Impresa", "cancelada": "Cancelada", "en_proceso": "En proceso", "por_verificar": "Por verificar", "completada": "Completada", "reposicion": "Reposición", "verificacion_precio": "Verificación de precio", "conteo_fisico": "Conteo físico", "vencimiento": "Vencimiento", "ubicacion": "Ubicación", "etiquetado": "Etiquetado", "general": "General", "baja": "Baja", "normal": "Normal", "alta": "Alta", "urgente": "Urgente", "mine": "Asignada a mí", "createdMine": "Creada por mí", "overdue": "Vencida", "deadline": "Plazo", "commentRequired": "Escribe el comentario o motivo.", "confirmAction": "¿Confirmar esta acción?", "profileMissing": "Cuenta sin perfil: solo consulta.", "searchMin": "Escribe al menos 2 caracteres.", "unread": "Sin leer", "stockOut": "Agotado", "stockNoSales": "Sin ventas", "stockEnough": "Suficiente", "stockLow": "Bajo", "stockCritical": "Crítico"});
        Object.assign(T.zh, {"rSup": "主管", "rRec": "收货", "personName": "姓名", "roleError": "无法验证用户资料，请重试。", "denied": "您的角色无权查询。", "tCart": "购物车", "tTasks": "任务", "printTitle": "价格不一致？保存商品以便重新打印", "printDesc": "将此商品加入购物车，然后申请打印价签。", "printAdd": "+ 购物车", "searchName": "按名称搜索", "backTop": "返回顶部", "products": "商品", "copies": "份数", "refresh": "刷新", "emptyCart": "清空购物车", "notes": "备注", "sendCart": "申请打印", "sent": "已发送申请", "recentLookups": "最近查询", "recentRequests": "最近申请", "recentRequestsHint": "这里显示你最近提交的打印申请。", "addCart": "加入购物车", "added": "商品已加入购物车。", "remove": "删除", "save": "保存", "cancel": "取消", "confirmEmpty": "清空个人购物车？", "confirmSend": "将本批次发送给系统管理员？", "sendOk": "申请已发送。", "sendUnknown": "无法确认发送结果，请先查看申请记录。", "emptyList": "暂无记录。", "newTask": "新任务", "archive": "历史", "recent": "近期", "assigned": "指派给", "taskTitle": "标题", "description": "说明", "type": "类型", "priority": "优先级", "product": "商品", "parent": "主任务（可选）", "none": "无", "notifications": "通知", "markRead": "标为已读", "start": "开始", "report": "提交报告", "verify": "验收", "correct": "退回", "cancelTask": "取消任务", "comment": "评论或原因", "history": "查看历史", "noRecipients": "暂无可指派人员", "saved": "已保存。", "pendiente": "待处理", "recibida": "已接收", "en_impresion": "打印中", "impresa": "已打印", "cancelada": "已取消", "en_proceso": "进行中", "por_verificar": "待验收", "completada": "已完成", "reposicion": "补货", "verificacion_precio": "核价", "conteo_fisico": "实物盘点", "vencimiento": "保质期", "ubicacion": "位置", "etiquetado": "标签", "general": "一般", "baja": "低", "normal": "普通", "alta": "高", "urgente": "紧急", "mine": "指派给我", "createdMine": "我创建的", "overdue": "超时", "deadline": "期限", "commentRequired": "请输入评论或原因。", "confirmAction": "确认此操作？", "profileMissing": "账号无资料：仅可查询。", "searchMin": "请输入至少两个字符。", "unread": "未读", "stockOut": "缺货", "stockNoSales": "无销量", "stockEnough": "充足", "stockLow": "偏低", "stockCritical": "严重不足"});
        T.es.saveCopiesHint='Guarda las cantidades modificadas antes de enviar.'; T.zh.saveCopiesHint='发送前请保存修改后的份数。';
        Object.assign(T.es,{
            pushChoose:'Selecciona qué notificaciones quieres recibir.',
            pushReceived:'Este dispositivo recibió la prueba.',
            pushAccepted:'El proveedor aceptó el envío. Esperando confirmación del dispositivo.',
            pushNoReceipt:'El proveedor aceptó el envío. El dispositivo aún no confirmó la recepción.',
            pushUnknown:'No se pudo confirmar el resultado de la prueba.',
            pushNetwork:'El servidor no pudo contactar al servicio de notificaciones.',
            pushAuth:'El servicio de notificaciones rechazó las credenciales del servidor.',
            pushServiceFail:'El servicio de notificaciones no pudo procesar la prueba.',
            pushProviderFail:'Falló el envío al proveedor de notificaciones.',
            pushNoTarget:'La prueba no encontró un dispositivo activo. Vuelve a activar las notificaciones.',
            pushRenewed:'Se renovó la suscripción. Envía otra prueba.',
            pushExpired:'La suscripción caducó. Vuelve a activar las notificaciones.'
        });
        Object.assign(T.zh,{
            pushChoose:'请选择要接收的通知。',
            pushReceived:'此设备已收到测试通知。',pushAccepted:'推送服务已接受请求，正在等待设备确认。',
            pushNoReceipt:'推送服务已接受请求，设备尚未确认收到。',pushUnknown:'无法确认测试结果。',
            pushNetwork:'服务器无法连接通知服务。',pushAuth:'通知服务拒绝了服务器凭据。',
            pushServiceFail:'通知服务无法处理测试请求。',pushProviderFail:'发送至推送服务失败。',
            pushNoTarget:'未找到有效设备。请重新开启通知。',pushRenewed:'订阅已更新，请再次测试。',
            pushExpired:'订阅已过期，请重新开启通知。'
        });
        let lang = ['es', 'zh'].includes(store.get('lang')) ? store.get('lang') : ((navigator.language || '').startsWith('zh') ? 'zh' : 'es');
        Object.assign(T.es,{taskFinished:'Finalizada el',taskCancelled:'Cancelada el',taskUpdated:'Última actualización',taskNoDate:'Sin fecha registrada'});
        Object.assign(T.zh,{taskFinished:'完成时间',taskCancelled:'取消时间',taskUpdated:'最后更新',taskNoDate:'未记录时间'});
        const t = k => (T[lang] && T[lang][k]) || T.es[k] || k;
        Object.assign(T.es,{cartScanTitle:'Agregar productos',cartScanHint:'Escanea los productos que necesitan habladores. Se guardarán automáticamente, sin duplicados.',cartScanButton:'Escanear Productos'});
        Object.assign(T.zh,{cartScanTitle:'打印列表',cartScanHint:'输入商品编码后可直接加入购物车。',cartScanButton:'扫描商品'});
        Object.assign(T.es,{pendingTasks:'Pendientes',finishedTasks:'Completadas',allCompleted:'Ver todas las finalizadas',recentCompleted:'Ver últimos 7 días',assignedTo:'Asignada a',assignedBy:'Asignada por',createdDate:'Fecha de asignación',remaining:'Tiempo restante',unknownName:'Nombre no disponible',namesError:'No se pudieron cargar los nombres de las tareas.',reportResult:'Resultado de la tarea',report:'Reportar y confirmar hecho',normal:'Media',finishedEmpty:'No hay tareas finalizadas.',pendingEmpty:'No tienes tareas pendientes.',reportLabel:'Reporte',expandTask:'Expandir tarea',collapseTask:'Contraer tarea'});
        Object.assign(T.zh,{pendingTasks:'待处理',finishedTasks:'已完成',allCompleted:'查看所有已结束任务',recentCompleted:'查看最近7天',assignedTo:'指派给',assignedBy:'指派人',createdDate:'指派时间',remaining:'剩余时间',unknownName:'姓名不可用',namesError:'无法加载任务人员姓名。',reportResult:'任务执行结果',report:'提交报告并确认完成',normal:'中',finishedEmpty:'暂无已结束任务。',pendingEmpty:'暂无待处理任务。',reportLabel:'报告',expandTask:'展开任务',collapseTask:'收起任务'});
        Object.assign(T.es,{confirmStartTitle:'¿Iniciar tarea?',confirmStartText:'La tarea pasará a En proceso.',confirmReportTitle:'¿Enviar informe?',confirmReportText:'Pasará a Completadas en tu cuenta y quedará pendiente de revisión por tu responsable.',confirmVerifyTitle:'¿Aprobar tarea?',confirmVerifyText:'La tarea quedará completada definitivamente.',confirmCorrectTitle:'¿Devolver tarea?',confirmCorrectText:'Volverá a En proceso para que el trabajador corrija el informe.',confirmCancelTitle:'¿Cancelar tarea?',confirmCancelText:'La tarea se cancelará y ya no podrá ejecutarse.',confirmYes:'Confirmar',reportedWaiting:'Reportada · pendiente de revisión',reportedDate:'Informe enviado',reportSent:'Informe enviado correctamente. Pendiente de revisión.',modalError:'No se pudo abrir la confirmación. Actualiza el navegador.'});
        Object.assign(T.zh,{confirmStartTitle:'开始任务？',confirmStartText:'任务将进入进行中状态。',confirmReportTitle:'提交报告？',confirmReportText:'任务将移至你的已完成列表，等待负责人验收。',confirmVerifyTitle:'批准任务？',confirmVerifyText:'任务将正式完成。',confirmCorrectTitle:'退回任务？',confirmCorrectText:'任务将恢复为进行中，以便员工修改报告。',confirmCancelTitle:'取消任务？',confirmCancelText:'任务取消后将无法继续执行。',confirmYes:'确认',reportedWaiting:'已提交 · 待验收',reportedDate:'报告提交时间',reportSent:'报告已提交，等待验收。',modalError:'无法打开确认窗口，请更新浏览器。'});
        Object.assign(T.es,{emailUser:'Usuario',rememberMe:'Recordarme',showPassword:'Mostrar contraseña',hidePassword:'Ocultar contraseña',emailDomainError:'Escribe tu usuario o un correo @hipermarket.com.'});
        Object.assign(T.zh,{emailUser:'用户名',rememberMe:'记住我',showPassword:'显示密码',hidePassword:'隐藏密码',emailDomainError:'请输入用户名或 @hipermarket.com 邮箱。'});
        let activeTab='scan', tabVersion=0;
        Object.assign(T.es,{recentLookups:'Recientes',recentRequests:'Solicitudes',printAdd:'Agregar al carrito',cartScanButton:'Escanear para agregar',report:'Enviar informe'});
        Object.assign(T.zh,{printAdd:'加入购物车',cartScanButton:'扫码加入购物车'});
        Object.assign(T.es,{byName:'Por nombre',searchName:'Buscar producto por nombre',nameMin:'Escribe al menos dos caracteres.',nameEmpty:'No encontramos productos con ese nombre.',nameError:'No se pudo buscar. Pulsa Enter para reintentar.',nameLimit:'Se muestran hasta 30 productos. Escribe más para filtrar.',nameCount:'Resultados: '});
        Object.assign(T.zh,{byName:'按名称',searchName:'按名称搜索商品',nameMin:'请至少输入两个字符。',nameEmpty:'未找到匹配的商品。',nameError:'搜索失败，请按回车重试。',nameLimit:'最多显示30个商品，请输入更多字符。',nameCount:'结果：'});
        T.es.tTransfer='Solicitudes';T.zh.tTransfer='调拨申请';
        let perfilTransfer=null;
        const esAlmacen=()=>!!perfilTransfer?.preparar;
        const perfilesOperativos={sistemas:['Sistemas','系统管理'],almacen:['Almacén','仓库'],jefe_almacen:['Sup. Almacén','仓库主管'],pasillero:['Pasillero','过道管理员'],asist_farmacia:['Asist.Farmacia','药房助理'],supervisora_caja:['Supervisora de Caja','收银主管'],seguridad:['Seguridad','保安'],supervisor:['Supervisor','主管'],cajera:['Cajera','收银员'],promotora:['Promotora','促销员'],vendedora:['Vendedora','销售员']};
        function currentTitleKey(){ return activeTab==='transfer'?'tTransfer':activeTab==='me'?'tMe':activeTab==='tasks'?'tTasks':activeTab==='cart'?'tCart':activeTab==='scan'&&user?'scanTitle':'title'; }
        function applyLang() {
            window.tourCarrito?.actualizar();
            window.hgEgress?.traducir(lang);
            document.documentElement.lang = lang;
            $('btnTheme').setAttribute('aria-label', lang === 'zh' ? '切换浅色和深色主题' : 'Cambiar entre tema claro y oscuro');
            document.querySelectorAll('[data-i18n]').forEach(e => e.textContent = t(e.dataset.i18n));
            document.querySelectorAll('[data-i18n-ph]').forEach(e => e.placeholder = t(e.dataset.i18nPh));
            const pageTitle=t(currentTitleKey());
            document.title = pageTitle + ' | Galerías';
            $('pageTitle').textContent = pageTitle;
            $('pageTitle').classList.toggle('account-system-title',activeTab==='me');
            updatePasswordToggle();
            $('camBtnText').textContent = scanning ? t('stopCam') : t(activeTab==='cart'?'cartScanButton':'startCam');
            $('camBtn').setAttribute('aria-pressed', String(scanning));
            $('cameraFrame').classList.toggle('is-scanning', scanning);
            if (user) { $('roleTag').textContent = perfilesOperativos[perfilTransfer?.perfil]?.[lang==='zh'?1:0] || t(({admin:'rAdmin',supervisor:'rSup',recepcion:'rRec',compras:'rCompras',empleado:'rEmp'})[role]); $('meRole').textContent = $('roleTag').textContent; renderHist(); if (lastView) renderFicha(lastView.d, lastView.a); renderFeatures(); }
        }
        function toggleLang() { lang = lang === 'es' ? 'zh' : 'es'; store.set('lang', lang); applyLang(); }

        /* ---------- Sesión ---------- */
        let user = null, isAdmin = false, role = null, hasProfile = false, epoch = 0;
        const canTasks = () => !!user && hasProfile && ['admin','supervisor','empleado'].includes(role);
        const canFeatures = () => canTasks() && !esAlmacen();
        const canAssign = () => canFeatures() && ['admin','supervisor'].includes(role);
        const canViewCommercial = () => !!user && hasProfile && ['admin','supervisor','compras'].includes(role);
        async function leerRol(u) {
            const {data,error} = await sb.from('perfiles').select('rol,nombre_visible').eq('id',u.id).maybeSingle();
            if (error) throw error;
            return data;
        }
        async function entrar(u) {
            const current = ++epoch;
            let perfil;
            try { perfil = await leerRol(u); } catch(e) {
                if (current !== epoch) return;
                $('lErr').textContent=t('roleError'); $('login').classList.remove('hide'); $('app').classList.add('hide'); return;
            }
            if (current !== epoch) return;
            const rol = perfil?.rol || 'empleado';
            if (!['admin','recepcion','supervisor','empleado','compras'].includes(rol)) {
                await sb.auth.signOut({ scope:'local' }); $('lErr').textContent=t('denied'); $('login').classList.remove('hide'); return;
            }
            const permisos=await rpc('hg_transferencias',{accion:'permisos'}).catch(()=>null);
            if(current!==epoch)return;
            perfilTransfer=permisos?.id===u.id?permisos:null;
            user=u; role=rol; hasProfile=!!perfil; isAdmin=rol==='admin' && hasProfile;
            window.hgEgress?.iniciar(isAdmin);
            $('meName').textContent=perfil?.nombre_visible || u.user_metadata?.display_name || u.email || '';
            $('meEmail').textContent=u.email || '';
            hist=[]; try { const h=JSON.parse(store.get('hist:'+u.id)||'[]'); if(Array.isArray(h)) hist=h.slice(0,10); } catch(e){}
            $('login').classList.add('hide'); $('app').classList.remove('hide');
            window.hgSyncImpresionConsulta?.(u, esAlmacen()?null:perfil);
            document.querySelector('[data-tab="transfer"]').classList.toggle('hide',!esAlmacen());
            document.querySelector('nav button[data-tab="cart"]').classList.toggle('hide',!canFeatures());
            document.querySelector('nav button[data-tab="tasks"]').classList.toggle('hide',!canTasks());
            syncTaskNew();
            $('lErr').textContent=''; applyLang(); startFeatures();
            window.hgTransfer?.sesion(u);
            if(esAlmacen())selectTab('transfer');
            window.hgAvisos?.revisar();
            window.hgAvisos?.abrirPendiente();
        }
        const loginDomain='@hipermarket.com';
        function loginLocalPart(value){
            const text=value.trim();
            return text.toLowerCase().endsWith(loginDomain)?text.slice(0,-loginDomain.length):text;
        }
        function updatePasswordToggle(){
            const visible=$('lPass').type==='text', label=t(visible?'hidePassword':'showPassword');
            $('passwordToggle').setAttribute('aria-pressed',String(visible));
            $('passwordToggle').setAttribute('aria-label',label);
            $('passwordToggle').title=label;
            $('passwordEye').toggleAttribute('hidden',visible);
            $('passwordEyeOff').toggleAttribute('hidden',!visible);
        }
        function hideLoginPassword(){ $('lPass').type='password'; updatePasswordToggle(); }
        $('passwordToggle').onclick=()=>{ $('lPass').type=$('lPass').type==='password'?'text':'password'; updatePasswordToggle(); };
        $('lEmail').addEventListener('change',()=>{ $('lEmail').value=loginLocalPart($('lEmail').value); });
        const rememberedLogin=store.get(rememberUserKey);
        if(rememberedLogin){ $('lEmail').value=loginLocalPart(rememberedLogin); $('lRemember').checked=true; }
        $('lRemember').addEventListener('change',()=>{ if(!$('lRemember').checked){try{localStorage.removeItem(rememberUserKey);}catch(_){} } });
        $('loginForm').onsubmit = async e => {
            e.preventDefault();
            if($('lBtn').disabled)return;
            $('lErr').textContent = '';
            const username=loginLocalPart($('lEmail').value);
            if(!username||/[@\s]/.test(username)){ $('lErr').textContent=t('emailDomainError'); $('lEmail').focus(); return; }
            $('lEmail').value=username;
            const remember=$('lRemember').checked;
            $('lBtn').disabled = true;
            initAudio();
            try {
                selectAuthStorage(remember);
                const { data, error } = await sb.auth.signInWithPassword({ email: username+loginDomain, password: $('lPass').value });
                if (error) { $('lErr').textContent = t('loginErr'); return; }
                if(remember)store.set(rememberUserKey,username);
                else try{localStorage.removeItem(rememberUserKey);}catch(_){}
                $('lPass').value = ''; hideLoginPassword(); await entrar(data.user);
            } catch (error) { $('lErr').textContent = t('error'); }
            finally { $('lBtn').disabled = false; }
        };
        async function resetSession() {
            window.tourCarrito?.limpiar();
            nameCache.clear();
            closeNameSearch();
            window.hgAvisos?.limpiar();
            window.hgTransfer?.sesion(null);
            carrito.limpiar();
            perfilTransfer=null;
            escanerSesion?.cerrar();escanerSesion=null;
            pendingLoads.clear();changedTasks.clear();
            window.hgEgress?.iniciar(false);
            $('lPass').value=''; hideLoginPassword();
            finishTaskConfirm(false); ++epoch; user=null; role=null; hasProfile=false; isAdmin=false; lastView=null; hist=[]; lastCode=''; lastAt=0;
            $('app').classList.add('hide'); window.hgSyncImpresionConsulta?.(null, null); stopFeatures(); setScanPanel(null); await stopCam(); $('ficha').innerHTML=''; $('histBox').innerHTML='';
            $('app').classList.add('hide'); $('login').classList.remove('hide'); selectTab('scan'); setStatus('');
        }
        $('outBtn').onclick=async()=>{ await resetSession(); await sb.auth.signOut({ scope:'local' }); };
        function selectTab(n) {
            if(n==='transfer'&&!esAlmacen())return;
            if ((n==='cart' && !canFeatures()) || (n==='tasks' && !canTasks())) return;
            if(n!==activeTab){closeNameSearch();window.tourCarrito?.cerrar();}
            document.querySelectorAll('nav button').forEach(b=>{ const on=b.dataset.tab===n; b.classList.toggle('on',on); b.setAttribute('aria-pressed',String(on)); });
            ['scan','cart','tasks','transfer','me'].forEach(k=>$('tab-'+k).classList.toggle('hide',k!==n));
            if(n!==activeTab){finishCartConfirm(false);stopCam(); ++tabVersion; activeTab=n; lastCode=''; lastAt=0; $('cartScanStatus').textContent='';}
            if(n==='scan'||n==='cart') $(n==='cart'?'cartCameraHome':'scanCameraHome').appendChild($('sharedScanner'));
            updateTopButton();
            if(n==='me') window.hgAvisos?.cargar();
            if(n==='tasks'){
                // Silenciar al instante. Los avisos se reconocen tras cargar las tareas.
                if(hasUnseenTaskNotices()){archive=false;showAllCompleted=false;}
                stopTaskAlert();
            }
            applyLang(); if(n==='cart'){ loadCart(); loadSent(); } if(n==='tasks'){loadTasks();loadNotices();} else syncTaskAlert(); window.scrollTo(0,0);
            if(n==='cart')window.tourCarrito?.bienvenida();
        }
        document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{
            const avisar=b.id==='cuentaNav'&&b.classList.contains('pushPendiente');
            selectTab(b.dataset.tab);
            if(avisar)requestAnimationFrame(()=>{
                if(activeTab!=='me')return;
                $('pushPanel').focus({preventScroll:true});
                $('pushPanel').scrollIntoView({block:'center'});
            });
        });

        /* ---------- Sonido "pick" (sin archivos) ---------- */
        let actx = null;
        function initAudio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state !== 'running') actx.resume().then(flushTaskSound).catch(()=>{}); else flushTaskSound(); } catch (e) { } }
        function beep() {
            if (!actx) return;
            const o = actx.createOscillator(), g = actx.createGain();
            o.type = 'square'; o.frequency.value = 1900;
            g.gain.setValueAtTime(.18, actx.currentTime); g.gain.exponentialRampToValueAtTime(.001, actx.currentTime + .12);
            o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + .12);
        }

        /* ---------- Cámara ---------- */
        let scanning = false, openingCamera=false, stream = null;
        let cameraIdleTimer=null, cameraReadEpoch=0;
        function clearCameraIdle() {
            clearTimeout(cameraIdleTimer); cameraIdleTimer=null;
        }
        function armCameraIdle() {
            clearCameraIdle();
            if(scanning&&!busy) cameraIdleTimer=setTimeout(()=>{if(scanning&&!busy)stopCam();},30000);
        }
        function syncCameraLoading() {
            $('cameraFrame').classList.toggle('is-consulting',busy);
            $('cameraLoading').hidden=!busy;
        }
        const nativeFormats = ['ean_13','ean_8','upc_a','upc_e','code_128','code_39'];
        Object.assign(T.es,{scanDecoderErr:'No se pudo iniciar el lector de códigos. Puedes escribir el código manualmente.'});
        Object.assign(T.zh,{scanDecoderErr:'无法启动条码识别。您可以手动输入编码。'});
        function cameraDeadline(promise, ms) {
            let timer;
            return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Scanner timeout')),ms);})]).finally(()=>clearTimeout(timer));
        }
        function makeLocalDecoder() {
            const z=window.ZXing;
            if(!z) throw new Error('ZXing unavailable');
            const hints=new Map();
            hints.set(z.DecodeHintType.POSSIBLE_FORMATS,[z.BarcodeFormat.EAN_13,z.BarcodeFormat.EAN_8,z.BarcodeFormat.UPC_A,z.BarcodeFormat.UPC_E,z.BarcodeFormat.CODE_128,z.BarcodeFormat.CODE_39]);
            const hardHints=new Map(hints);
            hardHints.set(z.DecodeHintType.TRY_HARDER,true);
            const decoder=new z.MultiFormatReader();
            const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
            if(!ctx) throw new Error('Canvas unavailable');
            return (video,hard=false)=>{
                decoder.setHints(hard?hardHints:hints);
                const scale=Math.min(1,1280/Math.max(video.videoWidth,video.videoHeight));
                const w=Math.max(1,Math.round(video.videoWidth*scale)), h=Math.max(1,Math.round(video.videoHeight*scale));
                if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
                ctx.drawImage(video,0,0,w,h);
                try {
                    const bitmap=new z.BinaryBitmap(new z.HybridBinarizer(new z.HTMLCanvasElementLuminanceSource(canvas)));
                    return decoder.decodeWithState(bitmap).getText();
                } catch(e) {
                    if(e instanceof z.NotFoundException||e instanceof z.ChecksumException||e instanceof z.FormatException)return null;
                    throw e;
                } finally {decoder.reset();}
            };
        }
        let lectorExterno=null;
        async function startCam(lector=null) {
            if(openingCamera||scanning||!user||(!lector&&(!['scan','cart'].includes(activeTab)||(activeTab==='cart'&&!canFeatures()))))return;
            lectorExterno=lector;
            const fallo=async key=>{await stopCam();if(lector)lector.error(t(key));else setStatus(t(key),true);};
            closeNameSearch();
            const version=++cameraVersion; openingCamera=true; $('camBtn').disabled=true; if(canFeatures())renderCart();
            initAudio();
            const v=lector?.video||$('video'), current=()=>version===cameraVersion&&!!user;
            try {
                const localStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}},audio:false});
                if(!current()){localStream.getTracks().forEach(x=>x.stop());return;}
                stream=localStream; v.srcObject=stream; await v.play(); if(!current())return;
                const track=stream.getVideoTracks()[0];
                try {
                    if(track?.getCapabilities?.().focusMode?.includes('continuous')){
                        // Opcional: no impedir el escaneo si el controlador rechaza esta mejora.
                        track.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{});
                    }
                } catch(e) {console.debug('[Consulta] Enfoque automático no disponible',e);}
                let det=null, localDecode=null;
                try {
                    if(typeof window.BarcodeDetector==='function'){
                        let formats=nativeFormats;
                        if(typeof window.BarcodeDetector.getSupportedFormats==='function'){
                            const supported=await cameraDeadline(window.BarcodeDetector.getSupportedFormats(),1200);
                            formats=nativeFormats.filter(x=>supported.includes(x));
                        }
                        if(formats.length)det=new window.BarcodeDetector({formats});
                    }
                } catch(e){console.warn('[Consulta] Detector nativo no disponible',e);}
                if(!current())return;
                try {localDecode=makeLocalDecoder();} catch(e){console.warn('[Consulta] ZXing no disponible',e);}
                if(!det&&!localDecode){await fallo('scanDecoderErr');return;}
                scanning=true; $('camLine').classList.remove('hide');
                syncCameraLoading(); armCameraIdle();
                // Un flujo de vídeo, una sola lectura por ciclo. El lector local auxilia al nativo si no reconoce códigos.
                (async()=>{
                    let lastNative=Date.now(), lastLocal=0, failures=0, normalSince=null, lastHard=0, readEpoch=cameraReadEpoch;
                    while(scanning&&current()){
                        if(busy||cartBusy){await sleep(150);continue;}
                        if(readEpoch!==cameraReadEpoch){readEpoch=cameraReadEpoch;lastNative=Date.now();normalSince=null;lastHard=0;}
                        if(v.readyState<2||!v.videoWidth||!v.videoHeight){await sleep(150);continue;}
                        let code=null;
                        if(det){
                            try {
                                const results=await cameraDeadline(det.detect(v),1000);
                                if(!current()||!scanning)return;
                                if(busy||cartBusy||readEpoch!==cameraReadEpoch)continue;
                                const match=results.find(x=>x.rawValue&&checkOk(String(x.rawValue).trim()));
                                if(match){code=match.rawValue;lastNative=Date.now();}
                                failures=0;
                            } catch(e){
                                if(!current()||!scanning)return;
                                if(busy||cartBusy||readEpoch!==cameraReadEpoch)continue;
                                if(++failures>=2||e.message==='Scanner timeout'){
                                    console.warn('[Consulta] Cambiando a ZXing',e);det=null;
                                }
                            }
                        }
                        if(!code&&localDecode&&(!det||Date.now()-lastNative>=5000)&&Date.now()-lastLocal>=400){
                            lastLocal=Date.now();
                            try {
                                const now=Date.now();
                                if(normalSince===null)normalSince=now;
                                const hard=now-normalSince>=2000&&now-lastHard>=2000;
                                if(hard)lastHard=now;
                                code=localDecode(v,hard);
                                if(code&&!checkOk(String(code).trim()))code=null;
                                if(code)normalSince=null;
                            }
                            catch(e){console.warn('[Consulta] Error de ZXing',e);localDecode=null;}
                        }
                        if(!current()||!scanning)return;
                        if(!det&&!localDecode){await fallo('scanDecoderErr');return;}
                        if(code&&lector){beep();await stopCam();lector.codigo(String(code).trim());return;}
                        if(code)onCode(code);else if(Date.now()-lastSeenAt>750)lastCode='';
                        await sleep(det?150:250);
                    }
                })();
            } catch(e){if(current()){console.warn('[Consulta] Error de cámara',e);await fallo('camErr');}}
            finally {if(current()){openingCamera=false;$('camBtn').disabled=false;}}
            applyLang();
        }
        async function stopCam() {
            ++cameraVersion; ++cameraReadEpoch; scanning=false; openingCamera=false; $('camBtn').disabled=false;
            clearCameraIdle(); syncCameraLoading();
            if(stream){stream.getTracks().forEach(x=>x.stop());stream=null;}
            const v=$('video'); v.srcObject=null;
            if(lectorExterno){lectorExterno.video.srcObject=null;lectorExterno.video.hidden=true;lectorExterno=null;}
            $('camLine').classList.add('hide');
            applyLang();
        }
        $('camBtn').onclick = () => scanning ? stopCam() : startCam();
        document.addEventListener('visibilitychange',()=>{if(document.hidden&&(scanning||openingCamera))stopCam();});
        window.addEventListener('pagehide',()=>{if(scanning||openingCamera)stopCam();});

        /* ---------- Consulta ---------- */
        let busy = false, lastCode = '', lastAt = 0, lastSeenAt=0, lastView = null;
        function checkOk(c) { // valida dígito de control EAN-8, UPC-A y EAN-13
            if (!/^(\d{8}|\d{12,13})$/.test(c)) return true; // códigos internos: pasan
            const d = c.split('').map(Number), chk = d.pop();
            const sum = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
            return (10 - sum % 10) % 10 === chk;
        }

        function onCode(raw) {
            const c = String(raw).trim(), now = Date.now();
            const held=c===lastCode; lastSeenAt=now;
            if (!c || held || busy || cartBusy || !['scan','cart'].includes(activeTab) || !checkOk(c) || (c === lastCode && now - lastAt < 3000)) return;
            lastCode = c; lastAt = now; beep(); consultar(c);
        }
        $('goBtn').onclick = () => { initAudio(); const c = $('manual').value.trim(); if (c) { lastCode = c; lastAt = Date.now(); consultar(c); } };
        $('manual').addEventListener('keydown', e => { if (e.key === 'Enter') $('goBtn').click(); });

        function setStatus(msg, bad, tab=activeTab) { const s = $(tab==='cart'?'cartScanStatus':'status'); s.className = 'status' + (bad ? ' bad' : ''); s.innerHTML = msg || ''; }
        $('cartGo').onclick=()=>{initAudio();const c=$('cartCode').value.trim();if(c)consultar(c);};
        $('cartCode').onkeydown=e=>{if(e.key==='Enter')$('cartGo').click();};
        function variantes(c) {
            const v = [];
            if (/^\d{12}$/.test(c)) v.push('0' + c);          // UPC-A -> EAN-13
            if (/^0\d{12}$/.test(c)) v.push(c.slice(1));      // EAN-13 con 0 -> UPC-A
            return v;
        }
        let escanerSesion=null;
        async function pedir(codigo, sessionEpoch) {
            if (!user || sessionEpoch!==epoch) throw Error(t('roleError'));
            const r=await escanerSesion.pedir(codigo,()=>sessionEpoch===epoch);
            if(r.estado==='lista'&&sessionEpoch===epoch&&canViewCommercial()){
                const {data}=await sb.from('consulta_respuestas_admin').select('datos').eq('solicitud_id',r.solicitudId).maybeSingle();
                if(sessionEpoch!==epoch)throw Error('Sesión finalizada');
                r.admin=data?.datos;
            }
            return r;
        }
        async function consultar(codigo) {
            if (busy || !user || !['scan','cart'].includes(activeTab) || (activeTab==='cart'&&(!canFeatures()||cartBusy))) return;
            const current=epoch, origin=activeTab, navVersion=tabVersion, autoAdd=origin==='cart';
            $('goBtn').disabled=true; $('cartGo').disabled=true; $('ficha').setAttribute('aria-busy','true'); busy=true;
            ++cameraReadEpoch; clearCameraIdle(); syncCameraLoading(); if(canFeatures())renderCart();
            if (origin==='scan') { lastView=null; $('ficha').replaceChildren(); }
            setStatus('');
            try {
                let r=await pedir(codigo,current);
                if(r.estado==='no_encontrado') for(const alt of variantes(codigo)){r=await pedir(alt,current); if(r.estado!=='no_encontrado') break;}
                if(current!==epoch || navVersion!==tabVersion) return;
                if(r.estado==='lista') {
                    setStatus('');
                    if(autoAdd){
                        const ok=await addProduct(r.solicitudId,'cart');
                        if(current===epoch&&navVersion===tabVersion&&ok){$('cartCode').value='';setStatus('',false,'cart');}
                    }else{lastView={d:r.datos,a:r.admin,id:r.solicitudId};renderFicha(r.datos,r.admin);addHist(r.datos);}
                } else if(r.estado==='no_encontrado') setStatus(t('notFound')+': '+esc(codigo),true);
                else setStatus(t(r.estado==='timeout'?'noReply':'error'),true);
            } catch(e){if(current===epoch&&navVersion===tabVersion)setStatus(t('error')+': '+esc(e.message||e),true,origin);}
            finally {
                busy=false; lastSeenAt=Date.now(); syncCameraLoading(); armCameraIdle();
                $('goBtn').disabled=false; $('cartGo').disabled=false; $('ficha').setAttribute('aria-busy','false'); if(canFeatures())renderCart();
            }
        }

        /* ---------- Ficha ---------- */
        const fmt = (n, d = 2) => n == null ? t('missing') : Number(n).toLocaleString(lang === 'zh' ? 'zh-CN' : 'es-VE', { minimumFractionDigits: d, maximumFractionDigits: d });
        const fecha = s => { if (!s) return t('missing'); const [y, m, d] = s.split('-'); return d + '/' + m + '/' + y; };
        function almacen(d, re) { return (d.stock || []).find(x => re.test(x.almacen || '')); }
        function filaStock(label, f) {
            const neg = f && f.cantidad < 0;
            return `<div class="stock-cell"><span>${label}</span><strong class="stock-value ${neg ? 'warn' : ''}">${!f ? '<small>'+t('missing')+'</small>' : neg ? '0 <small>(' + fmt(f.cantidad, 0) + ')</small>' : fmt(f.cantidad, 0)}</strong></div>`;
        }
        function renderFicha(d, a) {
            const total = d.stock_total != null && Number.isFinite(Number(d.stock_total)) ? Number(d.stock_total) : (d.stock || []).reduce((s,f)=>s+(Number(f.cantidad)||0),0);
            const viewRate=d.tasa;
            const viewBs=d.venta_bs;
            const stockState=total<=0?'stockOut':!(Number(d.ventas_30d)>0)?'stockNoSales':total/Number(d.ventas_30d)>=1.5?'stockEnough':total/Number(d.ventas_30d)>=.6?'stockLow':'stockCritical';
            const cob = d.ventas_30d > 0 ? fmt(total / d.ventas_30d, 1) + ' <span class="metric-unit">' + t('months') + '</span>' : t('missing');
            const p = d.proveedor;
            let h = `<article class="card product-card">
    <div class="product-head"><h2 class="name">${esc(d.nombre)}</h2>
    <p class="sub">${esc(d.presentacion || '')}${d.activo ? '' : ' · ' + t('inactive')}</p>
    <div class="product-code">${t('code')} <b>${esc(d.codigo)}</b></div></div>
    <div class="price"><div><small>${t('sale')}</small><b><span class="price-currency">$</span> ${fmt(d.venta_usd)}</b></div><div class="bs-price"><small>${t('saleBs')}</small><span>Bs ${fmt(viewBs)}</span></div></div>
    <section class="stock-section"><div class="stock-head"><h3>${t('inventory')}</h3><span class="stock-badge ${stockState}"><span aria-hidden="true">${({stockEnough:'✓',stockLow:'↓',stockCritical:'!',stockOut:'×',stockNoSales:'–'})[stockState]}</span>${t(stockState)}</span></div><div class="stock-grid">
    ${filaStock(t('floor'), almacen(d, /piso/i))}
    ${filaStock(t('store'), almacen(d, /dep/i))}
    <div class="stock-cell stock-total"><span>${t('stockTotalShort')}</span><strong class="stock-value">${fmt(total, 0)}</strong></div></div></section>
    ${canFeatures() && lastView?.id ? `<section class="print-cta"><button id="addCartBtn" class="btn scan-button" type="button" ${cartBusy||busy?'disabled':''}>${t('printAdd')}</button><p id="printFeedback" class="print-feedback" role="status"></p></section>` : ''}
    <div class="metrics"><div class="metric"><span>${t('sold30')}</span><strong>${fmt(d.ventas_30d, 0)}</strong></div>
    <div class="metric"><span>${t('cover')}</span><strong>${cob}</strong><small>${t('coverFormula')}</small></div></div>
    <div class="supplier"><div class="row"><span>${t('rate')} Bs/$</span><span>${fmt(viewRate, 4)}</span></div>
    <div class="row"><span>${t('supplier')}</span><span>${p ? esc(p.nombre) : t('missing')}</span></div>
    <div class="row"><span>${t('lastEntry')}</span><span>${p ? esc(fecha(p.fecha)) : t('missing')}</span></div></div>`;
            if (canViewCommercial() && a) {
                const m = d.venta_usd > 0 && a.costo_usd != null ? (d.venta_usd - a.costo_usd) / d.venta_usd * 100 : null;
                // Los importes Bs conservan mas precision que los USD redondeados.
                const numeroComercial = x => (typeof x === 'number' || (typeof x === 'string' && x.trim() !== '')) && Number.isFinite(Number(x)) ? Number(x) : null;
                const venta = numeroComercial(d.venta_bs), costo = numeroComercial(a.costo_bs);
                const utilidad = Object.prototype.hasOwnProperty.call(a, 'utilidad_pct')
                    ? numeroComercial(a.utilidad_pct)
                    : venta != null && venta >= 0 && costo != null && costo > 0 ? (venta / costo - 1) * 100 : null;
                h += `<h3 class="admin-heading">${t('commercial')}</h3><div class="metrics">
      <div class="metric"><span>${t('cost')}</span><strong>$ ${fmt(a.costo_usd)}</strong><small>${t('costBs')}: ${fmt(a.costo_bs)}</small></div>
      <div class="metric"><span>${t('margin')}</span><strong class="${m != null && m < 15 ? 'warn' : ''}">${m == null ? t('missing') : fmt(m, 1) + ' %'}</strong></div>
      <div class="metric"><span>${t('suggested')}</span><strong>${fmt(d.ventas_30d!=null ? Math.max(0,Math.ceil(1.5*Number(d.ventas_30d)-total)) : a.pedido_sugerido, 0)}</strong></div>
      <div class="metric"><span>${t('markupCost')}</span><strong class="${utilidad != null && utilidad < 0 ? 'warn' : ''}">${utilidad == null || !Number.isFinite(utilidad) ? t('missing') : fmt(utilidad, 2) + ' %'}</strong></div></div>`;
            }
            $('ficha').innerHTML = h + '</article>';
            if($('addCartBtn')) $('addCartBtn').onclick=()=>addProduct(lastView.id);
        }

        /* ---------- Historial (solo datos públicos, sin costo) ---------- */
        let hist = [];
        // Historial separado por cuenta; no se importa el historial compartido anterior.
        function addHist(d) {
            hist = [{ c: d.codigo, n: d.nombre, p: d.venta_usd, ts: Date.now() }].concat(hist.filter(x => x.c !== d.codigo)).slice(0, 10);
            if(user) store.set('hist:'+user.id, JSON.stringify(hist)); renderHist();
        }
        function renderHist() {
            const b = $('histBox');
            if (!hist.length) { b.innerHTML = `<span class="sub">${t('empty')}</span>`; return; }
            b.innerHTML = hist.map((x, i) => `<button type="button" class="hist-i" data-i="${i}"><div><div>${esc(x.n)}</div><small>${esc(x.c)} · ${new Date(x.ts).toLocaleString(lang === 'zh' ? 'zh-CN' : 'es-VE', { dateStyle: 'short', timeStyle: 'short' })}</small></div><b>$ ${fmt(x.p)}</b></button>`).join('');
            b.querySelectorAll('.hist-i').forEach(e => e.onclick = () => {
                document.querySelector('nav button[data-tab="scan"]').click();
                setScanPanel(null);
                consultar(hist[+e.dataset.i].c);
            });
        }

        /* ---------- Carrito, tareas y notificaciones ---------- */
        let cart=[], sent=[], tasks=[], notices=[], recipients=[], channels=[], pollTimer=null, refreshTimer=null;
        let cartBusy=false, taskBusy=false, cartSeq=0, taskSeq=0, archive=false;
        let cartToastTimer=null;
        function hideCartToast(){clearTimeout(cartToastTimer);$('cartToast').classList.remove('is-visible');$('cartToastText').textContent='';}
        function showCartToast(text){clearTimeout(cartToastTimer);$('cartToastText').textContent=text;$('cartToast').classList.add('is-visible');cartToastTimer=setTimeout(()=>{$('cartToast').classList.remove('is-visible');},2200);}
        let taskDraft=new Map(), cartReady=false, cameraVersion=0;
        let taskNames=new Map(), taskNamesFailed=false, showAllCompleted=false;
        const taskDetail=$('taskDetail');
        let taskAlertTimer=null, taskAlertVoices=new Set(), lastTaskPulse=-Infinity, lastTaskVibration=-Infinity;
        let seenNoticeIds=new Set(), ackPending=new Set(), ackInFlight=false;
        const byId=(a,id)=>a.find(x=>x.id===id);
        const dateTime=v=>v?new Date(v).toLocaleString(lang==='zh'?'zh-CN':'es-VE'):t('missing');
        const terminal=x=>['completada','cancelada'].includes(x.estado);
        const clockActive=x=>['pendiente','en_proceso'].includes(x.estado);
        const clockOverdue=(x,now)=>clockActive(x)&&Date.parse(x.fecha_limite)<now;
        const reportedByMe=x=>!!user && x.estado==='por_verificar' && x.asignado_a===user.id;
        const finishedForViewer=x=>terminal(x)||reportedByMe(x);
        const finishedDate=x=>reportedByMe(x)?(x.reportado_en||x.actualizado_en):(x.completado_en||x.actualizado_en);
        Object.assign(T.es,{confirmVerifyTitle:'¿Verificar tarea?',confirmVerifyText:'Confirmas que el informe es correcto. La tarea pasará a Completadas definitivamente.',returnReason:'Motivo de devolución (obligatorio)',cancelReason:'Motivo de cancelación (obligatorio)',reasonRequired:'Escribe el motivo para continuar.',reasonPlaceholder:'Explica el motivo…'});
        Object.assign(T.zh,{confirmVerifyTitle:'确认验收任务？',confirmVerifyText:'确认报告无误。任务将正式移至已完成。',returnReason:'退回原因（必填）',cancelReason:'取消原因（必填）',reasonRequired:'请填写原因后继续。',reasonPlaceholder:'请说明原因…'});
        Object.assign(T.es,{pausedDeadline:'Plazo pausado durante la revisión',confirmReportText:'Pasará a Completadas en tu cuenta. El plazo se pausará mientras tu responsable revisa el informe.',confirmCorrectText:'La tarea regresará al trabajador para su corrección y el contador se reanudará con el tiempo que tenía al reportarla.'});
        Object.assign(T.zh,{pausedDeadline:'验收期间暂停计时',confirmReportText:'任务将移至你的已完成列表，等待负责人验收期间暂停计时。',confirmCorrectText:'任务将退回员工修改，并从提交报告时的剩余时间继续计时。'});
        Object.assign(T.es,{cartChanged:'El carrito cambió. Revísalo antes de enviar.'});
        Object.assign(T.zh,{cartChanged:'购物车已变更，请检查后重新提交。'});
        function finishCartConfirm(){ $('cartConfirm').close(); }
        let taskConfirmResolve=null, taskConfirmNeedsReason=false;
        const taskReasonDraft=new Map();
        function finishTaskConfirm(value){
            const resolve=taskConfirmResolve; taskConfirmResolve=null;
            if($('taskConfirm').open)$('taskConfirm').close();
            taskConfirmNeedsReason=false;
            $('taskConfirmReason').value='';$('taskConfirmReasonError').textContent='';
            $('taskConfirmReason').removeAttribute('aria-invalid');$('taskConfirmReasonWrap').classList.add('hide');
            if(resolve)resolve(value);
        }
        $('taskConfirmNo').onclick=()=>finishTaskConfirm(false);
        $('taskConfirmReason').oninput=()=>{$('taskConfirmReasonError').textContent='';$('taskConfirmReason').removeAttribute('aria-invalid');};
        $('taskConfirmYes').onclick=()=>{
            if(!taskConfirmResolve)return;
            const reason=taskConfirmNeedsReason?$('taskConfirmReason').value.trim():null;
            if(taskConfirmNeedsReason&&!reason){$('taskConfirmReasonError').textContent=t('reasonRequired');$('taskConfirmReason').setAttribute('aria-invalid','true');$('taskConfirmReason').focus();return;}
            finishTaskConfirm({reason});
        };
        $('taskConfirm').addEventListener('cancel',e=>{e.preventDefault();finishTaskConfirm(false);});
        function askTaskConfirm(action,x){
            if(taskConfirmResolve)return Promise.resolve(false);
            const key=({start:'Start',report:'Report',verify:'Verify',correct:'Correct',cancelTask:'Cancel'})[action];
            if(!key)return Promise.resolve(false);
            $('taskConfirmTitle').textContent=t('confirm'+key+'Title');
            $('taskConfirmText').textContent=t('confirm'+key+'Text');
            $('taskConfirmName').textContent=x.titulo||'';
            taskConfirmNeedsReason=['correct','cancelTask'].includes(action);
            $('taskConfirmReasonWrap').classList.toggle('hide',!taskConfirmNeedsReason);
            $('taskConfirmReasonLabel').textContent=t(action==='correct'?'returnReason':'cancelReason');
            $('taskConfirmReason').placeholder=t('reasonPlaceholder');
            $('taskConfirmReason').value=taskConfirmNeedsReason?(taskReasonDraft.get(x.id+'|'+action)||''):'';
            $('taskConfirmReason').required=taskConfirmNeedsReason;
            $('taskConfirmReasonError').textContent='';$('taskConfirmReason').removeAttribute('aria-invalid');
            $('taskConfirmYes').textContent=t(action==='verify'?'verify':action==='correct'?'correct':action==='cancelTask'?'cancelTask':'confirmYes');
            $('taskConfirmYes').classList.toggle('danger',action==='cancelTask');
            return new Promise(resolve=>{
                taskConfirmResolve=resolve;
                try{$('taskConfirm').showModal();$('taskConfirmNo').focus();}
                catch(e){finishTaskConfirm(false);msg('taskMsg',t('modalError'),true);}
            });
        }
        const msg=(id,text,bad=false)=>{const e=$(id);e.textContent=text;e.classList.toggle('bad',bad);};
        const errorMsg=e=>t('error')+': '+(e?.message||String(e));
        async function rpc(name,args={}){const {data,error}=await sb.rpc(name,args);if(error)throw error;return data;}
        async function rows(q){const {data,error}=await q;if(error)throw error;return data||[];}
        const button=(label,action,id='',extra='')=>`<button type="button" class="btn ghost sm ${extra}" data-action="${action}" data-id="${esc(id)}">${t(label)}</button>`;
        const emptyCard=()=>`<div class="card feature-text">${t('emptyList')}</div>`;
        const namePanel=$('namePanel'), nameInput=$('productName'), nameResults=$('nameResults');
        let nameTimer, nameRequest;
        const nameCache=new Map(), nameCacheTTL=10*60*1000, nameCacheLimit=100;
        async function findProducts(term,request){
            const key=user.id+':'+term.toLowerCase();
            const cached=nameCache.get(key);
            if(cached){
                nameCache.delete(key);
                if(cached.expires>Date.now()){
                    nameCache.set(key,cached);
                    return cached.rows;
                }
            }
            const pattern=term.replace(/[\\%_]/g,'\\$&');
            const {data,error}=await sb.from('articulos').select('codigoInterno,codigoBarras,descripcion')
                .ilike('descripcion','%'+pattern+'%').order('descripcion').limit(30).abortSignal(request.signal);
            if(error)throw error;
            if(!request.signal.aborted && Array.isArray(data)){
                if(nameCache.size>=nameCacheLimit)nameCache.delete(nameCache.keys().next().value);
                nameCache.set(key,{rows:data,expires:Date.now()+nameCacheTTL});
            }
            return data;
        }
        function clearMatches(){
            clearTimeout(nameTimer);
            nameRequest?.abort(); nameRequest=null;
            nameResults.replaceChildren();
            $('nameStatus').textContent='';
        }
        function closeNameSearch(){
            if(namePanel.hidden)return;
            clearMatches(); nameInput.value=''; namePanel.hidden=true;
            document.querySelectorAll('[aria-controls="namePanel"]').forEach(b=>b.setAttribute('aria-expanded','false'));
        }
        function prepareNameSearch(id,tools){
            closeNameSearch();
            if(id!=='namePanel')return;
            if(scanning||openingCamera)stopCam();
            tools[0].parentElement.after(namePanel);
        }
        function searchNames(delay){
            clearMatches();
            const term=nameInput.value.trim(), origin=activeTab, status=$('nameStatus');
            if(!user||namePanel.hidden||!term)return;
            if([...term].length<2){status.textContent=t('nameMin');return;}
            const request=new AbortController(); nameRequest=request;
            nameTimer=setTimeout(async()=>{
                try{
                    const data=await findProducts(term,request);
                    if(request!==nameRequest)return;
                    const seen=new Set();
                    for(const item of data){
                        const internal=String(item.codigoInterno??'').trim(), bars=String(item.codigoBarras??'').trim();
                        const code=internal||bars;
                        if(!code||seen.has(code))continue;
                        seen.add(code);
                        const row=document.createElement('button'); row.type='button';
                        const codes=internal&&bars&&internal!==bars?internal+' · '+bars:code;
                        const icon=origin==='cart'?'M5 12h14M12 5v14':'M9 6l6 6-6 6';
                        row.innerHTML=`<span>${esc(item.descripcion)}<small>${esc(codes)}</small></span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}"/></svg>`;
                        if(origin==='cart')row.setAttribute('aria-label',`${t('printAdd')}: ${item.descripcion}, ${codes}`);
                        row.onclick=()=>{
                            if(request!==nameRequest||origin!==activeTab||busy||(origin==='cart'&&cartBusy))return;
                            initAudio(); closeNameSearch(); consultar(code);
                        };
                        nameResults.append(row);
                    }
                    status.textContent=!seen.size?t('nameEmpty'):data.length===30?t('nameLimit'):t('nameCount')+seen.size;
                }catch{if(request===nameRequest)status.textContent=t('nameError');}
            },delay);
        }
        nameInput.oninput=e=>{if(!e.isComposing)searchNames(400);};
        nameInput.onkeydown=e=>{
            if(e.isComposing)return;
            if(e.key==='Enter'){e.preventDefault();searchNames(0);}
            if(e.key==='Escape')closeNameSearch();
        };
        const scanTools=document.querySelectorAll('#tab-scan .scan-tools button');
        function setScanPanel(id){
            prepareNameSearch(id,scanTools);
            $('ficha').hidden=id==='historyPanel';
            scanTools.forEach(b=>{const panel=$(b.getAttribute('aria-controls'));panel.hidden=panel.id!==id;b.setAttribute('aria-expanded',String(!panel.hidden));});
            if(id==='codePanel') $('manual').focus();
            if(id==='namePanel')nameInput.focus();
        }
        scanTools.forEach(b=>b.onclick=()=>setScanPanel(b.getAttribute('aria-expanded')==='true'?null:b.getAttribute('aria-controls')));
        const cartTools=document.querySelectorAll('#tab-cart .scan-tools button');
        function setCartPanel(id){
            prepareNameSearch(id,cartTools);
            cartTools.forEach(b=>{const panel=$(b.getAttribute('aria-controls'));panel.hidden=panel.id!==id;b.setAttribute('aria-expanded',String(!panel.hidden));});
            $('cartCurrent').hidden=id==='sentPanel'||cart.length===0;
            $('cartEmptyState').hidden=id==='sentPanel'||cart.length>0||!cartReady;
            if(id==='sentPanel'&&activeTab==='cart'){ stopCam(); sentPage=0; loadSent(); }
            if(id==='cartCodePanel') $('cartCode').focus();
            if(id==='namePanel')nameInput.focus();
        }
        cartTools.forEach(b=>b.onclick=()=>setCartPanel(b.getAttribute('aria-expanded')==='true'?null:b.getAttribute('aria-controls')));
        function updateTopButton(){
            const remaining=document.documentElement.scrollHeight-innerHeight-scrollY;
            const show=scrollY>80 && remaining<=100;
            $('topBtn').hidden=!(activeTab==='scan' && show);
            $('cartTopBtn').hidden=!(activeTab==='cart' && show);
        }
        window.addEventListener('scroll',updateTopButton,{passive:true});
        window.addEventListener('resize',updateTopButton);
        new ResizeObserver(updateTopButton).observe(document.body);
        $('topBtn').onclick=()=>{ $('camBtn').focus({preventScroll:true});window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}); };
        $('cartTopBtn').onclick=()=>{ $('camBtn').focus({preventScroll:true});window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}); };
        function renderFeatures(){if(canFeatures())renderCart();if(canTasks())renderTasks();}
        function renderCart(){
            $('cartBadge').textContent=cart.length||'';
            $('cartCurrent').hidden=cart.length===0||!$('sentPanel').hidden;
            $('cartEmptyState').hidden=!$('sentPanel').hidden||cart.length>0||!cartReady;
            $('cartSend').disabled=!canSendCart();
            $('cartEmpty').disabled=busy||scanning||openingCamera||cartBusy||!cartReady||!cart.length;
            if($('addCartBtn'))$('addCartBtn').disabled=cartBusy||busy;
            carrito.render();
            const sentHtml=carrito.historial(sent);
            if($('sentList').dataset.rendered!==sentHtml){$('sentList').innerHTML=sentHtml;$('sentList').dataset.rendered=sentHtml;}
            paginar('sentPages',sentPage,sentTotal,n=>{sentPage=n;loadSent();});
            $('cartList').querySelectorAll('button,input,select').forEach(b=>b.disabled=cartBusy||busy);
        }
        const datosConsulta=window.hgConsultaDatos;
        let sentSeq=0, sentPage=0, sentTotal=0, historyPage=0, historyTotal=0;
        function paginar(id,page,total,cambiar){
            const el=$(id),pages=Math.ceil(total/datosConsulta.pagina);
            el.hidden=pages<=1;el.replaceChildren();
            if(el.hidden)return;
            const boton=(texto,n)=>{
                const b=document.createElement('button');b.type='button';b.className='btn ghost sm';
                b.disabled=n<0||n>=pages;b.textContent=texto;b.onclick=()=>cambiar(n);return b;
            };
            el.append(boton(lang==='zh'?'上一页':'Anterior',page-1),`${page+1} / ${pages}`,boton(lang==='zh'?'下一页':'Siguiente',page+1));
        }
        async function loadSent(){
            if(!canFeatures()||activeTab!=='cart'||$('sentPanel').hidden)return;
            const current=epoch, seq=++sentSeq;
            try{
                const desde=sentPage*datosConsulta.pagina;
                const {filas:list,total:count}=await carrito.rpc('historial',{desde,limite:datosConsulta.pagina,tipo:$('cartHistoryFilter').value||null});
                if(current!==epoch||seq!==sentSeq)return;
                if(sentPage&&!list.length){sentPage=0;return loadSent();}
                sent=list;sentTotal=count;renderCart();
            }catch(e){if(current===epoch&&seq===sentSeq)msg('cartMsg',errorMsg(e),true);}
        }
        async function loadCart(){if(!canFeatures()||cartBusy)return;const current=epoch, seq=++cartSeq;try{
            const a=await carrito.rpc('listar');
            if(current!==epoch||seq!==cartSeq||cartBusy)return;const changed=JSON.stringify(cart)!==JSON.stringify(a)||!cartReady;cart=a;cartReady=true;if(changed)renderCart();
        }catch(e){if(current===epoch&&seq===cartSeq)msg('cartMsg',errorMsg(e),true);}}
        async function cartOp(fn,success,uncertain=false,showSuccess=false){if(!canFeatures()||cartBusy)return false; const current=epoch;cartBusy=true;cartReady=false;++cartSeq;renderCart();try{await fn();if(current!==epoch)return false;$('cartMsg').textContent='';if(showSuccess&&success)showCartToast(t(success));return true;}catch(e){if(current===epoch)msg('cartMsg',uncertain?t('sendUnknown'):errorMsg(e),true);return false;}finally{if(current===epoch){cartBusy=false;renderCart();await loadCart();}}}
        async function addProduct(id,origin='scan'){if(!canFeatures()||!id||cartBusy)return false;const current=epoch;const b=$('addCartBtn');if(b)b.disabled=true;const ok=await cartOp(()=>rpc('impresion_carrito_agregar',{p_solicitud_id:id,p_copias:1}),'added',false,false);if(current===epoch){setStatus(ok?'':esc($('cartMsg').textContent),!ok,origin);if($('addCartBtn'))$('addCartBtn').disabled=false;if($('printFeedback')&&lastView?.id===id)msg('printFeedback',ok?'':$('cartMsg').textContent,!ok);}return ok;}
        $('cartEmpty').onclick=()=>{if(!busy&&!scanning&&!openingCamera&&!cartBusy&&confirm(t('confirmEmpty')))cartOp(()=>rpc('impresion_carrito_vaciar'),'saved');};
        function canSendCart(){return canFeatures()&&cartReady&&cart.length>0&&!busy&&!cartBusy;}
        $('cartList').onclick=async e=>{const b=e.target.closest('[data-action]');if(!b||cartBusy||busy)return;const id=b.dataset.id;if(b.dataset.action==='remove'){if(await cartOp(()=>rpc('impresion_carrito_eliminar',{p_carrito_id:id}),'saved'))renderCart();}};
        Object.assign(T.es,{newShort:'Nueva',assignTask:'Asignar',choosePeople:'Seleccionar personas',selectedPeople:'seleccionados',optionalCode:'Código (opcional)',optionalProduct:'Producto (opcional)',general:'Otro',chooseAtLeastOne:'Selecciona al menos una persona.',taskAssigned:'Tarea asignada.',tasksAssigned:'Tareas asignadas.',taskAssignPartial:'Asignaciones confirmadas:',taskAssignUnknown:'No se pudo confirmar la asignación a',taskAssignReview:'Revisa las tareas antes de volver a seleccionar a esta persona.'});
        Object.assign(T.zh,{newShort:'新建',assignTask:'指派',choosePeople:'选择人员',selectedPeople:'人已选择',optionalCode:'编码（可选）',optionalProduct:'商品（可选）',general:'其他',chooseAtLeastOne:'请至少选择一人。',taskAssigned:'任务已指派。',tasksAssigned:'任务已指派。',taskAssignPartial:'已确认指派：',taskAssignUnknown:'无法确认是否已指派给',taskAssignReview:'请查看任务记录后再选择此人。'});
        const taskTypes=['reposicion','verificacion_precio','conteo_fisico','vencimiento','ubicacion','etiquetado','general'], priorities=['baja','normal','alta','urgente'];
        Object.assign(T.es,{taskTitleHint:'Ej. Reponer mercancía del pasillo 3',taskDescriptionHint:'Describe la actividad que se debe realizar',taskCodeHint:'Código de barras',taskProductHint:'Nombre del producto',activityType:'Tipo de actividad',chooseType:'Selecciona un tipo',closeTaskDialog:'Cerrar nueva tarea',assignTask:'Asignar tarea'});
        Object.assign(T.zh,{taskTitleHint:'例如：补充第 3 通道的商品',taskDescriptionHint:'说明需要完成的工作',taskCodeHint:'商品条码',taskProductHint:'商品名称',activityType:'任务类型',chooseType:'请选择类型',closeTaskDialog:'关闭新建任务',assignTask:'指派任务'});
        const taskPeople=new Set();
        function taskRecipientRole(rol){
            if(rol==='supervisor')return lang==='zh'?'卖场主管':'Supervisor de piso';
            if(rol==='almacen')return lang==='zh'?'仓库员':'Almacenista';
            if(rol==='jefe_almacen')return lang==='zh'?'仓库主管':'Supervisor de almacén';
            return perfilesOperativos[rol]?.[lang==='zh'?1:0]||t('rEmp');
        }
        function renderTaskPeople(){
            const valid=new Set(recipients.map(x=>String(x.id)));
            for(const id of taskPeople)if(!valid.has(id))taskPeople.delete(id);
            const list=$('taskPeopleList'), markup=recipients.map(x=>`<label><input type="checkbox" value="${esc(x.id)}"><span>${esc(x.nombre_visible||t('unknownName'))}</span><small>${esc(taskRecipientRole(x.rol))}</small></label>`).join('');
            if(list.dataset.rendered!==markup){list.innerHTML=markup;list.dataset.rendered=markup;}
            list.querySelectorAll('input').forEach(e=>e.checked=taskPeople.has(e.value));
            const selectedLabel=lang==='es'&&taskPeople.size===1?'persona seleccionada':t('selectedPeople');
            $('taskPeopleSummary').textContent=taskPeople.size?`${taskPeople.size} ${selectedLabel}`:t('choosePeople');
            const selected=$('taskSelected');
            const chips=[...taskPeople].map(id=>{
                const person=recipients.find(x=>String(x.id)===id);
                const name=`${person.nombre_visible||t('unknownName')} · ${taskRecipientRole(person.rol)}`;
                return `<button type="button" data-remove-person="${esc(id)}" aria-label="${esc(t('remove')+' '+name)}"><span class="person">${esc(name)}<span aria-hidden="true">×</span></span></button>`;
            }).join('');
            if(selected.dataset.rendered!==chips){selected.innerHTML=chips;selected.dataset.rendered=chips;}
            if(taskPeople.size&&$('taskFormError').textContent===t('chooseAtLeastOne'))$('taskFormError').textContent='';
        }
        $('taskSelected').onclick=e=>{
            const chip=e.target.closest('[data-remove-person]');
            if(!chip||taskBusy)return;
            const index=[...taskPeople].indexOf(chip.dataset.removePerson);
            taskPeople.delete(chip.dataset.removePerson);
            renderTaskPeople();
            const chips=$('taskSelected').children;
            (chips[index]||chips[index-1]||$('taskRecipients').querySelector('summary')).focus({preventScroll:true});
        };
        $('taskPeopleList').onchange=e=>{if(e.target.type!=='checkbox'||taskBusy)return;const id=e.target.value;if(e.target.checked)taskPeople.add(id);else taskPeople.delete(id);renderTaskPeople();};
        function syncTaskNew(){
            const show=canAssign();
            $('taskToolbar').classList.toggle('hide',!show);
            $('taskNew').classList.toggle('hide',!show);
        }
        function closeTaskForm(reset=false){
            $('taskDialog').close();$('taskRecipients').open=false;syncTaskNew();
            if(reset){$('taskForm').reset();taskPeople.clear();$('taskPriority').value='normal';$('taskType').value='';$('taskFormError').textContent='';renderTaskPeople();}
        }
        function options(id,items){const el=$(id),old=el.value,markup=items.map(x=>`<option value="${esc(x.v)}">${esc(x.n)}</option>`).join('');if(el.dataset.rendered!==markup){el.innerHTML=markup;el.dataset.rendered=markup;if(items.some(x=>x.v===old))el.value=old;}}
        function renderTaskForm(){
            $('taskDismiss').setAttribute('aria-label',t('closeTaskDialog'));
            options('taskType',[{v:'',n:t('chooseType')},...taskTypes.map(x=>({v:x,n:t(x)}))]);
            $('taskType').options[0].disabled=true;
            const first=!$('taskPriority').options.length;
            options('taskPriority',priorities.map(x=>({v:x,n:t(x)})));
            if(first)$('taskPriority').value='normal';
            renderTaskPeople();
        }
        function taskActions(x){const own=x.asignado_a===user.id, manage=isAdmin||(role==='supervisor'&&x.creado_por===user.id);let a=[];if(own&&['supervisor','empleado'].includes(role)&&x.estado==='pendiente')a.push(['start','en_proceso']);if(own&&['supervisor','empleado'].includes(role)&&x.estado==='en_proceso')a.push(['report','por_verificar']);if(manage&&x.estado==='por_verificar')a.push(['verify','completada'],['correct','en_proceso']);if(manage&&!terminal(x))a.push(['cancelTask','cancelada']);return a;}
        function taskName(x, side) {
            const id=side==='to'?x.asignado_a:x.creado_por, n=taskNames.get(x.id);
            return (side==='to'?n?.asignada_a_nombre:n?.asignada_por_nombre)||(id===user.id?$('meName').textContent:byId(recipients,id)?.nombre_visible)||t('unknownName');
        }
        function taskRank(a,b,now=Date.now()) {
            const weight={urgente:0,alta:1,normal:2,baja:3};
            return Number(clockOverdue(b,now))-Number(clockOverdue(a,now))||(weight[a.prioridad]??4)-(weight[b.prioridad]??4)||Date.parse(a.fecha_limite)-Date.parse(b.fecha_limite);
        }
        Object.assign(T.es,{taskRef:'Tarea',closeDetail:'Cerrar detalle',todayTask:'Hoy',yesterdayTask:'Ayer',taskReportHint:'Describe el resultado y cualquier incidencia.'});
        Object.assign(T.zh,{taskRef:'任务',closeDetail:'关闭详情',todayTask:'今天',yesterdayTask:'昨天',taskReportHint:'请说明完成情况和遇到的问题。'});
        const taskNumber=x=>x.numero_tarea?`#${String(x.numero_tarea).padStart(4,'0')}`:'';
        function shortTaskDate(value){
            const date=new Date(value), today=new Date(), yesterday=new Date(today);
            yesterday.setDate(today.getDate()-1);
            const locale=lang==='zh'?'zh-CN':'es-VE';
            const day=date.toDateString()===today.toDateString()?t('todayTask'):
                date.toDateString()===yesterday.toDateString()?t('yesterdayTask'):
                date.toLocaleDateString(locale,{day:'numeric',month:'short',year:date.getFullYear()===today.getFullYear()?undefined:'numeric'});
            return day+(lang==='zh'?' ':', ')+date.toLocaleTimeString(locale,{hour:'numeric',minute:'2-digit'});
        }
        function taskTiming(x,full=false){
            if(clockActive(x))return `<span class="feature-timer" data-deadline="${esc(x.fecha_limite)}"></span>`;
            const review=x.estado==='por_verificar';
            const stamp=review?x.reportado_en:x.completado_en;
            const exact=Number.isFinite(Date.parse(stamp));
            const value=exact?stamp:x.actualizado_en;
            if(!Number.isFinite(Date.parse(value)))return t('taskNoDate');
            const label=!exact?'taskUpdated':review?'reportedDate':x.estado==='cancelada'?'taskCancelled':'taskFinished';
            const prefix=full||!exact?`${t(label)}: `:'';
            return `${prefix}<time datetime="${esc(value)}">${esc(full?dateTime(value):shortTaskDate(value))}</time>`;
        }
        function renderTasks(){
            if(!canTasks())return;
            const now=Date.now();
            const pending=tasks.filter(x=>!finishedForViewer(x)).sort((a,b)=>taskRank(a,b,now));
            const finished=tasks.filter(finishedForViewer).sort((a,b)=>Date.parse(finishedDate(b))-Date.parse(finishedDate(a)));
            const list=archive===null?[]:archive?finished:pending;
            if(taskDetail.open){
                const current=byId(list,taskDetail.dataset.id);
                if(!current||(current.actualizado_en||'')!==taskDetail.dataset.version){
                    finishTaskConfirm(false);
                    taskDetail.close();
                    msg('taskMsg',lang==='zh'?'任务已更新，请重新查看。':'La tarea cambió. Abre el detalle para revisar la actualización.');
                }
            }
            $('taskList').hidden=archive===null;
            $('taskPending').setAttribute('aria-pressed',String(archive===false));$('taskCompleted').setAttribute('aria-pressed',String(archive===true));
            $('pendingCount').textContent=pending.length;$('completedCount').textContent=historyTotal??'…';
            $('taskAllCompleted').classList.toggle('hide',!archive);$('taskAllCompleted').textContent=t(showAllCompleted?'recentCompleted':'allCompleted');
            paginar('taskPages',historyPage,archive?historyTotal:0,n=>{historyPage=n;loadTasks();});
            syncTaskNew();renderTaskForm();
            msg('taskNamesMsg',taskNamesFailed?t('namesError'):'',true);
            $('taskList').innerHTML=archive===null?'':list.length?list.map(x=>{
                const number=taskNumber(x), employee=role==='empleado';
                const important=['alta','urgente'].includes(x.prioridad);
                return `<button type="button" class="card task-card" data-task="${esc(x.id)}" data-state="${esc(x.estado)}" aria-haspopup="dialog" aria-controls="taskDetail">
                    <span class="task-heading">
                        <span class="task-title">${number?`<span class="task-number">${esc(number)}</span>`:''}${esc(x.titulo)}</span>
                        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
                    </span>
                    <span class="task-person">${employee?t('assignedBy')+': ':''}${esc(taskName(x,employee?'by':'to'))}${important?` · <span class="task-priority">${t('priority')}: ${t(x.prioridad)}</span>`:''}</span>
                    <span class="task-foot"><span class="task-state">${esc(t(reportedByMe(x)?'reportedWaiting':x.estado))}</span><span>${taskTiming(x)}</span></span>
                </button>`;
            }).join(''):`<div class="card feature-text">${t(archive?'finishedEmpty':'pendingEmpty')}</div>`;
            const badge=$('taskBadge'), count=pending.length;
            badge.textContent=count?String(count):'';badge.classList.toggle('amber',count>=3&&count<=5);badge.classList.toggle('red',count>=6);
            document.querySelector('nav button[data-tab="tasks"]').setAttribute('aria-label',t('tTasks')+(count?' · '+count+' '+t('pendingTasks'):''));updateTimers();window.dispatchEvent(new Event('hg:tasks-updated'));
        }
        let lastOverdueAlertSignature='';
        function updateTimers(){
            const overdueSignature=tasks.filter(x=>clockOverdue(x,Date.now())).map(x=>x.id).sort().join(',');
            if(overdueSignature!==lastOverdueAlertSignature){lastOverdueAlertSignature=overdueSignature;window.dispatchEvent(new Event('hg:tasks-updated'));}
            let crossed=false;
            document.querySelectorAll('[data-deadline]').forEach(e=>{
                const delta=Date.parse(e.dataset.deadline)-Date.now();if(!Number.isFinite(delta)){e.textContent=t('missing');return;}
                const n=Math.floor(Math.abs(delta)/1000), late=delta<0;
                const timer=[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':');
                e.textContent=(late?t('overdue')+' +':'')+timer;
                e.setAttribute('aria-label',`${t(late?'overdue':'remaining')} ${timer}`);
                e.classList.toggle('late',late);e.classList.toggle('soon',delta>=0&&delta<=3600000);
                const card=e.closest('.task-card');if(card){if(card.classList.contains('is-overdue')!==late)crossed=true;card.classList.toggle('is-overdue',late);}
            });
            // Move cards only when a deadline crosses; preserve typed report and focus where possible.
            if(crossed&&archive===false){const list=$('taskList'), sorted=[...tasks].filter(x=>!finishedForViewer(x)).sort((a,b)=>taskRank(a,b));const cards=new Map([...list.querySelectorAll('[data-task]')].map(e=>[e.dataset.task,e]));sorted.forEach((x,i)=>{const el=cards.get(x.id);if(el&&list.children[i]!==el)list.insertBefore(el,list.children[i]||null);});}
        }
        const peopleTTL=15*60*1000;
        let peopleUntil=0, namesUntil=0, noticeSeq=0, taskRead=0, tasksReady=false;
        const changedTasks=new Set();
        async function loadNotices(){
            if(!canTasks())return;
            const current=epoch,seq=++noticeSeq;
            try{
                const list=await rows(sb.from('tareas_notificaciones').select('id,leida')
                    .eq('usuario_id',user.id).eq('leida',false).order('creada_en',{ascending:false}).limit(100));
                if(current===epoch&&seq===noticeSeq)ingestNotices(list);
            }catch(e){if(current===epoch)console.warn('Avisos de tareas:',e.message);}
        }
        async function loadNames(a,current,seq){
            if(activeTab!=='tasks')return;
            const renovar=Date.now()>=namesUntil;
            const next=new Map(),faltan=[];
            for(const x of a){
                const old=taskNames.get(x.id);
                if(!renovar&&old&&old.de===x.creado_por&&old.para===x.asignado_a)next.set(x.id,old);
                else faltan.push(x);
            }
            let failed=false;
            try{
                for(let i=0;i<faltan.length;i+=100){
                    const lote=faltan.slice(i,i+100);
                    const nombres=await rpc('tareas_nombres_visibles',{p_tareas_ids:lote.map(x=>x.id)})||[];
                    if(current!==epoch||seq!==taskSeq)return;
                    for(const n of nombres){
                        const x=byId(lote,n.tarea_id);
                        if(x)next.set(x.id,{...n,de:x.creado_por,para:x.asignado_a});
                    }
                }
            }catch(e){failed=true;console.warn('Nombres de tareas:',e.message);}
            if(current!==epoch||seq!==taskSeq)return;
            const changed=taskNamesFailed!==failed||next.size!==taskNames.size||faltan.length;
            taskNames=next;taskNamesFailed=failed;
            if(renovar)namesUntil=Date.now()+peopleTTL;
            if(changed)renderTasks();
        }
        async function loadTasks(soloCambios=false){
            if(!canTasks()||taskBusy)return;
            const current=epoch,seq=++taskSeq,uid=user.id;
            const parcial=soloCambios===true&&tasksReady&&!taskRead;
            taskRead=seq;
            const ids=parcial?[...changedTasks]:null;
            changedTasks.clear();
            const visible=activeTab==='tasks',historial=visible&&archive===true;
            if(!historial)historyPage=0;
            try{
                const [activas,h]=await Promise.all([
                    datosConsulta.activas(sb,uid,tasks.filter(x=>!finishedForViewer(x)),ids),
                    historial?datosConsulta.historial(sb,uid,showAllCompleted,historyPage):
                        visible?datosConsulta.contarRecientes(sb,uid).then(count=>({count})):null
                ]);
                if(current!==epoch||seq!==taskSeq||taskBusy)return;
                if(historial&&historyPage&&!h.data.length){historyPage=0;return loadTasks();}
                const pendientes=new Set(activas.map(x=>x.id));
                const a=activas.concat((h?.data||[]).filter(x=>!pendientes.has(x.id)));
                const changed=JSON.stringify(tasks)!==JSON.stringify(a)||historyTotal!==h?.count;
                tasks=a;historyTotal=h?.count;tasksReady=true;
                if(changed||!$('taskList').children.length)renderTasks();
                if(visible)await loadNames(a,current,seq);
            }catch(e){
                if(current!==epoch||seq!==taskSeq)return;
                tasksReady=false;
                if(e.code==='PGRST103'&&historyPage){historyPage=0;return loadTasks();}
                msg('taskMsg',errorMsg(e),true);
            }finally{if(taskRead===seq)taskRead=0;}
        }
        async function taskOp(fn,onSuccess){if(!canTasks()||taskBusy)return false;const current=epoch;taskBusy=true;++taskSeq;$('taskList').setAttribute('aria-busy','true');try{await fn();if(current!==epoch)return false;msg('taskMsg',t('saved'));if(onSuccess)onSuccess();return true;}catch(e){if(current===epoch)msg('taskMsg',errorMsg(e),true);return false;}finally{if(current===epoch){taskBusy=false;$('taskList').setAttribute('aria-busy','false');await loadTasks();}}}
        $('taskPending').onclick=()=>{archive=archive===false?null:false;showAllCompleted=false;renderTasks();if(archive!==null)loadTasks();};
        $('taskCompleted').onclick=()=>{archive=archive===true?null:true;historyPage=0;showAllCompleted=false;renderTasks();if(archive!==null)loadTasks();};
        $('taskAllCompleted').onclick=()=>{showAllCompleted=!showAllCompleted;historyPage=0;renderTasks();loadTasks();};
        $('taskNew').onclick=async()=>{
            if(!canAssign()||taskBusy)return;
            if($('taskDialog').open)return;
            if(Date.now()>=peopleUntil){
                const current=epoch;
                $('taskNew').disabled=true;
                try{
                    const people=await rpc('tareas_destinatarios');
                    if(current!==epoch||!canAssign())return;
                    recipients=people||[];peopleUntil=Date.now()+peopleTTL;renderTaskPeople();
                }catch(e){if(current===epoch)msg('taskMsg',errorMsg(e),true);return;}
                finally{if(current===epoch)$('taskNew').disabled=false;}
                if(activeTab!=='tasks')return;
            }
            if(!recipients.length){msg('taskMsg',t('noRecipients'),true);return;}
            renderTaskForm();
            if(lastView&&!$('taskCode').value&&!$('taskProduct').value){$('taskCode').value=lastView.d.codigo||'';$('taskProduct').value=lastView.d.nombre||'';}
            $('taskDialog').showModal();
            $('taskDialog').scrollTop=0;
            $('taskRecipients').querySelector('summary').focus({preventScroll:true});
        };
        $('taskDismiss').onclick=$('taskFormClose').onclick=()=>{if(!taskBusy)closeTaskForm(true);};
        $('taskDialog').oncancel=e=>{e.preventDefault();if(!taskBusy)closeTaskForm(true);};
        $('taskDialog').onclose=()=>{if(canAssign()&&activeTab==='tasks')$('taskNew').focus({preventScroll:true});};
        $('taskForm').onfocusin=e=>{if(!e.target.closest('#taskRecipients,#taskSelected'))$('taskRecipients').open=false;};
        $('taskForm').onsubmit=async e=>{
            e.preventDefault();if(!canAssign()||taskBusy)return;
            const ids=[...taskPeople], err=$('taskFormError'), fields=$('taskFields');
            if(!ids.length){err.textContent=t('chooseAtLeastOne');$('taskRecipients').open=true;$('taskRecipients').querySelector('summary').focus();return;}
            const title=$('taskTitle').value.trim();if(!title){$('taskTitle').focus();return;}
            const params={p_titulo:title,p_descripcion:$('taskDescription').value.trim()||null,p_tipo:$('taskType').value,p_prioridad:$('taskPriority').value,p_codigo_producto:$('taskCode').value.trim()||null,p_nombre_producto:$('taskProduct').value.trim()||null,p_tarea_padre_id:null};
            const current=epoch;let completed=0, failed=null;
            taskBusy=true;++taskSeq;fields.disabled=true;$('taskNew').disabled=true;$('taskList').setAttribute('aria-busy','true');err.textContent='';msg('taskMsg','');
            try{
                for(const id of ids){
                    if(current!==epoch||!canAssign())return;
                    try{await rpc('tareas_crear',{...params,p_asignado_a:id});}
                    catch(ex){if(current!==epoch)return;failed={id,name:byId(recipients,id)?.nombre_visible||id,error:ex};taskPeople.delete(id);break;}
                    if(current!==epoch)return;
                    completed++;taskPeople.delete(id);
                }
                if(current!==epoch)return;
                if(failed){
                    // No repetir automáticamente una llamada de resultado incierto.
                    err.textContent=`${t('taskAssignPartial')} ${completed}/${ids.length}. ${t('taskAssignUnknown')} ${failed.name}. ${t('taskAssignReview')} (${errorMsg(failed.error)})`;
                    $('taskRecipients').open=true;renderTaskPeople();
                }else{closeTaskForm(true);archive=false;showAllCompleted=false;renderTasks();showCartToast(t(completed===1?'taskAssigned':'tasksAssigned'));}
            }finally{if(current===epoch){taskBusy=false;fields.disabled=false;$('taskNew').disabled=false;$('taskList').setAttribute('aria-busy','false');await loadTasks();}}
        };
        function showTaskDetail(x){
            const actions=taskActions(x).reverse();
            const product=[x.codigo_producto,x.nombre_producto].filter(Boolean).join(' · ');
            const field=(key,value,wide=false)=>`<div${wide?' class="task-note"':''}><dt>${t(key)}</dt><dd>${esc(value)}</dd></div>`;
            taskDetail.dataset.id=x.id;
            taskDetail.dataset.version=x.actualizado_en||'';
            $('taskDetailRef').textContent=`${t('taskRef')} ${taskNumber(x)}`;
            $('taskDetailClose').setAttribute('aria-label',t('closeDetail'));
            $('taskDetailContent').innerHTML=`
                <h3 id="taskDetailTitle">${esc(x.titulo)}</h3>
                <div class="task-state" data-state="${esc(x.estado)}">${esc(t(reportedByMe(x)?'reportedWaiting':x.estado))}</div>
                <dl>
                    ${field('assignedBy',taskName(x,'by'))}${field('assignedTo',taskName(x,'to'))}
                    ${field('activityType',t(x.tipo))}${field('priority',t(x.prioridad||'normal'))}
                    ${product?field('product',product,true):''}
                    ${x.descripcion?field('description',x.descripcion,true):''}
                    ${x.observaciones?field('reportLabel',x.observaciones,true):''}
                </dl>
                <div class="task-dates">
                    <div>${t('createdDate')}: ${esc(dateTime(x.creado_en))}</div>
                    <div>${x.estado==='por_verificar'?t('pausedDeadline'):t('deadline')+': '+esc(dateTime(x.fecha_limite))}</div>
                    ${terminal(x)&&x.reportado_en?`<div>${t('reportedDate')}: ${esc(dateTime(x.reportado_en))}</div>`:''}
                    ${clockActive(x)?'':`<div>${taskTiming(x,true)}</div>`}
                </div>
                ${actions.some(([k])=>k==='report')?`<label for="taskResult">${t('reportResult')}</label><textarea id="taskResult" rows="3" placeholder="${esc(t('taskReportHint'))}">${esc(taskDraft.get(x.id)||'')}</textarea>`:''}
                <div id="taskDetailError" role="alert"></div>
                ${actions.length?`<div class="feature-actions">${actions.map(([k,v])=>button(k,k+'|'+v,x.id,k==='cancelTask'?'danger':k==='correct'?'':'task-main-action')).join('')}</div>`:''}`;
            taskDetail.showModal();
            taskDetail.scrollTop=0;
        }
        $('taskList').onclick=e=>{
            const card=e.target.closest('[data-task]');
            if(!card||!canTasks()||taskBusy)return;
            const x=byId(tasks,card.dataset.task);
            if(x)showTaskDetail(x);
        };
        $('taskDetailClose').onclick=()=>taskDetail.close();
        taskDetail.onclose=()=>{
            if(taskDetail.open)return;
            $('taskDetailContent').replaceChildren();
            if(canTasks()&&activeTab==='tasks'){
                const card=[...$('taskList').children].find(el=>el.dataset.task===taskDetail.dataset.id);
                (card||$(archive?'taskCompleted':'taskPending')).focus({preventScroll:true});
            }
        };
        taskDetail.oninput=e=>{
            if(e.target.id!=='taskResult')return;
            if(e.target.value)taskDraft.set(taskDetail.dataset.id,e.target.value);
            else taskDraft.delete(taskDetail.dataset.id);
            $('taskDetailError').textContent='';
        };
        taskDetail.onclick=async e=>{
            const b=e.target.closest('[data-action]');if(!b||!canTasks()||taskBusy)return;const id=b.dataset.id,current=epoch,[action,state]=b.dataset.action.split('|');
            const x=byId(tasks,id);if(!x||!taskActions(x).some(([k,v])=>k===action&&v===state))return;
            let comment=action==='report'?$('taskResult').value.trim():null;
            if(action==='report'&&!comment){msg('taskDetailError',t('commentRequired'),true);$('taskResult').focus();return;}
            const decision=await askTaskConfirm(action,x);if(!decision)return;
            if(['correct','cancelTask'].includes(action))comment=decision.reason;
            if(current!==epoch||!canTasks()||taskBusy||activeTab!=='tasks')return;
            const latest=byId(tasks,id);
            if(!latest||!taskActions(latest).some(([k,v])=>k===action&&v===state)){taskDetail.close();msg('taskMsg',t('error'),true);loadTasks();return;}
            const reasonKey=id+'|'+action;
            if(['correct','cancelTask'].includes(action))taskReasonDraft.set(reasonKey,comment);
            taskDetail.querySelectorAll('[data-action],textarea').forEach(el=>el.disabled=true);
            const saved=await taskOp(()=>rpc('tareas_cambiar_estado',{p_tarea_id:id,p_nuevo_estado:state,p_comentario:comment}),()=>{
                taskDetail.close();
                taskDraft.delete(id);taskReasonDraft.delete(id+'|correct');taskReasonDraft.delete(id+'|cancelTask');
                if(action==='report'){
                    // RPC confirmada: mostrar la entrega sin esperar a Realtime. La recarga obtiene los tiempos oficiales.
                    tasks=tasks.map(item=>item.id===id?{...item,estado:'por_verificar',observaciones:comment,reportado_en:new Date().toISOString()}:item);
                    archive=true;historyPage=0;showAllCompleted=false;renderTasks();msg('taskMsg',t('reportSent'));
                }else renderTasks();
            });
            if(!saved&&current===epoch&&taskDetail.open&&taskDetail.dataset.id===id){
                taskDetail.querySelectorAll('[data-action],textarea').forEach(el=>el.disabled=false);
                msg('taskDetailError',$('taskMsg').textContent,true);
            }
        };
        const TASK_ALERT_MS=3500;
        function hasUnseenTaskNotices(){return notices.some(n=>!n.leida&&!seenNoticeIds.has(n.id));}
        window.hgSuenaTarea=id=>actx?.state==='running' && taskAlertVoices.size>0 && notices.some(n=>n.id===id&&!n.leida&&!seenNoticeIds.has(id));
        // La alarma de tareas es solo para supervisores y empleados; los administradores conservan el contador.
        function shouldTaskAlert(){return canTasks()&&['supervisor','empleado'].includes(role)&&activeTab!=='tasks'&&!document.hidden&&hasUnseenTaskNotices();}
        function flushTaskSound(){
            if(!shouldTaskAlert()||actx?.state!=='running'||performance.now()-lastTaskPulse< TASK_ALERT_MS-150)return;
            lastTaskPulse=performance.now();
            try{
                window.hgAlarmas.tocar(actx,'tareas',taskAlertVoices);
            }catch(e){}
        }
        function taskAlertPulse(){
            if(!shouldTaskAlert()){stopTaskAlert();return;}
            flushTaskSound();
            if(performance.now()-lastTaskVibration>=TASK_ALERT_MS-150){lastTaskVibration=performance.now();try{if(navigator.vibrate)navigator.vibrate([160,90,160,90,160]);}catch(e){}}
        }
        function stopTaskAlert(){
            const wasActive=taskAlertTimer!==null||taskAlertVoices.size>0;
            if(taskAlertTimer!==null)clearInterval(taskAlertTimer);
            taskAlertTimer=null;lastTaskPulse=-Infinity;lastTaskVibration=-Infinity;
            taskAlertVoices.forEach(o=>{try{o.stop();o.disconnect();}catch(e){}});taskAlertVoices.clear();
            if(wasActive)try{if(navigator.vibrate)navigator.vibrate(0);}catch(e){}
            document.querySelector('nav button[data-tab="tasks"]').classList.remove('task-attention');
        }
        function syncTaskAlert(){
            if(!shouldTaskAlert()){stopTaskAlert();return;}
            document.querySelector('nav button[data-tab="tasks"]').classList.add('task-attention');
            if(taskAlertTimer===null){taskAlertPulse();taskAlertTimer=setInterval(taskAlertPulse,250);}
        }
        // Reconocer únicamente avisos realmente recuperados; no marcar avisos que lleguen después.
        async function ackTaskNotices(){
            if(!canTasks()||ackInFlight||!ackPending.size)return;
            const current=epoch, ids=[...ackPending];ackInFlight=true;
            try{
                for(let i=0;i<ids.length;i+=5){
                    if(current!==epoch)return;
                    await Promise.allSettled(ids.slice(i,i+5).map(async id=>{
                        await rpc('tareas_notificaciones_marcar_leidas',{p_notificacion_id:id});
                        if(current===epoch)ackPending.delete(id);
                    }));
                }
            }finally{if(current===epoch)ackInFlight=false;}
        }
        function ingestNotices(a){
            notices=a;
            if(activeTab==='tasks'&&!document.hidden){
                for(const n of notices)if(!n.leida&&!seenNoticeIds.has(n.id)){seenNoticeIds.add(n.id);ackPending.add(n.id);}
            }
            syncTaskAlert();ackTaskNotices();
        }
        // Unlock on ordinary interactions (including login), not via a user preference.
        document.addEventListener('pointerdown',initAudio,{passive:true});document.addEventListener('click',initAudio,{passive:true});document.addEventListener('keydown',initAudio,{passive:true});
        const pendingLoads=new Set();
        const loadChangedTasks=()=>loadTasks(true);
        let lastInteraction=Date.now();
        for(const event of ['pointerdown','keydown','input','scroll']){
            document.addEventListener(event,()=>{lastInteraction=Date.now();},{capture:true,passive:true});
        }
        function queueLoads(...loads){
            loads.forEach(load=>pendingLoads.add(load));
            if(pendingLoads.has(loadTasks))pendingLoads.delete(loadChangedTasks);
            clearTimeout(refreshTimer);
            refreshTimer=setTimeout(()=>{
                const jobs=[...pendingLoads];pendingLoads.clear();
                jobs.forEach(load=>load());
            },250);
        }
        // Fuera del carrito solo se muestra la cantidad de productos. Al entrar
        // se recuperan precios, cantidades y borradores con la carga normal.
        async function refreshCartBadge(){
            if(!canFeatures()||cartBusy)return;
            if(activeTab==='cart'||!cartReady)return loadCart();
            const current=epoch,seq=cartSeq;
            try{
                const {count,error}=await sb.from('impresion_carrito').select('id',{count:'exact',head:true}).eq('usuario_id',user.id);
                if(error)throw error;
                if(current===epoch&&seq===cartSeq&&!cartBusy&&count!==cart.length)await loadCart();
            }catch(e){console.warn('Indicador del carrito:',e);}
        }
        function refreshSoon(){
            if(canTasks())queueLoads(loadTasks,loadNotices);
            if(canFeatures())queueLoads(refreshCartBadge,loadSent);
        }
        function startFeatures(){
            escanerSesion?.cerrar();
            escanerSesion=datosConsulta.escaner(sb,user.id);
            sentPage=sentTotal=historyPage=historyTotal=taskRead=0;tasksReady=false;
            changedTasks.clear();pendingLoads.clear();peopleUntil=namesUntil=0;
            lastInteraction=Date.now();
            if(!canTasks())return;
            const uid=user.id,current=epoch;
            let conectado=false,minutos=0;
            const notify=load=>()=>{if(current===epoch&&!document.hidden)queueLoads(load);};
            const ch=sb.channel('consulta-operaciones-'+uid+'-'+current)
                .on('postgres_changes',{event:'*',schema:'public',table:'tareas'},evento=>{
                    if(current!==epoch||document.hidden)return;
                    const id=evento.new?.id||evento.old?.id;
                    if(id)changedTasks.add(id);
                    queueLoads(id?loadChangedTasks:loadTasks);
                })
                .on('postgres_changes',{event:'*',schema:'public',table:'tareas_notificaciones',filter:'usuario_id=eq.'+uid},notify(loadNotices));
            if(canFeatures())ch.on('postgres_changes',{event:'*',schema:'public',table:'impresion_solicitudes',filter:'solicitado_por=eq.'+uid},notify(loadSent));
            ch.subscribe(status=>{
                    if(current!==epoch)return;
                    conectado=status==='SUBSCRIBED';
                    if(conectado&&!document.hidden)refreshSoon();
                });
            channels.push(ch);
            // Agrupar la conexión rápida con el arranque; si tarda, reconciliar al conectar.
            refreshSoon();
            pollTimer=setInterval(()=>{
                if(current!==epoch||document.hidden||!navigator.onLine)return;
                minutos++;
                const inactivo=Date.now()-lastInteraction>=300000;
                // El carrito no está publicado en Realtime. Mantener comprobaciones
                // frecuentes mientras se edita y respaldar los avisos si cae el canal.
                if(activeTab==='cart'||minutos%(inactivo?5:3)===0)queueLoads(refreshCartBadge);
                if(!conectado||minutos%3===0)queueLoads(loadNotices,loadSent);
                if(!conectado||!tasksReady||minutos%5===0)queueLoads(loadTasks);
            },60000);
        }
        function stopFeatures(){hideCartToast();finishCartConfirm(false);finishTaskConfirm(false);taskDetail.close();$('taskList').setAttribute('aria-busy','false');channels.forEach(ch=>sb.removeChannel(ch));channels=[];clearInterval(pollTimer);clearTimeout(refreshTimer);cart=[];sent=[];tasks=[];notices=[];recipients=[];seenNoticeIds.clear();ackPending.clear();ackInFlight=false;cartBusy=false;taskBusy=false;archive=false;showAllCompleted=false;taskNames.clear();taskNamesFailed=false;stopTaskAlert();$('taskNamesMsg').textContent='';taskDraft.clear();taskReasonDraft.clear();cartReady=false;$('cartCode').value='';$('cartScanStatus').textContent='';delete $('sentList').dataset.rendered;$('taskFields').disabled=false;$('taskNew').disabled=false;closeTaskForm(true);['cartList','sentList','taskList'].forEach(id=>$(id).innerHTML='');['cartMsg','taskMsg','cartBadge','taskBadge'].forEach(id=>$(id).textContent='');setCartPanel(null);$('manual').value='';}
        setInterval(updateTimers,1000);window.addEventListener('online',refreshSoon);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopTaskAlert();else if(user){lastInteraction=Date.now();syncTaskAlert();refreshSoon();}});

        // Sólo en el escáner en reposo o en la cuenta. La sesión se conserva en la misma pestaña.
        window.hgConsultaPuedeActualizar = () => {
            if(!namePanel.hidden)return false;
            if (!user || $('app').classList.contains('hide') || !['scan','me'].includes(activeTab)) return false;
            if ($('hgTransferDialog')?.open || window.hgEgress?.ocupado() || scanning || openingCamera || stream || busy || cartBusy || taskBusy || ackInFlight ||
                $('cartConfirm').open || taskConfirmResolve || hasUnseenTaskNotices() || ackPending.size) return false;
            if (taskDraft.size || taskReasonDraft.size || taskPeople.size ||
                $('taskDialog').open || $('cartCode').value.trim()) return false;
            if ($('manual').value.trim() && $('manual').value.trim() !== lastCode) return false;
            if (['taskTitle','taskDescription','taskCode','taskProduct'].some(id => $(id).value.trim())) return false;
            if ($('hgDiagnostico').open || $('cartMsg').classList.contains('bad') && $('cartMsg').textContent) return false;
            if (document.querySelector('dialog[open]') || document.activeElement?.matches('input,textarea,select,[contenteditable]')) return false;
            if (['admin','supervisor'].includes(role) && window.hgImpresionPuedeActualizar?.() !== true) return false;
            return true;
        };
