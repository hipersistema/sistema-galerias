    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const POR = 25, ACC = { insert: '➕ Creó', update: '✏️ Modificó', delete: '🗑️ Eliminó', evento: '⚡ Evento' };
    const SEV = { info: 'Normal', aviso: 'Atención', critico: 'Crítico' };
    let pag = 1, total = 0, filas = [];
    const loc = () => window.idiomaActual && idiomaActual() === 'zh' ? 'zh-CN' : 'es-VE';
    const fmt = d => new Date(d).toLocaleString(loc(), { dateStyle: 'short', timeStyle: 'medium' });
    const cut = (s, n) => s.length > n ? s.slice(0, n) + '…' : s;

    /* ---------- Nombres que entiende cualquier usuario ---------- */
    const MODS = {
      'Recepción y Fechas': ['Recepción de Producto', '#1f8a4c'], 'Descuentos': ['Descuentos a empleados', '#0b6aa8'],
      'Recetario': ['Recetario y costos', '#c47f00'], 'Auditoría': ['Auditoría', '#7a5cc7']
    };
    const modulo = a => MODS[a.modulo] || [a.modulo || '—', '#8a968f'];
    const TABLAS = {
      recepcion_fechas: ['Recepción y vencimientos', 'un registro de recepción'],
      descuento_empleados: ['Descuentos a empleados', 'un descuento de empleado'],
      empleados: ['Empleados', 'un empleado'], articulos: ['Artículos', 'un artículo'],
      insumos: ['Insumos', 'un insumo'], recetas: ['Recetas', 'una receta'], evento: ['Eventos del sistema', 'un evento']
    };
    const CAMPOS = {
      costo_venta: 'Costo de venta', costo: 'Costo', precio: 'Precio', historial: 'Historial de cambios', inhabilitado: 'Inhabilitado',
      nombre: 'Nombre', producto: 'Producto', descripcion: 'Descripción', cedula: 'Cédula', unidad: 'Unidad', cantidad: 'Cantidad',
      lote: 'Lote', vencimiento: 'Fecha de vencimiento', motivo: 'Motivo', usuario: 'Usuario', fecha: 'Fecha',
      costoNuevo: 'Costo nuevo', costoVentaNuevo: 'Costo de venta nuevo', categoria: 'Categoría', proveedor: 'Proveedor', monto: 'Monto',
      nombre_empleado: 'Nombre del empleado', nombre_apellido: 'Nombre y apellido', codigo: 'Código', estado: 'Estado',
      codBarra: 'Código de barras', codInterno: 'Código interno', costoTotal: 'Costo total', costoUnitario: 'Costo unitario',
      numFactura: 'Nro. de factura', personaRecibe: 'Recibido por', fechaRecepcion: 'Fecha de recepción', fechaVencimiento: 'Fecha de vencimiento',
      observaciones: 'Observaciones', departamento: 'Departamento',
      costo_unit: 'Costo por unidad', costo_total: 'Costo total', cantidad_ingresada: 'Cantidad ingresada', insumo_id: 'Código del insumo', es_subreceta: 'Es subreceta', pvp: 'PVP'
    };
    const OCULTOS = ['id', 'created_at', 'updated_at', 'creado_en'];
    const campo = k => CAMPOS[k] || String(k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase().replace(/\bunit\b/g, 'unitario').replace(/\bid\b/g, 'ID').replace(/^./, c => c.toUpperCase());
    const tabla = t => (TABLAS[t] || [t])[0];
    /* Orden de los datos en el detalle (los que no estén aquí van al final) */
    const ORDEN = { recepcion_fechas: ['producto', 'cantidad', 'codInterno', 'codBarra', 'proveedor', 'departamento', 'costoTotal', 'costoUnitario', 'numFactura', 'inhabilitado', 'personaRecibe', 'fechaRecepcion'] };
    const ord = (t, ks) => { const o = ORDEN[t] || [], p = k => { const i = o.indexOf(k); return i < 0 ? 99 : i }; return [...ks].sort((a, b) => p(a) - p(b)) };
    /* Explicación breve de datos que se prestan a confusión */
    const AYUDA = {
      'recetas.costobatch': 'Costo de preparar la receta completa (una tanda)', 'recetas.costounitario': 'Costo de una porción o unidad de la receta',
      'recetas.pvp': 'Precio de venta al público', 'recepcion_fechas.costounitario': 'Costo de cada unidad recibida', 'recepcion_fechas.costototal': 'Costo de toda la cantidad recibida'
    };
    const ayuda = (t, k) => { const h = AYUDA[t + '.' + String(k).toLowerCase().replace(/_/g, '')]; return h ? `<div class="ay">${h}</div>` : '' };
    const quien = a => a.usuario_nombre || (a.usuario_email || 'Sistema').split('@')[0];
    const corto = e => (e || '').split('@')[0];
    const nav = u => {
      u = u || '';
      const b = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Chrome\//.test(u) ? 'Chrome' : /Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : 'Navegador';
      const s = /Windows/.test(u) ? 'Windows' : /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Mac OS/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : '';
      return s ? `${b} en ${s}` : b
    };

    /* Valor legible: "S/L" → "Sin dato", fechas dd/mm/aaaa, Sí/No */
    const fv = (v, k) => {
      if (v === null || v === undefined || v === '') return '(vacío)';
      if (v === true) return 'Sí'; if (v === false) return 'No';
      if (typeof v === 'number') return k && /costo|precio|pvp|monto|deuda|saldo|abono/i.test(k) ? '$' + v.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 3 }) : v.toLocaleString('es-VE');
      if (typeof v === 'object') return JSON.stringify(v);
      if (/^S\/[A-Z]$/.test(v)) return 'Sin dato';
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v.split('-').reverse().join('/');
      if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return fmt(v);
      return String(v)
    };
    const fvH = (v, k) => { const t = fv(v, k); return t === 'Sin dato' || t === '(vacío)' ? `<span class="na">${t}</span>` : esc(t) };
    const fe = o => o && typeof o === 'object'
      ? Object.entries(o).filter(([k]) => !OCULTOS.includes(k)).map(([k, v]) => `<em>${esc(campo(k))}:</em> ${esc(fv(v, k))}`).join(' · ') : esc(fv(o));
    const nombreDe = a => { if (!a.antes && !a.despues) return a.nom1 || a.nom2 || a.nom3 || a.nom4 || a.nom5 || a.nom6 || a.nom7 || a.nom8 || ''; const o = a.despues || a.antes || {}; return o.producto || o.nombre || o.descripcion || o.nombre_empleado || o.nombre_apellido || o.cedula || '' };
    const cambios = a => (a.campos_cambiados || []).filter(c => !OCULTOS.includes(c));
    const esLista = (x, y) => Array.isArray(x) || Array.isArray(y);
    const nuevos = (x, y) => { const v = (x || []).map(j => JSON.stringify(j)); return (y || []).filter(j => !v.includes(JSON.stringify(j))) };

    /* Listas (ingredientes, historial): ocultas tras un botón; ingredientes en tabla legible */
    const g = (o, ...ks) => { for (const k of ks) if (o[k] !== undefined && o[k] !== null) return o[k] };
    function lista(k, arr, upd) {
      const n = arr.length, ing = /ingred/i.test(k);
      if (!n) return '<span class="na">Sin elementos</span>';
      const tit = upd ? `Ver lo que cambió (${n})` : `Ver ${n} ${ing ? 'ingrediente' : 'entrada'}${n > 1 ? 's' : ''}`;
      const cuerpo = ing
        ? `<table><thead><tr><th>Ingrediente</th><th class="r">Cantidad</th><th class="r">Costo por unidad</th><th class="r">Costo total</th></tr></thead><tbody>${arr.map(i => `<tr><td>${esc(g(i, 'nombre', 'name') ?? '—')}</td><td class="r">${esc(fv(g(i, 'cantidad')))} ${esc(g(i, 'unidad') ?? '')}</td><td class="r">${esc(fv(g(i, 'costo_unit', 'costoUnit'), 'costo'))}</td><td class="r">${esc(fv(g(i, 'costo_total', 'costoTotal'), 'costo'))}</td></tr>`).join('')}</tbody></table>`
        : arr.map(i => `<div class="ent">${fe(i)}</div>`).join('');
      return `<details class="lst"><summary>${tit}</summary><div class="lbody">${cuerpo}</div></details>`;
    }

    /* Qué pasó con cada ingrediente: se agregó, se quitó o se modificó (y qué datos cambiaron) */
    function ingCambios(x, y) {
      const idx = arr => { const c = {}, m = {}; (arr || []).forEach(i => { const b = String(g(i, 'insumo_id', 'insumoId', 'nombre') ?? ''); c[b] = (c[b] || 0) + 1; m[b + '#' + c[b]] = i }); return m };
      const A = idx(x), B = idx(y), nm = i => esc(g(i, 'nombre', 'name') ?? 'ingrediente');
      const det = i => `${esc(fv(g(i, 'cantidad')))} ${esc(g(i, 'unidad') ?? '')} · ${esc(fv(g(i, 'costo_unit', 'costoUnit'), 'costo'))} por unidad · ${esc(fv(g(i, 'costo_total', 'costoTotal'), 'costo'))} en total`;
      const L = (cls, ic, txt, sub) => `<div class="dl ${cls}"><span class="ic">${ic}</span><div>${txt}${sub ? `<small>${sub}</small>` : ''}</div></div>`;
      let h = '';
      Object.keys(B).forEach(k => {
        if (!A[k]) h += L('add', '➕', `<b>Se agregó</b> ${nm(B[k])}`, det(B[k]));
        else if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) {
          const ch = Object.keys(B[k]).filter(f => !/id$/i.test(f) && JSON.stringify(A[k][f]) !== JSON.stringify(B[k][f]))
            .map(f => `${esc(campo(f))}: <span class="vo">${esc(fv(A[k][f], f))}</span> → <span class="vn">${esc(fv(B[k][f], f))}</span>`).join(' · ');
          h += L('mod', '✏️', `<b>Se modificó</b> ${nm(B[k])}`, ch);
        }
      });
      Object.keys(A).forEach(k => { if (!B[k]) h += L('del', '➖', `<b>Se quitó</b> ${nm(A[k])}`, det(A[k])); });
      return h || L('mod', '✏️', 'Se modificaron los datos de los ingredientes', '');
    }

    /* Apoyos visuales */
    const hue = s => [...s].reduce((t, c) => t + c.charCodeAt(0), 0) * 47 % 360;
    const ldate = n => { const d = new Date(Date.now() - n * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) };
    const diaTxt = f => {
      const h = new Date(), n = Math.round((new Date(h.getFullYear(), h.getMonth(), h.getDate()) - new Date(f.getFullYear(), f.getMonth(), f.getDate())) / 864e5);
      return (n === 0 ? 'Hoy · ' : n === 1 ? 'Ayer · ' : '') + f.toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' })
    };
    function sincQ() {
      const v = id => $(id).value, otros = ['fMod', 'fTabla', 'fAcc', 'fSev', 'fTxt'].some(id => v(id)); let q = null;
      if (!otros && !v('fHasta')) {
        if ($('fPend').checked) q = v('fDesde') ? null : 'pend';
        else q = !v('fDesde') ? '' : v('fDesde') === ldate(0) ? 'hoy' : v('fDesde') === ldate(6) ? '7' : null
      }
      document.querySelectorAll('.q').forEach(b => b.classList.toggle('on', b.dataset.q === q));
    }
    function cuenta(id, n) {
      const el = $(id), t0 = performance.now();
      const p = t => { const x = Math.min(1, (t - t0) / 700); el.textContent = Math.round(n * (1 - Math.pow(1 - x, 3))).toLocaleString(); if (x < 1) requestAnimationFrame(p) };
      requestAnimationFrame(p);
    }
    async function barras() {
      const d0 = new Date(); d0.setHours(0, 0, 0, 0); d0.setDate(d0.getDate() - 6);
      const { data } = await supabaseClient.from('auditoria').select('creado_en').gte('creado_en', d0.toISOString()).limit(5000);
      const c = Array(7).fill(0); (data || []).forEach(x => { const i = Math.floor((new Date(x.creado_en) - d0) / 864e5); if (i >= 0 && i < 7) c[i]++ });
      const mx = Math.max(1, ...c);
      $('spark').innerHTML = c.map((n, i) => `<i class="${i === 6 ? 't' : ''}" title="${n} cambio(s)" style="height:${Math.max(8, n / mx * 100)}%;animation-delay:${i * 60}ms"></i>`).join('');
    }

    /* Resumen de una línea: qué pasó, en lenguaje llano */
    function queFue(a) {
      if (a.accion === 'evento') return '';
      const A = a.antes || {}, D = a.despues || {}, m = v => fv(v, 'costo'), nk = k => String(k).toLowerCase().replace(/_/g, '');
      const val = (o, k) => { const x = Object.keys(o).find(y => nk(y) === k); return x === undefined ? undefined : o[x] };
      const lc = t => t === t.toUpperCase() ? t : t.toLowerCase();
      if (a.accion === 'update') {
        const ks = cambios(a), x0 = val(A, 'montoabonado'), x1 = val(D, 'montoabonado'), sp = val(D, 'saldopendiente');
        if (typeof x0 === 'number' && typeof x1 === 'number' && x1 > x0)
          return `Se registró un abono de ${m(+(x1 - x0).toFixed(2))}` + (typeof sp !== 'number' ? '' : sp === 0 ? ' y la deuda quedó saldada ✅' : ` y el saldo pendiente quedó en ${m(sp)}`);
        const fr = ks.slice(0, 2).map((k, i) => {
          const x = A[k], y = D[k], c = i ? lc(campo(k)) : campo(k);
          if (esLista(x, y)) return /ingred/i.test(k) ? (i ? 'cambió' : 'Cambió') + ' la lista de ingredientes' : `${c} se actualizó`;
          if (typeof x === 'number' && typeof y === 'number') return `${c} ${y > x ? 'subió' : 'bajó'} de ${fv(x, k)} a ${fv(y, k)}`;
          return `${c} cambió de «${fv(x, k)}» a «${fv(y, k)}»`;
        });
        return fr.join(' y ') + (ks.length > 2 ? ` (y ${ks.length - 2} cambio${ks.length > 3 ? 's' : ''} más)` : '');
      }
      const del = a.accion === 'delete', o = del ? A : D, emp = val(o, 'nombreempleado'), td = val(o, 'totaldeuda'), pr = val(o, 'producto');
      if (emp && typeof td === 'number') return `${del ? 'Se eliminó la deuda de' : 'Se cargó una deuda de'} ${m(td)} ${del ? 'de' : 'a'} ${emp}${pr ? ` por «${pr}»` : ''}`;
      if (a.tabla === 'recepcion_fechas' && pr) {
        const c = val(o, 'cantidad'), pv = val(o, 'proveedor');
        return del ? `Se eliminó la recepción de «${pr}»` : `Se recibieron ${c ?? 1} unidad(es) de «${pr}»${pv && !/^S\//.test(pv) ? ` del proveedor ${pv}` : ''}`;
      }
      const nom = nombreDe(a);
      return `${del ? 'Se eliminó' : 'Se registró'} ${nom ? '«' + nom + '»' : (TABLAS[a.tabla] || [, 'un registro'])[1]}`;
    }

    /* Tema compartido con los demás módulos */
    function tema(d) { document.body.classList.toggle('dark', d); $('tema').textContent = d ? '☀️' : '🌙' }
    tema(localStorage.getItem('hipergalerias_theme') === 'dark');
    $('tema').onclick = () => { const d = !document.body.classList.contains('dark'); localStorage.setItem('hipergalerias_theme', d ? 'dark' : 'light'); tema(d) };
    $('fTabla').innerHTML = '<option value="">Todo</option>' + Object.entries(TABLAS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');

    /* Columna "Movimiento": qué elemento y, si se modificó, qué cambió (antes → después) */
    function resumen(a) {
      if (a.accion === 'update' && !a.antes) return `<b>${esc(nombreDe(a) || (TABLAS[a.tabla] || [, 'un registro'])[1])}</b><div class="sm">Cambió: ${esc(cambios(a).map(campo).join(', '))}</div>`;
      const o = a.despues || a.antes || {};
      if (a.accion === 'evento') return esc(`${o.tipo || a.ev_tipo || 'Evento'}: ${o.detalle || a.ev_det || ''}`);
      const nom = nombreDe(a) || (TABLAS[a.tabla] || [, 'un registro'])[1];
      let sub = a.accion === 'insert' ? 'Registro nuevo' : a.accion === 'delete' ? 'Registro eliminado' : '';
      if (a.accion === 'update') {
        const ks = cambios(a);
        sub = ks.slice(0, 2).map(k => {
          const x = (a.antes || {})[k], y = (a.despues || {})[k];
          return esLista(x, y) ? `<em>${esc(campo(k))}:</em> se agregó una entrada`
            : `<em>${esc(campo(k))}:</em> <span class="vo">${esc(fv(x, k))}</span> → <span class="vn">${esc(fv(y, k))}</span>`
        }).join('<br>') + (ks.length > 2 ? `<br>y ${ks.length - 2} cambio(s) más` : '');
      }
      return `<b>${esc(nom)}</b>${sub ? `<div class="sm">${sub}</div>` : ''}`;
    }

    const LIST_COLS = 'id,creado_en,usuario_email,usuario_nombre,modulo,tabla,accion,registro_id,campos_cambiados,severidad,revisado_en,revisado_por,nom1:despues->>producto,nom2:despues->>nombre,nom3:despues->>descripcion,nom4:despues->>nombre_empleado,nom5:antes->>producto,nom6:antes->>nombre,nom7:antes->>descripcion,nom8:antes->>nombre_empleado,ev_tipo:despues->>tipo,ev_det:despues->>detalle';
    function consulta(sel, opts) {
      let q = supabaseClient.from('auditoria').select(sel, opts);
      const g = id => $(id).value.trim();
      if (g('fDesde')) q = q.gte('creado_en', g('fDesde') + 'T00:00:00');
      if (g('fHasta')) q = q.lte('creado_en', g('fHasta') + 'T23:59:59');
      if (g('fMod')) q = q.eq('modulo', g('fMod'));
      if (g('fTabla')) q = q.eq('tabla', g('fTabla'));
      if (g('fAcc')) q = q.eq('accion', g('fAcc'));
      if (g('fSev')) q = q.eq('severidad', g('fSev'));
      if ($('fPend').checked) q = q.neq('severidad', 'info').is('revisado_en', null);
      const t = g('fTxt').replace(/[%,()*"\\]/g, ' ').trim();
      if (t) q = q.or(`usuario_email.ilike."%${t}%",usuario_nombre.ilike."%${t}%",registro_id.ilike."%${t}%",tabla.ilike."%${t}%"`);
      return q;
    }

    async function buscar() {
      sincQ(); $('tb').innerHTML = '<tr class="sk"><td colspan="7"><i></i></td></tr>'.repeat(6);
      const d = (pag - 1) * POR;
      const { data, count, error } = await consulta(LIST_COLS, { count: 'exact' }).order('creado_en', { ascending: false }).range(d, d + POR - 1);
      if (error) { $('tb').innerHTML = `<tr><td colspan="7" class="empty">No se pudo leer la auditoría: ${esc(error.message)}</td></tr>`; return }
      filas = data || []; total = count || 0;
      let ult = '';
      $('tb').innerHTML = filas.length ? filas.map((a, i) => {
        const pend = a.severidad !== 'info' && !a.revisado_en, m = modulo(a), f = new Date(a.creado_en), dk = f.toLocaleDateString(loc()), u = quien(a);
        const sep = dk !== ult ? `<tr class="day"><td colspan="7">${esc(diaTxt(f))}</td></tr>` : ''; ult = dk;
        return sep + `<tr class="${pend ? 'pend' : ''} ac-${a.accion}" data-i="${i}" tabindex="0" style="--d:${Math.min(i, 14) * 25}ms">
    <td class="dt"><b>${f.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' })}</b><div class="tm">${dk}</div></td>
    <td><span class="us"><i style="--h:${hue(u)}">${esc(u.charAt(0).toUpperCase())}</i>${esc(u)}</span></td>
    <td><span class="mod" style="--c:${m[1]}"><i></i>${esc(m[0])}</span></td>
    <td><span class="b ${a.accion}">${ACC[a.accion] || a.accion}</span></td>
    <td class="mv">${resumen(a)}</td>
    <td><span class="b ${a.severidad}">${SEV[a.severidad] || a.severidad}</span></td>
    <td>${a.severidad === 'info' ? '—' : a.revisado_en ? '✅ ' + esc(corto(a.revisado_por)) : '<span class="pd">⏳ Pendiente</span>'}</td></tr>`
      }).join('') : '<tr><td colspan="7" class="empty"><div class="big">🔍</div><strong>Sin resultados</strong><br>Prueba con otro filtro o amplía el rango de fechas.</td></tr>';
      const tp = Math.max(1, Math.ceil(total / POR));
      $('pg').innerHTML = total ? `<div>Mostrando <strong>${d + 1}-${Math.min(d + POR, total)}</strong> de <strong>${total.toLocaleString()}</strong> eventos</div>
  <div><button class="btn o" id="pP" ${pag <= 1 ? 'disabled' : ''}>◀ Anterior</button> Página <strong>${pag}</strong> de ${tp} <button class="btn o" id="pN" ${pag >= tp ? 'disabled' : ''}>Siguiente ▶</button></div>` : '';
      if ($('pP')) $('pP').onclick = () => { pag--; buscar() };
      if ($('pN')) $('pN').onclick = () => { pag++; buscar() };
    }

    async function kpis() {
      const c = q => q.then(r => r.count ?? 0);
      const hoy = new Date(); hoy.setHours(0, 0, 0, 0); const sem = new Date(hoy); sem.setDate(sem.getDate() - 6);
      const base = () => supabaseClient.from('auditoria').select('id', { count: 'exact', head: true });
      const [a, b, k] = await Promise.all([c(base().gte('creado_en', hoy.toISOString())), c(base().gte('creado_en', sem.toISOString())), c(base().neq('severidad', 'info').is('revisado_en', null))]);
      cuenta('kHoy', a); cuenta('kSem', b); cuenta('kCrit', k); $('kCritCard').classList.toggle('has', k > 0); barras();
    }

    /* Detalle: una frase clara + Antes/Después o ficha del registro */
    function abrir(a) {
      const antes = a.antes || {}, desp = a.despues || {}, nom = nombreDe(a), m = modulo(a);
      const verbo = { insert: 'creó', update: 'modificó', delete: 'eliminó' }[a.accion];
      const frase = a.accion === 'evento'
        ? `${esc(quien(a))} registró: ${esc(((desp.tipo || '') + ' ' + (desp.detalle || '')).trim())}`
        : `${esc(quien(a))} ${verbo} ${(TABLAS[a.tabla] || [, 'un registro'])[1]}${nom ? ` <u>[${esc(nom)}]</u>` : ''}`;
      let cuerpo = ''; const rs = queFue(a);
      if (a.accion === 'update') {
        cuerpo = '<h4>Qué cambió</h4><div class="cg"><span class="h">Dato</span><span class="h">Antes</span><span class="h">Ahora</span></div>' + ord(a.tabla, cambios(a)).map(k => {
          const x = antes[k], y = desp[k];
          if (esLista(x, y)) return `<div class="cg"><div class="f">${esc(campo(k))}${ayuda(a.tabla, k)}</div><div class="n w">${/ingred/i.test(k) ? ingCambios(x, y) + lista(k, y || []) : nuevos(x, y).length ? lista(k, nuevos(x, y), true) : 'Se modificaron entradas anteriores'}</div></div>`;
          return `<div class="cg"><div class="f">${esc(campo(k))}${ayuda(a.tabla, k)}</div><div class="o"><span class="cg-lbl">Antes</span>${fvH(x, k)}</div><div class="n"><span class="cg-lbl">Ahora</span>${fvH(y, k)}</div></div>`
        }).join('');
      } else if (a.accion !== 'evento') {
        const src = a.accion === 'delete' ? antes : desp;
        cuerpo = `<h4>${a.accion === 'delete' ? 'Datos que se eliminaron' : 'Datos del nuevo registro'}</h4><div class="dg">` +
          ord(a.tabla, Object.keys(src).filter(k => !OCULTOS.includes(k) && src[k] !== null && src[k] !== '')).map(k =>
            `<div${Array.isArray(src[k]) ? ' class="full"' : ''}><small>${esc(campo(k))}</small>${ayuda(a.tabla, k)}${Array.isArray(src[k]) ? lista(k, src[k]) : `<b>${fvH(src[k], k)}</b>`}</div>`).join('') + '</div>';
      }
      $('card').innerHTML = `<div class="top"><span><span class="b ${a.accion}">${ACC[a.accion] || a.accion}</span> <span class="b ${a.severidad}">${SEV[a.severidad] || a.severidad}</span></span><button class="btn o" id="xC" aria-label="Cerrar">✕</button></div>
  <div class="frase">${frase}</div>${rs ? `<div class="res1 ${a.accion}"><span>💡</span><div><b>En resumen:</b> ${esc(rs)}</div></div>` : ''}
  <div class="meta"><div><small>Fecha</small>${fmt(a.creado_en)}</div><div><small>Usuario</small>${esc(quien(a))}</div><div><small>Módulo</small><b>${esc(m[0])}</b></div></div>
  <div class="why ${a.motivo ? '' : 'no'}">${a.motivo ? 'Motivo: ' + esc(a.motivo) : 'Sin motivo indicado'}</div>
  ${cuerpo}
  <details class="tec"><summary>Detalles técnicos</summary>
    <div data-layout="auditoria-margen">Dispositivo: ${esc(nav(a.user_agent))} · IP: ${esc(a.ip || 'no disponible')}<br>Correo: ${esc(a.usuario_email || 'Sistema')}<br>Sección: ${esc(tabla(a.tabla))} · Registro #${esc(a.registro_id || '—')}</div></details>
  <div class="row" data-layout="auditoria-acciones">
   ${a.registro_id && a.tabla !== 'evento' ? `<button class="btn o" id="xH">Ver todo el historial de este registro</button>` : ''}
   ${a.severidad !== 'info' && !a.revisado_en ? `<button class="btn" id="xR">✔ Marcar como revisado</button>` : a.revisado_en ? `<span class="chip">Revisado por ${esc(corto(a.revisado_por))} · ${fmt(a.revisado_en)}</span>` : ''}</div>`;
      $('card').className = 'card a-' + a.accion; $('ov').classList.add('on');
      $('xC').onclick = cerrar;
      if ($('xH')) $('xH').onclick = () => { cerrar(); $('fTabla').value = a.tabla; $('fTxt').value = a.registro_id; $('fDesde').value = $('fHasta').value = ''; pag = 1; buscar() };
      if ($('xR')) $('xR').onclick = async () => {
        const { error } = await supabaseClient.rpc('marcar_revisado', { p_id: a.id });
        if (error) { alert('No se pudo marcar: ' + error.message); return }
        cerrar(); buscar(); kpis();
      };
    }
    async function abrirFila(i) {
      const f = filas[i]; if (!f) return;
      const { data, error } = await supabaseClient.from('auditoria').select('*').eq('id', f.id).maybeSingle();
      if (error || !data) { alert('No se pudo leer el detalle: ' + (error ? error.message : 'sin datos')); return }
      abrir(data);
    }
    const cerrar = () => $('ov').classList.remove('on');
    $('ov').onclick = e => { if (e.target === $('ov')) cerrar() };
    document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrar() });
    $('tb').addEventListener('click', e => { const r = e.target.closest('tr[data-i]'); if (r) abrirFila(r.dataset.i) });
    $('tb').addEventListener('keydown', e => { if (e.key === 'Enter') { const r = e.target.closest('tr[data-i]'); if (r) abrirFila(r.dataset.i) } });

    document.querySelectorAll('.q').forEach(b => b.onclick = () => {
      const q = b.dataset.q; document.querySelectorAll('.filters input,.filters select').forEach(i => i.value = '');
      $('fPend').checked = q === 'pend'; if (q === 'hoy') $('fDesde').value = ldate(0); if (q === '7') $('fDesde').value = ldate(6);
      pag = 1; buscar();
    });
    $('bBuscar').onclick = () => { pag = 1; buscar() };
    $('fTxt').addEventListener('keydown', e => { if (e.key === 'Enter') { pag = 1; buscar() } });
    $('bLimpiar').onclick = () => { document.querySelectorAll('.filters input,.filters select').forEach(i => i.value = ''); $('fPend').checked = false; pag = 1; buscar() };
    $('kCritCard').onclick = () => { $('fPend').checked = true; pag = 1; buscar() };

    $('bExcel').onclick = async () => {
      $('bExcel').disabled = true;
      const { data, error } = await consulta('*').order('creado_en', { ascending: false }).limit(5000);
      $('bExcel').disabled = false;
      if (error || !data?.length) { alert(error ? error.message : 'No hay eventos con este filtro.'); return }
      const T = window.i18nTr || (x => x);
      const hoja = data.map(a => ({
        [T('Fecha')]: fmt(a.creado_en), [T('Usuario')]: quien(a), [T('Correo')]: a.usuario_email || '', [T('Módulo')]: T(modulo(a)[0]),
        [T('Qué se modificó')]: T(tabla(a.tabla)), [T('Elemento')]: nombreDe(a), [T('Acción')]: T((ACC[a.accion] || a.accion).replace(/^\S+\s/, '')),
        [T('Campos cambiados')]: cambios(a).map(c => T(campo(c))).join(', '),
        [T('Antes')]: cut(a.antes ? JSON.stringify(a.antes) : '', 30000), [T('Después')]: cut(a.despues ? JSON.stringify(a.despues) : '', 30000),
        [T('Motivo')]: a.motivo || '', [T('Importancia')]: T(SEV[a.severidad] || a.severidad), IP: a.ip || '',
        [T('Revisado')]: a.revisado_en ? corto(a.revisado_por) + ' ' + fmt(a.revisado_en) : ''
      }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hoja), T('Auditoría'));
      XLSX.writeFile(wb, `auditoria_${new Date().toISOString().slice(0, 10)}.xlsx`);
      supabaseClient.rpc('registrar_evento', { p_tipo: 'Exportación', p_detalle: `Excel de auditoría (${data.length} filas)`, p_modulo: 'Auditoría' });
    };

    /* Acceso: solo auditor / admin. La RLS de Supabase es la protección real. */
    (async () => {
      if (typeof supabaseClient === 'undefined') { location.href = 'index.html'; return }
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session) { location.href = 'index.html'; return }
      const rol = (typeof window.hgRolActual === 'function')
        ? await window.hgRolActual(session)
        : (((await supabaseClient.from('perfiles').select('rol').eq('id', session.user.id).maybeSingle()).data || {}).rol);
      if (!rol || !['auditor', 'admin'].includes(rol)) { location.href = 'index.html'; return }
      const m = session.user.user_metadata || {};
      const nombre = m.display_name || m.nombre || m.full_name || m.name || corto(session.user.email);
      $('quien').textContent = `${nombre} · ${rol}`;
      supabaseClient.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') location.href = 'index.html' });
      await Promise.all([buscar(), kpis()]);
      $('gate').classList.add('done');
    })();
