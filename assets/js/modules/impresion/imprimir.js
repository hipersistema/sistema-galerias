const esperaImpresion = Number(document.currentScript.dataset.espera);
window.addEventListener('load', () => {
    setTimeout(() => {
        window.focus();
        window.print();
    }, esperaImpresion);
}, { once: true });
