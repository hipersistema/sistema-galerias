        /* PARCHE-OFERTAS-STOCK: al asignar deuda, resta el stock de las ofertas */
        (function () {
            const original = window.registrarDescuento;
            window.registrarDescuento = async function () {
                const n0 = window.descuentos.length;
                const r = await original.apply(this, arguments);
                const n = window.descuentos.length - n0;
                if (n > 0 && window.descontarStockOfertas) {
                    try { await descontarStockOfertas(window.descuentos.slice(0, n)); } catch (e) { console.error(e); }
                }
                return r;
            };
        })();
