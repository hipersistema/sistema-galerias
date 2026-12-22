(() => {
    const clave = 'hg:volumen:' + new URL('./', location.href).pathname;
    function volumen() {
        try {
            const valor = Number(localStorage.getItem(clave) ?? 85);
            if (Number.isFinite(valor) && valor >= 0 && valor <= 100) return valor;
        } catch {}
        return 85;
    }
    function tocar(ctx, tipo, voces, nivel = volumen()) {
        if (!nivel || ctx?.state !== 'running') return;
        const notas = tipo === 'impresion' ? [784, 988, 1319] :
            tipo === 'transferencia' ? [1319, 988, 784] : [1175, 880];
        const pico = (tipo === 'impresion' || tipo === 'transferencia' ? .65 : .48) * nivel / 100;
        const inicio = ctx.currentTime;
        notas.forEach((hz, i) => {
            const o = ctx.createOscillator(), g = ctx.createGain();
            const at = inicio + i * .29;
            o.type = 'sine';
            o.frequency.value = hz;
            g.gain.setValueAtTime(0, at);
            g.gain.linearRampToValueAtTime(pico, at + .015);
            g.gain.setValueAtTime(pico, at + .13);
            g.gain.linearRampToValueAtTime(0, at + .25);
            o.connect(g); g.connect(ctx.destination); voces.add(o);
            o.onended = () => { voces.delete(o); o.disconnect(); g.disconnect(); };
            o.start(at); o.stop(at + .26);
        });
    }
    window.hgAlarmas = { tocar, volumen };
    const rango = document.getElementById('volumenAlarma');
    if (!rango) return;
    const salida = document.getElementById('valorVolumen');
    const probar = document.getElementById('probarAlarma');
    rango.value = volumen();
    salida.value = rango.value + ' %';
    rango.oninput = () => {
        salida.value = rango.value + ' %';
        try { localStorage.setItem(clave, rango.value); } catch {}
    };
    let ctx;
    probar.onclick = async () => {
        probar.disabled = true;
        try {
            ctx ??= new (window.AudioContext || window.webkitAudioContext)();
            await ctx.resume();
            tocar(ctx, isAdmin || role === 'supervisor' ? 'impresion' : 'tareas', new Set(), Number(rango.value));
        } finally { setTimeout(() => { probar.disabled = false; }, 850); }
    };
})();
