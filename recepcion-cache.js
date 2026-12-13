// Sólo se guarda una instantánea confirmada por el servidor. Una edición local
// nunca avanza el cursor: podría dejar fuera cambios simultáneos de otro equipo.
const recepcionCache = (() => {
    const MAX_EDAD = 24 * 3600 * 1000;
    const TAM_PAGINA = 5000;

    function almacenar(modo, operacion, nombre = 'hg-recepcion') {
        return new Promise((resolve, reject) => {
            const apertura = indexedDB.open(nombre, 1);
            apertura.onupgradeneeded = () => apertura.result.createObjectStore('catalogos');
            apertura.onerror = () => reject(apertura.error);
            apertura.onblocked = () => reject(new Error('IndexedDB bloqueada'));
            apertura.onsuccess = () => {
                const db = apertura.result;
                try {
                    const tx = db.transaction('catalogos', modo);
                    const solicitud = operacion(tx.objectStore('catalogos'));
                    tx.oncomplete = () => resolve(solicitud.result);
                    tx.onabort = () => reject(tx.error || new Error('Transacción cancelada'));
                } catch (error) { reject(error); }
                finally { db.close(); }
            };
        });
    }

    async function paginas(client, desde) {
        const filas = [];
        let total;
        do {
            let q = client.from('recepcion_fechas').select('*', filas.length ? {} : { count: 'exact' });
            if (desde) q = q.gte('updated_at', desde);
            const { data, error, count } = await q.order('id', { ascending: false })
                .range(filas.length, filas.length + TAM_PAGINA - 1);
            if (error) throw error;
            if (!filas.length) total = count;
            if (!Number.isInteger(total) || !Array.isArray(data) || (!data.length && filas.length < total)) {
                throw new Error('No se pudo verificar la descarga de recepción');
            }
            filas.push(...data);
        } while (filas.length < total);
        if (new Set(filas.map(r => String(r.id))).size !== total || filas.length !== total) {
            throw new Error('La recepción cambió durante la descarga. Reintenta.');
        }
        return filas;
    }

    async function cargar(client, clave, forzar, vigente) {
        let base;
        if (!forzar) {
            try { base = await almacenar('readonly', s => s.get(clave)); }
            catch (e) { console.warn('Recepción sin caché local:', e); }
        }
        if (!vigente()) return;
        if (Array.isArray(base?.filas) && Number.isFinite(base.cursor) &&
            base.fecha <= Date.now() && Date.now() - base.fecha < MAX_EDAD) {
            // Solapar el cursor para cambios con la misma marca o confirmados tarde.
            const desde = new Date(base.cursor - 60000).toISOString();
            const cambios = await paginas(client, desde);
            const { count, error } = await client.from('recepcion_fechas').select('id', { head: true, count: 'exact' });
            if (error) throw error;
            const mapa = new Map(base.filas.map(r => [String(r.id), r]));
            cambios.forEach(r => mapa.set(String(r.id), r));
            // Una baja también se detecta si hubo simultáneamente un alta.
            if (mapa.size === count) return [...mapa.values()].sort((a, b) => b.id - a.id);
        }
        if (!vigente()) return;
        const filas = await paginas(client);
        const cursor = filas.reduce((max, r) => Math.max(max, Date.parse(r.updated_at)), -Infinity);
        if (vigente() && Number.isFinite(cursor)) {
            try { await almacenar('readwrite', s => s.put({ filas, cursor, fecha: Date.now() }, clave)); }
            catch (e) { console.warn('Recepción: no se pudo guardar la copia local:', e); }
        }
        return filas;
    }

    function borrar(clave) {
        return almacenar('readwrite', s => s.delete(clave)).catch(e => console.warn('Caché de recepción:', e));
    }
    return { cargar, borrar, almacenar };
})();
