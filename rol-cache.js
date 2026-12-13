/* Cache compartida del rol del usuario para reducir consultas a Supabase. */
(function () {
  'use strict';
  // La portada y las rutas directas comparten la misma matriz de acceso.
  const operaciones = Object.freeze(['admin', 'recepcion', 'compras']);
  window.hgRolesModulo = Object.freeze({
    recepcion: operaciones,
    descuentos: Object.freeze([...operaciones, 'rrhh']),
    recetas: Object.freeze(['admin', 'recepcion', 'rrhh'])
  });

  var KEY = 'hg_rol_cache_v1';
  var TTL = 5 * 60 * 1000;
  var inflight = null;

  function obtenerCliente(opts) {
    if (opts && opts.client) return opts.client;
    try {
      if (typeof supabaseClient !== 'undefined' && supabaseClient) return supabaseClient;
    } catch (e) {}
    try {
      if (typeof window !== 'undefined' && window.supabaseClient) return window.supabaseClient;
    } catch (e) {}
    try {
      if (typeof sb !== 'undefined' && sb) return sb;
    } catch (e) {}
    return null;
  }

  function leer(userId) {
    try {
      var raw = sessionStorage.getItem(KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (!obj || obj.id !== userId) return null;
      if (!obj.ts || Date.now() - obj.ts > TTL) return null;
      return obj.rol || null;
    } catch (e) {
      return null;
    }
  }

  function guardar(userId, rol) {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ id: userId, rol: rol, ts: Date.now() }));
    } catch (e) {}
  }

  window.hgLimpiarRolCache = function () {
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    inflight = null;
  };

  window.hgRolActual = async function (session, opts) {
    var user = session && session.user ? session.user : session;
    if (!user || !user.id) return 'empleado';

    var cacheado = leer(user.id);
    if (cacheado) return cacheado;

    if (inflight && inflight.id === user.id) return inflight.promise;

    var db = obtenerCliente(opts);
    if (!db) return 'empleado';

    var promesa = (async function () {
      try {
        var res = await db.from('perfiles').select('rol').eq('id', user.id).maybeSingle();
        if (res.error) throw res.error;
        var rol = (res.data && res.data.rol) || 'empleado';
        guardar(user.id, rol);
        return rol;
      } catch (e) {
        console.warn('No se pudo verificar el rol en perfiles:', e);
        return 'empleado';
      } finally {
        if (inflight && inflight.id === user.id) inflight = null;
      }
    })();

    inflight = { id: user.id, promise: promesa };
    return promesa;
  };

  function engancharAuth() {
    try {
      var db = obtenerCliente();
      if (!db || !db.auth || typeof db.auth.onAuthStateChange !== 'function') return;
      db.auth.onAuthStateChange(function (event) {
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
          window.hgLimpiarRolCache();
        }
      });
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', engancharAuth);
  } else {
    engancharAuth();
  }
})();
