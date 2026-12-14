-- Ejecutar una vez en Supabase antes de publicar la web. No elimina datos.
begin;
set local lock_timeout = '4s';
create unique index if not exists historial_un_pago_por_nomina
on public.historial_descuentos (nomina_pago, btrim(cedula))
where nomina_pago is not null and anulado is not true;

create or replace function public.aplicar_descuento_nomina(p_pago date, p_cedula text, p_detalle jsonb,
    p_monto numeric, p_nombre text, p_cargo text) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
    fila public.descuento_empleados%rowtype;
    item jsonb;
    abono numeric;
    pendiente numeric;
    suma numeric := 0;
    saldo numeric;
    recibo uuid;
begin
    if auth.uid() is null or not public.tiene_rol(array['admin','compras','recepcion','rrhh']) then
        raise exception 'Sin permiso para descontar';
    end if;
    if p_pago is null or nullif(btrim(p_cedula),'') is null or not (p_monto > 0 and p_monto < 'Infinity'::numeric)
       or p_monto is null or jsonb_typeof(p_detalle) is distinct from 'array' then raise exception 'Descuento inválido'; end if;
    perform pg_advisory_xact_lock(hashtextextended('nomina:'||btrim(p_cedula),0));
    if exists(select from public.historial_descuentos where nomina_pago=p_pago and btrim(cedula)=btrim(p_cedula) and anulado is not true)
    then raise exception 'Ya se descontó en esta nómina' using errcode='23505'; end if;
    if jsonb_array_length(p_detalle) <> (select count(distinct (value->>'id')::bigint) from jsonb_array_elements(p_detalle))
    then raise exception 'Detalle duplicado'; end if;
    for item in select value from jsonb_array_elements(p_detalle) order by (value->>'id')::bigint loop
        select * into strict fila from public.descuento_empleados where id=(item->>'id')::bigint and btrim(cedula)=btrim(p_cedula) for update;
        abono := (item->>'monto')::numeric;
        pendiente := round(coalesce(fila.saldo_pendiente,fila.total_deuda-coalesce(fila.monto_abonado,0)),2);
        if abono is null or abono<=0 or abono<>round(abono,2) or pendiente is null or abono>pendiente
           or round(coalesce(fila.monto_abonado,0),2) is distinct from (item->>'antes')::numeric
           or pendiente is distinct from (item->>'saldo')::numeric then raise exception 'Saldo modificado. Actualiza la cuenta.'; end if;
        update public.descuento_empleados set monto_abonado=coalesce(monto_abonado,0)+abono,
            saldo_pendiente=pendiente-abono where id=fila.id;
        if not found then raise exception 'No se pudo actualizar el saldo'; end if;
        suma := suma + abono;
    end loop;
    if suma <> p_monto then raise exception 'El detalle no cuadra con el total'; end if;
    select sum(coalesce(saldo_pendiente,total_deuda-coalesce(monto_abonado,0))) into saldo
        from public.descuento_empleados where btrim(cedula)=btrim(p_cedula);
    insert into public.historial_descuentos(cedula,nombre_empleado,cargo,nomina_pago,monto_total,saldo_despues,detalle,usuario_email,usuario_nombre,anulado)
    values(btrim(p_cedula),p_nombre,p_cargo,p_pago,suma,saldo,p_detalle,auth.jwt()->>'email',
        coalesce((select nombre_visible from public.perfiles where id=auth.uid()),split_part(auth.jwt()->>'email','@',1)),false)
    returning id into recibo;
    return recibo;
end $$;
revoke execute on function public.aplicar_descuento_nomina(date,text,jsonb,numeric,text,text) from public,anon;
grant execute on function public.aplicar_descuento_nomina(date,text,jsonb,numeric,text,text) to authenticated;

-- Nueva orden manual con copia exacta del trabajo confirmado. Jamás reabrir la solicitud.
create or replace function public.impresion_reimprimir_solicitud(p_solicitud_id uuid,p_clave_operacion uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
    original public.impresion_trabajos%rowtype;
    previo public.impresion_trabajos%rowtype;
    nuevo uuid;
    referencia jsonb;
begin
    if auth.uid() is null or not public.tiene_rol(array['admin','supervisor']) then raise exception 'Sin permiso'; end if;
    if p_clave_operacion is null or p_solicitud_id is null then raise exception 'Solicitud inválida'; end if;
    perform pg_advisory_xact_lock(hashtextextended('reimpresion:'||p_solicitud_id::text,0));
    select t.* into strict original from public.impresion_trabajos t
        join public.impresion_solicitudes s on s.id=t.solicitud_id
        join public.impresion_dispositivos d on d.id=t.dispositivo_id
        where s.id=p_solicitud_id and s.estado='impresa' and t.estado='confirmado'
          and d.codigo='POS80-INVENTARIO' and d.habilitado for share of d,s,t;
    referencia := jsonb_build_object('reimpresion_de',original.id,'solicitud_original',p_solicitud_id);
    select * into previo from public.impresion_trabajos where clave_operacion=p_clave_operacion;
    if found then
        if previo.autorizado_por=auth.uid() and previo.parametros_operacion=referencia then return previo.id; end if;
        raise exception 'Clave de operación en uso';
    end if;
    if exists(select from public.impresion_trabajos where parametros_operacion=referencia
        and estado in ('en_cola','procesando','enviado_controlador','incierto')) then raise exception 'Ya hay una reimpresión en curso o por revisar'; end if;
    insert into public.impresion_trabajos(clave_operacion,dispositivo_id,autorizado_por,origen,estado,orden_impresion,total_productos,total_copias,parametros_operacion)
    values(p_clave_operacion,original.dispositivo_id,auth.uid(),'manual','en_cola',original.orden_impresion,original.total_productos,original.total_copias,referencia)
    returning id into nuevo;
    insert into public.impresion_trabajos_detalle(trabajo_id,codigo_producto,codigo_barras,nombre_producto,presentacion,precio_usd,precio_bs,tasa,copias,posicion)
    select nuevo,codigo_producto,codigo_barras,nombre_producto,presentacion,precio_usd,precio_bs,tasa,copias,posicion
        from public.impresion_trabajos_detalle where trabajo_id=original.id order by posicion;
    if (select count(*)<>original.total_productos or sum(copias)<>original.total_copias from public.impresion_trabajos_detalle where trabajo_id=nuevo)
    then raise exception 'Detalle original incompleto'; end if;
    return nuevo;
end $$;
revoke execute on function public.impresion_reimprimir_solicitud(uuid,uuid) from public,anon;
grant execute on function public.impresion_reimprimir_solicitud(uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
