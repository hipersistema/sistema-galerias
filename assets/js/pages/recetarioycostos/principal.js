    // ===== FASE 1: VALIDACIÓN ASÍNCRONA VÍA RPC EN SUPABASE =====
    async function validarPinConSupabase(pinIngresado) {
      if (!pinIngresado) return false;
      try {
        const client = typeof supabaseClient !== 'undefined' ? supabaseClient : (typeof supabase !== 'undefined' ? supabase : null);
        if (!client) {
          console.error("⚠️ Cliente de Supabase no inicializado.");
          return false;
        }
        const { data: esValido, error } = await client.rpc('verificar_pin_autorizacion', {
          p_pin: pinIngresado.trim()
        });

        if (error) {
          console.error("Error al verificar PIN en base de datos:", error);
          return false;
        }

        return Boolean(esValido);
      } catch (err) {
        console.error("Error de conexión al validar PIN:", err);
        return false;
      }
    }

    // ===== HELPERS GENERALES Y NORMALIZADORES =====
    function nomN(n) {
      return limpiarNombreBase(n).toUpperCase();
    }

    function debounce(fn, ms) {
      let t;
      return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
    }

    function precioUsado(ins) {
      const v = ins.costoVenta;
      return (v !== undefined && v !== null) ? v : ins.precio;
    }

    function persistirLocal() {
      try {
        localStorage.setItem('hipergalerias_insumos_db', JSON.stringify(insumosBase.map(({ historial, ...r }) => r)));
        localStorage.setItem('hipergalerias_recetas_db', JSON.stringify(recetasCatalogo));
        localStorage.removeItem('insumos_recetario');
        localStorage.removeItem('catalogo_recetario');
        localStorage.setItem('hipergalerias_recetario_sync_ts', String(Date.now()));
      } catch (e) { console.warn('No se pudo guardar la copia local:', e); }
    }

    function avisarSiFalla(res, que) {
      if (res && !res.success) {
        alert('⚠️ La receta se guardó, pero falló el guardado de ' + que + ': ' + (res.error?.message || 'error de permisos o de red') + '\nRevisa el insumo e inténtalo de nuevo.');
      }
    }

    async function guardarInsumosLoteSupabase(lista) {
      try {
        for (let i = 0; i < lista.length; i += 500) {
          const payload = lista.slice(i, i + 500).map(ins => ({
            id: String(ins.id), codigo: ins.codigo, tipo: ins.tipo, nombre: limpiarNombreBase(ins.nombre),
            precio: ins.precio, costo_venta: ins.costoVenta, unidad: ins.unidad, ...(ins.historial !== undefined ? { historial: ins.historial } : {})
          }));
          const { error } = await supabaseClient.from('insumos').upsert(payload, { onConflict: 'id' });
          if (error) throw error;
        }
        return { success: true };
      } catch (err) { return { success: false, error: err }; }
    }

    async function guardarRecetasLoteSupabase(lista) {
      try {
        for (let i = 0; i < lista.length; i += 500) {
          const payload = lista.slice(i, i + 500).map(r => ({
            id: String(r.id), nombre: r.nombre, categoria: r.categoria, tipo: r.tipo,
            rendimiento: r.rendimiento, piezas: r.piezas, factor: r.factor,
            costo_batch: r.costoBatch, costo_unitario: r.costoUnitario, pvp: r.pvp,
            es_subreceta: r.esSubreceta, ingredientes: r.ingredientes, merma_kg: r.mermaKg || 0, fecha: r.fecha
          }));
          const { error } = await supabaseClient.from('recetas').upsert(payload, { onConflict: 'id' });
          if (error) throw error;
        }
        return { success: true };
      } catch (err) { return { success: false, error: err }; }
    }

    // ===== RECALCULO AUTOMÁTICO EN CASCADA =====
    async function recalcularTodasLasRecetasEnCascada() {
      let cambioSucedido = true;
      let pasadas = 0;
      const recetasModificadas = new Set();
      const insumosModificados = new Set();

      while (cambioSucedido && pasadas < 10) {
        cambioSucedido = false;
        pasadas++;

        for (const receta of recetasCatalogo) {
          let costoBatchNuevo = 0;
          let cambioEnIngredientes = false;

          const ingredientesActualizados = (receta.ingredientes || []).map(ing => {
            const matchIns = insumosBase.find(i => String(i.id) === String(ing.insumoId) || nomN(i.nombre) === nomN(ing.nombre));
            if (!matchIns) return ing;

            const pu = precioUsado(matchIns);
            const cantEfectiva = ing.cantidad || 0;
            const nuevoTotalFila = pu * cantEfectiva;

            if (Math.abs((ing.costoUnit || 0) - pu) > 1e-6 || Math.abs((ing.costoTotal || 0) - nuevoTotalFila) > 1e-6) {
              cambioEnIngredientes = true;
            }

            costoBatchNuevo += nuevoTotalFila;
            return {
              ...ing,
              insumoId: matchIns.id,
              costoUnit: pu,
              costoTotal: nuevoTotalFila
            };
          });

          const piezas = receta.piezas || 1;
          const rendimiento = receta.rendimiento || 1;
          const costoUnitarioNuevo = receta.tipo === 'und' ? (costoBatchNuevo / piezas) : (costoBatchNuevo / rendimiento);
          const pvpNuevo = costoUnitarioNuevo * (receta.factor || 1.5);

          if (cambioEnIngredientes || Math.abs((receta.costoUnitario || 0) - costoUnitarioNuevo) > 1e-6) {
            receta.ingredientes = ingredientesActualizados;
            receta.costoBatch = costoBatchNuevo;
            receta.costoUnitario = costoUnitarioNuevo;
            receta.pvp = pvpNuevo;

            recetasModificadas.add(receta);
            cambioSucedido = true;

            if (receta.esSubreceta || receta.categoria === 'MASAS' || receta.categoria === 'GUISOS') {
              const baseMatch = insumosBase.find(i => nomN(i.nombre) === nomN(receta.nombre));
              if (baseMatch) {
                if (Math.abs(baseMatch.precio - costoUnitarioNuevo) > 1e-6 || Math.abs(precioUsado(baseMatch) - costoUnitarioNuevo) > 1e-6) {
                  baseMatch.precio = costoUnitarioNuevo;
                  baseMatch.costoVenta = costoUnitarioNuevo;
                  cacheBusqueda.delete(baseMatch);
                  insumosModificados.add(baseMatch);
                }
              }
            }
          }
        }
      }

      if (recetasModificadas.size > 0 || insumosModificados.size > 0) {
        persistirLocal();
        if (insumosModificados.size > 0) await guardarInsumosLoteSupabase(Array.from(insumosModificados));
        if (recetasModificadas.size > 0) await guardarRecetasLoteSupabase(Array.from(recetasModificadas));
      }
    }

    function hayCambiosSinGuardar() {
      const n = document.getElementById('nombreReceta');
      return !!((n && n.value.trim()) || recetaActual.filas.some(f => f.insumoId));
    }
    window.addEventListener('beforeunload', e => {
      if (hayCambiosSinGuardar()) { e.preventDefault(); e.returnValue = ''; }
    });

    // ===== HISTORIAL DE PRECIOS: anterior → nuevo + motivo =====
    function celdaPrecio(ant, nuevo) {
      const n = parseFloat(nuevo) || 0;
      const a = parseFloat(ant);
      if (ant === undefined || ant === null || isNaN(a)) return `<span class="font-bold text-gray-700">$${n.toFixed(4)}</span>`;
      const d = n - a;
      if (Math.abs(d) < 1e-6) return `<span class="text-gray-400">$${n.toFixed(4)} <span class="text-[10px]">(sin cambio)</span></span>`;
      const sube = d > 0;
      return `<span class="text-gray-400 line-through">$${a.toFixed(4)}</span> <span class="text-gray-400">→</span> ` +
        `<span class="font-black ${sube ? 'text-red-600' : 'text-green-600'}">$${n.toFixed(4)} ${sube ? '▲' : '▼'}</span>`;
    }

    function filaHistorial(h, insumo) {
      const frag = document.createDocumentFragment();
      const costoNuevo = h.costoNuevo !== undefined ? h.costoNuevo : (h.costoAnt !== undefined ? h.costoAnt : insumo.precio);
      const ventaNuevo = h.costoVentaNuevo !== undefined ? h.costoVentaNuevo : (h.costoVentaAnt !== undefined ? h.costoVentaAnt : costoNuevo);
      const motivo = String(h.motivo || '').trim();

      const tr = document.createElement('tr');
      tr.className = 'hover:bg-gray-50/80 whitespace-nowrap';
      tr.innerHTML = `
        <td class="p-2.5 text-gray-600 font-medium">${escaparHtml(h.fecha || 'Sin fecha')}</td>
        <td class="p-2.5 text-gray-800 font-bold font-sans">${escaparHtml(h.usuario || 'Sistema')}</td>
        <td class="p-2.5 text-right">${celdaPrecio(h.costoAnt, costoNuevo)}</td>
        <td class="p-2.5 text-right">${celdaPrecio(h.costoVentaAnt, ventaNuevo)}</td>
        <td class="p-2.5 text-center">${motivo
          ? '<button type="button" class="btn-motivo text-base leading-none hover:scale-110 transition-transform" title="Ver motivo" aria-label="Ver motivo del cambio">👁</button>'
          : '<span class="text-gray-300" title="Sin motivo registrado">—</span>'}</td>`;
      frag.appendChild(tr);

      if (motivo) {
        const det = document.createElement('tr');
        det.className = 'hidden bg-gray-50';
        det.innerHTML = `<td colspan="5" class="p-2.5 text-xs font-sans text-gray-700 whitespace-normal"><strong>Motivo:</strong> ${escaparHtml(motivo)}</td>`;
        frag.appendChild(det);
        tr.querySelector('.btn-motivo').addEventListener('click', () => det.classList.toggle('hidden'));
      }
      return frag;
    }

    let resolverMotivo = null;
    function pedirMotivo(resumen) {
      return new Promise(resolve => {
        resolverMotivo = resolve;
        document.getElementById('motivoResumen').textContent = resumen || '';
        document.getElementById('motivoTexto').value = '';
        document.getElementById('motivoError').classList.add('hidden');
        document.getElementById('modalMotivo').classList.remove('hidden');
        setTimeout(() => document.getElementById('motivoTexto').focus(), 80);
      });
    }
    function cerrarMotivo(valor) {
      document.getElementById('modalMotivo').classList.add('hidden');
      const r = resolverMotivo; resolverMotivo = null;
      if (r) r(valor);
    }
    function confirmarMotivo() {
      const t = document.getElementById('motivoTexto').value.trim();
      if (t.length < 3) { document.getElementById('motivoError').classList.remove('hidden'); return; }
      cerrarMotivo(t);
    }
    document.getElementById('motivoTexto').addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); confirmarMotivo(); }
      else if (e.key === 'Escape') cerrarMotivo(null);
    });

    // ===== IMPORTADOR DE RECETAS DESDE EXCEL =====
    const KEY_PEND = 'hipergalerias_recetas_pendientes';
    let pendientes = [], IDX = null;
    try { pendientes = JSON.parse(localStorage.getItem(KEY_PEND)) || []; } catch (e) { }
    const guardarPend = () => { try { localStorage.setItem(KEY_PEND, JSON.stringify(pendientes)); } catch (e) { } };
    const precioIns = i => (i.costoVenta !== undefined && i.costoVenta !== null) ? i.costoVenta : i.precio;

    function construirIndice() {
      IDX = { cod: new Map(), base: new Map(), rec: new Map() };
      insumosBase.forEach(i => {
        if (i.codigo) IDX.cod.set(String(i.codigo), i);
        if (i.tipo === 'base') IDX.base.set(nomN(i.nombre), i);
      });
      recetasCatalogo.forEach(r => IDX.rec.set(nomN(r.nombre) + '|' + r.categoria, r));
    }

    function resolverIng(g) {
      if (g.codigo) return IDX.cod.get(normalizarCodigoJava(g.codigo)) || null;
      if (g.sub) return IDX.base.get(nomN(g.sub)) || null;
      return null;
    }

    function evaluar(r) {
      if (!IDX) construirIndice();
      const bloqueos = [], avisos = [];
      let costo = 0;
      const filas = r.ingredientes.map(g => {
        const ins = resolverIng(g);
        let cant = g.cantidad || 0;
        if (!ins) {
          if (g.estado !== 'sin_precio') bloqueos.push(g.nombre + ': ' + (g.sub ? 'sub-receta "' + g.sub + '" aún no está aprobada'
            : g.codigo ? 'el código ' + g.codigo + ' no existe en el sistema' : 'sin referencia al catálogo (' + g.estado + ')'));
          return { g, ins: null, cant };
        }
        if (esHuevo(ins)) cant = cant * PESO_HUEVO_G;
        costo += precioIns(ins) * cantidadEfectiva({ cantidad: cant }, ins);
        return { g, ins, cant };
      });
      if (r.costo_excel && Math.abs(costo - r.costo_excel) / r.costo_excel > 0.03 && !bloqueos.length)
        avisos.push('El costo difiere del Excel (precios del sistema distintos a los del Excel)');
      if (IDX.rec.has(nomN(r.nombre) + '|' + r.categoria)) avisos.push('Ya existe en el catálogo: al aprobar se reemplaza');
      (r.avisos || []).forEach(a => avisos.push(a));
      return { filas, costo, bloqueos, avisos };
    }

    function importarJsonRecetas(inp) {
      const f = inp.files[0]; if (!f) return;
      if (pendientes.length && !confirm('Ya hay ' + pendientes.length + ' recetas pendientes. ¿Reemplazarlas por las del archivo?')) { inp.value = ''; return; }
      const rd = new FileReader();
      rd.onload = () => {
        try {
          pendientes = (JSON.parse(rd.result).recetas || []).map((r, n) => ({ ...r, pid: 'p' + n }));
          guardarPend(); renderPend();
        } catch (e) { alert('Archivo inválido: ' + e.message); }
        inp.value = '';
      };
      rd.readAsText(f);
    }

    function renderPend() {
      const tb = document.getElementById('listaPend'); if (!tb) return;
      construirIndice();
      const q = (document.getElementById('buscarPend').value || '').toLowerCase();
      const fl = document.getElementById('filtroPend').value;
      let listas = 0, rev = 0, bloq = 0, html = '';
      pendientes.forEach(r => {
        const ev = evaluar(r);
        const est = ev.bloqueos.length ? 'bloq' : (ev.avisos.length ? 'revisar' : 'listas');
        if (est === 'listas') listas++; else if (est === 'revisar') rev++; else bloq++;
        if (fl !== 'todas' && fl !== est) return;
        if (q && !(r.nombre + ' ' + r.hoja + ' ' + r.categoria).toLowerCase().includes(q)) return;
        const badge = est === 'bloq' ? '<span class="text-red-600 font-bold">❌ ' + ev.bloqueos.length + ' sin resolver</span>'
          : est === 'revisar' ? '<span class="text-amber-600 font-bold">⚠️ Revisar</span>' : '<span class="text-green-600 font-bold">✅ Lista</span>';
        const det = ev.filas.map(f => '<li>' + (f.ins ? '✅' : (f.g.estado === 'sin_precio' ? '➖' : '❌')) + ' ' + escaparHtml(f.g.nombre) +
          ' <span class="text-gray-500">→ ' + (f.ins ? escaparHtml(limpiarNombreBase(f.ins.nombre)) + ' · ' + f.cant + ' ' + (f.ins.unidad || '') : 'sin vincular') + '</span></li>').join('');
        const msgs = ev.bloqueos.concat(ev.avisos).map(m => '<li class="text-amber-700">• ' + escaparHtml(m) + '</li>').join('');
        html += `<tr class="hover:bg-gray-50">
          <td class="p-2 text-center"><input type="checkbox" class="chk-pend" value="${r.pid}"></td>
          <td class="p-2 font-bold text-gray-800">${escaparHtml(r.nombre)}${r.esSubreceta ? ' <span class="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 rounded font-extrabold">⭐ BASE</span>' : ''}</td>
          <td class="p-2">${escaparHtml(r.categoria)} <span class="text-gray-400">· ${escaparHtml(r.hoja)} ${escaparHtml(r.celda || '')}</span></td>
          <td class="p-2 text-center">${r.ingredientes.length}</td>
          <td class="p-2 text-right font-mono">${r.costo_excel ? '$' + r.costo_excel.toFixed(2) : '—'}</td>
          <td class="p-2 text-right font-mono">$${ev.costo.toFixed(2)}</td>
          <td class="p-2">${badge}</td>
          <td class="p-2 text-center whitespace-nowrap">
            <button data-accion-click="detalle" data-valor="${r.pid}" class="px-2 py-1 bg-gray-100 hover:bg-gray-200 rounded font-bold">Ver</button>
            <button data-accion-click="abrirPendEnCreador" data-valor="${r.pid}" class="px-2 py-1 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded font-bold">Corregir</button>
            <button data-accion-click="aprobarUna" data-valor="${r.pid}" ${ev.bloqueos.length ? 'disabled' : ''} class="px-2 py-1 bg-[#2e7d32] text-white rounded font-bold disabled:opacity-30 disabled:cursor-not-allowed">Aprobar</button>
            <button data-accion-click="descartarPend" data-valor="${r.pid}" class="px-2 py-1 text-red-500 hover:text-red-700 font-bold">✕</button>
          </td></tr>
          <tr id="det-${r.pid}" class="hidden bg-gray-50"><td colspan="8" class="p-3"><ul class="grid sm:grid-cols-2 gap-x-6 gap-y-0.5 mb-2">${det}</ul>${msgs ? '<ul class="font-semibold">' + msgs + '</ul>' : ''}</td></tr>`;
      });
      tb.innerHTML = html || '<tr><td colspan="8" class="p-6 text-center text-gray-400">No hay recetas para mostrar. Carga el JSON generado del Excel.</td></tr>';
      document.getElementById('count-revision').textContent = pendientes.length;
      document.getElementById('resumenPend').textContent = `✅ ${listas} listas · ⚠️ ${rev} con avisos · ❌ ${bloq} bloqueadas`;
    }

    async function haySesion() {
      if (typeof supabaseClient === 'undefined') return true;
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session) { alert('⚠️ Debes iniciar sesión para aprobar recetas.'); abrirModalLogin(); return false; }
      return true;
    }

    async function asegurarInsumoBase(nombre, costo, unidad) {
      const usuario = await obtenerNombreUsuarioActual();
      let ins = IDX.base.get(nombre) || insumosBase.find(i => nomN(i.nombre) === nombre);
      const h = { fecha: obtenerFechaHoraActual(), usuario, costoNuevo: costo, costoVentaNuevo: costo, motivo: 'Importado desde Excel' };
      if (!ins) {
        ins = {
          id: 'sub_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), codigo: 'BAS-' + String(insumosBase.length + 1).padStart(3, '0'),
          tipo: 'base', nombre, precio: costo, costoVenta: costo, unidad, historial: [h]
        };
        insumosBase.unshift(ins);
      } else {
        await cargarHistorial(ins);
        if (ins.historial === undefined) return { success: false, error: new Error('historial no leído') };
        h.costoAnt = ins.precio; h.costoVentaAnt = precioIns(ins);
        ins.tipo = 'base'; ins.precio = costo; ins.costoVenta = costo; (ins.historial = ins.historial || []).push(h);
      }
      return guardarInsumoSupabase(ins);
    }

    async function aprobarPend(pid) {
      const r = pendientes.find(p => p.pid === pid); if (!r) return false;
      construirIndice();
      const ev = evaluar(r); if (ev.bloqueos.length) return false;
      const ings = ev.filas.filter(f => f.ins && f.cant > 0).map(f => {
        const c = cantidadEfectiva({ cantidad: f.cant }, f.ins), pu = precioIns(f.ins);
        return {
          insumoId: f.ins.id, nombre: limpiarNombreBase(f.ins.nombre), cantidad: c, cantidadIngresada: f.cant,
          modo: esHuevo(f.ins) ? 'gr' : 'und', unidad: f.ins.unidad, costoUnit: pu, costoTotal: pu * c
        };
      });
      if (!ings.length) return false;
      const costoBatch = ings.reduce((a, i) => a + i.costoTotal, 0);
      const costoUnitario = r.tipo === 'und' ? costoBatch / (r.piezas || 1) : costoBatch / (r.rendimiento || 1);
      const nombre = nomN(r.nombre), factor = r.esSubreceta ? 1 : (r.factor || 1.5);
      const previo = IDX.rec.get(nombre + '|' + r.categoria);
      const receta = {
        id: previo ? previo.id : 'rec_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), nombre, categoria: r.categoria,
        tipo: r.tipo, rendimiento: r.rendimiento || 1, piezas: r.piezas || 1, factor, costoBatch, costoUnitario, pvp: costoUnitario * factor,
        esSubreceta: !!r.esSubreceta, ingredientes: ings, mermaKg: 0, fecha: obtenerFechaHoraActual()
      };
      const res = await guardarRecetaSupabase(receta);
      if (!res.success) { alert('⚠️ No se pudo guardar "' + nombre + '": ' + (res.error?.message || 'error de red o permisos')); return false; }
      if (previo) recetasCatalogo[recetasCatalogo.indexOf(previo)] = receta; else recetasCatalogo.unshift(receta);
      if (receta.esSubreceta) avisarSiFallaImp(await asegurarInsumoBase(nombre, costoUnitario, r.tipo === 'und' ? 'UND' : 'KG'), nombre);
      pendientes = pendientes.filter(p => p.pid !== pid);
      return true;
    }
    const avisarSiFallaImp = (res, n) => { if (res && !res.success) console.warn('Insumo base no guardado:', n, res.error); };

    async function terminarLote() {
      await recalcularTodasLasRecetasEnCascada();
      if (typeof persistirLocal === 'function') persistirLocal();
      else { try { localStorage.setItem('hipergalerias_recetas_db', JSON.stringify(recetasCatalogo)); } catch (e) { } }
      guardarPend(); renderizarCatalogo(); renderizarTablaInsumos(); renderPend();
    }
    async function aprobarUna(pid) {
      if (!(await haySesion())) return;
      const ok = await aprobarPend(pid); await terminarLote();
      if (ok) alert('✅ Receta aprobada y guardada en el catálogo.');
    }
    async function aprobarVarias(soloListas) {
      if (!(await haySesion())) return;
      let ids = soloListas ? null : Array.from(document.querySelectorAll('.chk-pend:checked')).map(c => c.value);
      if (!soloListas && !ids.length) { alert('Marca al menos una receta.'); return; }
      construirIndice();
      let cola = pendientes.filter(p => (ids ? ids.includes(p.pid) : !evaluar(p).bloqueos.length && !evaluar(p).avisos.length))
        .sort((a, b) => (b.esSubreceta ? 1 : 0) - (a.esSubreceta ? 1 : 0));
      if (!confirm('¿Aprobar ' + cola.length + ' receta(s)? Las que tengan ingredientes sin resolver se omitirán.')) return;
      let ok = 0, progreso = true;
      while (cola.length && progreso) {
        progreso = false;
        for (const r of [...cola]) {
          if (await aprobarPend(r.pid)) { ok++; progreso = true; cola = cola.filter(x => x.pid !== r.pid); }
        }
      }
      await terminarLote();
      alert('✅ Aprobadas: ' + ok + (cola.length ? '\n⚠️ Quedaron ' + cola.length + ' sin aprobar (ingredientes sin resolver).' : ''));
    }
    function descartarPend(pid) { pendientes = pendientes.filter(p => p.pid !== pid); guardarPend(); renderPend(); }
    function descartarSeleccionadas() {
      const ids = Array.from(document.querySelectorAll('.chk-pend:checked')).map(c => c.value);
      if (!ids.length || !confirm('¿Descartar ' + ids.length + ' receta(s) pendientes?')) return;
      pendientes = pendientes.filter(p => !ids.includes(p.pid)); guardarPend(); renderPend();
    }

    let pendienteActual = null;
    function descartarPendienteActual() { if (pendienteActual) { descartarPend(pendienteActual); pendienteActual = null; } }
    function abrirPendEnCreador(pid) {
      const r = pendientes.find(p => p.pid === pid); if (!r) return;
      construirIndice();
      const ev = evaluar(r);
      idRecetaEditando = null; pendienteActual = pid;
      document.getElementById('nombreReceta').value = limpiarNombreBase(r.nombre);
      document.getElementById('categoriaReceta').value = r.categoria;
      document.getElementById('tipoCalculo').value = r.tipo;
      document.getElementById('piezasCant').value = r.piezas || 1;
      document.getElementById('margenUtilidad').value = r.esSubreceta ? 1 : (r.factor || 1.5);
      document.getElementById('esSubreceta').checked = !!r.esSubreceta;
      recetaActual.filas = ev.filas.filter(f => f.ins).map(f => ({ insumoId: f.ins.id, cantidad: f.cant, modo: 'und' }));
      if (!recetaActual.filas.length) recetaActual.filas = [{ insumoId: '', cantidad: 0, modo: 'und' }];
      renderizarFilasCreador(); actualizarEtiquetaRendimiento(); cambiarPestana('creador');
      if (ev.bloqueos.length) alert('Faltan por agregar manualmente:\n\n• ' + ev.bloqueos.join('\n• '));
    }

    let insumosBase = [];
    let recetasCatalogo = [];
    let recetaActual = { filas: [] };
    let idRecetaEditando = null;
    let idRecetaFichaActual = null;

    // PAGINACIÓN INSUMOS
    let paginaActualInsumos = 1;
    const itemsPorPaginaInsumos = 50;

    // PAGINACIÓN CATÁLOGO
    let paginaActualCatalogo = 1;
    const itemsPorPaginaCatalogo = 25;

    // CALLBACK DE SEGURIDAD
    let funcionCallbackClave = null;

    async function obtenerNombreUsuarioActual() {
      if (typeof supabaseClient !== 'undefined') {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (session && session.user) {
          const metadata = session.user.user_metadata || {};
          const nombre = metadata.display_name || metadata.full_name || session.user.email.split('@')[0];
          return nombre.charAt(0).toUpperCase() + nombre.slice(1);
        }
      }
      return 'Sistema';
    }

    function limpiarNombreBase(nombre) {
      if (!nombre) return '';
      return String(nombre).replace(/^\[BASE\]\s*/i, '').trim();
    }

    function esInsumoBase(insumoId, nombreInsumo) {
      const match = insumosBase.find(i =>
        String(i.id) === String(insumoId) ||
        limpiarNombreBase(i.nombre).toUpperCase() === limpiarNombreBase(nombreInsumo).toUpperCase()
      );
      return match ? match.tipo === 'base' : false;
    }

    const PESO_HUEVO_G = 60;

    function esHuevo(ins) {
      if (!ins) return false;
      const n = limpiarNombreBase(ins.nombre).trim().toUpperCase();
      return n === 'HUEVO' || n === 'HUEVOS';
    }

    function cantidadEfectiva(fila, ins) {
      const c = parseFloat(fila.cantidad) || 0;
      return esHuevo(ins) ? c / PESO_HUEVO_G : c;
    }

    function textoEquivalencia(fila, ins) {
      if (!esHuevo(ins)) return '';
      const c = parseFloat(fila.cantidad) || 0;
      return c > 0
        ? `≈ ${parseFloat((c / PESO_HUEVO_G).toFixed(2))} huevos (${PESO_HUEVO_G} g c/u)`
        : `gramos · 1 huevo = ${PESO_HUEVO_G} g`;
    }

    function textoCantidadIng(ing) {
      const u = ing.unidad || '';
      if (ing.modo && ing.modo !== 'und') {
        const m = ing.modo === 'kg' ? 'kg' : 'g';
        return `${ing.cantidadIngresada} ${m} (≈${parseFloat(Number(ing.cantidad).toFixed(2))} ${u})`;
      }
      return `${parseFloat(ing.cantidad || 0)} ${u}`;
    }

    // FASE 1: APERTURA Y CONFIRMACIÓN CON RPC
    function solicitarClaveAcceso(callback) {
      funcionCallbackClave = callback;
      document.getElementById('inputClaveSeguridad').value = '';
      document.getElementById('errorClaveSeguridad').classList.add('hidden');
      document.getElementById('modalPassword').classList.remove('hidden');
      setTimeout(() => {
        const inp = document.getElementById('inputClaveSeguridad');
        inp.focus();
      }, 100);
    }

    function cerrarModalPassword() {
      document.getElementById('modalPassword').classList.add('hidden');
      funcionCallbackClave = null;
    }

    async function verificarClaveModal() {
      const input = document.getElementById('inputClaveSeguridad').value;
      if (!input) return;

      const errorEl = document.getElementById('errorClaveSeguridad');
      errorEl.classList.add('hidden');

      const autorizado = await validarPinConSupabase(input);

      if (autorizado) {
        document.getElementById('modalPassword').classList.add('hidden');
        if (typeof funcionCallbackClave === 'function') {
          const cb = funcionCallbackClave;
          funcionCallbackClave = null;
          cb();
        }
      } else {
        errorEl.classList.remove('hidden');
        document.getElementById('inputClaveSeguridad').value = '';
        document.getElementById('inputClaveSeguridad').focus();
      }
    }

    document.getElementById('inputClaveSeguridad').addEventListener('keyup', function (e) {
      if (e.key === 'Enter') {
        verificarClaveModal();
      }
    });

    document.addEventListener('click', function (e) {
      if (!e.target.closest('.contenedor-insumo-dropdown')) {
        cerrarTodosDropdowns();
      }
    });

    function obtenerFechaHoraActual() {
      const d = new Date();
      const pad = n => String(n).padStart(2, '0');
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    }

    function comprobarCategoriaSubreceta() {
      const cat = document.getElementById('categoriaReceta').value;
      const chk = document.getElementById('esSubreceta');
      if (cat === 'MASAS' || cat === 'GUISOS') {
        chk.checked = true;
      } else if (!idRecetaEditando) {
        chk.checked = false;
      }
      if (!idRecetaEditando) ajustarFactorSegunBase();
    }

    // Base / sub-receta => factor 1.00 (sin utilidad). Editable a mano después.
    function ajustarFactorSegunBase() {
      const cat = document.getElementById('categoriaReceta').value;
      const esBase = document.getElementById('esSubreceta').checked || cat === 'MASAS' || cat === 'GUISOS';
      const f = document.getElementById('margenUtilidad');
      if (esBase) f.value = 1;
      else if (parseFloat(f.value) === 1) f.value = 1.5;
      recalcularEscandallo();
    }

    let datosCargadosPara = null;
    async function cargarSiHaySesion(session) {
      if (!session || datosCargadosPara === session.user.id) return;
      datosCargadosPara = session.user.id;
      await cargarDeSupabase();
      renderizarFilasCreador();
    }

    async function hgRolPermitido(session, roles) {
      if (!session || !session.user) return true;
      try {
        const rol = (typeof window.hgRolActual === 'function')
          ? await window.hgRolActual(session)
          : (((await supabaseClient.from('perfiles').select('rol').eq('id', session.user.id).maybeSingle()).data || {}).rol || 'empleado');
        return roles.includes(rol);
      } catch (e) { console.warn('No se pudo verificar el rol:', e); return false; }
    }

    document.addEventListener('DOMContentLoaded', async () => {
      initTheme();
      comprobarCategoriaSubreceta();
      agregarFilaReceta();
      if (typeof supabaseClient !== 'undefined') {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (session && !(await hgRolPermitido(session, window.hgRolesModulo.recetas))) { window.location.replace('index.html'); return; }
        gestionarEstadoSesion(session);
        await cargarSiHaySesion(session);
        supabaseClient.auth.onAuthStateChange(async (_e, s) => {
          if (s && !(await hgRolPermitido(s, window.hgRolesModulo.recetas))) { window.location.replace('index.html'); return; }
          gestionarEstadoSesion(s); cargarSiHaySesion(s);
        });
      } else {
        await cargarDeSupabase();
      }
    });

    function cerrarModalLogin() {
      const modal = document.getElementById('loginModal');
      if (modal) {
        modal.classList.remove('active');
        document.body.style.overflow = 'auto';
      }
    }

    async function ejecutarLogout() {
      if (typeof supabaseClient !== 'undefined') {
        await supabaseClient.auth.signOut({ scope: 'local' });
        window.location.href = 'index.html';
      }
    }

    function escaparHtml(t) {
      return String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function gestionarEstadoSesion(session) {
      const authContainer = document.getElementById('userAuthContainer');

      if (session && session.user) {
        cerrarModalLogin();
        const metadata = session.user.user_metadata || {};
        const nombre = metadata.display_name || metadata.full_name || session.user.email.split('@')[0];
        const nombreFormateado = escaparHtml(nombre.charAt(0).toUpperCase() + nombre.slice(1));
        const email = escaparHtml(session.user.email || '');
        const inicial = nombreFormateado.charAt(0);

        if (authContainer) {
          authContainer.innerHTML = `
            <div class="user-menu" id="userMenu">
              <button type="button" class="user-trigger" data-accion-click="toggleMenuUsuario" aria-haspopup="true" aria-expanded="false">
                <span class="user-avatar">${inicial}<i class="user-dot"></i></span>
                <span class="user-name">${nombreFormateado}</span>
                <span class="user-caret">▾</span>
              </button>
              <div class="user-panel" role="menu">
                <div class="user-panel-head">
                  <span class="user-avatar user-avatar-lg">${inicial}<i class="user-dot"></i></span>
                  <div>
                    <strong>${nombreFormateado}</strong>
                    <small>${email}</small>
                  </div>
                </div>
                <div class="user-sep"></div>
                <button type="button" class="user-item lang-btn" data-accion-click="cambiarIdioma">
                  <span class="user-item-icon">🌐</span>
                  <span>Cambiar idioma: <b>中文</b></span>
                </button>
                <div class="user-sep"></div>
                <button type="button" class="user-item user-item-danger" data-accion-click="ejecutarLogout">⏻ Cerrar sesión</button>
              </div>
            </div>
          `;
        }
      } else {
        if (authContainer) {
          authContainer.innerHTML = `
            <button class="btn-login-trigger" data-accion-click="abrirModalLogin">🔑 Iniciar Sesión</button>
          `;
        }
        abrirModalLogin();
      }
    }

    function toggleMenuUsuario(forzar) {
      const menu = document.getElementById('userMenu');
      if (!menu) return;
      const abrir = typeof forzar === 'boolean' ? forzar : !menu.classList.contains('open');
      menu.classList.toggle('open', abrir);
      menu.querySelector('.user-trigger').setAttribute('aria-expanded', String(abrir));
    }
    document.addEventListener('click', e => {
      if (!e.target.closest('#userMenu')) toggleMenuUsuario(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') toggleMenuUsuario(false);
    });

    const CLAVE_TEMA = 'hipergalerias_theme';

    function aplicarTema(oscuro) {
      document.body.classList.toggle('theme-dark', oscuro);
    }
    function initTheme() {
      let t = null;
      try { t = localStorage.getItem(CLAVE_TEMA) || localStorage.getItem('theme_recetario'); } catch (e) { }
      aplicarTema(t === 'dark');
    }
    window.addEventListener('storage', e => { if (e.key === CLAVE_TEMA) aplicarTema(e.newValue === 'dark'); });

    function normalizarCodigoJava(codigo) {
      if (!codigo) return '';
      let str = String(codigo).trim();
      if (/^\d+$/.test(str) && str.length < 6) {
        return str.padStart(6, '0');
      }
      return str;
    }

    function solicitarAccesoNuevoInsumo() {
      solicitarClaveAcceso(() => {
        abrirModalCrearInsumo();
      });
    }

    function abrirModalCrearInsumo() {
      document.getElementById('formCrearInsumo').reset();
      document.getElementById('modalCrearInsumo').classList.remove('hidden');
      setTimeout(() => {
        document.getElementById('crearCodigoInsumo').focus();
      }, 100);
    }

    function cerrarModalCrearInsumo() {
      document.getElementById('modalCrearInsumo').classList.add('hidden');
    }

    async function guardarNuevoInsumo(event) {
      event.preventDefault();

      if (typeof supabaseClient !== 'undefined') {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (!session) {
          alert("⚠️ Debes iniciar sesión para realizar cambios en la base de datos.");
          abrirModalLogin();
          return;
        }
      }

      let codigoVal = document.getElementById('crearCodigoInsumo').value.trim();
      if (!codigoVal) {
        codigoVal = String(Date.now()).slice(-6);
      }
      const codigoFormateado = normalizarCodigoJava(codigoVal);

      const costoUnit = parseFloat(document.getElementById('crearCostoUnitario').value) || 0;
      const costoVentaVal = parseFloat(document.getElementById('crearPrecioVenta').value) || 0;
      const nombreIngresado = limpiarNombreBase(document.getElementById('crearNombreInsumo').value.trim().toUpperCase());
      if (insumosBase.some(i => String(i.codigo) === String(codigoFormateado))) {
        alert("⚠️ Ya existe un insumo con el código " + codigoFormateado + ".");
        return;
      }
      if (insumosBase.some(i => limpiarNombreBase(i.nombre).toUpperCase() === nombreIngresado)) {
        if (!confirm("Ya existe un insumo llamado \"" + nombreIngresado + "\". ¿Crear otro igualmente?")) return;
      }
      const usuarioNombre = await obtenerNombreUsuarioActual();

      const nuevoInsumo = {
        id: `ing_${Date.now()}`,
        codigo: codigoFormateado,
        nombre: nombreIngresado,
        unidad: document.getElementById('crearUnidadInsumo').value.toUpperCase(),
        precio: costoUnit,
        costoVenta: costoVentaVal,
        tipo: 'primario',
        historial: [{
          fecha: obtenerFechaHoraActual(),
          usuario: usuarioNombre,
          costoNuevo: costoUnit,
          costoVentaNuevo: costoVentaVal,
          motivo: 'Alta del insumo'
        }]
      };

      const result = await guardarInsumoSupabase(nuevoInsumo);
      if (!result.success) {
        alert("⚠️ Error guardando en Supabase: " + (result.error?.message || "Error de permisos RLS o conexión."));
        return;
      }

      insumosBase.unshift(nuevoInsumo);
      persistirLocal();
      cerrarModalCrearInsumo();
      renderizarTablaInsumos();
      renderizarFilasCreador();

      alert("✅ Insumo guardado correctamente.");
    }

    async function cargarDeSupabase(forzar = false) {
      if (!forzar) {
        try {
          const ts = Number(localStorage.getItem('hipergalerias_recetario_sync_ts') || 0);
          const storedInsumos = localStorage.getItem('hipergalerias_insumos_db') || localStorage.getItem('insumos_recetario');
          const storedCatalogo = localStorage.getItem('hipergalerias_recetas_db') || localStorage.getItem('catalogo_recetario');
          if (ts && Date.now() - ts < 5 * 60 * 1000 && storedInsumos && storedCatalogo) {
            insumosBase = JSON.parse(storedInsumos).map(i => ({ ...i, nombre: limpiarNombreBase(i.nombre) }));
            recetasCatalogo = JSON.parse(storedCatalogo);
            renderizarTablaInsumos();
            renderizarCatalogo();
            if (typeof renderPend === "function") renderPend();
            return;
          }
        } catch (e) {
          console.warn('No se pudo usar la copia local reciente:', e);
        }
      }
      try {
        const { data: insumosData, error: errInsumos } = await supabaseClient
          .from('insumos')
          .select('id,codigo,tipo,nombre,precio,costo_venta,unidad')
          .order('nombre', { ascending: true });

        if (errInsumos) throw errInsumos;

        if (insumosData) {
          insumosBase = insumosData.map(i => {
            let hist = [];
            if (Array.isArray(i.historial)) {
              hist = i.historial;
            } else if (typeof i.historial === 'string') {
              try { hist = JSON.parse(i.historial); } catch (e) { hist = []; }
            }

            const rawNombre = i.nombre || '';
            const esBase = i.tipo === 'base' || /^\[BASE\]/i.test(rawNombre);

            return {
              id: i.id,
              codigo: normalizarCodigoJava(i.codigo),
              tipo: esBase ? 'base' : 'primario',
              nombre: limpiarNombreBase(rawNombre),
              precio: parseFloat(i.precio || 0),
              costoVenta: parseFloat(i.costo_venta || i.precio || 0),
              unidad: i.unidad ? i.unidad.toUpperCase() : 'KG',
              historial: Array.isArray(i.historial) ? i.historial : undefined
            };
          });
        }

        const { data: recetasData, error: errRecetas } = await supabaseClient
          .from('recetas')
          .select('id,nombre,categoria,tipo,rendimiento,piezas,factor,costo_batch,costo_unitario,pvp,es_subreceta,ingredientes,fecha,merma_kg')
          .order('created_at', { ascending: false });

        if (errRecetas) throw errRecetas;

        if (recetasData) {
          recetasCatalogo = recetasData.map(r => ({
            id: r.id,
            nombre: r.nombre,
            categoria: r.categoria,
            tipo: r.tipo,
            rendimiento: parseFloat(r.rendimiento || 1),
            piezas: parseFloat(r.piezas || 1),
            factor: parseFloat(r.factor || 1.4),
            costoBatch: parseFloat(r.costo_batch || 0),
            costoUnitario: parseFloat(r.costo_unitario || 0),
            pvp: parseFloat(r.pvp || 0),
            esSubreceta: r.es_subreceta,
            ingredientes: typeof r.ingredientes === 'string' ? JSON.parse(r.ingredientes) : (r.ingredientes || []),
            fecha: r.fecha,
            mermaKg: parseFloat(r.merma_kg || 0)
          }));
        }

        persistirLocal();
      } catch (error) {
        console.warn("⚠️ Error conectando con Supabase. Cargando respaldo local:", error);
        const storedInsumos = localStorage.getItem('hipergalerias_insumos_db') || localStorage.getItem('insumos_recetario');
        insumosBase = storedInsumos ? JSON.parse(storedInsumos) : [];

        insumosBase = insumosBase.map(i => ({
          ...i,
          nombre: limpiarNombreBase(i.nombre)
        }));

        const storedCatalogo = localStorage.getItem('hipergalerias_recetas_db') || localStorage.getItem('catalogo_recetario');
        recetasCatalogo = storedCatalogo ? JSON.parse(storedCatalogo) : [];
      }

      renderizarTablaInsumos();
      renderizarCatalogo();
      if (typeof renderPend === "function") renderPend();
    }

    async function cargarHistorial(ins) {
      if (ins.historial !== undefined) return;
      try {
        const { data, error } = await supabaseClient.from('insumos').select('historial').eq('id', String(ins.id)).maybeSingle();
        if (error) throw error;
        let h = data ? data.historial : [];
        if (typeof h === 'string') { try { h = JSON.parse(h); } catch (e) { h = []; } }
        ins.historial = Array.isArray(h) ? h : [];
      } catch (e) { console.warn('No se pudo leer el histórico', e); }
    }

    async function guardarInsumoSupabase(insumo) {
      try {
        const payload = {
          id: String(insumo.id),
          codigo: insumo.codigo,
          tipo: insumo.tipo,
          nombre: limpiarNombreBase(insumo.nombre),
          precio: insumo.precio,
          costo_venta: insumo.costoVenta,
          unidad: insumo.unidad,
          ...(insumo.historial !== undefined ? { historial: insumo.historial } : {})
        };

        const { error } = await supabaseClient
          .from('insumos')
          .upsert(payload, { onConflict: 'id' });

        if (error) throw error;
        return { success: true };
      } catch (err) {
        console.error("❌ Error al guardar insumo en Supabase:", err);
        return { success: false, error: err };
      }
    }

    async function guardarRecetaSupabase(receta) {
      try {
        const payload = {
          id: String(receta.id),
          nombre: receta.nombre,
          categoria: receta.categoria,
          tipo: receta.tipo,
          rendimiento: receta.rendimiento,
          piezas: receta.piezas,
          factor: receta.factor,
          costo_batch: receta.costoBatch,
          costo_unitario: receta.costoUnitario,
          pvp: receta.pvp,
          es_subreceta: receta.esSubreceta,
          ingredientes: receta.ingredientes,
          merma_kg: receta.mermaKg || 0,
          fecha: receta.fecha
        };

        const { error } = await supabaseClient
          .from('recetas')
          .upsert(payload, { onConflict: 'id' });

        if (error) throw error;
        return { success: true };
      } catch (err) {
        console.error("❌ Error al guardar receta en Supabase:", err);
        return { success: false, error: err };
      }
    }

    async function eliminarRecetaSupabase(id) {
      try {
        const { error } = await supabaseClient
          .from('recetas')
          .delete()
          .eq('id', String(id));

        if (error) throw error;
        return { success: true };
      } catch (err) {
        console.error("❌ Error al eliminar receta de Supabase:", err);
        return { success: false, error: err };
      }
    }

    function respaldarSistema() {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({
        insumos: insumosBase,
        catalogo: recetasCatalogo
      }));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `recetario_respaldo_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    }

    function cambiarPestana(pestana) {
      ['insumos', 'creador', 'catalogo', 'revision'].forEach(p => {
        document.getElementById(`tab-${p}`).classList.add('hidden');
        document.getElementById(`btn-tab-${p}`).classList.remove('tab-active');
      });

      document.getElementById(`tab-${pestana}`).classList.remove('hidden');
      if (pestana === 'revision') renderPend();
      document.getElementById(`btn-tab-${pestana}`).classList.add('tab-active');
    }

    const buscarInsumoInput = debounce(() => { paginaActualInsumos = 1; renderizarTablaInsumos(); }, 200);

    function renderizarTablaInsumos() {
      const busqueda = (document.getElementById('buscarInsumo').value || '').toLowerCase();
      const tbody = document.getElementById('tablaInsumosBody');
      tbody.innerHTML = '';

      const soloSubrecetas = document.getElementById('filtroSoloSubrecetas')?.checked || false;
      const filtrados = insumosBase.filter(i => {
        const coincideTexto = (i.nombre || '').toLowerCase().includes(busqueda) ||
          (i.codigo || '').toLowerCase().includes(busqueda);
        const coincideSub = !soloSubrecetas || i.tipo === 'base';
        return coincideTexto && coincideSub;
      });

      document.getElementById('count-insumos').textContent = insumosBase.length.toLocaleString('es-ES');

      const totalFiltrados = filtrados.length;
      const totalPaginas = Math.ceil(totalFiltrados / itemsPorPaginaInsumos) || 1;

      if (paginaActualInsumos > totalPaginas) paginaActualInsumos = totalPaginas;
      if (paginaActualInsumos < 1) paginaActualInsumos = 1;

      const inicio = (paginaActualInsumos - 1) * itemsPorPaginaInsumos;
      const fin = inicio + itemsPorPaginaInsumos;
      const paginaItems = filtrados.slice(inicio, fin);

      paginaItems.forEach(insumo => {
        const esBaseSubreceta = insumo.tipo === 'base';
        const costoVentaVal = precioUsado(insumo);
        const nombreLimpio = limpiarNombreBase(insumo.nombre);

        const tr = document.createElement('tr');
        tr.className = `transition-colors ${esBaseSubreceta ? 'row-subreceta font-medium' : 'hover:bg-gray-50'}`;

        const badgeSubreceta = esBaseSubreceta
          ? `<span class="ml-2 px-2 py-0.5 text-[10px] bg-[#e8f5e9] text-[#123e1b] border border-[#2e7d32]/40 rounded-full font-extrabold shadow-xs">⭐ Sub-Receta</span>`
          : '';

        tr.innerHTML = `
          <td class="p-3 font-mono text-xs text-gray-500 font-bold">${insumo.codigo || '------'}</td>
          <td class="p-3 font-bold text-gray-800 text-xs">${nombreLimpio} ${badgeSubreceta}</td>
          <td class="p-3 text-center uppercase text-xs font-bold text-gray-600">${insumo.unidad}</td>
          <td class="p-3 text-right font-medium text-gray-500 font-mono text-xs">$${parseFloat(insumo.precio).toFixed(4)}</td>
          <td class="p-3 text-center font-black text-[#15803d] dark:text-[#4ade80] font-mono text-sm bg-[#e8f5e9]/70 dark:bg-[#173329]/80 whitespace-nowrap border-l border-r border-[#2e7d32]/20 dark:border-[#263b34]">$${parseFloat(costoVentaVal).toFixed(4)}</td>
          <td class="p-3 text-center">
            <button data-accion-click="solicitarAccesoAcciones" data-valor="${insumo.id}" class="px-3 py-1.5 bg-[#f0fdf4] hover:bg-[#dcfce7] text-[#166534] border border-[#bbf7d0] rounded-lg text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1 mx-auto">
              🔐 Editar
            </button>
          </td>
        `;
        tbody.appendChild(tr);
      });

      const inicioMostrar = totalFiltrados === 0 ? 0 : inicio + 1;
      const finMostrar = Math.min(fin, totalFiltrados);

      const infoPaginacion = document.getElementById('infoPaginacionInsumos');
      if (infoPaginacion) {
        infoPaginacion.textContent = `Mostrando ${inicioMostrar} - ${finMostrar} de ${totalFiltrados} insumos`;
      }

      const labelPagina = document.getElementById('labelPaginaActual');
      if (labelPagina) {
        labelPagina.textContent = `Página ${paginaActualInsumos} de ${totalPaginas}`;
      }

      const btnPrev = document.getElementById('btnPagPrev');
      const btnNext = document.getElementById('btnPagNext');
      if (btnPrev && btnNext) {
        btnPrev.disabled = paginaActualInsumos === 1;
        btnNext.disabled = paginaActualInsumos === totalPaginas || totalPaginas === 0;
      }
    }

    function cambiarPaginaInsumos(direccion) {
      paginaActualInsumos += direccion;
      renderizarTablaInsumos();
    }

    function solicitarAccesoAcciones(id) {
      solicitarClaveAcceso(() => {
        abrirModalAccionesProtegidas(id);
      });
    }

    async function abrirModalAccionesProtegidas(id) {
      const insumo = insumosBase.find(i => String(i.id) === String(id));
      if (!insumo) return;

      document.getElementById('idInsumoProtegido').value = insumo.id;
      document.getElementById('badgeCodigoProtegido').textContent = insumo.codigo || '000000';
      const nombreFormateado = limpiarNombreBase(insumo.nombre) || '';
      document.getElementById('tituloNombreProtegido').textContent = nombreFormateado;
      document.getElementById('nombreInsumoProtegidoInput').value = nombreFormateado;

      let u = (insumo.unidad || 'UND').toUpperCase();
      if (u === 'G' || u === 'GRS') u = 'GR';
      if (u === 'PQ' || u === 'UNID') u = u === 'PQ' ? 'PAQ' : 'UND';

      const selectUnidad = document.getElementById('unidadInsumoProtegidoSelect');
      if (selectUnidad) {
        selectUnidad.value = u;
        if (!selectUnidad.value) selectUnidad.value = 'UND';
      }

      document.getElementById('costoVisualInput').value = parseFloat(insumo.precio || 0).toFixed(4);
      const costoVentaActual = precioUsado(insumo);
      document.getElementById('costoVentaCalculoInput').value = parseFloat(costoVentaActual).toFixed(4);

      const tbody = document.getElementById('tablaHistoricoProtegidoBody');
      tbody.innerHTML = '';

      await cargarHistorial(insumo);
      const historialList = insumo.historial || [];

      if (historialList.length > 0) {
        historialList.slice().reverse().forEach(h => tbody.appendChild(filaHistorial(h, insumo)));
      } else {
        tbody.innerHTML = `
          <tr>
            <td colspan="5" class="p-4 text-center text-gray-400 font-sans text-xs">No hay registros de cambios históricos anteriores.</td>
          </tr>
        `;
      }

      document.getElementById('modalAccionesProtegidas').classList.remove('hidden');
    }

    function cerrarModalAccionesProtegidas() {
      document.getElementById('modalAccionesProtegidas').classList.add('hidden');
    }

    async function guardarPrecioHistórico() {
      if (typeof supabaseClient !== 'undefined') {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (!session) {
          alert("⚠️ Tu sesión ha expirado. Por favor inicia sesión.");
          abrirModalLogin();
          return;
        }
      }

      const id = document.getElementById('idInsumoProtegido').value;
      const insumo = insumosBase.find(i => String(i.id) === String(id));
      if (!insumo) return;

      await cargarHistorial(insumo);
      if (insumo.historial === undefined) { alert('No se pudo leer el histórico. Reintenta.'); return; }
      const nuevoNombreRaw = document.getElementById('nombreInsumoProtegidoInput').value.trim();
      if (!nuevoNombreRaw) {
        alert("Por favor introduce un nombre válido para el insumo.");
        return;
      }
      const nuevoNombre = limpiarNombreBase(nuevoNombreRaw).toUpperCase();
      const nuevaUnidad = document.getElementById('unidadInsumoProtegidoSelect').value.toUpperCase();

      const nuevoCostoVisual = parseFloat(document.getElementById('costoVisualInput').value);
      const nuevoCostoVenta = parseFloat(document.getElementById('costoVentaCalculoInput').value);

      if (isNaN(nuevoCostoVisual) || nuevoCostoVisual < 0 || isNaN(nuevoCostoVenta) || nuevoCostoVenta < 0) {
        alert("Por favor introduzca precios válidos.");
        return;
      }

      const costoAnt = insumo.precio;
      const costoVentaAnt = precioUsado(insumo);

      const huboCambioPrecio = Math.abs(costoAnt - nuevoCostoVisual) > 1e-6 || Math.abs(costoVentaAnt - nuevoCostoVenta) > 1e-6;

      let motivo = '';
      if (huboCambioPrecio) {
        const f = n => '$' + (Number(n) || 0).toFixed(4);
        motivo = await pedirMotivo(`Costo ${f(costoAnt)} → ${f(nuevoCostoVisual)}  ·  Venta ${f(costoVentaAnt)} → ${f(nuevoCostoVenta)}`);
        if (motivo === null) return;
      }
      const usuarioNombre = await obtenerNombreUsuarioActual();

      insumo.nombre = nuevoNombre;
      cacheBusqueda.delete(insumo);
      insumo.unidad = nuevaUnidad;
      insumo.precio = nuevoCostoVisual;
      insumo.costoVenta = nuevoCostoVenta;

      if (huboCambioPrecio) {
        if (!insumo.historial) insumo.historial = [];
        insumo.historial.push({
          fecha: obtenerFechaHoraActual(),
          usuario: usuarioNombre,
          costoAnt: costoAnt,
          costoNuevo: nuevoCostoVisual,
          costoVentaAnt: costoVentaAnt,
          costoVentaNuevo: nuevoCostoVenta,
          motivo: motivo
        });
      }

      const res = await guardarInsumoSupabase(insumo);
      if (!res.success) {
        alert("⚠️ Error al actualizar insumo en Supabase: " + (res.error?.message || "Error RLS o de red."));
        return;
      }

      await recalcularTodasLasRecetasEnCascada();
      persistirLocal();
      renderizarTablaInsumos();
      renderizarCatalogo();
      renderizarFilasCreador();
      if (typeof recalcularEscandallo === 'function') recalcularEscandallo();

      alert("✅ Insumo y recetas dependientes actualizadas exitosamente.");
      cerrarModalAccionesProtegidas();
    }

    async function eliminarInsumoProtegido() {
      if (typeof supabaseClient !== 'undefined') {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (!session) {
          alert("⚠️ Tu sesión ha expirado. Por favor inicia sesión.");
          abrirModalLogin();
          return;
        }
      }

      const id = document.getElementById('idInsumoProtegido').value;
      const insumo = insumosBase.find(i => String(i.id) === String(id));
      const nombre = insumo ? limpiarNombreBase(insumo.nombre) : 'este insumo';

      if (!confirm(`⚠ ¿Deseas eliminar definitivamente el insumo "${nombre}" del sistema?`)) {
        return;
      }

      if (typeof supabaseClient !== 'undefined') {
        const { error } = await supabaseClient
          .from('insumos')
          .delete()
          .eq('id', String(id));

        if (error) {
          alert("⚠️ Error al eliminar de Supabase: " + error.message);
          return;
        }
      }

      insumosBase = insumosBase.filter(i => String(i.id) !== String(id));

      persistirLocal();
      cerrarModalAccionesProtegidas();
      renderizarTablaInsumos();
      renderizarFilasCreador();

      alert(`✅ Insumo "${nombre}" eliminado del sistema.`);
    }

    function agregarFilaReceta() {
      recetaActual.filas.push({ insumoId: '', cantidad: 0, modo: 'und' });
      renderizarFilasCreador();
    }

    function eliminarFilaReceta(index) {
      recetaActual.filas.splice(index, 1);
      renderizarFilasCreador();
      recalcularEscandallo();
    }

    function renderizarFilasCreador() {
      const tbody = document.getElementById('filasRecetaBody');
      tbody.innerHTML = '';

      recetaActual.filas.forEach((fila, idx) => {
        const tr = document.createElement('tr');

        const insumoObj = insumosBase.find(i => String(i.id) === String(fila.insumoId));
        const costoVentaUsado = insumoObj ? (precioUsado(insumoObj)) : 0;
        const totalFila = costoVentaUsado * cantidadEfectiva(fila, insumoObj);

        const nombreInsumoMostrar = insumoObj ? `${insumoObj.tipo === 'base' ? '⭐ ' : ''}${limpiarNombreBase(insumoObj.nombre)}` : '';

        tr.innerHTML = `
          <td class="p-2 overflow-visible align-top">
            <div class="relative w-full contenedor-insumo-dropdown">
              <input type="text"
                     id="input-insumo-${idx}"
                     value="${nombreInsumoMostrar}"
                     autocomplete="off"
                     placeholder="🔍 Buscar o seleccionar insumo..."
                     data-accion-focus="abrirDropdownInsumo" data-valor="${idx}"
                     data-accion-input="filtrarDropdownInsumo"
                     data-accion-keydown="teclaDropdownInsumo"
                     data-accion-blur="restaurarTextoInsumo"
                     class="w-full p-2 border border-gray-300 rounded text-xs font-bold outline-none focus:ring-2 focus:ring-[#2e7d32] bg-white">

              <div id="dropdown-insumo-${idx}"
                   data-accion-mousedown="mantenerFoco"
                   class="hidden absolute left-0 right-0 top-full mt-1 max-h-56 overflow-y-auto bg-white border border-gray-300 rounded-lg shadow-2xl z-50 divide-y divide-gray-100">
              </div>
            </div>
          </td>
          <td class="p-2 align-top">
            <input type="number" step="any" min="0" value="${fila.peso ?? ''}" placeholder="auto"
                   data-accion-input="actualizarPesoFila" data-valor="${idx}"
                   class="w-full p-2 border border-gray-300 rounded text-xs text-center font-bold outline-none">
          </td>
          <td class="p-2 align-top">
            <input type="number" step="any" min="0" value="${fila.cantidad || ''}" id="input-cant-${idx}" data-accion-input="actualizarCantidadFila" data-valor="${idx}" placeholder="${esHuevo(insumoObj) ? 'gramos' : '0.00'}" class="w-full p-2 border border-gray-300 rounded text-xs text-center font-bold outline-none">
            ${esHuevo(insumoObj) ? `<div id="equivRow-${idx}" class="text-[10px] text-gray-500 font-mono mt-0.5 text-center">${textoEquivalencia(fila, insumoObj)}</div>` : ''}
          </td>
          <td class="p-2 pt-[18px] align-top text-right font-bold text-gray-700 font-mono text-xs" id="costoVentaUsadoRow-${idx}">$${costoVentaUsado.toFixed(4)}</td>
          <td class="p-2 pt-[18px] align-top text-right font-black text-[#123e1b] font-mono text-xs" id="totalRow-${idx}">$${totalFila.toFixed(4)}</td>
          <td class="p-2 pt-3 align-top text-center">
            <button data-accion-click="eliminarFilaReceta" data-valor="${idx}" class="text-red-500 hover:text-red-700 font-bold text-lg">&times;</button>
          </td>
        `;
        tbody.appendChild(tr);
      });
    }

    function abrirDropdownInsumo(idx) {
      cerrarTodosDropdowns();
      const dropdown = document.getElementById(`dropdown-insumo-${idx}`);
      if (!dropdown) return;
      const inputVal = document.getElementById(`input-insumo-${idx}`).value;
      renderizarOpcionesDropdown(idx, inputVal);
      dropdown.classList.remove('hidden');
    }

    function cerrarDropdownInsumo(idx) {
      const dropdown = document.getElementById(`dropdown-insumo-${idx}`);
      if (dropdown) dropdown.classList.add('hidden');
    }

    function cerrarTodosDropdowns() {
      document.querySelectorAll('[id^="dropdown-insumo-"]').forEach(d => d.classList.add('hidden'));
    }

    function filtrarDropdownInsumo(idx, texto) {
      const dropdown = document.getElementById(`dropdown-insumo-${idx}`);
      if (dropdown) dropdown.classList.remove('hidden');
      renderizarOpcionesDropdown(idx, texto);

      if (!texto.trim()) {
        recetaActual.filas[idx].insumoId = '';
        recetaActual.filas[idx].modo = 'und';
        recetaActual.filas[idx].peso = null;
        actualizarCostosFilaVisibles(idx);
        recalcularEscandallo();
      }
    }

    const cacheBusqueda = new WeakMap();
    const MAX_RESULTADOS_DROPDOWN = 50;
    let opcionActiva = 0;

    function normalizarTexto(t) {
      return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    function claveBusqueda(ins) {
      let k = cacheBusqueda.get(ins);
      if (k === undefined) {
        k = normalizarTexto(limpiarNombreBase(ins.nombre) + ' ' + (ins.codigo || ''));
        cacheBusqueda.set(ins, k);
      }
      return k;
    }

    function renderizarOpcionesDropdown(idx, filtro) {
      const dropdown = document.getElementById(`dropdown-insumo-${idx}`);
      if (!dropdown) return;

      const terminos = normalizarTexto(filtro).split(/\s+/).filter(Boolean);
      const resultados = [];
      let total = 0;

      for (const ins of insumosBase) {
        const k = claveBusqueda(ins);
        if (terminos.every(t => k.includes(t))) {
          total++;
          if (resultados.length < MAX_RESULTADOS_DROPDOWN) resultados.push(ins);
        }
      }

      opcionActiva = 0;

      if (resultados.length === 0) {
        dropdown.innerHTML = `<div class="p-3 text-xs text-gray-400 text-center font-medium">No se encontraron insumos</div>`;
        return;
      }

      let html = '';
      resultados.forEach((ins, n) => {
        const esBase = ins.tipo === 'base';
        const costoVentaUsado = precioUsado(ins);
        const idSeguro = String(ins.id).replace(/"/g, '&quot;');
        html += `
          <div data-ins-id="${idSeguro}"
               data-accion-mousedown="seleccionarInsumoFila" data-valor="${idx}"
               class="p-2.5 hover:bg-[#e8f5e9] cursor-pointer flex justify-between items-center text-xs transition-colors ${n === 0 ? 'opcion-activa' : ''}">
            <span class="font-bold text-gray-800 ${esBase ? 'text-[#123e1b]' : ''}">
              ${esBase ? '⭐ ' : ''}${limpiarNombreBase(ins.nombre)}
            </span>
            <span class="text-gray-500 font-mono text-[11px] ml-3 whitespace-nowrap">
              ($${parseFloat(costoVentaUsado).toFixed(4)} / ${(ins.unidad || 'KG').toLowerCase()})
            </span>
          </div>`;
      });

      if (total > resultados.length) {
        html += `<div class="p-2 text-[11px] text-center text-gray-400 font-medium">Mostrando ${resultados.length} de ${total}. Sigue escribiendo para filtrar…</div>`;
      }
      dropdown.innerHTML = html;
    }

    function resaltarOpcion(items) {
      items.forEach((el, n) => el.classList.toggle('opcion-activa', n === opcionActiva));
      if (items[opcionActiva]) items[opcionActiva].scrollIntoView({ block: 'nearest' });
    }

    function teclaDropdownInsumo(e, idx) {
      const dd = document.getElementById(`dropdown-insumo-${idx}`);
      if (!dd) return;
      const abierto = !dd.classList.contains('hidden');
      const items = dd.querySelectorAll('[data-ins-id]');

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!abierto) { abrirDropdownInsumo(idx); return; }
        if (!items.length) return;
        opcionActiva = (opcionActiva + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        resaltarOpcion(items);
      } else if (e.key === 'Enter') {
        if (abierto && items.length) {
          e.preventDefault();
          seleccionarInsumoFila(idx, items[Math.min(opcionActiva, items.length - 1)].dataset.insId);
        }
      } else if (e.key === 'Tab') {
        const txt = document.getElementById(`input-insumo-${idx}`).value.trim();
        if (abierto && items.length && txt && !recetaActual.filas[idx].insumoId) {
          seleccionarInsumoFila(idx, items[Math.min(opcionActiva, items.length - 1)].dataset.insId);
        }
      } else if (e.key === 'Escape') {
        cerrarDropdownInsumo(idx);
      }
    }

    function restaurarTextoInsumo(idx) {
      const fila = recetaActual.filas[idx];
      const input = document.getElementById(`input-insumo-${idx}`);
      if (!fila || !input) return;
      const ins = insumosBase.find(i => String(i.id) === String(fila.insumoId));
      input.value = ins ? `${ins.tipo === 'base' ? '⭐ ' : ''}${limpiarNombreBase(ins.nombre)}` : '';
      cerrarDropdownInsumo(idx);
    }

    function seleccionarInsumoFila(idx, insumoId) {
      const insumoObj = insumosBase.find(i => String(i.id) === String(insumoId));
      if (!insumoObj) return;

      recetaActual.filas[idx].insumoId = insumoObj.id;
      recetaActual.filas[idx].modo = 'und';
      recetaActual.filas[idx].peso = null;

      cerrarTodosDropdowns();
      renderizarFilasCreador();
      recalcularEscandallo();

      setTimeout(() => {
        const c = document.getElementById(`input-cant-${idx}`);
        if (c) c.focus();
      }, 50);
    }

    function actualizarCostosFilaVisibles(idx) {
      const fila = recetaActual.filas[idx];
      const insumoObj = insumosBase.find(i => String(i.id) === String(fila.insumoId));
      const costoVentaUsado = insumoObj ? (precioUsado(insumoObj)) : 0;
      const totalFila = costoVentaUsado * cantidadEfectiva(fila, insumoObj);

      const cellCosto = document.getElementById(`costoVentaUsadoRow-${idx}`);
      const cellTotal = document.getElementById(`totalRow-${idx}`);
      const cellEquiv = document.getElementById(`equivRow-${idx}`);

      if (cellCosto) cellCosto.textContent = `$${costoVentaUsado.toFixed(4)}`;
      if (cellTotal) cellTotal.textContent = `$${totalFila.toFixed(4)}`;
      if (cellEquiv) cellEquiv.textContent = textoEquivalencia(fila, insumoObj);
    }

    function actualizarCantidadFila(index, cant) {
      recetaActual.filas[index].cantidad = parseFloat(cant) || 0;
      actualizarCostosFilaVisibles(index);
      recalcularEscandallo();
    }

    function actualizarEtiquetaRendimiento() {
      const tipo = document.getElementById('tipoCalculo').value;
      const labelUnit = document.getElementById('labelCostoUnitario');
      const labelPvp = document.getElementById('labelPvpSugerido');
      const labelGanancia = document.getElementById('labelGananciaUnidad');

      if (tipo === 'und') {
        labelUnit.textContent = "Costo Unitario / UNIDAD:";
        labelPvp.textContent = "PVP SUGERIDO (POR UNIDAD):";
        labelGanancia.textContent = "Ganancia Estimada por UNIDAD:";
      } else {
        labelUnit.textContent = "Costo Unitario / KG:";
        labelPvp.textContent = "PVP SUGERIDO (POR KG / LT):";
        labelGanancia.textContent = "Ganancia Estimada por KG / LT:";
      }
      recalcularEscandallo();
    }

    function llevaMerma() {
      const r = document.querySelector('input[name="llevaMerma"]:checked');
      return !!r && r.value === 'si';
    }

    function obtenerMermaKg() {
      if (!llevaMerma()) return 0;
      const c = parseFloat(document.getElementById('mermaCant').value) || 0;
      const u = document.getElementById('mermaUnidad').value;
      return u === 'gr' ? c / 1000 : c;
    }

    function mostrarBloqueMerma() {
      document.getElementById('bloqueMerma').classList.toggle('hidden', !llevaMerma());
    }

    function toggleMerma() {
      mostrarBloqueMerma();
      if (!llevaMerma()) document.getElementById('mermaCant').value = '';
      recalcularEscandallo();
    }

    function resetMerma() {
      const no = document.querySelector('input[name="llevaMerma"][value="no"]');
      if (no) no.checked = true;
      document.getElementById('mermaCant').value = '';
      document.getElementById('mermaUnidad').value = 'kg';
      mostrarBloqueMerma();
    }

    function mermaDeReceta(receta) {
      const m = parseFloat(receta.mermaKg) || 0;
      if (m > 0) return m;
      return (receta.ingredientes || []).reduce((acc, i) => acc + (parseFloat(i.merma) || 0), 0);
    }

    function actualizarPesoFila(index, val) {
      recetaActual.filas[index].peso = (val === '') ? null : (parseFloat(val) || 0);
      recalcularEscandallo();
    }

    function pesoFilaKg(f, ins) {
      if (f.peso !== null && f.peso !== undefined && f.peso !== '') return parseFloat(f.peso) || 0;
      const cant = parseFloat(f.cantidad) || 0;
      if (esHuevo(ins)) return cant / 1000;
      const u = ins ? String(ins.unidad || '').toUpperCase() : '';
      if (u === 'UND' || u === 'PAQ' || u === 'UNID' || u === 'PQ') return 0;
      return cant;
    }

    function calcularPesoBrutoKg() {
      return recetaActual.filas.reduce((s, f) => {
        const ins = insumosBase.find(i => String(i.id) === String(f.insumoId));
        return s + pesoFilaKg(f, ins);
      }, 0);
    }

    function recalcularEscandallo() {
      let costoTotalBatch = 0;

      recetaActual.filas.forEach(f => {
        const ins = insumosBase.find(i => String(i.id) === String(f.insumoId));
        const cantEf = cantidadEfectiva(f, ins);
        if (ins && cantEf > 0) {
          const costoVentaUsado = precioUsado(ins);
          costoTotalBatch += costoVentaUsado * cantEf;
        }
      });

      const pesoBruto = calcularPesoBrutoKg();
      const mermaKg = obtenerMermaKg();
      const resumen = document.getElementById('resumenMerma');
      const fmt = n => parseFloat(Number(n).toFixed(4));

      if (pesoBruto > 0) {
        const pesoNeto = Math.max(0, pesoBruto - mermaKg);
        document.getElementById('rendimientoCant').value = fmt(pesoNeto);
      }

      if (resumen) {
        if (mermaKg > 0 && pesoBruto > 0) {
          const excede = mermaKg >= pesoBruto;
          resumen.classList.toggle('text-red-600', excede);
          resumen.classList.toggle('text-[#123e1b]', !excede);
          resumen.textContent = excede
            ? '⚠️ La merma no puede ser igual o mayor al peso bruto.'
            : `Peso bruto ${fmt(pesoBruto)} kg − merma ${fmt(mermaKg)} kg = peso neto ${fmt(pesoBruto - mermaKg)} kg`;
        } else {
          resumen.textContent = '';
        }
      }

      const tipo = document.getElementById('tipoCalculo').value;
      const rendimiento = parseFloat(document.getElementById('rendimientoCant').value) || 1;
      const piezas = parseFloat(document.getElementById('piezasCant').value) || 1;
      const factor = parseFloat(document.getElementById('margenUtilidad').value) || 1.5;

      let costoUnitario = 0;
      if (tipo === 'und') {
        costoUnitario = piezas > 0 ? (costoTotalBatch / piezas) : 0;
      } else {
        costoUnitario = rendimiento > 0 ? (costoTotalBatch / rendimiento) : 0;
      }

      const pvp = costoUnitario * factor;
      const ganancia = pvp - costoUnitario;

      document.getElementById('costoTotalBatch').textContent = `$${costoTotalBatch.toFixed(4)}`;
      document.getElementById('costoUnitario').textContent = `$${costoUnitario.toFixed(4)}`;
      document.getElementById('pvpSugerido').textContent = `$${pvp.toFixed(2)}`;
      document.getElementById('gananciaDolares').textContent = `$${ganancia.toFixed(2)}`;
    }

    async function guardarRecetaCatalogo() {
      if (typeof supabaseClient !== 'undefined') {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (!session) {
          alert("⚠️ Tu sesión ha expirado o no has iniciado sesión. Por favor ingresa tus credenciales.");
          abrirModalLogin();
          return;
        }
      }

      const nombreRaw = document.getElementById('nombreReceta').value.trim();
      if (!nombreRaw) {
        alert("Por favor introduce un nombre para la receta.");
        return;
      }

      const nombreLimpio = limpiarNombreBase(nombreRaw).toUpperCase();
      const tipo = document.getElementById('tipoCalculo').value;
      const rendimiento = parseFloat(document.getElementById('rendimientoCant').value) || 1;
      const piezas = parseFloat(document.getElementById('piezasCant').value) || 1;
      const factor = parseFloat(document.getElementById('margenUtilidad').value) || 1.5;
      const categoria = document.getElementById('categoriaReceta').value;
      const esSub = document.getElementById('esSubreceta').checked;
      const unidadBase = document.getElementById('rendimientoUnidad').value;

      let costoTotalBatch = 0;
      const ingredientesFinales = [];

      recetaActual.filas.forEach(f => {
        const ins = insumosBase.find(i => String(i.id) === String(f.insumoId));
        const cantEf = cantidadEfectiva(f, ins);
        if (ins && cantEf > 0) {
          const costoVentaUsado = precioUsado(ins);
          const total = costoVentaUsado * cantEf;
          costoTotalBatch += total;
          ingredientesFinales.push({
            insumoId: ins.id,
            nombre: limpiarNombreBase(ins.nombre),
            cantidad: cantEf,
            cantidadIngresada: f.cantidad,
            modo: esHuevo(ins) ? 'gr' : 'und',
            unidad: ins.unidad,
            costoUnit: costoVentaUsado,
            costoTotal: total,
            peso: (f.peso ?? null)
          });
        }
      });

      if (ingredientesFinales.length === 0) {
        alert("⚠️ Selecciona al menos un ingrediente válido con cantidad mayor a cero.");
        return;
      }

      const mermaKg = obtenerMermaKg();
      if (llevaMerma() && mermaKg <= 0) {
        alert("⚠️ Indicaste que la receta lleva merma, pero no ingresaste la cantidad. Ingrésala o marca \"No\".");
        return;
      }
      if (mermaKg > 0 && mermaKg >= calcularPesoBrutoKg()) {
        alert("⚠️ La merma no puede ser igual o mayor al peso bruto total de los ingredientes.");
        return;
      }

      const costoUnitario = tipo === 'und' ? (costoTotalBatch / piezas) : (costoTotalBatch / rendimiento);
      const pvp = costoUnitario * factor;

      const nuevaReceta = {
        id: idRecetaEditando || "rec_" + Date.now(),
        nombre: nombreLimpio,
        categoria: categoria,
        tipo: tipo,
        rendimiento: rendimiento,
        piezas: piezas,
        factor: factor,
        costoBatch: costoTotalBatch,
        costoUnitario: costoUnitario,
        pvp: pvp,
        esSubreceta: esSub,
        ingredientes: ingredientesFinales,
        mermaKg: mermaKg,
        fecha: obtenerFechaHoraActual()
      };

      const resSupabase = await guardarRecetaSupabase(nuevaReceta);
      if (!resSupabase.success) {
        alert("⚠️ Error al guardar receta en Supabase: " + (resSupabase.error?.message || "Revisa tus permisos RLS o la conexión a internet."));
        return;
      }

      if (idRecetaEditando) {
        const idx = recetasCatalogo.findIndex(r => String(r.id) === String(idRecetaEditando));
        if (idx !== -1) recetasCatalogo[idx] = nuevaReceta;
      } else {
        recetasCatalogo.unshift(nuevaReceta);
      }

      if (esSub || categoria === 'MASAS' || categoria === 'GUISOS') {
        const existeBase = insumosBase.find(i => limpiarNombreBase(i.nombre).toUpperCase() === nombreLimpio);
        const usuarioNombre = await obtenerNombreUsuarioActual();
        if (!existeBase) {
          const insumoSub = {
            id: "sub_" + Date.now(),
            codigo: "BAS-" + String(insumosBase.length + 1).padStart(3, '0'),
            tipo: "base",
            nombre: nombreLimpio,
            precio: costoUnitario,
            costoVenta: costoUnitario,
            unidad: (unidadBase || (tipo === 'und' ? 'und' : 'kg')).toUpperCase(),
            historial: [{ fecha: obtenerFechaHoraActual(), usuario: usuarioNombre, costoNuevo: costoUnitario, costoVentaNuevo: costoUnitario }]
          };
          insumosBase.unshift(insumoSub);
          avisarSiFalla(await guardarInsumoSupabase(insumoSub), 'el insumo base de la sub-receta');
        } else {
          existeBase.tipo = 'base';
          existeBase.precio = costoUnitario;
          existeBase.costoVenta = costoUnitario;
          avisarSiFalla(await guardarInsumoSupabase(existeBase), 'el insumo base de la sub-receta');
        }
      }

      await recalcularTodasLasRecetasEnCascada();
      persistirLocal();
      renderizarCatalogo();
      renderizarTablaInsumos();
      cancelarEdicionReceta();
      cambiarPestana('catalogo');
      if (typeof descartarPendienteActual === "function") descartarPendienteActual();
      alert("✅ Receta guardada exitosamente en el catálogo.");
    }

    function cancelarEdicionReceta() {
      idRecetaEditando = null;
      document.getElementById('nombreReceta').value = '';
      document.getElementById('rendimientoCant').value = '1.0';
      document.getElementById('piezasCant').value = '1';
      document.getElementById('margenUtilidad').value = '1.5';
      document.getElementById('esSubreceta').checked = false;
      resetMerma();
      document.getElementById('tituloSeccionCreador').textContent = "Datos Principales de la Preparación";
      document.getElementById('btnCancelarEdicion').classList.add('hidden');
      document.getElementById('btnGuardarReceta').innerHTML = '💾 Guardar Producto en Catálogo';

      recetaActual = { filas: [] };
      comprobarCategoriaSubreceta();
      agregarFilaReceta();
      recalcularEscandallo();
    }

    const buscarCatalogoInput = debounce(() => { paginaActualCatalogo = 1; renderizarCatalogo(); }, 200);

    function renderizarCatalogo() {
      const busqueda = (document.getElementById('buscarCatalogo').value || '').toLowerCase();
      const tbody = document.getElementById('tablaCatalogoBody');
      tbody.innerHTML = '';

      const filtrados = recetasCatalogo.filter(r =>
        (r.nombre || '').toLowerCase().includes(busqueda) ||
        (r.categoria || '').toLowerCase().includes(busqueda)
      );

      document.getElementById('count-catalogo').textContent = recetasCatalogo.length.toLocaleString('es-ES');

      const totalFiltrados = filtrados.length;
      const totalPaginas = Math.ceil(totalFiltrados / itemsPorPaginaCatalogo) || 1;

      if (paginaActualCatalogo > totalPaginas) paginaActualCatalogo = totalPaginas;
      if (paginaActualCatalogo < 1) paginaActualCatalogo = 1;

      const inicio = (paginaActualCatalogo - 1) * itemsPorPaginaCatalogo;
      const fin = inicio + itemsPorPaginaCatalogo;
      const paginaItems = filtrados.slice(inicio, fin);

      paginaItems.forEach(receta => {
        const esSubreceta = receta.esSubreceta || receta.categoria === 'MASAS' || receta.categoria === 'GUISOS';

        const tr = document.createElement('tr');
        tr.className = `transition-colors hover:bg-gray-50/80 ${esSubreceta ? 'row-subreceta font-medium' : ''}`;

        const badgeCategoria = esSubreceta
          ? `<span class="inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#123e1b] font-extrabold text-[11px] leading-5">⭐ Sub-Receta</span>`
          : `<span class="inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-600 font-bold text-[11px] leading-5">${receta.categoria}</span>`;

        const rendimientoStr = receta.tipo === 'und'
          ? `UND (${receta.piezas || 1}p)`
          : `KG (${receta.rendimiento || 1}kg)`;

        tr.innerHTML = `
          <td class="px-3 py-1.5 text-center">
            <input type="checkbox" class="check-receta-item w-4 h-4 text-[#2e7d32] rounded cursor-pointer" value="${receta.id}">
          </td>
          <td class="px-3 py-1.5 font-bold text-gray-800 text-[13px] leading-tight">${limpiarNombreBase(receta.nombre)}</td>
          <td class="px-3 py-1.5 whitespace-nowrap">${badgeCategoria}</td>
          <td class="px-3 py-1.5 text-center text-xs font-semibold text-gray-600 whitespace-nowrap">${rendimientoStr}</td>
          <td class="px-3 py-1.5 text-right font-bold text-gray-800 text-[13px] whitespace-nowrap">$${parseFloat(receta.costoUnitario || 0).toFixed(4)}</td>
          <td class="px-3 py-1.5 text-center font-bold text-blue-600 text-[13px] whitespace-nowrap">${parseFloat(receta.factor || 1.5).toFixed(2)}x</td>
          <td class="px-3 py-1.5 text-right font-black text-emerald-600 text-[13px] whitespace-nowrap">$${parseFloat(receta.pvp || 0).toFixed(2)}</td>
          <td class="px-3 py-1.5 text-center whitespace-nowrap">
            <div class="inline-flex items-center justify-center gap-1.5">
              <button data-accion-click="verFichaTecnica" data-valor="${receta.id}" class="bg-[#1b4d3e] hover:bg-[#123e1b] text-white px-2.5 py-1 rounded-md font-bold text-xs whitespace-nowrap transition-all shadow-xs">
                Ver Ficha
              </button>
              <button data-accion-click="cargarRecetaParaEditar" data-valor="${receta.id}" class="bg-[#2563eb] hover:bg-blue-700 text-white px-2.5 py-1 rounded-md font-bold text-xs whitespace-nowrap transition-all shadow-xs">
                Editar
              </button>
              <button data-accion-click="eliminarReceta" data-valor="${receta.id}" class="bg-red-100 hover:bg-red-200 text-red-600 px-2.5 py-1 rounded-md font-bold text-xs whitespace-nowrap transition-all">
                Eliminar
              </button>
            </div>
          </td>
        `;
        tbody.appendChild(tr);
      });

      const inicioMostrar = totalFiltrados === 0 ? 0 : inicio + 1;
      const finMostrar = Math.min(fin, totalFiltrados);

      const infoPaginacion = document.getElementById('infoPaginacionCatalogo');
      if (infoPaginacion) {
        infoPaginacion.textContent = `Mostrando ${inicioMostrar} - ${finMostrar} de ${totalFiltrados} recetas`;
      }

      const labelPagina = document.getElementById('labelPaginaActualCat');
      if (labelPagina) {
        labelPagina.textContent = `Página ${paginaActualCatalogo} de ${totalPaginas}`;
      }

      const btnPrev = document.getElementById('btnPagPrevCat');
      const btnNext = document.getElementById('btnPagNextCat');
      if (btnPrev && btnNext) {
        btnPrev.disabled = paginaActualCatalogo === 1;
        btnNext.disabled = paginaActualCatalogo === totalPaginas || totalPaginas === 0;
      }
    }

    function cambiarPaginaCatalogo(direccion) {
      paginaActualCatalogo += direccion;
      renderizarCatalogo();
    }

    function toggleSeleccionarTodasCat(checked) {
      document.querySelectorAll('.check-receta-item').forEach(cb => cb.checked = checked);
    }

    function imprimirRecetasSeleccionadas() {
      const seleccionados = Array.from(document.querySelectorAll('.check-receta-item:checked')).map(cb => cb.value);
      let listaImprimir = [];

      if (seleccionados.length > 0) {
        listaImprimir = recetasCatalogo.filter(r => seleccionados.includes(String(r.id)));
      } else {
        if (confirm("No has seleccionado ninguna receta mediante la casilla de verificación. ¿Deseas imprimir TODAS las recetas guardadas en el catálogo en una sola planilla?")) {
          listaImprimir = [...recetasCatalogo];
        } else {
          return;
        }
      }

      if (listaImprimir.length === 0) {
        alert("No hay recetas disponibles para imprimir.");
        return;
      }

      listaImprimir.sort((a, b) => {
        const catA = (a.categoria || '').toUpperCase();
        const catB = (b.categoria || '').toUpperCase();
        if (catA < catB) return -1;
        if (catA > catB) return 1;
        return (a.nombre || '').localeCompare(b.nombre || '');
      });

      const ventanaImpresion = window.open('', '_blank', 'width=1000,height=800');

      let filasHtml = '';
      let categoriaActual = '';

      listaImprimir.forEach((receta) => {
        const catNorm = (receta.categoria || 'SIN CATEGORÍA').toUpperCase();

        if (catNorm !== categoriaActual) {
          categoriaActual = catNorm;
          filasHtml += `
            <tr class="bg-[#123e1b] text-white font-black text-xs border-t-2 border-b-2 border-[#123e1b]">
              <td colspan="6" class="py-2 px-3 tracking-wider uppercase">
                📂 CATEGORÍA: ${categoriaActual}
              </td>
            </tr>
          `;
        }

        const rendimientoStr = receta.tipo === 'und'
          ? `${receta.piezas || 1} UND`
          : `${receta.rendimiento || 1} KG/LT`;

        filasHtml += `
          <tr class="border-b border-gray-300 bg-white hover:bg-gray-50 text-xs">
            <td class="p-2.5 font-bold text-gray-900 align-top text-sm">
              ${limpiarNombreBase(receta.nombre)}
              ${receta.esSubreceta ? '<span class="ml-1 text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-extrabold">⭐ BASE</span>' : ''}
            </td>
            <td class="p-2.5 text-center align-top font-bold text-gray-700 text-xs">
              ${receta.categoria}
            </td>
            <td class="p-2.5 text-center align-top font-extrabold text-gray-800">
              ${rendimientoStr}
            </td>
            <td class="p-2.5 text-right align-top font-mono font-medium text-gray-700">
              $${parseFloat(receta.costoUnitario || 0).toFixed(4)}
            </td>
            <td class="p-2.5 text-center align-top font-mono font-bold text-blue-600">
              ${parseFloat(receta.factor || 1.5).toFixed(2)}x
            </td>
            <td class="p-2.5 text-right align-top font-mono font-black text-[#123e1b]">
              $${parseFloat(receta.pvp || 0).toFixed(2)}
            </td>
          </tr>
        `;
      });

      const htmlContenido = `
        <!DOCTYPE html>
        <html lang="es">
        <head>
          <meta charset="UTF-8">
          <title>Planilla General de Producción - GALERIA HIPERMARKET 1 C.A</title>
          <script src="https://cdn.tailwindcss.com"><\/script>
          <link rel="stylesheet" href="assets/css/print/recetarioycostos.css">
        </head>
        <body class="bg-white">
          <div class="flex justify-between items-center border-b-2 border-[#123e1b] pb-3 mb-4">
            <div class="flex items-center gap-3">
              <img src="assets/images/logos/logo.png" alt="Logo" class="h-12 w-auto object-contain">
              <div>
                <h1 class="text-base font-black text-[#123e1b] tracking-tight uppercase">GALERÍA HIPERMARKET</h1>
                <p class="text-xs font-bold text-gray-600 uppercase">Planilla General de Producción y Costos de Recetas</p>
              </div>
            </div>
            <div class="text-right">
              <span class="inline-block bg-[#e8f5e9] text-[#123e1b] border border-[#a7f3d0] text-xs px-3 py-1 rounded-full font-extrabold uppercase">Planilla de Cocina</span>
              <p class="text-[11px] text-gray-500 mt-1 font-medium">Fecha: ${obtenerFechaHoraActual()}</p>
            </div>
          </div>

          <div class="border border-gray-300 rounded-xl overflow-hidden shadow-xs">
            <table class="w-full text-left border-collapse">
              <thead class="bg-[#e8f5e9] text-[#123e1b] text-xs font-extrabold uppercase border-b-2 border-[#123e1b]">
                <tr>
                  <th class="p-2.5 w-1/3">Producto / Receta</th>
                  <th class="p-2.5 text-center">Categoría</th>
                  <th class="p-2.5 text-center">Rendimiento / Lote</th>
                  <th class="p-2.5 text-right">Costo Unit. ($)</th>
                  <th class="p-2.5 text-center">Utilidad</th>
                  <th class="p-2.5 text-right">PVP Sug. ($)</th>
                </tr>
              </thead>
              <tbody>
                ${filasHtml}
              </tbody>
            </table>
          </div>

          <div class="mt-4 pt-2 border-t border-gray-200 flex justify-between text-[11px] text-gray-500 font-medium">
            <span>Total Recetas en Planilla: <strong>${listaImprimir.length}</strong></span>
            <span>GALERIA HIPERMARKET 1 C.A. - Sistema de Gestión de Recetarios y Costos</span>
          </div>

          <script src="assets/js/modules/impresion/imprimir.js" data-espera="400"></script>
        </body>
        </html>
      `;

      ventanaImpresion.document.open();
      ventanaImpresion.document.write(htmlContenido);
      ventanaImpresion.document.close();
    }

    function cargarRecetaParaEditar(id) {
      const receta = recetasCatalogo.find(r => String(r.id) === String(id));
      if (!receta) return;

      idRecetaEditando = receta.id;
      document.getElementById('nombreReceta').value = limpiarNombreBase(receta.nombre);
      document.getElementById('categoriaReceta').value = receta.categoria;
      document.getElementById('tipoCalculo').value = receta.tipo || 'und';
      document.getElementById('rendimientoCant').value = receta.rendimiento || 1;
      document.getElementById('piezasCant').value = receta.piezas || 1;
      document.getElementById('margenUtilidad').value = receta.factor || 1.5;
      document.getElementById('esSubreceta').checked = receta.esSubreceta || false;

      const mermaKgEdit = mermaDeReceta(receta);
      resetMerma();
      if (mermaKgEdit > 0) {
        const si = document.querySelector('input[name="llevaMerma"][value="si"]');
        if (si) si.checked = true;
        document.getElementById('mermaCant').value = parseFloat(mermaKgEdit.toFixed(4));
        document.getElementById('mermaUnidad').value = 'kg';
        mostrarBloqueMerma();
      }

      document.getElementById('tituloSeccionCreador').textContent = `Editando Receta: ${limpiarNombreBase(receta.nombre)}`;
      document.getElementById('btnCancelarEdicion').classList.remove('hidden');
      document.getElementById('btnGuardarReceta').innerHTML = '💾 Actualizar Producto en Catálogo';

      recetaActual.filas = (receta.ingredientes || []).map(i => {
        const match = insumosBase.find(ins => String(ins.id) === String(i.insumoId) || limpiarNombreBase(ins.nombre) === limpiarNombreBase(i.nombre));
        let cant = i.cantidad || 0;
        if (esHuevo(match)) {
          if (i.modo === 'gr') cant = i.cantidadIngresada || 0;
          else if (i.modo === 'kg') cant = (i.cantidadIngresada || 0) * 1000;
          else cant = (i.cantidad || 0) * PESO_HUEVO_G;
        }
        return {
          insumoId: match ? match.id : i.insumoId,
          cantidad: parseFloat(Number(cant).toFixed(4)),
          modo: 'und',
          peso: (i.peso ?? null)
        };
      });

      if (recetaActual.filas.length === 0) {
        recetaActual.filas = [{ insumoId: '', cantidad: 0, modo: 'und' }];
      }

      renderizarFilasCreador();
      actualizarEtiquetaRendimiento();
      cambiarPestana('creador');
    }

    async function eliminarReceta(id) {
      if (typeof supabaseClient !== 'undefined') {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (!session) {
          alert("⚠️ Tu sesión ha expirado. Por favor inicia sesión.");
          abrirModalLogin();
          return;
        }
      }

      if (!confirm("¿Deseas eliminar esta receta del catálogo?")) return;

      const res = await eliminarRecetaSupabase(id);
      if (!res.success) {
        alert("⚠️ Error al eliminar receta de Supabase: " + (res.error?.message || "Error de permisos RLS o de red."));
        return;
      }

      recetasCatalogo = recetasCatalogo.filter(r => String(r.id) !== String(id));
      persistirLocal();
      renderizarCatalogo();
      alert("✅ Receta eliminada del catálogo.");
    }

    function verFichaTecnica(id) {
      const receta = recetasCatalogo.find(r => String(r.id) === String(id));
      if (!receta) return;

      idRecetaFichaActual = receta.id;

      document.getElementById('modalNombre').textContent = limpiarNombreBase(receta.nombre);
      document.getElementById('modalCategoria').textContent = receta.categoria;

      const rendimientoStr = receta.tipo === 'und'
        ? `${receta.piezas || 1} Unidades`
        : `${receta.rendimiento || 1} KG/LT`;

      document.getElementById('modalRendimiento').textContent = rendimientoStr;
      document.getElementById('modalCosto').textContent = `$${parseFloat(receta.costoUnitario || 0).toFixed(4)}`;
      document.getElementById('modalPvp').textContent = `$${parseFloat(receta.pvp || 0).toFixed(2)}`;
      document.getElementById('fichaFecha').textContent = `Fecha: ${receta.fecha || obtenerFechaHoraActual()}`;

      const mermaKgFicha = mermaDeReceta(receta);
      const infoMerma = document.getElementById('modalMermaInfo');
      if (mermaKgFicha > 0) {
        const neto = parseFloat(receta.rendimiento || 0);
        const f4 = n => parseFloat(Number(n).toFixed(4));
        infoMerma.textContent = `Merma del lote: peso bruto ${f4(neto + mermaKgFicha)} kg − merma ${f4(mermaKgFicha)} kg = peso neto ${f4(neto)} kg`;
        infoMerma.classList.remove('hidden');
      } else {
        infoMerma.classList.add('hidden');
      }

      const tbody = document.getElementById('modalIngredientesBody');
      tbody.innerHTML = '';

      (receta.ingredientes || []).forEach(ing => {
        const tr = document.createElement('tr');
        const esBase = esInsumoBase(ing.insumoId, ing.nombre);
        const prefijoStar = esBase ? '⭐ ' : '';

        tr.innerHTML = `
          <td class="p-3 border-b border-gray-100 font-bold text-gray-800">${prefijoStar}${limpiarNombreBase(ing.nombre)}</td>
          <td class="p-3 border-b border-gray-100 text-center font-bold text-gray-700">${textoCantidadIng(ing)}</td>
          <td class="p-3 border-b border-gray-100 text-right font-medium text-gray-600 font-mono">$${parseFloat(ing.costoUnit || 0).toFixed(4)}</td>
          <td class="p-3 border-b border-gray-100 text-right font-bold text-gray-800 font-mono">$${parseFloat(ing.costoTotal || 0).toFixed(4)}</td>
        `;
        tbody.appendChild(tr);
      });

      document.getElementById('fichaModal').classList.remove('hidden');
    }

    function cerrarFichaModal() {
      document.getElementById('fichaModal').classList.add('hidden');
    }

    function imprimirFichaTecnicaIndividual(id) {
      const targetId = id || idRecetaFichaActual;
      const receta = recetasCatalogo.find(r => String(r.id) === String(targetId));
      if (!receta) return;

      const rendimientoStr = receta.tipo === 'und'
        ? `${receta.piezas || 1} Unidades`
        : `${receta.rendimiento || 1} KG/LT`;

      const mermaKgFicha = mermaDeReceta(receta);
      const f4 = n => parseFloat(Number(n).toFixed(4));
      const netoFicha = parseFloat(receta.rendimiento || 0);
      const mermaInfoHtml = mermaKgFicha > 0
        ? `<div class="mt-2 text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">Merma del lote: peso bruto ${f4(netoFicha + mermaKgFicha)} kg − merma ${f4(mermaKgFicha)} kg = peso neto ${f4(netoFicha)} kg</div>`
        : '';

      let filasIngredientesHtml = '';
      (receta.ingredientes || []).forEach(ing => {
        const esIngBase = esInsumoBase(ing.insumoId, ing.nombre);
        const prefijoStar = esIngBase ? '⭐ ' : '';

        filasIngredientesHtml += `
          <tr class="border-b border-gray-200 text-[11px]">
            <td class="px-2 py-1 font-bold text-gray-900">${prefijoStar}${limpiarNombreBase(ing.nombre)}</td>
            <td class="px-2 py-1 text-center font-bold text-gray-700">${textoCantidadIng(ing)}</td>
            <td class="px-2 py-1 text-right font-medium text-gray-600 font-mono">$${parseFloat(ing.costoUnit || 0).toFixed(4)}</td>
            <td class="px-2 py-1 text-right font-bold text-gray-900 font-mono">$${parseFloat(ing.costoTotal || 0).toFixed(4)}</td>
          </tr>
        `;
      });

      const htmlContenido = `
        <!DOCTYPE html>
        <html lang="es">
        <head>
          <meta charset="UTF-8">
          <title>Ficha Técnica - ${limpiarNombreBase(receta.nombre)}</title>
          <script src="https://cdn.tailwindcss.com"><\/script>
          <link rel="stylesheet" href="assets/css/print/recetarioycostos-lote.css">
        </head>
        <body class="bg-white">
          <div class="ficha-container">
            <div class="flex justify-between items-start border-b-2 border-[#123e1b] pb-2 mb-2">
              <div class="flex items-center gap-2">
                <img src="assets/images/logos/logo.png" alt="Logo" class="h-9 w-auto object-contain">
                <div>
                  <h1 class="text-sm font-black text-[#123e1b] tracking-tight">GALERÍA HIPERMARKET</h1>
                  <p class="text-[9px] font-bold text-gray-500 uppercase">Departamento de Costos y Producción</p>
                </div>
              </div>
              <div class="text-right">
                <span class="inline-block bg-[#e8f5e9] text-[#123e1b] border border-[#a7f3d0] text-[9px] px-2 py-0.5 rounded-full font-extrabold uppercase">Ficha Técnica de Producción</span>
                <p class="text-[9px] text-gray-500 mt-0.5 font-semibold">Fecha: ${receta.fecha || obtenerFechaHoraActual()}</p>
              </div>
            </div>

            <div class="mb-2">
              <h2 class="text-lg font-black text-gray-900 tracking-tight mb-2 uppercase">${limpiarNombreBase(receta.nombre)}</h2>
              <div class="grid grid-cols-5 gap-2 bg-gray-50 p-2 rounded-lg border border-gray-200">
                <div>
                  <span class="block text-[8px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">CATEGORÍA</span>
                  <span class="font-extrabold text-gray-900 text-[11px]">${receta.categoria}</span>
                </div>
                <div>
                  <span class="block text-[8px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">RENDIMIENTO</span>
                  <span class="font-extrabold text-gray-900 text-[11px]">${rendimientoStr}</span>
                </div>
                <div>
                  <span class="block text-[8px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">COSTO UNITARIO</span>
                  <span class="font-extrabold text-[#123e1b] text-[11px]">$${parseFloat(receta.costoUnitario || 0).toFixed(4)}</span>
                </div>
                <div>
                  <span class="block text-[8px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">FACTOR / UTILIDAD</span>
                  <span class="font-extrabold text-blue-600 text-[11px]">${parseFloat(receta.factor || 1.5).toFixed(2)}x</span>
                </div>
                <div>
                  <span class="block text-[8px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">PVP SUGERIDO</span>
                  <span class="font-extrabold text-orange-600 text-[11px]">$${parseFloat(receta.pvp || 0).toFixed(2)}</span>
                </div>
              </div>
              ${mermaInfoHtml}
            </div>

            <div class="mb-2">
              <h3 class="font-extrabold text-gray-600 text-[10px] uppercase tracking-wider mb-1">COMPOSICIÓN DE INGREDIENTES / SUB-RECETAS</h3>
              <div class="border border-gray-300 rounded-lg overflow-hidden">
                <table class="w-full text-[11px] text-left">
                  <thead class="bg-[#e8f5e9] text-[#123e1b] font-extrabold uppercase border-b border-gray-300">
                    <tr>
                      <th class="px-2 py-1 w-2/5">Ingrediente / Base</th>
                      <th class="px-2 py-1 text-center">Cant. Bruta</th>
                      <th class="px-2 py-1 text-right">P. Venta Usado ($)</th>
                      <th class="px-2 py-1 text-right">Costo Total ($)</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filasIngredientesHtml}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <script src="assets/js/modules/impresion/imprimir.js" data-espera="300"></script>
        </body>
        </html>
      `;

      const ventana = window.open('', '_blank', 'width=950,height=800');
      ventana.document.open();
      ventana.document.write(htmlContenido);
      ventana.document.close();
    }

    // ===== LÓGICA DEL MODAL DE LOGIN =====
    (function () {
      const KEY_MAIL = 'hipergalerias_login_email';
      const SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
      const EYE = SVG + '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
      const EYE_OFF = SVG + '<path d="M17.94 17.94A10.9 10.9 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 4.06-5.06M9.9 4.24A10.9 10.9 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="m2 2 20 20"/></svg>';
      const $ = id => document.getElementById(id);

      function limpiarError() {
        $('loginError').style.display = 'none';
        $('loginEmail').classList.remove('invalid');
        $('loginPassword').classList.remove('invalid');
      }
      function mostrarError(msg) {
        const box = $('loginError');
        box.innerHTML = '<span aria-hidden="true">⚠️</span><span>' + escaparHtml(msg) + '</span>';
        box.style.display = 'flex';
        $('loginEmail').classList.add('invalid');
        $('loginPassword').classList.add('invalid');
        const card = $('loginCard');
        card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
        card.addEventListener('animationend', () => card.classList.remove('shake'), { once: true });
      }
      function restaurarBoton() {
        const b = $('btnSubmitLogin');
        b.disabled = false; b.textContent = 'Ingresar';
      }

      window.alternarPassword = function () {
        const input = $('loginPassword'), btn = $('pwToggle');
        const oculto = input.type === 'password';
        input.type = oculto ? 'text' : 'password';
        btn.innerHTML = oculto ? EYE_OFF : EYE;
        btn.setAttribute('aria-label', oculto ? 'Ocultar contraseña' : 'Mostrar contraseña');
      };

      window.abrirModalLogin = function () {
        $('loginModal').classList.add('active');
        document.body.style.overflow = 'hidden';
        limpiarError();
        const em = $('loginEmail');
        try {
          const g = localStorage.getItem(KEY_MAIL);
          if (g && !em.value) { em.value = g; $('loginRemember').checked = true; }
        } catch (e) { }
        setTimeout(() => (em.value ? $('loginPassword') : em).focus(), 350);
      };

      window.ejecutarLogin = async function (e) {
        e.preventDefault();
        const email = $('loginEmail').value.trim();
        const password = $('loginPassword').value;
        const btn = $('btnSubmitLogin');
        limpiarError();
        btn.disabled = true;
        btn.innerHTML = '<span class="btn-spin"></span>Verificando…';

        if (typeof supabaseClient === 'undefined') {
          restaurarBoton();
          mostrarError("No se encontró la configuración de Supabase en 'conexion.js'.");
          return;
        }
        let error = null;
        try { error = (await supabaseClient.auth.signInWithPassword({ email, password })).error; }
        catch (err) { error = err; }
        restaurarBoton();

        if (error) {
          mostrarError(error.message === 'Invalid login credentials'
            ? 'Credenciales incorrectas. Revisa tu correo y contraseña e inténtalo de nuevo.'
            : (error.message || 'No se pudo iniciar sesión. Revisa tu conexión.'));
          $('loginPassword').focus(); $('loginPassword').select();
        } else {
          try { if ($('loginRemember').checked) localStorage.setItem(KEY_MAIL, email); else localStorage.removeItem(KEY_MAIL); } catch (err) { }
          cerrarModalLogin();
          $('loginForm').reset();
          if ($('loginPassword').type === 'text') alternarPassword();
        }
      };

      const pass = $('loginPassword');
      const caps = e => $('capsHint').classList.toggle('show', !!(e.getModifierState && e.getModifierState('CapsLock')));
      pass.addEventListener('keydown', caps); pass.addEventListener('keyup', caps);
      pass.addEventListener('blur', () => $('capsHint').classList.remove('show'));
      ['loginEmail', 'loginPassword'].forEach(id => $(id).addEventListener('input', () => $(id).classList.remove('invalid')));
    })();
