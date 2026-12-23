    const $ = id => document.getElementById(id);
    const COL_COD = 2, COL_NOM = 1, COL_OUT = 9, ENCABEZADO = 'COD+PROVEEDOR';
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const wait = ms => new Promise(r => setTimeout(r, ms));
    let ultimo = null; // { wb, nombre }

    if (localStorage.getItem('hipergalerias_theme') === 'dark') document.body.classList.add('dark');

    const norm = v => { const s = String(v ?? '').trim(); return /^\d+$/.test(s) && s.length < 6 ? s.padStart(6, '0') : s; };

    async function buscar(codigos, onProg) {
      const mapa = new Map(), lista = [...new Set(codigos)];
      for (let i = 0; i < lista.length; i += 150) {
        const { data, error } = await supabaseClient.from('ultimo_proveedor')
          .select('item_id,proveedor').in('item_id', lista.slice(i, i + 150));
        if (error) throw error;
        (data || []).forEach(r => mapa.set(r.item_id, r.proveedor));
        if (onProg) onProg(Math.min(i + 150, lista.length), lista.length);
      }
      return mapa;
    }

    function contar(el, hasta) {
      const t0 = performance.now();
      (function p(t) {
        const k = Math.min(1, (t - t0) / 900);
        el.textContent = Math.round(hasta * (1 - Math.pow(1 - k, 3))).toLocaleString('es-VE');
        if (k < 1) requestAnimationFrame(p);
      })(t0);
    }

    /* ---- Consulta individual ---- */
    async function uno() {
      const c = norm($('cod').value); if (!c) return;
      const box = $('rUno');
      try {
        const p = (await buscar([c])).get(c);
        box.classList.toggle('no', !p);
        $('rId').textContent = p ? p.split(' ~ ')[0] : '—';
        $('rNom').textContent = p ? p.split(' ~ ').slice(1).join(' ~ ') : 'SIN PROVEEDOR';
      } catch (e) { box.classList.add('no'); $('rId').textContent = '!'; $('rNom').textContent = 'Error: ' + e.message; }
      box.style.display = 'none'; void box.offsetWidth; box.style.display = 'flex';
    }
    $('bUno').onclick = uno;
    $('cod').addEventListener('keydown', e => { if (e.key === 'Enter') uno(); });

    /* ---- Progreso ---- */
    function paso(n) {
      document.querySelectorAll('.step').forEach(s => {
        const k = +s.dataset.s;
        s.classList.toggle('ok', k < n || n > 3);
        s.classList.toggle('on', k === n);
        s.firstChild.textContent = k < n || n > 3 ? '✓' : k;
      });
    }
    function progreso(pct, txt) {
      $('barIn').style.width = pct + '%';
      $('ppct').textContent = Math.round(pct) + '%';
      if (txt) $('ptxt').textContent = txt;
    }
    function reiniciar() {
      ['steps', 'bar', 'pinfo', 'stats', 'ratio', 'tw', 'acts'].forEach(i => $(i).style.display = 'none');
      $('bar').classList.remove('done'); $('ratioIn').style.width = '0';
      $('drop').style.display = '';
    }

    /* ---- Consulta en lote ---- */
    async function procesar(f) {
      reiniciar();
      const t0 = performance.now();
      $('drop').style.display = 'none';
      $('steps').style.display = 'flex'; $('bar').style.display = 'block'; $('pinfo').style.display = 'flex';
      try {
        paso(1); progreso(5, 'Leyendo «' + f.name + '»…'); await wait(60);
        const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rng = XLSX.utils.decode_range(ws['!ref']);
        let h = 0;
        for (let r = 0; r <= Math.min(9, rng.e.r); r++) {
          const c = ws[XLSX.utils.encode_cell({ r, c: COL_COD })];
          if (c && /^cod/i.test(String(c.v).trim())) { h = r; break; }
        }
        const filas = [];
        for (let r = h + 1; r <= rng.e.r; r++) {
          const c = ws[XLSX.utils.encode_cell({ r, c: COL_COD })], n = ws[XLSX.utils.encode_cell({ r, c: COL_NOM })];
          filas.push({ r, cod: c ? norm(c.v) : '', nom: n ? String(n.v) : '' });
        }

        paso(2);
        const mapa = await buscar(filas.map(x => x.cod).filter(Boolean), (a, b) =>
          progreso(10 + a / b * 75, 'Consultando proveedores: ' + a.toLocaleString('es-VE') + ' de ' + b.toLocaleString('es-VE') + ' códigos'));

        paso(3); progreso(90, 'Generando el Excel…'); await wait(60);
        ws[XLSX.utils.encode_cell({ r: h, c: COL_OUT })] = { t: 's', v: ENCABEZADO };
        let ok = 0, sin = 0; const prev = [];
        filas.forEach(({ r, cod, nom }) => {
          if (!cod) return;
          const p = mapa.get(cod);
          p ? ok++ : sin++;
          ws[XLSX.utils.encode_cell({ r, c: COL_OUT })] = { t: 's', v: p || 'SIN PROVEEDOR' };
          if (prev.length < 10) prev.push({ cod, nom, p });
        });
        rng.e.c = Math.max(rng.e.c, COL_OUT);
        ws['!ref'] = XLSX.utils.encode_range(rng);
        ws['!cols'] = ws['!cols'] || []; ws['!cols'][COL_OUT] = { wch: 48 };

        ultimo = { wb, nombre: f.name.replace(/\.(xlsx|xls|csv)$/i, '') + '_proveedores.xlsx' };
        XLSX.writeFile(wb, ultimo.nombre);
        paso(4); progreso(100, '¡Listo en ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s!');
        $('bar').classList.add('done');

        $('stats').style.display = 'grid'; $('ratio').style.display = 'block';
        contar($('nOk'), ok); contar($('nNo'), sin); contar($('nTot'), ok + sin);
        requestAnimationFrame(() => $('ratioIn').style.width = (ok + sin ? ok / (ok + sin) * 100 : 0) + '%');
        $('tb').innerHTML = prev.map((x, i) => `<tr style="--i:${i}"><td><b>${esc(x.cod)}</b></td><td>${esc(x.nom)}</td><td class="${x.p ? '' : 'sp'}">${esc(x.p || 'SIN PROVEEDOR')}</td></tr>`).join('');
        $('tw').style.display = 'block'; $('acts').style.display = 'flex';
      } catch (err) {
        progreso(0, 'Error: ' + err.message); $('acts').style.display = 'flex';
      }
    }

    const drop = $('drop');
    $('file').addEventListener('change', e => { if (e.target.files[0]) procesar(e.target.files[0]); e.target.value = ''; });
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => { if (e.dataTransfer.files[0]) procesar(e.dataTransfer.files[0]); });
    $('bDown').onclick = () => { if (ultimo) XLSX.writeFile(ultimo.wb, ultimo.nombre); };
    $('bOtro').onclick = reiniciar;

    /* ---- Sesión ---- */
    (async () => {
      if (typeof supabaseClient === 'undefined') { location.href = 'index.html'; return; }
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session) { location.href = 'index.html'; return; }
      const rol = (typeof window.hgRolActual === 'function')
        ? await window.hgRolActual(session)
        : (((await supabaseClient.from('perfiles').select('rol').eq('id', session.user.id).maybeSingle()).data || {}).rol);
      if (!rol || !['admin', 'proveedores'].includes(rol)) { location.href = 'index.html'; return; }
      const m = session.user.user_metadata || {};
      const nombre = m.display_name || m.full_name || session.user.email.split('@')[0];
      $('quien').textContent = nombre.charAt(0).toUpperCase() + nombre.slice(1) + ' · ' + rol;
      supabaseClient.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') location.href = 'index.html'; });
      const { data } = await supabaseClient.from('ultimo_proveedor').select('updated_at').order('updated_at', { ascending: false }).limit(1);
      $('sync').lastChild.textContent = data && data[0] ? 'Datos actualizados: ' + new Date(data[0].updated_at).toLocaleString('es-VE') : 'Sin datos sincronizados';
    })();
