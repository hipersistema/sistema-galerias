        /* PARCHE-AJUSTES-2-ASIGNACION */
        (function () {
            'use strict';
            if (window.__hgAjustes2) return;
            window.__hgAjustes2 = true;
            const LUPA = '<svg class="ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';

            function iconoAnalisis() {
                const tab = [...document.querySelectorAll('.tabs .tab')].find(b => b.dataset.tab === 'analisis' || /an[aá]lisis/i.test(b.textContent));
                if (!tab || tab.querySelector('svg.ic')) return;
                // quita el emoji inicial y conserva solo el texto
                const txt = tab.textContent.replace(/^[^\p{L}]+/u, '').trim() || 'Análisis';
                tab.innerHTML = LUPA + '<span class="tl"></span>';
                tab.querySelector('.tl').textContent = txt;
            }

            let pendiente = false;
            function correr() {
                if (pendiente) return;
                pendiente = true;
                requestAnimationFrame(() => { pendiente = false; try { iconoAnalisis(); } catch (e) { console.warn('hg-ajustes2:', e); } });
            }
            // analisis.js crea su pestaña al cargar (y a veces la rehace al cambiar de idioma)
            const nav = document.querySelector('.tabs');
            if (nav) new MutationObserver(correr).observe(nav, { childList: true, subtree: true, characterData: true });
            window.addEventListener('load', correr);
            [300, 1000, 2500].forEach(ms => setTimeout(correr, ms));
            correr();
        })();
