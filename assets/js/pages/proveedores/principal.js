    const $ = id => document.getElementById(id),
      esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
      clean = s => String(s || '').replace(/[%,()*"\\]/g, ' ').trim(),
      norm6 = v => { const s = String(v || '').trim(); return /^\d+$/.test(s) && s.length < 6 ? s.padStart(6, '0') : s },
      extraer = v => { const s = String(v || '').trim(); return /^\d+$/.test(s) && s.length > 13 ? s.slice(-13) : s },
      fecha = f => f ? f.split('-').reverse().join('/') : 'Sin fecha',
      hoyISO = () => { const h = new Date(); return new Date(h - h.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) };

    const COLS_PROV = 'supply_id,nombre,rif,telefono,correo,contacto,contacto_dev,modalidad,condiciones,validado_por,validado_en,con_devolucion,evidencia_dev,acepta';

    const MOD = {
      'Nota de Crédito': ['📄', 'Nota de Crédito', 'ok'],
      'Producto por Producto': ['📦', 'Cambio físico (1 a 1)', 'ok'],
      'Descuento Próxima Factura': ['🏷️', 'Descuento próxima factura', 'ok'],
      'Destrucción Autorizada': ['🔨', 'Destrucción autorizada', 'ok'],
      'No Acepta': ['❌', 'No acepta devoluciones', 'no']
    };

    const DESTINOS_INTERNOS = [
      '❄️ Cava / Cocina Gourmet',
      '🥖 Panadería / Pastelería',
      '🥩 Carnicería / Charcutería',
      '🏷️ Descuento Empleados',
      '🗑️ Merma / Desecho'
    ];

    const badge = m => {
      if (DESTINOS_INTERNOS.includes(m)) return `<span class="b in">${esc(m)}</span>`;
      const x = MOD[m];
      return x ? `<span class="b ${x[2]}">${x[0]} ${x[1]}</span>` : '<span class="b wn">⚠ Sin política</span>';
    };

    const est = p => p.modalidad === 'No Acepta' ? 'no' : (p.modalidad || p.acepta) ? 'si' : '';

    const num = n => Number(n || 0).toLocaleString('es-VE', { maximumFractionDigits: 3 });

    let ultAv = null,
      puedeEditar = false,
      provs = new Map(),
      dev = new Map(),
      dirCargado = false,
      promDir = null,
      foto = '',
      filtroAv = 'todos',
      K = 'hipergalerias_averias_v7',
      av = [];

    function toast(m, e) {
      const t = document.createElement('div');
      t.className = 'to' + (e ? ' e' : '');
      t.textContent = m;
      $('th').appendChild(t);
      setTimeout(() => t.remove(), 4000);
    }

    const abrir = h => { $('mc').innerHTML = h; $('ov').classList.add('on') },
      cerrar = () => $('ov').classList.remove('on');

    $('ov').onclick = e => { if (e.target === $('ov')) cerrar() };
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') cerrar();
      if (e.key === 'F2') { e.preventDefault(); irTab('scan'); }
    });
    document.addEventListener('click', e => { if (!e.target.closest('.user')) $('um').hidden = true });

    function tema(d) {
      document.documentElement.classList.toggle('theme-dark', d);
      document.body.classList.toggle('theme-dark', d);
    }

    async function salir() {
      await supabaseClient.auth.signOut({ scope: 'local' });
      location.href = 'index.html';
    }

    /* ---------- Carga diferida del directorio (ahorra egress al entrar solo a escanear) ---------- */
    async function cargarDirectorio() {
      if (dirCargado) return;
      if (promDir) return promDir;
      promDir = (async () => {
        try {
          const [rProv, rDev] = await Promise.all([
            supabaseClient.from('proveedores').select(COLS_PROV).order('nombre').limit(3000),
            supabaseClient.from('devoluciones_por_proveedor').select('supply_id,ajustes,articulos,unidades,ultima_fecha').limit(3000)
          ]);
          if (rProv.error) toast('No se pudo cargar el directorio: ' + rProv.error.message, 1);
          (rProv.data || []).forEach(p => provs.set(p.supply_id, p));
          if (!rDev.error) (rDev.data || []).forEach(d => dev.set(d.supply_id, d));
          dirCargado = true;
          actualizarBadgesGlobales();
        } finally {
          promDir = null;
        }
      })();
      return promDir;
    }

    /* ---------- Navegación por pestañas ---------- */
    async function irTab(t) {
      document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
      document.querySelectorAll('.pane').forEach(p => p.classList.toggle('active', p.id === 'pane-' + t));
      if (t === 'scan') {
        setTimeout(() => { $('q').focus(); $('q').select(); }, 40);
      } else if (t === 'dir' && !dirCargado) {
        $('tp').innerHTML = '<tr><td colspan="6" class="mu" data-layout="proveedores-estado">Cargando directorio de proveedores…</td></tr>';
        await cargarDirectorio();
        pintarDir();
      }
    }

    /* ---------- Guardado rápido de política (desde Escáner o Directorio) ---------- */
    async function guardarPoliticaRapida(supplyId, modalidad, artRef, aceptaSinTipo) {
      const p = provs.get(supplyId);
      if (!p) return;
      const validador = $('un').textContent || 'Sistemas';
      const u = {
        modalidad: modalidad || null,
        acepta: modalidad === 'No Acepta' ? false : modalidad ? true : (aceptaSinTipo ?? null),
        validado_por: validador,
        validado_en: hoyISO(),
        updated_at: new Date().toISOString()
      };
      const { error } = await supabaseClient.from('proveedores').update(u).eq('supply_id', supplyId);
      if (error) { toast('Error al guardar política: ' + error.message, 1); return; }
      Object.assign(p, u);
      actualizarBadgesGlobales();
      if (dirCargado) pintarDir();
      toast(`Política guardada: ${p.nombre} → ${modalidad || 'Sin política'}`);
      if (artRef) mostrar(artRef);
    }

    /* ---------- Consulta por escáner ---------- */
    $('q').addEventListener('input', () => $('qClear').classList.toggle('show', $('q').value.length > 0));
    $('qClear').onclick = () => { $('q').value = ''; $('qClear').classList.remove('show'); $('q').focus(); };

    async function buscarArticulos(q) {
      const c = 'id,codigoBarras,codigoInterno,descripcion,departamento';
      let r;
      if (/^\d+$/.test(q)) {
        r = await supabaseClient.from('articulos').select(c).or(`codigoBarras.eq."${q}",codigoInterno.eq."${norm6(q)}"`).limit(6);
      } else {
        r = await supabaseClient.from('articulos').select(c).ilike('descripcion', `%${clean(q)}%`).limit(10);
      }
      if (r.error) throw r.error;
      return r.data || [];
    }

    async function buscar() {
      const q = extraer($('q').value);
      if (!q) return;
      $('res').innerHTML = '<div class="card mu">Consultando proveedores y políticas…</div>';
      try {
        let a = await buscarArticulos(q);
        if (!a.length && /^\d+$/.test(q)) {
          a = [{ codigoInterno: norm6(q), codigoBarras: q, descripcion: '(Artículo fuera del catálogo web)', departamento: '' }];
        }
        if (a.length === 1) return mostrar(a[0]);
        if (!a.length) {
          $('res').innerHTML = '<div class="card">No encontré ese artículo. Verifica el código o prueba con parte del nombre.</div>';
          return;
        }
        $('res').innerHTML = '<div class="card"><b>Se encontraron varios artículos, elige uno:</b><div data-layout="proveedores-coincidencias">' +
          a.map((x, i) => `<button class="opt" data-i="${i}">${esc(x.descripcion)}<span class="sm">Cód. ${esc(x.codigoInterno)} · Barras ${esc(x.codigoBarras || '—')} · ${esc(x.departamento || '')}</span></button>`).join('') +
          '</div></div>';
        $('res').querySelectorAll('.opt').forEach(b => b.onclick = () => mostrar(a[b.dataset.i]));
      } catch (e) {
        $('res').innerHTML = `<div class="card">Error: ${esc(e.message)}</div>`;
      }
    }

    async function mostrar(a) {
      const cod = a.codigoInterno;
      try {
        const { data: rel, error } = await supabaseClient.from('articulo_proveedor').select('supply_id,fecha,auto').eq('item_id', cod);
        if (error) throw error;

        const asc = (rel || []).sort((x, y) =>
          String(x.fecha || '').localeCompare(String(y.fecha || '')) ||
          (Number(x.auto || 0) - Number(y.auto || 0)) ||
          String(x.supply_id).localeCompare(String(y.supply_id))
        );

        const miss = asc.map(r => r.supply_id).filter(i => !provs.has(i));
        if (miss.length) {
          const { data: ps } = await supabaseClient.from('proveedores').select(COLS_PROV).in('supply_id', miss);
          (ps || []).forEach(p => provs.set(p.supply_id, p));
        }

        let hd = null, hr = [];
        try {
          const [r1, r2] = await Promise.all([
            supabaseClient.from('devoluciones_por_articulo').select('veces,unidades,ultima_fecha').eq('item_id', cod).maybeSingle(),
            supabaseClient.from('devoluciones_proveedor').select('ajuste,fecha,unidades').eq('item_id', cod).order('fecha', { ascending: false }).limit(5)
          ]);
          if (!r1.error) hd = r1.data;
          if (!r2.error) hr = r2.data || [];
        } catch (e) { }

        const ht = hd ? `Posline registra <b>${hd.veces}</b> ${hd.veces == 1 ? 'devolución' : 'devoluciones'} de este producto (${num(hd.unidades)} uds), última el ${fecha(hd.ultima_fecha)}.` : '';
        const lista = asc.slice().reverse();
        const ultRel = lista[0];
        const ult = ultRel && provs.get(ultRel.supply_id);

        let v, accionExtra = '';
        if (!lista.length) {
          v = hd
            ? ['ok', '✅', 'Tiene devolución (según historial de Posline)', `${ht} No tiene proveedor vinculado en ficha: confirma con Oscar o Morelvys.`]
            : ['wn', '⚠️', 'Artículo sin proveedores vinculados en Posline', 'No aparece registro de compra para este código. Puedes canalizarlo a destino interno o consultar a Compras.'];
        } else {
          const m = ult && MOD[ult.modalidad];
          const n = ult ? ult.nombre : ultRel.supply_id;
          const otrosOk = lista.slice(1).map(r => provs.get(r.supply_id)).filter(p => p && MOD[p.modalidad] && MOD[p.modalidad][2] === 'ok');
          const notaOtros = otrosOk.length ? `<br>💡 <b>Alternativa:</b> Otro proveedor anterior de este producto sí acepta devolución (<b>${esc(otrosOk[0].nombre)}</b>).` : '';

          if (ult && !ult.modalidad && ult.acepta) {
            v = ['ok', '✅', 'SÍ ACEPTA DEVOLUCIÓN — falta definir el tipo', `Último proveedor: <b>${esc(n)}</b>. Define el tipo con Editar.`];
          } else if (m && m[2] === 'ok') {
            v = ['ok', '✅', `SÍ TIENE DEVOLUCIÓN — ${m[1]}`, `Último proveedor: <b>${esc(n)}</b>. ${esc(ult.condiciones || '')} ${ht}`];
          } else if (m) {
            v = hd
              ? ['wn', '⚠️', 'Contradicción: Ficha dice NO ACEPTA, pero Posline tiene devoluciones', `Último proveedor: <b>${esc(n)}</b>. ${ht} Confirma antes de desechar.${notaOtros}`]
              : ['no', '❌', 'NO TIENE DEVOLUCIÓN (Último proveedor no acepta)', `Último proveedor: <b>${esc(n)}</b>. ${esc(ult.condiciones || 'No acepta cambios ni notas de crédito.')}${notaOtros}`];
          } else {
            v = (ult?.con_devolucion || hd)
              ? ['ok', '✅', 'SÍ DA DEVOLUCIÓN', `Último proveedor: <b>${esc(n)}</b>. ${ult?.con_devolucion ? 'Ya devolvió antes (nota Excel). ' : ''}${esc(ult?.condiciones || '')} ${ht}${notaOtros}`]
              : ['wn', '⚠️', 'Proveedor sin política clasificada todavía', `Último proveedor: <b>${esc(n)}</b>. Consulta con Oscar/Morelvys o clasifícalo abajo.${notaOtros}`];
          }

        }

        if (v[0] === 'no' || (!lista.length && !hd)) {
          accionExtra += `
            <div class="quick-box">
              <div data-layout="proveedores-alternativa">🧭 Flujo alternativo (Mercancía sin devolución a proveedor):</div>
              <div class="quick-pills">
                ${DESTINOS_INTERNOS.map(d => `<button type="button" class="qpill" data-dest="${esc(d)}">${esc(d)}</button>`).join('')}
              </div>
            </div>`;
        }

        const evid = [];
        if (ult?.modalidad) evid.push(`Política del proveedor: <b>${esc(ult.modalidad)}</b>${ult.validado_por ? ` — validó ${esc(ult.validado_por)} (${fecha(ult.validado_en)})` : ''}`);
        if (ult?.con_devolucion) evid.push(`Excel de notas de devolución: ${ult.evidencia_dev ? esc(ult.evidencia_dev) : 'el proveedor ya recibió devoluciones antes'}`);
        if (hd) evid.push(`Posline: ${hd.veces} ${hd.veces == 1 ? 'devolución' : 'devoluciones'} de este producto (${num(hd.unidades)} uds), última el ${fecha(hd.ultima_fecha)}`);
        if (ult && ultRel) evid.push(`Se evalúa el último proveedor que lo entregó: <b>${esc(ult.nombre)}</b> (${fecha(ultRel.fecha)})`);
        const why = evid.length ? `<div class="why"><b class="wt">Por qué lo dice el sistema</b><ul>${evid.map(x => `<li>${x}</li>`).join('')}</ul></div>` : '';

        const filasProv = lista.map((r, i) => {
          const p = provs.get(r.supply_id) || { nombre: '(proveedor no sincronizado)' };
          const modObj = MOD[p.modalidad];
          const acepta = modObj && modObj[2] === 'ok';
          return `<tr class="${i ? '' : 'ult'}">
            <td><b>${esc(fecha(r.fecha))}</b>${i ? '' : '<br><span class="tag">ÚLTIMO EN ENTREGAR</span>'}</td>
            <td>
              <b>${esc(r.supply_id)} ~ ${esc(p.nombre)}</b>
              ${p.telefono ? `<span class="sm">📞 ${esc(p.telefono)}</span>` : ''}
              ${p.correo ? `<span class="sm">✉ <a href="mailto:${esc(p.correo)}">${esc(p.correo)}</a></span>` : ''}
            </td>
            <td>
              ${badge(p.modalidad)}
              ${p.validado_por ? `<span class="sm">Validó: ${esc(p.validado_por)} (${fecha(p.validado_en)})</span>` : ''}
            </td>
            <td>${esc(p.condiciones || '—')}${p.contacto_dev ? `<span class="sm">Contacto dev.: ${esc(p.contacto_dev)}</span>` : ''}</td>
            <td data-layout="proveedores-acciones">
              ${acepta ? `<button class="btn s" data-reclamo="${esc(r.supply_id)}">📝 Reclamar</button> ` : ''}
              ${puedeEditar && provs.get(r.supply_id) ? `<button class="btn g s" data-ed="${esc(r.supply_id)}">Editar</button>` : ''}
            </td>
          </tr>`;
        }).join('');

        $('res').innerHTML = `
          <section class="card">
            <div data-layout="proveedores-cabecera">
              <div>
                <h2 class="ct" data-layout="proveedores-titulo">${esc(a.descripcion)}</h2>
                <div class="mu" data-layout="proveedores-codigo">Cód. interno <b>${esc(cod)}</b> · Barras <b>${esc(a.codigoBarras || '—')}</b> · ${esc(a.departamento || 'Sin depto.')}</div>
              </div>
              <button class="btn" id="ra">📝 Registrar caso</button>
            </div>

            <div class="ver ${v[0]}">
              <span class="ic">${v[1]}</span>
              <div data-layout="proveedores-detalle">
                <span class="ver-title">${esc(v[2])}</span>
                <div class="ver-desc">${v[3]}</div>
                ${why}
                ${accionExtra}
              </div>
            </div>

            ${hr.length ? `<div class="mu" data-layout="proveedores-ajustes">↩ Últimos ajustes de devolución en Posline: ${hr.map(x => `${esc(fecha(x.fecha))} · aj. ${esc(x.ajuste)} (${num(x.unidades)} uds)`).join(' | ')}</div>` : ''}

            ${lista.length ? `
              <div class="tw">
                <table>
                  <thead>
                    <tr>
                      <th>Fecha entrega</th>
                      <th>Proveedor</th>
                      <th>Devolución</th>
                      <th>Condiciones</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>${filasProv}</tbody>
                </table>
              </div>` : ''}
          </section>`;

        $('res').querySelectorAll('[data-qm]').forEach(b => b.onclick = () => guardarPoliticaRapida(ultRel.supply_id, b.dataset.qm, a));
        $('res').querySelectorAll('[data-dest]').forEach(b => b.onclick = () => abrirAveria(a.descripcion, ult, b.dataset.dest));
        $('res').querySelectorAll('[data-reclamo]').forEach(b => b.onclick = () => abrirAveria(a.descripcion, provs.get(b.dataset.reclamo)));
        $('res').querySelectorAll('[data-ed]').forEach(b => b.onclick = () => editar(b.dataset.ed, a));
        $('ra').onclick = () => abrirAveria(a.descripcion, ult);

      } catch (e) {
        $('res').innerHTML = `<div class="card">Error al consultar: ${esc(e.message)}</div>`;
      }
      $('q').value = '';
      $('qClear').classList.remove('show');
      $('q').focus();
    }

    $('bb').onclick = buscar;
    $('q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); buscar(); } });

    /* ---------- Directorio y políticas (con edición inline) ---------- */
    const dvh = id => {
      const d = dev.get(id);
      return d
        ? `<span class="b ok">↩ ${d.ajustes} ${d.ajustes == 1 ? 'ajuste' : 'ajustes'}</span><span class="sm">${d.articulos} art. · últ. ${esc(fecha(d.ultima_fecha))}</span>`
        : '<span class="mu">—</span>';
    };

    function pintarDir() {
      const q = $('bd').value.toLowerCase(), m = $('fm').value;
      const l = [...provs.values()].filter(p => {
        const matchQ = !q || [p.nombre, p.rif, p.supply_id, p.contacto, p.contacto_dev, p.telefono].some(x => String(x || '').toLowerCase().includes(q));
        if (!matchQ) return false;
        if (m === 'todos') return true;
        if (m === '__sin') return !est(p);
        if (m === '__hist') return !est(p) && dev.has(p.supply_id);
        if (m === '__ok') return est(p) === 'si';
        return p.modalidad === m;
      }).sort((a, b) =>
        m === '__hist'
          ? ((dev.get(b.supply_id)?.ajustes || 0) - (dev.get(a.supply_id)?.ajustes || 0))
          : a.nombre.localeCompare(b.nombre)
      );

      $('np').textContent = `(${l.length} mostrados)`;
      $('tp').innerHTML = l.slice(0, 150).map(p => {
        const cur = est(p);
        const tipo = cur === 'si' ? `<span class="sm">${p.modalidad ? esc(p.modalidad) : 'tipo por definir'}</span>` : '';
        const celdaPolitica = puedeEditar
          ? `<select class="inline-sel ${cur}" data-insel="${esc(p.supply_id)}">
               <option value="" ${cur === '' ? 'selected' : ''}>⚠ Sin definir</option>
               <option value="si" ${cur === 'si' ? 'selected' : ''}>✅ Sí acepta</option>
               <option value="no" ${cur === 'no' ? 'selected' : ''}>❌ No acepta</option>
             </select>${tipo}`
          : badge(p.modalidad);

        return `<tr>
          <td><b>${esc(p.supply_id)}</b><span class="sm">${esc(p.rif || '')}</span></td>
          <td><b>${esc(p.nombre)}</b>${p.validado_por ? `<span class="sm">✓ ${esc(p.validado_por)}</span>` : ''}</td>
          <td>${celdaPolitica}</td>
          <td>${dvh(p.supply_id)}</td>
          <td class="mu">${esc(p.condiciones || '—')}</td>
          <td>${puedeEditar ? `<button class="btn g s" data-ed="${esc(p.supply_id)}">Detalles</button>` : ''}</td>
        </tr>`;
      }).join('') + (l.length > 150 ? '<tr><td colspan="6" class="mu">Mostrando los primeros 150. Usa el buscador para filtrar.</td></tr>' : '');

      $('tp').querySelectorAll('[data-insel]').forEach(s => {
        s.onchange = () => {
          const id = s.dataset.insel, p = provs.get(id);
          if (s.value === 'no') guardarPoliticaRapida(id, 'No Acepta', null);
          else if (s.value === 'si') guardarPoliticaRapida(id, (p.modalidad && p.modalidad !== 'No Acepta') ? p.modalidad : null, null, true);
          else guardarPoliticaRapida(id, null, null, null);
        };
      });
      $('tp').querySelectorAll('[data-ed]').forEach(b => b.onclick = () => editar(b.dataset.ed));
    }

    $('fm').innerHTML += Object.keys(MOD).map(k => `<option value="${k}">${MOD[k][0]} ${k}</option>`).join('');
    $('bd').oninput = pintarDir;
    $('fm').onchange = pintarDir;

    function editar(id, art) {
      const p = provs.get(id);
      if (!p) return;
      const e0 = est(p), tipos = Object.keys(MOD).filter(k => k !== 'No Acepta');
      abrir(`
        <h3 data-layout="proveedores-nombre">${esc(p.nombre)}</h3>
        <span class="mu">Código ${esc(id)}</span>
        <div class="mu" data-layout="proveedores-contacto">📞 ${esc([p.contacto, p.telefono, p.correo].filter(Boolean).join(' · ') || 'Sin contacto en Posline')}</div>
        <label>¿Acepta devoluciones?</label>
        <select id="fA">
          <option value="">— Sin definir —</option>
          <option value="si" ${e0 === 'si' ? 'selected' : ''}>✅ Sí acepta</option>
          <option value="no" ${e0 === 'no' ? 'selected' : ''}>❌ No acepta</option>
        </select>
        <div id="fMw" ${e0 === 'si' ? '' : 'hidden'}>
          <label>Tipo de devolución</label>
          <select id="fM">
            <option value="">— Por definir —</option>
            ${tipos.map(k => `<option ${p.modalidad === k ? 'selected' : ''}>${k}</option>`).join('')}
          </select>
        </div>
        <label>Condiciones y plazos</label>
        <textarea id="fC" rows="3" placeholder="Ej. Nota de crédito previa revisión en 48 h">${esc(p.condiciones || '')}</textarea>
        <div class="g3">
          <div><label>RIF</label><input id="fR" value="${esc(p.rif || '')}"></div>
          <div><label>Validado por</label><input id="fV" value="${esc(p.validado_por || $('un').textContent || '')}"></div>
        </div>
        <label>Contacto para devoluciones</label>
        <input id="fT" value="${esc(p.contacto_dev || '')}" placeholder="Nombre / teléfono del vendedor o supervisor">
        <div class="acts">
          <button class="btn g" data-accion-click="cerrar">Cancelar</button>
          <button class="btn" id="mo">Guardar política</button>
        </div>`);

      $('fA').onchange = () => $('fMw').hidden = $('fA').value !== 'si';

      $('mo').onclick = async () => {
        const u = {
          modalidad: $('fA').value === 'no' ? 'No Acepta' : $('fA').value === 'si' ? ($('fM').value || null) : null,
          acepta: $('fA').value === 'si' ? true : $('fA').value === 'no' ? false : null,
          condiciones: $('fC').value.trim() || null,
          rif: $('fR').value.trim() || null,
          contacto_dev: $('fT').value.trim() || null,
          validado_por: $('fV').value.trim() || null,
          validado_en: hoyISO(),
          updated_at: new Date().toISOString()
        };
        const { error } = await supabaseClient.from('proveedores').update(u).eq('supply_id', id);
        if (error) { toast('No se pudo guardar: ' + error.message, 1); return; }
        Object.assign(p, u);
        cerrar();
        actualizarBadgesGlobales();
        if (dirCargado) pintarDir();
        toast('Política actualizada.');
        if (art) mostrar(art);
      };
    }

    /* ---------- Averías y Destinos Internos (Supabase) ---------- */
    $('avChips').querySelectorAll('.chip').forEach(c => {
      c.onclick = () => {
        $('avChips').querySelectorAll('.chip').forEach(x => x.classList.remove('on'));
        c.classList.add('on');
        filtroAv = c.dataset.f;
        pintarAv();
      };
    });

    const fechaAv = a => new Date(a.creado_en).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' });

    async function cargarAv() {
      const { data, error } = await supabaseClient.from('averias')
        .select('id,creado_en,creado_por,producto,cantidad,motivo,modalidad,proveedor,obs,foto_path,estatus')
        .order('creado_en', { ascending: false }).limit(200);
      if (error) { toast('No se pudieron cargar las averías: ' + error.message, 1); return; }
      av = data || []; pintarAv();
    }

    function pintarAv() {
      const T = a => DESTINOS_INTERNOS.includes(a.modalidad), D = a => a.estatus.includes('✅');
      let p = 0, i = 0, c = 0; av.forEach(a => T(a) ? i++ : D(a) ? c++ : p++);
      $('kp').textContent = p; $('ki').textContent = i; $('kc').textContent = c; $('badgePend').textContent = p;
      const l = av.filter(a => filtroAv === 'pend' ? !D(a) && !T(a) : filtroAv === 'interno' ? T(a) : filtroAv === 'done' ? D(a) && !T(a) : true);
      $('ta').innerHTML = l.length ? l.map(a => `<tr>
        <td class="mu">${esc(fechaAv(a))}<span class="sm">${esc(a.creado_por || '')}</span></td>
        <td><b>${esc(a.producto)}</b><br>${a.foto_path ? `<a href="#" data-f="${esc(a.foto_path)}">🖼️ Ver evidencia</a>` : '<span class="mu">Sin foto</span>'}</td>
        <td><b>${esc(a.cantidad)}</b></td><td><b>${esc(a.proveedor)}</b></td><td>${badge(a.modalidad)}</td>
        <td>${esc(a.motivo)}<span class="sm">${esc(a.obs || 'Sin observaciones')}</span></td>
        <td>${D(a) ? '<span class="b ok">Resuelto ✅</span>' : '<span class="b wn">Pendiente ⏳</span>'}</td>
        <td data-layout="proveedores-acciones">${D(a) ? '<span class="mu">Concluido</span>' : (puedeEditar ? `<button class="btn s" data-p="${a.id}">Procesar ✅</button>` : '')}</td></tr>`).join('')
        : '<tr><td colspan="8" class="mu" data-layout="proveedores-estado">No hay registros en esta vista.</td></tr>';
      $('ta').querySelectorAll('[data-f]').forEach(b => b.onclick = async e => {
        e.preventDefault();
        const { data, error } = await supabaseClient.storage.from('averias').createSignedUrl(b.dataset.f, 300);
        if (error) { toast('No se pudo abrir la foto: ' + error.message, 1); return; }
        abrir(`<b>📷 Evidencia fotográfica</b><img src="${data.signedUrl}" data-layout="proveedores-evidencia"><div class="acts"><button class="btn g" data-accion-click="cerrar">Cerrar</button></div>`);
      });
      $('ta').querySelectorAll('[data-p]').forEach(b => b.onclick = async () => {
        const { data, error } = await supabaseClient.from('averias')
          .update({ estatus: 'Compensado / Resuelto ✅', resuelto_por: $('un').textContent, resuelto_en: new Date().toISOString() })
          .eq('id', b.dataset.p).select('id');
        if (error || !data || !data.length) { toast('No se pudo procesar: ' + (error ? error.message : 'sin permiso'), 1); return; }
        cargarAv();
      });
    }

    // Pasa lo que ya hay guardado en este navegador a Supabase, una sola vez, y limpia el localStorage
    async function migrarLocal() {
      let old; try { old = JSON.parse(localStorage.getItem(K) || '[]'); } catch (e) { return; }
      if (!old.length) { localStorage.removeItem(K); return; }
      toast(`Pasando ${old.length} averías de este navegador a Supabase…`);
      for (const a of old.reverse()) {
        let path = null;
        if (a.foto) {
          path = `migradas/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
          const { error } = await supabaseClient.storage.from('averias').upload(path, await (await fetch(a.foto)).blob(), { contentType: 'image/jpeg' });
          if (error) path = null;
        }
        const { error } = await supabaseClient.from('averias').insert({
          creado_por: '(migrado)', producto: a.producto, cantidad: a.cantidad || 1, motivo: a.motivo, modalidad: a.modalidad,
          proveedor: a.proveedor, obs: [a.obs, 'Fecha original: ' + a.fecha].filter(Boolean).join(' · '), foto_path: path,
          estatus: a.estatus || 'Pendiente Reclamo / N/C'
        });
        if (error) { toast('Migración detenida: ' + error.message, 1); return; }
      }
      localStorage.removeItem(K); await cargarAv(); toast('Averías migradas a Supabase.');
    }

    async function abrirAveria(prod, p, destinoPre) {
      foto = '';
      const esInterno = Boolean(destinoPre);
      const renderOpcionesProv = () => [...provs.values()]
        .sort((a, b) => a.nombre.localeCompare(b.nombre))
        .map(x => `<option value="${esc(x.nombre)}" data-m="${esc(x.modalidad || '')}" ${p && p.supply_id === x.supply_id ? 'selected' : ''}>${esc(x.nombre)}${x.modalidad ? ' (' + esc(x.modalidad) + ')' : ''}</option>`)
        .join('');

      abrir(`
        <h3 data-layout="proveedores-nombre">📝 Registrar mercancía averiada / vencida</h3>
        <div class="g2">
          <div><label>Producto o código</label><input id="aP" value="${esc(prod || '')}" placeholder="Ej. Harina Pan 1kg"></div>
          <div><label>Cant.</label><input id="aC" type="number" min="1" value="1"></div>
        </div>
        <div class="g3">
          <div>
            <label>Motivo</label>
            <select id="aM">
              <option>Fecha Vencida</option>
              <option>Contaminado / Plaga</option>
              <option>Empaque Roto / Golpeado</option>
              <option>Defecto de Fábrica</option>
              <option>Hurtado / Incompleto</option>
            </select>
          </div>
          <div>
            <label>Modalidad o Destino Interno</label>
            <select id="aD">
              <optgroup label="Reclamo a Proveedor">
                ${Object.keys(MOD).filter(k => k !== 'No Acepta' && k !== 'Acepta').map(k => `<option value="${k}">${k}</option>`).join('')}
              </optgroup>
              <optgroup label="Destino Interno (Sin devolución)">
                ${DESTINOS_INTERNOS.map(d => `<option value="${esc(d)}" ${destinoPre === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
              </optgroup>
            </select>
          </div>
        </div>
        <label>Proveedor asociado</label>
        <select id="aV">
          <option value="Gestión Interna / Sin proveedor">— Gestión Interna (Sin reclamo a proveedor) —</option>
          ${renderOpcionesProv()}
        </select>
        <label>📸 Foto de evidencia (opcional)</label>
        <div class="up" data-accion-click="foto"><input type="file" id="aF" accept="image/*" hidden><div id="aPv">📷 Toca para tomar o subir foto</div></div>
        <label>Observaciones / Pasillo de origen</label>
        <textarea id="aO" rows="2" placeholder="Ej. Pasillo 3, pasa a cava de congelación antes de cocina…"></textarea>
        <div class="acts">
          <button class="btn g" data-accion-click="cerrar">Cancelar</button>
          <button class="btn" id="aG">Guardar registro</button>
        </div>`);

      const sync = () => {
        if (esInterno) return;
        const m = $('aV')?.selectedOptions[0]?.dataset.m;
        if (m && m !== 'No Acepta' && m !== 'Acepta') $('aD').value = m;
      };
      sync();
      $('aV').onchange = sync;

      if (!dirCargado) {
        await cargarDirectorio();
        const selV = $('aV');
        if (selV) {
          selV.innerHTML = `<option value="Gestión Interna / Sin proveedor">— Gestión Interna (Sin reclamo a proveedor) —</option>` + renderOpcionesProv();
          sync();
        }
      }

      $('aF').onchange = e => {
        const f = e.target.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = x => {
          const im = new Image();
          im.onload = () => {
            const s = Math.min(1, 800 / Math.max(im.width, im.height)), c = document.createElement('canvas');
            c.width = im.width * s; c.height = im.height * s;
            c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
            foto = c.toDataURL('image/jpeg', .65);
            $('aPv').innerHTML = `<img src="${foto}" data-layout="proveedores-foto"><br>✓ Foto lista`;
          };
          im.src = x.target.result;
        };
        r.readAsDataURL(f);
      };

      $('aG').onclick = async () => {
        const pr = $('aP').value.trim(); if (!pr) { toast('Ingresa el nombre del producto.', 1); return; }
        const btn = $('aG'); btn.disabled = true;
        const modSel = $('aD').value, esInt = DESTINOS_INTERNOS.includes(modSel); let path = null;
        if (foto) {
          path = `${hoyISO()}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
          const { error: e1 } = await supabaseClient.storage.from('averias').upload(path, await (await fetch(foto)).blob(), { contentType: 'image/jpeg' });
          if (e1) { toast('No se pudo subir la foto: ' + e1.message, 1); btn.disabled = false; return; }
        }
        const reg = {
          creado_por: $('un').textContent, producto: pr, cantidad: parseFloat($('aC').value) || 1, motivo: $('aM').value,
          modalidad: modSel, proveedor: $('aV').value, obs: $('aO').value.trim() || null, foto_path: path,
          estatus: esInt ? 'Canalizado Interno ✅' : 'Pendiente Reclamo / N/C'
        };
        const { data: ins, error } = await supabaseClient.from('averias').insert(reg).select('id').single();
        if (error) { toast('No se pudo guardar: ' + error.message, 1); btn.disabled = false; return; }
        await cargarAv();
        confirmarAveria({ ...reg, id: ins?.id, fecha: new Date(), esInt });
      };
    }

    function confirmarAveria(d) {
      ultAv = d;
      const fh = d.fecha.toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' });
      abrir(`
        <div class="cf">
          <svg class="cf-ck" viewBox="0 0 84 84"><circle cx="42" cy="42" r="40"/><path d="M26 43l11 11 21-23"/></svg>
          <h3>${d.esInt ? 'Enviado a destino interno' : 'Reclamo registrado'}</h3>
          <div class="mu">Listo. Imprime la etiqueta y pégala a la mercancía.</div>
          <div class="cf-t">
            <div class="cf-h"><span>Galería Hipermarket</span><span class="cf-n">${d.id ? '#' + esc(d.id) : 'CASO'}</span></div>
            <div class="cf-p">${esc(d.producto)}</div>
            <div class="cf-r"><span>Cantidad</span><b>${esc(d.cantidad)}</b></div>
            <div class="cf-r"><span>Motivo</span><b>${esc(d.motivo)}</b></div>
            <div class="cf-r"><span>Proveedor</span><b>${esc(d.proveedor)}</b></div>
            ${d.obs ? `<div class="cf-r"><span>Obs.</span><b>${esc(d.obs)}</b></div>` : ''}
            <div class="cf-d ${d.esInt ? 'in' : ''}">${esc(d.modalidad)}</div>
          </div>
          <div class="cf-f">${esc(fh)} · ${esc(d.creado_por)}</div>
          <div class="acts">
            <button class="btn g" data-accion-click="cerrar">Cerrar</button>
            <button class="btn g" data-accion-click="otraAveria">+ Registrar otro</button>
            <button class="btn" id="cfP">🖨️ Imprimir etiqueta</button>
          </div>
        </div>`);
      $('cfP').onclick = () => imprimirEtiqueta(ultAv);
      $('cfP').focus();
    }

    function imprimirEtiqueta(d) {
      const f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;width:0;height:0;border:0';
      document.body.appendChild(f);
      const w = f.contentWindow;
      const fh = d.fecha.toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' });
      w.document.open();
      w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="stylesheet" href="assets/css/print/proveedores.css"></head><body>
        <div class="t">
          <div class="h"><span>Galería Hipermarket</span><span class="n">${d.id ? '#' + esc(d.id) : 'CASO'}</span></div>
          <div class="p">${esc(d.producto)}</div>
          <div class="r"><span>Cantidad</span><b>${esc(d.cantidad)}</b></div>
          <div class="r"><span>Motivo</span><b>${esc(d.motivo)}</b></div>
          <div class="r"><span>Proveedor</span><b>${esc(d.proveedor)}</b></div>
          ${d.obs ? `<div class="r"><span>Obs.</span><b>${esc(d.obs)}</b></div>` : ''}
          <div class="f">${esc(fh)} · ${esc(d.creado_por)}</div>
          <div class="d ${d.esInt ? 'in' : ''}">${esc(d.modalidad)}</div>
        </div>
      </body></html>`);
      w.document.close();
      w.focus();
      setTimeout(() => { w.print(); setTimeout(() => f.remove(), 1500); }, 300);
    }

    function actualizarBadgesGlobales() {
      if (!dirCargado) return;
      let sinPolConHist = 0;
      provs.forEach(p => { if (!est(p) && dev.has(p.supply_id)) sinPolConHist++; });
      $('badgeSinPol').textContent = sinPolConHist;
      $('badgeSinPol').hidden = false;
    }

    /* ---------- Sesión y control de acceso por rol ---------- */
    (async () => {
      const gate = $('gate'), fin = () => gate.classList.add('done');
      setTimeout(fin, 6000);
      if (typeof supabaseClient === 'undefined') { location.href = 'index.html'; return; }
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session) { location.href = 'index.html'; return; }
      supabaseClient.auth.onAuthStateChange(e => { if (e === 'SIGNED_OUT') location.href = 'index.html'; });

      const rol = (typeof window.hgRolActual === 'function')
        ? await window.hgRolActual(session)
        : (((await supabaseClient.from('perfiles').select('rol').eq('id', session.user.id).maybeSingle()).data || {}).rol);
      if (!rol || !['admin', 'compras', 'recepcion'].includes(rol)) {
        location.href = 'index.html';
        return;
      }
      puedeEditar = ['admin', 'compras', 'recepcion'].includes(rol);

      const m = session.user.user_metadata || {},
        n = m.display_name || m.full_name || session.user.email.split('@')[0],
        N = n.charAt(0).toUpperCase() + n.slice(1);
      $('un').textContent = N;
      $('av').textContent = N.charAt(0);

      tema(document.body.classList.contains('theme-dark'));
      await cargarAv();
      migrarLocal();
      fin();
      $('q').focus();
    })();
