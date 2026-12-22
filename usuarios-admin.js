/* usuarios-admin.js — Gestión de usuarios desde el menú de usuario.
   Se carga después de conexion.js. Solo muestra la opción si perfiles.rol === 'admin'.
   La seguridad real está en la Edge Function 'admin-usuarios'. */
(function () {
  'use strict';

  const FN = 'admin-usuarios';
  const ROLES = [
    { v: 'supervisor', t: 'Supervisor de piso' },
    { v: 'pasillero', t: 'Pasillero', base: 'empleado' },
    { v: 'jefe_almacen', t: 'Supervisor de almacén', base: 'empleado' },
    { v: 'almacen', t: 'Almacenista', base: 'empleado' },
    { v: 'supervisora_caja', t: 'Supervisora de Caja', base: 'empleado' },
    { v: 'asist_farmacia', t: 'Asist.Farmacia', base: 'empleado' },
    { v: 'seguridad', t: 'Seguridad', base: 'empleado' },
    { v: 'cajera', t: 'Cajera', base: 'empleado' },
    { v: 'promotora', t: 'Promotora', base: 'empleado' },
    { v: 'vendedora', t: 'Vendedora', base: 'empleado' },
    { v: 'empleado', t: 'Empleado' },
    { v: 'compras', t: 'Compras' },
    { v: 'recepcion', t: 'Recepción' },
    { v: 'rrhh', t: 'RRHH' },
    { v: 'admin', t: 'Administrador' },
    { v: 'sistemas', t: 'Sistemas', base: 'admin' },
  ];
  const ordenRol = new Map(ROLES.map(({v},i)=>[v,i]));
  const ROL_TEXTO = Object.fromEntries(ROLES.map((r) => [r.v, r.t]));
  const MODULOS_POR_ROL = {
    admin: 'Consulta, Recepción, Recetas, Proveedores, Descuentos, Auditoría',
    compras: 'Consulta, Recepción, Proveedores, Descuentos',
    recepcion: 'Consulta, Recepción, Recetas, Proveedores, Descuentos',
    rrhh: 'Recetas y Costos, Descuentos',
    supervisor: 'Consulta',
    empleado: 'Consulta',
  };

  let esAdmin = false;
  let miId = null;
  let modal = null;
  let usuarios = [];
  let esSistemas = false;
  let editId = null;
  let cargando = false;
  let scrollPrevio = '';

  const css = `
.hu-ov{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:16px;overflow-y:auto;background:rgba(8,20,12,.55);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);opacity:0;pointer-events:none;transition:opacity .22s}
.hu-ov.on{opacity:1;pointer-events:auto}
.hu-card{position:relative;width:100%;max-width:760px;max-height:calc(100dvh - 32px);display:flex;flex-direction:column;background:#fff;color:#1f2937;border:1px solid #e2e8f0;border-radius:20px;box-shadow:0 30px 60px -15px rgba(0,0,0,.45);overflow:hidden;transform:translateY(14px) scale(.98);transition:transform .28s cubic-bezier(.22,.8,.3,1);font-family:'Inter',system-ui,sans-serif}
.hu-ov.on .hu-card{transform:none}
.hu-card:before{content:"";position:absolute;left:0;right:0;top:0;height:4px;background:linear-gradient(90deg,#22a24f,#f5b000,#22a24f);z-index:2}
.hu-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:22px 24px 16px;border-bottom:1px solid #eef2f5}
.hu-head h3{margin:0;font-size:1.22rem;font-weight:800;letter-spacing:-.02em;color:inherit}
.hu-head p{margin:4px 0 0;font-size:.82rem;color:#64748b}
.hu-x{width:36px;height:36px;flex:none;display:grid;place-items:center;border:0;border-radius:10px;background:transparent;color:#64748b;font-size:1.4rem;line-height:1;cursor:pointer}
.hu-x:hover{background:#eef2f5;color:#1f2937}
.hu-body{padding:18px 24px 24px;overflow-y:auto}
.hu-toolbar{display:flex;gap:10px;align-items:center;margin-bottom:14px;flex-wrap:wrap}
.hu-search{flex:1 1 220px;min-width:0}
.hu-search input{width:100%;padding:11px 14px;font:inherit;font-size:.9rem;color:inherit;background:#f4f6f8;border:1px solid #e2e8f0;border-radius:11px}
.hu-search input:focus{outline:none;border-color:#22a24f;box-shadow:0 0 0 4px rgba(34,162,79,.18)}
.hu-btn{padding:11px 18px;border:0;border-radius:11px;font:inherit;font-weight:700;font-size:.86rem;cursor:pointer;transition:transform .15s,background .2s}
.hu-btn:active{transform:scale(.98)}
.hu-btn:disabled{opacity:.6;cursor:wait}
.hu-btn.primary{background:linear-gradient(135deg,#22a24f,#14532d);color:#fff;box-shadow:0 10px 20px -12px rgba(20,83,45,.7)}
.hu-btn.primary:hover{background:linear-gradient(135deg,#22a24f,#1b7a3a)}
.hu-btn.ghost{background:transparent;border:1px solid #e2e8f0;color:inherit}
.hu-btn.ghost:hover{background:#f4f6f8}
.hu-msg{display:none;margin:0 0 12px;padding:10px 12px;font-size:.82rem;font-weight:600;line-height:1.35;border-radius:10px}
.hu-msg.err{display:block;color:#b91c1c;background:#fef2f2;border:1px solid #fecaca}
.hu-msg.ok{display:block;color:#166534;background:#f0fdf4;border:1px solid #bbf7d0}
.hu-list{display:flex;flex-direction:column;gap:8px}
.hu-row{display:flex;align-items:center;gap:12px;padding:11px 13px;background:#fbfdfc;border:1px solid #e7edf1;border-radius:13px}
.hu-av{flex:none;width:40px;height:40px;display:grid;place-items:center;border-radius:50%;color:#fff;font-weight:800;font-size:.95rem;background:hsl(var(--h,145) 52% 40%)}
.hu-info{flex:1;min-width:0}
.hu-info strong{display:block;font-size:.93rem;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hu-info small{display:block;font-size:.77rem;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hu-role{flex:none;font-size:.68rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:4px 9px;border-radius:999px;white-space:nowrap}
.hu-role.r-admin{background:#dcfce7;color:#166534}
.hu-role.r-compras{background:#e0f2fe;color:#075985}
.hu-role.r-recepcion{background:#ede9fe;color:#5b21b6}
.hu-role.r-rrhh{background:#fef3c7;color:#92400e}
.hu-role.r-supervisor{background:#e0f2fe;color:#075985}
.hu-role.r-empleado{background:#f1f5f9;color:#475569}
.hu-last{flex:none;min-width:92px;text-align:right;font-size:.72rem;color:#64748b;white-space:nowrap}
.hu-gear{flex:none;width:38px;height:38px;display:grid;place-items:center;border:1px solid #e2e8f0;border-radius:10px;background:#fff;color:#475569;font-size:1rem;cursor:pointer}
.hu-gear:hover{border-color:#22a24f;color:#166534;background:#f0fdf4}
.hu-empty{padding:28px 16px;text-align:center;font-size:.9rem;color:#64748b}
.hu-form{display:flex;flex-direction:column;gap:14px}
.hu-form[hidden],#huVistaLista[hidden]{display:none}
.hu-back{align-self:flex-start;padding:0 0 2px;border:0;background:transparent;color:#16803c;font:inherit;font-size:.84rem;font-weight:700;cursor:pointer}
.hu-back:hover{text-decoration:underline}
.hu-field label{display:block;margin-bottom:6px;font-size:.78rem;font-weight:700;color:#334155}
.hu-field input,.hu-field select{width:100%;padding:12px 14px;font:inherit;font-size:.92rem;color:inherit;background:#f4f6f8;border:1px solid #e2e8f0;border-radius:11px}
.hu-field input:focus,.hu-field select:focus{outline:none;border-color:#22a24f;box-shadow:0 0 0 4px rgba(34,162,79,.18)}
.hu-field select:disabled{opacity:.65;cursor:not-allowed}
@media(max-width:480px){.hu-row{gap:6px;padding-inline:6px}.hu-row .hu-role{max-width:30%;white-space:normal;text-align:center}.hu-row .hu-av{display:none}}
.hu-pw{position:relative}
.hu-pw input{padding-right:46px}
.hu-eye{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:34px;height:34px;display:grid;place-items:center;border:0;background:transparent;border-radius:8px;cursor:pointer;font-size:1rem;color:#64748b}
.hu-eye:hover{background:rgba(34,162,79,.12)}
.hu-note{margin:7px 0 0;font-size:.74rem;color:#64748b}
.hu-acciones{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin-top:4px}
#huEliminar{margin-right:auto;color:#b42318;background:transparent;border:1px solid currentColor}
#huBaja{margin:auto;width:min(420px,calc(100% - 28px));max-height:90dvh;box-sizing:border-box;padding:22px;border:1px solid #dce6df;border-radius:16px;background:#fff;color:#1f2937;font:400 16px/1.4 'Inter',system-ui,sans-serif}
#huBaja form{margin:0}
#huBaja .hu-btn{min-height:44px}
#huBaja::backdrop{background:rgba(4,15,9,.66)}
#huBaja h3{margin:0;font-size:1.18rem}
#huBaja p{margin:10px 0 16px;font-size:.9rem;line-height:1.5;overflow-wrap:anywhere}
#huBaja #huCuenta{display:block;overflow-wrap:anywhere}
#huBaja input{box-sizing:border-box}
#huBaja .hu-acciones{margin-top:18px}
#huBaja .hu-msg{margin:12px 0 0}
#huConfirmarBaja{background:#b42318;color:white}
:is(body.dark-mode,body.dark,body.theme-dark,[data-theme=dark]) #huBaja{background:#121e19;color:#e8f2ec;border-color:#32463b}
:is(body.dark-mode,body.dark,body.theme-dark,[data-theme=dark]) #huEliminar{color:#fda69e}
@media(max-width:510px){#huEliminar{width:100%}#huBaja{padding:16px}#huBaja .hu-btn{flex:auto;padding-inline:10px}}
body.dark-mode .hu-card,body.dark .hu-card,body.theme-dark .hu-card,[data-theme=dark] .hu-card{background:#121e19;color:#e8f2ec;border-color:#263329}
body.dark-mode .hu-head,body.dark .hu-head,body.theme-dark .hu-head,[data-theme=dark] .hu-head{border-color:#223329}
body.dark-mode .hu-head p,body.dark .hu-head p,body.theme-dark .hu-head p,[data-theme=dark] .hu-head p{color:#93aa9f}
body.dark-mode .hu-search input,body.dark .hu-search input,body.theme-dark .hu-search input,[data-theme=dark] .hu-search input,body.dark-mode .hu-field input,body.dark .hu-field input,body.theme-dark .hu-field input,[data-theme=dark] .hu-field input,body.dark-mode .hu-field select,body.dark .hu-field select,body.theme-dark .hu-field select,[data-theme=dark] .hu-field select{background:#0e1914;border-color:#263329;color:#e8f2ec}
body.dark-mode .hu-row,body.dark .hu-row,body.theme-dark .hu-row,[data-theme=dark] .hu-row{background:#16211a;border-color:#263329}
body.dark-mode .hu-info small,body.dark .hu-info small,body.theme-dark .hu-info small,[data-theme=dark] .hu-info small,body.dark-mode .hu-last,body.dark .hu-last,body.theme-dark .hu-last,[data-theme=dark] .hu-last,body.dark-mode .hu-note,body.dark .hu-note,body.theme-dark .hu-note,[data-theme=dark] .hu-note{color:#93aa9f}
body.dark-mode .hu-field label,body.dark .hu-field label,body.theme-dark .hu-field label,[data-theme=dark] .hu-field label{color:#c7d8ce}
body.dark-mode .hu-gear,body.dark .hu-gear,body.theme-dark .hu-gear,[data-theme=dark] .hu-gear{background:#16211a;border-color:#263329;color:#cbd5e1}
body.dark-mode .hu-gear:hover,body.dark .hu-gear:hover,body.theme-dark .hu-gear:hover,[data-theme=dark] .hu-gear:hover{background:#14532d;color:#bbf7d0;border-color:#166534}
body.dark-mode .hu-x:hover,body.dark .hu-x:hover,body.theme-dark .hu-x:hover,[data-theme=dark] .hu-x:hover{background:#223329;color:#e8f2ec}
body.dark-mode .hu-btn.ghost,body.dark .hu-btn.ghost,body.theme-dark .hu-btn.ghost,[data-theme=dark] .hu-btn.ghost{border-color:#263329}
body.dark-mode .hu-btn.ghost:hover,body.dark .hu-btn.ghost:hover,body.theme-dark .hu-btn.ghost:hover,[data-theme=dark] .hu-btn.ghost:hover{background:#223329}
body.dark-mode .hu-msg.err,body.dark .hu-msg.err,body.theme-dark .hu-msg.err,[data-theme=dark] .hu-msg.err{background:#7f1d1d;border-color:#b91c1c;color:#fecaca}
body.dark-mode .hu-msg.ok,body.dark .hu-msg.ok,body.theme-dark .hu-msg.ok,[data-theme=dark] .hu-msg.ok{background:#14532d;border-color:#166534;color:#bbf7d0}
body.dark-mode .hu-role.r-supervisor,body.dark .hu-role.r-supervisor,body.theme-dark .hu-role.r-supervisor,[data-theme=dark] .hu-role.r-supervisor{background:#16405a;color:#bae6fd}
body.dark-mode .hu-role.r-empleado,body.dark .hu-role.r-empleado,body.theme-dark .hu-role.r-empleado,[data-theme=dark] .hu-role.r-empleado{background:#1f2d26;color:#c7d8ce}
@media(max-width:640px){.hu-ov{padding:0;align-items:stretch}.hu-card{max-width:100%;max-height:100dvh;border-radius:0}.hu-head{padding:18px 16px 14px}.hu-body{padding:14px 16px 20px}.hu-last{display:none}.hu-role{font-size:.62rem;padding:3px 7px}.hu-toolbar .hu-btn.primary{width:100%}}
`;

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const hue = (s) => [...String(s || 'U')].reduce((t, c) => t + c.charCodeAt(0), 0) * 47 % 360;
  const $ = (sel) => modal.querySelector(sel);

  function textoError(error) {
    return (async () => {
      let t = 'No se pudo completar la operación.';
      try {
        const j = await error.context.json();
        t = j.error || j.message || t;
      } catch (_) {
        if (error && error.message) t = error.message;
      }
      return t;
    })();
  }

  function construir() {
    if (!document.getElementById('huEstilos')) {
      const st = document.createElement('style');
      st.id = 'huEstilos';
      st.textContent = css;
      document.head.appendChild(st);
    }

    modal = document.createElement('div');
    modal.className = 'hu-ov';
    modal.innerHTML = `
      <div class="hu-card" role="dialog" aria-modal="true" aria-labelledby="huTitulo">
        <div class="hu-head">
          <div>
            <h3 id="huTitulo">Usuarios</h3>
            <p id="huSub">Administra cuentas, roles y accesos.</p>
          </div>
          <button type="button" class="hu-x" id="huCerrar" aria-label="Cerrar">×</button>
        </div>
        <div class="hu-body">
          <div id="huVistaLista">
            <div class="hu-toolbar">
              <div class="hu-search">
                <input id="huBuscar" type="search" placeholder="Nombre, correo o rol" autocomplete="off" aria-label="Buscar usuario">
              </div>
              <button type="button" class="hu-btn primary" id="huNuevo">＋ Nuevo usuario</button>
            </div>
            <div class="hu-msg" id="huMsgLista" role="alert"></div>
            <div class="hu-list" id="huLista"></div>
          </div>

          <form id="huVistaForm" class="hu-form" hidden novalidate>
            <button type="button" class="hu-back" id="huVolver">← Volver a la lista</button>
            <div class="hu-field">
              <label for="huNombre">Nombre</label>
              <input id="huNombre" autocomplete="off" placeholder="Ej: María Pérez" required>
            </div>
            <div class="hu-field">
              <label for="huEmail">Correo electrónico</label>
              <input id="huEmail" type="email" autocomplete="off" placeholder="usuario@hipermarket.com" required>
            </div>
            <div class="hu-field">
              <label for="huRol">Rol</label>
              <select id="huRol"></select>
            </div>
            <div class="hu-field">
              <label for="huPass" id="huPassLabel">Contraseña</label>
              <div class="hu-pw">
                <input id="huPass" type="password" autocomplete="new-password" placeholder="••••••••">
                <button type="button" class="hu-eye" id="huEye" aria-label="Mostrar contraseña">👁️</button>
              </div>
              <p class="hu-note" id="huPassNote">Mínimo 8 caracteres.</p>
            </div>
            <div class="hu-msg" id="huMsgForm" role="alert"></div>
            <div class="hu-acciones">
              <button type="button" class="hu-btn" id="huEliminar" hidden>Eliminar usuario</button>
              <button type="button" class="hu-btn ghost" id="huCancelar">Cancelar</button>
              <button type="submit" class="hu-btn primary" id="huGuardar">Guardar</button>
            </div>
          </form>
        </div>
      </div>
      <dialog id="huBaja" aria-labelledby="huBajaTitulo" aria-describedby="huConsecuencia huCuenta huCorreoBaja">
        <form id="huBajaForm">
          <h3 id="huBajaTitulo">¿Eliminar usuario?</h3>
          <p id="huConsecuencia">Esta cuenta perderá el acceso al sistema. La eliminación es permanente.</p>
          <p><strong id="huCuenta"></strong><span id="huCorreoBaja"></span></p>
          <div class="hu-field">
            <label for="huClave">Clave gerencial</label>
            <input type="password" id="huClave" required maxlength="256" autocomplete="off" autofocus>
          </div>
          <div class="hu-msg" id="huErrorBaja" role="alert"></div>
          <div class="hu-acciones">
            <button type="button" class="hu-btn ghost" id="huCancelarBaja">Cancelar</button>
            <button type="submit" class="hu-btn" id="huConfirmarBaja">Eliminar usuario</button>
          </div>
        </form>
      </dialog>`;

    document.body.appendChild(modal);

    modal.addEventListener('mousedown', (e) => { if (e.target === modal) cerrar(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('on') && !$('#huBaja').open) cerrar(); });

    const baja = $('#huBaja');
    $('#huEliminar').onclick = () => {
      const u = usuarios.find(x => x.id === editId);
      if (!u || u.id === miId || $('#huGuardar').disabled) return;
      $('#huCuenta').textContent = u.nombre;
      $('#huCorreoBaja').textContent = u.email;
      $('#huErrorBaja').className = 'hu-msg';
      $('#huErrorBaja').textContent = '';
      $('#huClave').value = '';
      baja.showModal();
    };
    baja.oncancel = e => { if ($('#huConfirmarBaja').disabled) e.preventDefault(); };
    baja.onclose = () => { $('#huClave').value = ''; };
    $('#huCancelarBaja').onclick = () => baja.close();
    $('#huBajaForm').onsubmit = eliminar;

    $('#huCerrar').onclick = cerrar;
    $('#huCancelar').onclick = () => { if (editId) vistaLista(); else cerrar(); };
    $('#huVolver').onclick = vistaLista;
    $('#huNuevo').onclick = () => abrirForm(null);
    $('#huBuscar').addEventListener('input', renderLista);
    $('#huVistaForm').addEventListener('submit', guardar);
    $('#huEye').onclick = () => {
      const input = $('#huPass');
      input.type = input.type === 'password' ? 'text' : 'password';
      $('#huEye').textContent = input.type === 'password' ? '👁️' : '🙈';
    };
    $('#huLista').addEventListener('click', (e) => {
      const b = e.target.closest('[data-edit]');
      if (b) abrirForm(b.dataset.edit);
    });
  }

  function abrir() {
    if (!esAdmin) return;
    if (!modal) construir();
    cerrarMenus();
    scrollPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modal.classList.add('on');
    vistaLista();
    cargarUsuarios();
  }

  function cerrar() {
    if (!modal) return;
    if ($('#huBaja').open) $('#huBaja').close();
    modal.classList.remove('on');
    document.body.style.overflow = scrollPrevio || '';
  }

  function cerrarMenus() {
    try { if (typeof cerrarUserMenu === 'function') cerrarUserMenu(); } catch (_) { }
    try { if (typeof toggleMenuUsuario === 'function') toggleMenuUsuario(false); } catch (_) { }
  }

  function vistaLista() {
    editId = null;
    $('#huVistaLista').hidden = false;
    $('#huVistaForm').hidden = true;
    $('#huTitulo').textContent = 'Usuarios';
    $('#huSub').textContent = 'Administra cuentas, roles y accesos.';
  }

  function abrirForm(id) {
    editId = id || null;
    const u = editId ? usuarios.find((x) => x.id === editId) : null;
    $('#huVistaLista').hidden = true;
    $('#huVistaForm').hidden = false;
    msgForm('', '');
    $('#huNombre').value = u ? u.nombre : '';
    $('#huEmail').value = u ? u.email : '';
    const actual = u?.perfil || u?.rol || 'empleado';
    $('#huRol').replaceChildren(...ROLES
      .filter(r => r.v !== 'sistemas' || esSistemas || actual === 'sistemas')
      .map(r => new Option(`${r.t} (${MODULOS_POR_ROL[r.base || r.v]})`, r.v)));
    $('#huRol').value = actual;
    $('#huPass').value = '';
    $('#huPass').type = 'password';
    $('#huEye').textContent = '👁️';

    const esYo = !!u && u.id === miId;
    $('#huEliminar').hidden = !u || esYo || (u.rol === 'admin' && !esSistemas);
    $('#huRol').disabled = esYo || (actual === 'sistemas' && !esSistemas);

    $('#huTitulo').textContent = u ? 'Editar usuario' : 'Nuevo usuario';
    $('#huSub').textContent = u ? u.email : 'Crea una cuenta corporativa.';
    $('#huPassLabel').textContent = u ? 'Nueva contraseña (opcional)' : 'Contraseña';
    $('#huPassNote').textContent = u
      ? (esYo ? 'No puedes cambiar tu propio rol.' : 'Déjala vacía para no cambiarla.')
      : 'Mínimo 8 caracteres.';

    setTimeout(() => $('#huNombre').focus(), 60);
  }

  function renderLista() {
    const cont = $('#huLista');
    if (!usuarios.length) {
      cont.innerHTML = '<div class="hu-empty">No hay usuarios para mostrar.</div>';
      return;
    }
    const q = normalizar($('#huBuscar').value);
    const filtrados = usuarios.filter((u) => !q || normalizar(`${u.nombre} ${u.email} ${ROL_TEXTO[u.perfil]}`).includes(q));
    filtrados.sort((a,b) => (ordenRol.get(a.perfil) ?? ROLES.length) - (ordenRol.get(b.perfil) ?? ROLES.length)
      || a.nombre.localeCompare(b.nombre,'es',{sensitivity:'base'}));
    if (!filtrados.length) {
      cont.innerHTML = '<div class="hu-empty">Ningún usuario coincide con la búsqueda.</div>';
      return;
    }
    cont.innerHTML = filtrados.map((u) => {
      const rol = ROL_TEXTO[u.rol] ? u.rol : 'empleado';
      const fecha = u.last_sign_in_at
        ? new Date(u.last_sign_in_at).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' })
        : 'Nunca';
      return `<div class="hu-row">
        <span class="hu-av" style="--h:${hue(u.nombre)}">${esc((u.nombre || '?').charAt(0))}</span>
        <div class="hu-info">
          <strong>${esc(u.nombre)}${u.id === miId ? ' (tú)' : ''}</strong>
          <small>${esc(u.email)}</small>
        </div>
        <span class="hu-role r-${esc(rol)}">${esc(ROL_TEXTO[u.perfil] || u.rol)}</span>
        <span class="hu-last">${esc(fecha)}</span>
        <button type="button" class="hu-gear" data-edit="${esc(u.id)}" title="Editar usuario" aria-label="Editar ${esc(u.nombre)}">⚙️</button>
      </div>`;
    }).join('');
  }

  async function cargarUsuarios() {
    if (cargando) return;
    cargando = true;
    $('#huNuevo').disabled = true;
    esSistemas = false;
    msgLista('', '');
    $('#huLista').innerHTML = '<div class="hu-empty">Cargando usuarios…</div>';
    try {
      const [{data,error}, perfiles] = await Promise.all([
        supabaseClient.functions.invoke(FN, { body: { action: 'list' } }),
        supabaseClient.rpc('hg_roles_usuarios')
      ]);
      if (error) return falloLista(await textoError(error));
      if (data && data.error) return falloLista(data.error);
      if (perfiles.error || !perfiles.data) return falloLista('No se pudieron consultar los roles. Vuelve a abrir Usuarios.');
      esSistemas = perfiles.data[miId] === 'sistemas';
      usuarios = (data.users || []).map(u => ({
        ...u, perfil: perfiles.data[u.id] || u.rol,
        tienePerfil: u.rol === 'rrhh' || !!perfiles.data[u.id]
      }));
      $('#huNuevo').disabled = false;
      renderLista();
    } catch (ex) {
      falloLista('Error de conexión: ' + (ex.message || ex));
    } finally {
      cargando = false;
    }
  }

  function falloLista(texto) {
    $('#huLista').innerHTML = '<div class="hu-empty">No se pudo cargar la lista.</div>';
    msgLista(texto, 'err');
  }

  function msgLista(texto, tipo) {
    const m = $('#huMsgLista');
    if (!texto) { m.style.display = 'none'; m.textContent = ''; m.className = 'hu-msg'; return; }
    m.textContent = texto;
    m.className = 'hu-msg ' + tipo;
    m.style.display = 'block';
  }

  function msgForm(texto, tipo) {
    const m = $('#huMsgForm');
    if (!texto) { m.style.display = 'none'; m.textContent = ''; m.className = 'hu-msg'; return; }
    m.textContent = texto;
    m.className = 'hu-msg ' + tipo;
    m.style.display = 'block';
  }

  async function eliminar(e) {
    e.preventDefault();
    const u = usuarios.find(x => x.id === editId);
    const dialogo = $('#huBaja'), clave = $('#huClave'), aviso = $('#huErrorBaja');
    const botones = [$('#huConfirmarBaja'), $('#huCancelarBaja')];
    if (!dialogo.open || !u || u.id === miId || botones[0].disabled) return;
    const mensajes = {
      clave: 'Clave gerencial incorrecta. Inténtalo de nuevo.',
      limite: 'Demasiados intentos. Espera 10 minutos antes de volver a intentarlo.',
      propia: 'No puedes eliminar tu propia cuenta.',
      protegida: 'Solo Sistemas puede eliminar cuentas administrativas.',
      cambio: 'La cuenta cambió. Vuelve a abrir Usuarios para verificar sus datos.',
      pendientes: 'Hay transferencias pendientes. Ciérralas o reasígnalas antes de eliminar la cuenta.',
      vinculado: 'La cuenta tiene registros vinculados. Se conservó para proteger el historial.'
    };
    aviso.className = 'hu-msg';
    clave.disabled = true;
    botones.forEach(b => b.disabled = true);
    botones[0].textContent = 'Eliminando…';
    try {
      const {data,error} = await supabaseClient.rpc('hg_eliminar_usuario', {
        p_usuario: u.id, p_correo: u.email, p_clave: clave.value.trim()
      });
      if (!dialogo.open || editId !== u.id) return;
      if (error || data !== 'eliminado') {
        aviso.textContent = error?.code === '42883'
          ? 'El servidor no pudo verificar la clave gerencial. La cuenta sigue activa. Avisa a Sistemas.'
          : mensajes[data] || 'No se pudo confirmar la eliminación. Vuelve a consultar la lista.';
        aviso.className = 'hu-msg err';
        return;
      }
      dialogo.close();
      usuarios = usuarios.filter(x => x.id !== u.id);
      $('#huPass').value = '';
      vistaLista();
      renderLista();
      msgLista(`Se eliminó la cuenta de ${u.nombre}.`, 'ok');
      $('#huBuscar').focus();
    } catch {
      aviso.textContent = 'No se pudo confirmar la eliminación. Revisa la conexión y consulta la lista.';
      aviso.className = 'hu-msg err';
    } finally {
      clave.value = '';
      clave.disabled = false;
      botones.forEach(b => b.disabled = false);
      botones[0].textContent = 'Eliminar usuario';
      if (dialogo.open) clave.focus();
    }
  }

  async function guardar(e) {
    e.preventDefault();
    msgForm('', '');

    const nombre = $('#huNombre').value.trim();
    const email = $('#huEmail').value.trim().toLowerCase();
    const perfil = $('#huRol').value;
    const opcion = ROLES.find(r => r.v === perfil);
    const anterior = usuarios.find(u => u.id === editId);
    if (!opcion || (perfil === 'sistemas' && !esSistemas && anterior?.perfil !== perfil)) return msgForm('Selecciona un rol válido.', 'err');
    const cambio = anterior?.perfil !== perfil;
    const rol = cambio ? opcion.base || perfil : anterior.rol;
    const pass = $('#huPass').value;

    if (nombre.length < 2) return msgForm('Escribe el nombre del usuario.', 'err');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return msgForm('Escribe un correo válido.', 'err');
    if (!editId && pass.length < 8) return msgForm('La contraseña debe tener al menos 8 caracteres.', 'err');
    if (editId && pass && pass.length < 8) return msgForm('La nueva contraseña debe tener al menos 8 caracteres.', 'err');

    const btn = $('#huGuardar');
    if (btn.disabled) return;
    btn.disabled = true;
    $('#huEliminar').disabled = true;
    btn.textContent = editId ? 'Guardando…' : 'Creando…';

    const body = editId
      ? { action: 'update', id: editId, nombre, email }
      : { action: 'create', nombre, email, rol, password: pass };
    if (editId && (cambio || !anterior?.tienePerfil)) body.rol = rol;
    if (editId && pass) body.password = pass;

    try {
      const { data, error } = await supabaseClient.functions.invoke(FN, { body });
      if (error) return msgForm(await textoError(error), 'err');
      if (data && data.error) return msgForm(data.error, 'err');

      const u = data && data.user;
      if (cambio && (opcion.base || (anterior && anterior.rol === rol))) {
        try {
          if (!u?.id) throw Error();
          const guardado = await supabaseClient.rpc('hg_transferencias',{
            accion:'permisos', datos:{usuario:u.id,perfil}
          });
          if (guardado.error || guardado.data?.perfil !== perfil) throw Error();
        } catch {
          vistaLista();
          await cargarUsuarios();
          return msgLista(`La cuenta ${email} se guardó, pero no se confirmó el rol ${opcion.t}. Edita la cuenta para verificarlo.`, 'err');
        }
      }
      const fueEdicion = !!editId;
      if (u) {
        u.perfil = perfil;
        u.tienePerfil = true;
        const i = usuarios.findIndex((x) => x.id === u.id);
        if (i >= 0) usuarios[i] = u; else usuarios.push(u);
        vistaLista();
        renderLista();
        msgLista(fueEdicion ? '✅ Usuario actualizado.' : '✅ Usuario creado.', 'ok');
      } else {
        const aviso = fueEdicion ? '✅ Usuario actualizado.' : '✅ Usuario creado.';
        vistaLista();
        await cargarUsuarios();
        msgLista(aviso, 'ok');
      }
    } catch (ex) {
      msgForm('Error de conexión: ' + (ex.message || ex), 'err');
    } finally {
      btn.disabled = false;
      $('#huEliminar').disabled = false;
      btn.textContent = 'Guardar';
    }
  }

  /* ---------- Opción en el menú de usuario ---------- */
  function menuContenedor() {
    return document.getElementById('userDropdown') || document.querySelector('.user-panel') || null;
  }

  function sincronizar() {
    const cont = menuContenedor();
    const actuales = document.querySelectorAll('[data-hg-users]');

    if (!esAdmin || !cont) {
      actuales.forEach((el) => el.remove());
      return;
    }

    actuales.forEach((el) => { if (el.parentElement !== cont) el.remove(); });
    if (cont.querySelector('[data-hg-users]')) return;

    const logout = cont.querySelector('.uitem.danger, .user-item-danger');
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('data-hg-users', '1');
    b.setAttribute('role', 'menuitem');
    b.className = cont.id === 'userDropdown' ? 'uitem' : 'user-item';
    b.textContent = '⚙️ Opciones de Usuario';
    b.onclick = () => { cerrarMenus(); abrir(); };

    if (logout) cont.insertBefore(b, logout);
    else cont.appendChild(b);
  }

  let pend = false;
  function programar() {
    if (pend) return;
    pend = true;
    requestAnimationFrame(() => { pend = false; sincronizar(); });
  }

  async function evaluarRol(session) {
    esAdmin = false;
    miId = session && session.user ? session.user.id : null;
    try {
      if (session && session.user) {
        let rol = null;
        if (typeof window.hgRolActual === 'function') {
          rol = await window.hgRolActual(session);
        } else {
          const { data } = await supabaseClient
            .from('perfiles')
            .select('rol')
            .eq('id', session.user.id)
            .maybeSingle();
          rol = data && data.rol;
        }
        esAdmin = rol === 'admin';
      }
    } catch (ex) {
      console.warn('[usuarios-admin] no se pudo leer perfiles', ex);
    }
    sincronizar();
    if (!esAdmin && modal) cerrar();
  }

  function iniciar() {
    if (typeof supabaseClient === 'undefined' || !supabaseClient) {
      console.warn('[usuarios-admin] supabaseClient no existe: revisa que conexion.js cargue antes');
      return;
    }
    new MutationObserver(programar).observe(document.body, { childList: true, subtree: true });
    supabaseClient.auth.getSession().then(({ data }) => evaluarRol(data.session));
    supabaseClient.auth.onAuthStateChange((_ev, s) => setTimeout(() => evaluarRol(s), 0));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
