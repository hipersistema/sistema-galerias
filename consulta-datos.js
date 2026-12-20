// Sin almacenamiento persistente: la sesión es la dueña de listas y esperas.
window.hgConsultaDatos = (() => {
    const pagina = 20;
    const campos = 'id,numero_tarea,titulo,descripcion,tipo,prioridad,estado,creado_por,asignado_a,codigo_producto,nombre_producto,observaciones,creado_en,actualizado_en,fecha_limite,reportado_en,completado_en';
    async function resultado(q) {
        const r = await q;
        if (r.error) throw r.error;
        return r;
    }

    // Durante el despliegue puede seguir activa la versión anterior del esquema.
    async function leerTareas(consulta) {
        try {
            return await resultado(consulta(campos));
        } catch (error) {
            if (error.code !== '42703' || !error.message?.includes('numero_tarea')) throw error;
            return resultado(consulta(campos.replace('numero_tarea,', '')));
        }
    }

    function pendientes(q, uid) {
        // Para quien reportó ya es historial; para quien verifica sigue pendiente.
        return q.or(`estado.in.(pendiente,en_proceso),and(estado.eq.por_verificar,asignado_a.neq.${uid})`);
    }
    function terminadas(q, uid, todas) {
        const fin = 'estado.in.(completada,cancelada)';
        const reporte = `estado.eq.por_verificar,asignado_a.eq.${uid}`;
        if (todas) return q.or(`${fin},and(${reporte})`);
        const desde = new Date(Date.now() - 7 * 86400000).toISOString();
        const reciente = campo => `or(${campo}.gte.${desde},and(${campo}.is.null,actualizado_en.gte.${desde}))`;
        return q.or(`and(${fin},${reciente('completado_en')}),and(${reporte},${reciente('reportado_en')})`);
    }
    async function activas(db, uid, anteriores, ids) {
        const mapa = new Map(anteriores.map(x => [x.id, x]));
        let buscar = ids;
        if (!ids) {
            const indice = new Map();
            const completas = !anteriores.length;
            for (let i = 0; ; i += 500) {
                const pagina = columnas => pendientes(db.from('tareas').select(columnas), uid).order('id').range(i, i + 499);
                const {data} = completas ? await leerTareas(pagina) : await resultado(pagina('id,actualizado_en,estado'));
                for (const x of data) indice.set(x.id, x);
                if (data.length < 500) break;
            }
            if (completas) return [...indice.values()];
            for (const id of mapa.keys()) if (!indice.has(id)) mapa.delete(id);
            buscar = [...indice.values()].filter(x => mapa.get(x.id)?.actualizado_en !== x.actualizado_en ||
                mapa.get(x.id)?.estado !== x.estado).map(x => x.id);
        }
        for (let i = 0; i < buscar.length; i += 50) {
            const lote = buscar.slice(i, i + 50);
            const {data} = await leerTareas(columnas => pendientes(db.from('tareas').select(columnas), uid).in('id', lote));
            for (const id of lote) mapa.delete(id);
            for (const x of data) mapa.set(x.id, x);
        }
        return [...mapa.values()].sort((a,b) => a.id.localeCompare(b.id));
    }
    async function historial(db, uid, todas, numero) {
        return leerTareas(columnas => terminadas(db.from('tareas').select(columnas, {count:'exact'}), uid, todas).order('actualizado_en',{ascending:false})
            .order('id').range(numero * pagina, (numero+1) * pagina - 1));
    }
    async function contarRecientes(db, uid) {
        const q = db.from('tareas').select('id', {count:'exact',head:true});
        return (await resultado(terminadas(q,uid,false))).count;
    }
    function escaner(db, uid) {
        let conectado=false, cerrado=false, canal;
        const esperas=new Map(), anticipadas=new Map();
        function recibir({new:fila}) {
            if(cerrado || fila?.user_id!==uid || !fila.id || !fila.estado || fila.estado==='pendiente')return;
            const espera=esperas.get(fila.id);
            if(espera)espera(fila.estado);
            else {
                // El UPDATE puede adelantarse a la respuesta HTTP del INSERT.
                anticipadas.set(fila.id,fila.estado);
                if(anticipadas.size>16)anticipadas.delete(anticipadas.keys().next().value);
            }
        }
        try {
            canal=db.channel('escaner-'+uid);
            canal.on('postgres_changes',{event:'UPDATE',schema:'public',table:'consulta_solicitudes',filter:'user_id=eq.'+uid},recibir)
                .subscribe(estado=>{conectado=estado==='SUBSCRIBED';});
        }catch(_){conectado=false;}
        function cerrar(){
            cerrado=true;anticipadas.clear();
            for(const resolver of esperas.values())resolver(null);
            esperas.clear();
            if(canal)db.removeChannel(canal);
        }
        async function pedir(codigo, vigente, limite=15100){
            const verificar=()=>{if(cerrado||!vigente())throw Error('Sesión finalizada');};
            verificar();
            const {data:{id}}=await resultado(db.from('consulta_solicitudes').insert({codigo}).select('id').single());
            verificar();
            let estado=anticipadas.get(id), despertar;
            anticipadas.delete(id);
            esperas.set(id,valor=>{estado=valor;despertar?.();});
            const fin=Date.now()+limite;
            let intentos=0;
            try{
                while(!estado && Date.now()<fin){
                    const ms=conectado?(intentos?3000:1800):(intentos<3?500:1000);
                    await new Promise(resolve=>{
                        const timer=setTimeout(resolve,Math.min(ms,fin-Date.now()));
                        despertar=()=>{clearTimeout(timer);resolve();};
                    });
                    verificar();
                    if(estado)break;
                    intentos++;
                    const q=await db.from('consulta_solicitudes').select('estado').eq('id',id).single();
                    verificar();
                    if(!estado&&q.error&&q.status!==0)throw q.error;
                    if(!estado&&q.data?.estado!=='pendiente')estado=q.data?.estado;
                }
                if(estado!=='lista')return {estado:estado||'timeout'};
                const {data}=await resultado(db.from('consulta_respuestas').select('datos').eq('solicitud_id',id).single());
                verificar();
                if(!data?.datos)throw Error('Ficha no disponible');
                return {estado,datos:data.datos,solicitudId:id};
            }finally{esperas.delete(id);}
        }
        return {pedir,cerrar};
    }
    return { pagina, activas, historial, contarRecientes, escaner };
})();
