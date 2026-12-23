(() => {
    const boton = document.getElementById('instalar');
    const accion = document.getElementById('accion');
    const ayuda = document.getElementById('ayuda');
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    let idioma;
    try { idioma = localStorage.getItem('lang'); } catch {}
    const zh = idioma === 'zh' || (!idioma && navigator.language?.startsWith('zh'));
    if (zh) {
        document.documentElement.lang = 'zh';
        document.title = accion.textContent = document.getElementById('titulo').textContent = '安装 Galerías';
        document.getElementById('cerrar').textContent = '知道了';
    }
    const manual = ios
        ? 'Abre esta página en Safari. Toca Compartir → Agregar a pantalla de inicio. Si aparece «Abrir como app web», actívalo y toca Agregar.'
        : 'Abre este enlace en Chrome o Edge. En el menú del navegador, elige «Instalar aplicación» o «Agregar a pantalla de inicio». Si ya instalaste Galerías, abre su icono.';
    document.getElementById('pasos').textContent = !zh ? manual : ios
        ? '在 Safari 中打开此页，轻点“分享”→“添加到主屏幕”。如有“作为网页应用打开”选项，请启用，然后轻点“添加”。'
        : '请在 Chrome 或 Edge 中打开链接，选择菜单中的“安装应用”或“添加到主屏幕”。如果已安装，请点击应用图标。';

    let solicitud;
    function instalada() {
        solicitud = null;
        accion.textContent = zh ? '打开 Galerías' : 'Abrir Galerías';
        boton.querySelector('svg').style.display = 'none';
        boton.onclick = () => location.replace('./index.html');
    }
    if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) return instalada();
    window.addEventListener('appinstalled', instalada);
    window.addEventListener('beforeinstallprompt', evento => {
        evento.preventDefault();
        solicitud = evento;
        if (ayuda.open) ayuda.close();
    });
    boton.onclick = async () => {
        if (!solicitud) return ayuda.showModal();
        const actual = solicitud;
        solicitud = null;
        boton.disabled = true;
        try { await actual.prompt(); }
        catch { ayuda.showModal(); }
        finally { boton.disabled = false; }
    };
})();
