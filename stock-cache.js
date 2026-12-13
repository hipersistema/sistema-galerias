// Instantánea por proyecto/usuario. El cursor es el inicio del ciclo MySQL
// confirmado, no la hora del navegador ni el último cambio de un solo artículo.
const stockCache = (() => {
    const TTL = 300000;
    const dia = 86400000;
    const campos = 'item_id,warehouse_id,almacen,cantidad';
    const id = f => JSON.stringify([f.item_id, f.warehouse_id]);
    const guardar = (modo, operacion) => recepcionCache.almacenar(modo, operacion, 'hg-stock');
    const vigente = t => Number.isFinite(t) && t <= Date.now() && Date.now() - t < TTL;

    async function marca(db) {
        const { data, error } = await db.from('stock_sync').select('ultima_sync').eq('id', 1).maybeSingle();
        if (error) throw error;
        const t = Date.parse(data?.ultima_sync);
        if (!Number.isFinite(t)) throw Error('Sin sincronización de stock confirmada');
        return t;
    }

    async function leer(db, desde, progreso, codigos) {
        const mapa = new Map();
        let total;
        do {
            let q = db.from('stock_real').select(campos, mapa.size ? {} : { count: 'exact' });
            if (codigos) q = q.in('item_id', codigos);
            if (desde) q = q.gte('updated_at', new Date(desde).toISOString());
            const {data, error, count} = await q.order('item_id').order('warehouse_id')
                .range(mapa.size, mapa.size + 4999);
            if (error) throw error;
            if (!mapa.size) total = count;
            if (!Number.isInteger(total) || !data || (!data.length && mapa.size < total)) throw Error('Faltan páginas de stock');
            const anterior = mapa.size;
            for (const fila of data) mapa.set(id(fila), fila);
            if (mapa.size !== anterior + data.length || mapa.size > total) throw Error('El stock cambió durante la lectura');
            progreso?.(mapa.size, total);
        } while (mapa.size < total);
        return mapa;
    }

    async function cargar(db, clave, forzar, activa, progreso, obtenerMarca = () => marca(db)) {
        let base;
        try { base = await guardar('readonly', s => s.get(clave)); }
        catch (e) { console.warn('Stock sin IndexedDB:', e); }
        if (!activa()) throw Error('Sesión finalizada');
        if (!Array.isArray(base?.filas) || !(base.fecha <= base.sync && base.sync <= Date.now()) ||
            Date.now() - base.fecha >= dia) base = null;
        if (!forzar && vigente(base?.sync)) return base;
        const sync = await obtenerMarca();
        if (!vigente(sync)) throw Error('Stock desactualizado. Espera a que Posline termine la sincronización.');
        let filas;
        if (base && base.sync <= sync) {
            const cambios = await leer(db, base.sync, progreso);
            const { count, error } = await db.from('stock_real').select('item_id', { head:true, count:'exact' });
            if (error) throw error;
            const mapa = new Map(base.filas.map(f => [id(f), f]));
            cambios.forEach((f, k) => mapa.set(k, f));
            // Una baja (también con alta simultánea) deja una clave sobrante.
            if (mapa.size === count) filas = [...mapa.values()];
        }
        const fecha = filas ? base.fecha : sync;
        if (!filas) filas = [...(await leer(db, null, progreso)).values()];
        if (!activa() || !vigente(sync)) throw Error('La sesión o el stock vencieron durante la descarga');
        const copia = { filas, sync, fecha };
        try { await guardar('readwrite', s => s.put(copia, clave)); }
        catch (e) { console.warn('No se guardó el stock local:', e); }
        return copia;
    }

    function aplicar(copia, lista, cache) {
        const grupos = new Map();
        for (const item of lista) {
            const c = codigoStock(item);
            if (c) grupos.set(c, []);
        }
        for (const f of copia.filas) grupos.get(f.item_id)?.push({warehouseID:f.warehouse_id, almacen:f.almacen, cantidad:f.cantidad});
        grupos.forEach((inv,c) => {
            if (cache.get(c)?.vivo && cache.get(c).t > copia.sync) return;
            inv.sort((a,b) => String(a.warehouseID).localeCompare(String(b.warehouseID)));
            cache.set(c,{ inv, t:copia.sync });
        });
    }
    function borrar(clave) {
        return guardar('readwrite', s => s.delete(clave)).catch(e => console.warn('Caché de stock:', e));
    }
    async function parcial(db, codigos, sync) {
        const filas = await leer(db, null, null, codigos);
        if (!vigente(sync)) throw Error('El stock venció durante la consulta');
        return { filas: [...filas.values()], sync };
    }
    return { cargar, parcial, aplicar, vigente, marca, borrar, TTL };
})();
