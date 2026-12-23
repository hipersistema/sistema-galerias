    /* ===== Animaciones extra: fade-out de ventanas y "latido" de cifras ===== */
    (function () {
      document.querySelectorAll('div.fixed.inset-0').forEach(function (el) {
        if (!el.id || el.id === 'loginModal') return;
        var ocupado = false;
        el._fxVisible = !el.classList.contains('hidden');
        new MutationObserver(function () {
          if (ocupado) return;
          var oculto = el.classList.contains('hidden');
          if (oculto && el._fxVisible) {             // la página la acaba de ocultar: se hace fade-out y luego se oculta de verdad
            ocupado = true;
            el.classList.remove('hidden'); el.classList.add('fx-out');
            setTimeout(function () {
              el.classList.add('hidden'); el.classList.remove('fx-out');
              el._fxVisible = false; ocupado = false;
            }, 180);
          } else if (!oculto) { el._fxVisible = true; }
        }).observe(el, { attributes: true, attributeFilter: ['class'] });
      });

      ['costoTotalBatch', 'costoUnitario', 'pvpSugerido', 'gananciaDolares', 'count-insumos', 'count-catalogo', 'count-revision'].forEach(function (id) {
        var el = document.getElementById(id); if (!el) return;
        var ultimo = el.textContent;
        new MutationObserver(function () {
          if (el.textContent === ultimo) return;
          ultimo = el.textContent;
          el.classList.remove('fx-bump'); void el.offsetWidth; el.classList.add('fx-bump');
        }).observe(el, { childList: true, characterData: true, subtree: true });
      });
    })();
