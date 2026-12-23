// Contadores de esta pestaña. No almacenar rutas, parámetros, cabeceras ni respuestas.
window.hgEgress = (() => {
    const nombres = {
        escaner:['Escáner','扫码'], carrito:['Carrito','购物车'], impresion:['Impresión','打印'],
        tareas:['Tareas','任务'], perfiles:['Perfiles','用户资料'], otros:['Otros','其他']
    };
    const panel = document.getElementById('hgDiagnostico');
    const tabla = document.getElementById('hgMediciones');
    const version = document.querySelector('meta[name="hg-version"]').content.slice(0, 8);
    let sesion = null, idioma = 0, pendientes = 0;
    function grupo(path) {
        const recurso = path.replace(/^\/rest\/v1\/(rpc\/)?/, '');
        if (recurso.startsWith('consulta_') || recurso === 'articulos') return 'escaner';
        if (recurso.startsWith('impresion_carrito')) return 'carrito';
        if (recurso.startsWith('impresion_')) return 'impresion';
        if (recurso.startsWith('tareas')) return 'tareas';
        return recurso === 'perfiles' ? 'perfiles' : 'otros';
    }
    function pintar() {
        if (!sesion || !panel.open) return;
        const total = {n:0, bytes:0};
        tabla.replaceChildren();
        function fila(nombre, datos) {
            const tr = tabla.insertRow();
            for (const texto of [nombre, datos.n, (datos.bytes / 1024).toFixed(2)]) tr.insertCell().textContent = texto;
        }
        for (const [k,datos] of Object.entries(sesion.grupos)) {
            fila(nombres[k][idioma], datos);
            total.n += datos.n; total.bytes += datos.bytes;
        }
        fila(idioma ? '合计' : 'Total', total);
        const minutos = Math.floor((Date.now()-sesion.inicio)/60000);
        document.getElementById('hgResumen').textContent = idioma
            ? `${minutos} 分钟 · ${sesion.errores} 次错误 · ${sesion.sinMedir} 次未测量`
            : `${minutos} min · ${sesion.errores} errores · ${sesion.sinMedir} sin medir`;
    }
    function traducir(lang) {
        idioma = lang === 'zh' ? 1 : 0;
        panel.querySelector('summary').textContent = `${idioma ? '本机诊断' : 'Diagnóstico local'} · ${version}`;
        document.getElementById('hgNota').textContent = idioma
            ? '仅此标签页的 PostgREST 解压响应体，不含实时消息、请求头或计费流量。'
            : 'Solo esta pestaña. Cuerpos PostgREST descomprimidos, sin cabeceras ni Realtime. No equivale al consumo facturado.';
        document.getElementById('hgArea').textContent = idioma ? '模块' : 'Área';
        document.getElementById('hgPeticiones').textContent = idioma ? '请求' : 'Peticiones';
        pintar();
    }
    function iniciar(admin) {
        panel.open = false;
        panel.hidden = !admin;
        tabla.replaceChildren();
        document.getElementById('hgResumen').textContent = '';
        sesion = admin ? { inicio:Date.now(), errores:0, sinMedir:0,
            grupos:Object.fromEntries(Object.keys(nombres).map(k => [k,{n:0,bytes:0}])) } : null;
    }
    function cliente(url) {
        const origen = new URL(url).origin;
        return async (input, opciones) => {
            const destino = new URL(input.url || input, origen);
            if (destino.origin !== origen || !destino.pathname.startsWith('/rest/v1/')) return fetch(input, opciones);
            const actual = sesion;
            const contador = actual?.grupos[grupo(destino.pathname)];
            if (contador) contador.n++;
            pendientes++;
            try {
                const respuesta = await fetch(input, opciones);
                if (actual && actual === sesion) {
                    if (!respuesta.ok) actual.errores++;
                    if (respuesta.body) {
                        // La copia se consume en paralelo; el cliente recibe la respuesta original.
                        try {
                            respuesta.clone().arrayBuffer().then(buffer => {
                                contador.bytes += buffer.byteLength;
                            }).catch(() => actual.sinMedir++).finally(pintar);
                        } catch (_) { actual.sinMedir++; }
                    }
                }
                return respuesta;
            } catch (e) {
                if (actual) actual.errores++;
                throw e;
            } finally { pendientes--; pintar(); }
        };
    }
    panel.addEventListener('toggle', pintar);
    return { cliente, iniciar, traducir, ocupado: () => pendientes > 0 };
})();
