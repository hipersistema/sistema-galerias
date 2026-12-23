document.querySelector('[data-error="error"]').addEventListener('error', function (event) { this.src='logo.jpeg'; }, { once: true });
document.querySelector('[data-click="cambiarIdioma"]').addEventListener('click', function (event) { cambiarIdioma() });
document.querySelector('[data-click="respaldarSistema"]').addEventListener('click', function (event) { respaldarSistema() });
document.querySelector('#btn-tab-insumos').addEventListener('click', function (event) { cambiarPestana('insumos') });
document.querySelector('#btn-tab-creador').addEventListener('click', function (event) { cambiarPestana('creador') });
document.querySelector('#btn-tab-catalogo').addEventListener('click', function (event) { cambiarPestana('catalogo') });
document.querySelector('#btn-tab-revision').addEventListener('click', function (event) { cambiarPestana('revision') });
document.querySelector('#buscarInsumo').addEventListener('input', function (event) { buscarInsumoInput() });
document.querySelector('#filtroSoloSubrecetas').addEventListener('change', function (event) { buscarInsumoInput() });
document.querySelector('[data-click="solicitarAccesoNuevoInsumo"]').addEventListener('click', function (event) { solicitarAccesoNuevoInsumo() });
document.querySelector('#btnPagPrev').addEventListener('click', function (event) { cambiarPaginaInsumos(-1) });
document.querySelector('#btnPagNext').addEventListener('click', function (event) { cambiarPaginaInsumos(1) });
document.querySelector('#btnCancelarEdicion').addEventListener('click', function (event) { cancelarEdicionReceta() });
document.querySelector('#categoriaReceta').addEventListener('change', function (event) { comprobarCategoriaSubreceta() });
document.querySelector('#tipoCalculo').addEventListener('change', function (event) { actualizarEtiquetaRendimiento() });
document.querySelector('#rendimientoCant').addEventListener('input', function (event) { recalcularEscandallo() });
document.querySelector('#piezasCant').addEventListener('input', function (event) { recalcularEscandallo() });
document.querySelector('#esSubreceta').addEventListener('change', function (event) { ajustarFactorSegunBase() });
document.querySelector('[data-change="toggleMerma"]').addEventListener('change', function (event) { toggleMerma() });
document.querySelector('[data-change="toggleMerma-2"]').addEventListener('change', function (event) { toggleMerma() });
document.querySelector('#mermaCant').addEventListener('input', function (event) { recalcularEscandallo() });
document.querySelector('#mermaUnidad').addEventListener('change', function (event) { recalcularEscandallo() });
document.querySelector('[data-click="agregarFilaReceta"]').addEventListener('click', function (event) { agregarFilaReceta() });
document.querySelector('#margenUtilidad').addEventListener('input', function (event) { recalcularEscandallo() });
document.querySelector('#btnGuardarReceta').addEventListener('click', function (event) { guardarRecetaCatalogo() });
document.querySelector('[data-click="imprimirRecetasSeleccionadas"]').addEventListener('click', function (event) { imprimirRecetasSeleccionadas() });
document.querySelector('#buscarCatalogo').addEventListener('input', function (event) { buscarCatalogoInput() });
document.querySelector('#checkSeleccionarTodasCat').addEventListener('change', function (event) { toggleSeleccionarTodasCat(this.checked) });
document.querySelector('#btnPagPrevCat').addEventListener('click', function (event) { cambiarPaginaCatalogo(-1) });
document.querySelector('#btnPagNextCat').addEventListener('click', function (event) { cambiarPaginaCatalogo(1) });
document.querySelector('[data-change="importarJsonRecetas"]').addEventListener('change', function (event) { importarJsonRecetas(this) });
document.querySelector('#buscarPend').addEventListener('input', function (event) { renderPend() });
document.querySelector('#filtroPend').addEventListener('change', function (event) { renderPend() });
document.querySelector('[data-click="aprobarVarias"]').addEventListener('click', function (event) { aprobarVarias(false) });
document.querySelector('[data-click="aprobarVarias-2"]').addEventListener('click', function (event) { aprobarVarias(true) });
document.querySelector('[data-click="descartarSeleccionadas"]').addEventListener('click', function (event) { descartarSeleccionadas() });
document.querySelector('[data-change="querySelectorAll"]').addEventListener('change', function (event) { document.querySelectorAll('.chk-pend').forEach(c=>c.checked=this.checked) });
document.querySelector('[data-click="cerrarModalPassword"]').addEventListener('click', function (event) { cerrarModalPassword() });
document.querySelector('[data-click="verificarClaveModal"]').addEventListener('click', function (event) { verificarClaveModal() });
document.querySelector('[data-click="cerrarModalAccionesProtegidas"]').addEventListener('click', function (event) { cerrarModalAccionesProtegidas() });
document.querySelector('[data-click="rico"]').addEventListener('click', function (event) { guardarPrecioHistórico() });
document.querySelector('[data-click="eliminarInsumoProtegido"]').addEventListener('click', function (event) { eliminarInsumoProtegido() });
document.querySelector('[data-click="cerrarModalAccionesProtegidas-2"]').addEventListener('click', function (event) { cerrarModalAccionesProtegidas() });
document.querySelector('[data-click="cerrarFichaModal"]').addEventListener('click', function (event) { cerrarFichaModal() });
document.querySelector('[data-error="error-2"]').addEventListener('error', function (event) { this.src='logo.jpeg'; }, { once: true });
document.querySelector('[data-click="imprimirFichaTecnicaIndividual"]').addEventListener('click', function (event) { imprimirFichaTecnicaIndividual(idRecetaFichaActual) });
document.querySelector('[data-click="cerrarFichaModal-2"]').addEventListener('click', function (event) { cerrarFichaModal() });
document.querySelector('[data-error="error-3"]').addEventListener('error', function (event) { this.src='assets/images/logos/logo.png'; }, { once: true });
document.querySelector('#loginForm').addEventListener('submit', function (event) { ejecutarLogin(event) });
document.querySelector('#pwToggle').addEventListener('click', function (event) { alternarPassword() });
document.querySelector('[data-click="cerrarMotivo"]').addEventListener('click', function (event) { cerrarMotivo(null) });
document.querySelector('[data-click="confirmarMotivo"]').addEventListener('click', function (event) { confirmarMotivo() });
document.querySelector('[data-click="cerrarModalCrearInsumo"]').addEventListener('click', function (event) { cerrarModalCrearInsumo() });
document.querySelector('#formCrearInsumo').addEventListener('submit', function (event) { guardarNuevoInsumo(event) });
document.querySelector('#crearCodigoInsumo').addEventListener('blur', function (event) { if(this.value) this.value = normalizarCodigoJava(this.value) });
document.querySelector('[data-click="cerrarModalCrearInsumo-2"]').addEventListener('click', function (event) { cerrarModalCrearInsumo() });

document.addEventListener('click', event => {
    const control = event.target.closest?.('[data-accion-click]');
    if (!control) return;
    switch (control.getAttribute('data-accion-click')) {
        case 'detalle': document.getElementById('det-' + control.dataset.valor).classList.toggle('hidden'); break;
        case 'abrirPendEnCreador': abrirPendEnCreador(control.dataset.valor); break;
        case 'aprobarUna': aprobarUna(control.dataset.valor); break;
        case 'descartarPend': descartarPend(control.dataset.valor); break;
        case 'toggleMenuUsuario': toggleMenuUsuario(); break;
        case 'cambiarIdioma': cambiarIdioma(); break;
        case 'ejecutarLogout': ejecutarLogout(); break;
        case 'abrirModalLogin': abrirModalLogin(); break;
        case 'solicitarAccesoAcciones': solicitarAccesoAcciones(control.dataset.valor); break;
        case 'eliminarFilaReceta': eliminarFilaReceta(Number(control.dataset.valor)); break;
        case 'verFichaTecnica': verFichaTecnica(control.dataset.valor); break;
        case 'cargarRecetaParaEditar': cargarRecetaParaEditar(control.dataset.valor); break;
        case 'eliminarReceta': eliminarReceta(control.dataset.valor); break;
    }
}, true);

document.addEventListener('focus', event => {
    const control = event.target.closest?.('[data-accion-focus]');
    if (!control) return;
    switch (control.getAttribute('data-accion-focus')) {
        case 'abrirDropdownInsumo': abrirDropdownInsumo(Number(control.dataset.valor)); break;
    }
}, true);

document.addEventListener('input', event => {
    const control = event.target.closest?.('[data-accion-input]');
    if (!control) return;
    switch (control.getAttribute('data-accion-input')) {
        case 'filtrarDropdownInsumo': filtrarDropdownInsumo(Number(control.dataset.valor), control.value); break;
        case 'actualizarPesoFila': actualizarPesoFila(Number(control.dataset.valor), control.value); break;
        case 'actualizarCantidadFila': actualizarCantidadFila(Number(control.dataset.valor), control.value); break;
    }
}, true);

document.addEventListener('keydown', event => {
    const control = event.target.closest?.('[data-accion-keydown]');
    if (!control) return;
    switch (control.getAttribute('data-accion-keydown')) {
        case 'teclaDropdownInsumo': teclaDropdownInsumo(event, Number(control.dataset.valor)); break;
    }
}, true);

document.addEventListener('blur', event => {
    const control = event.target.closest?.('[data-accion-blur]');
    if (!control) return;
    switch (control.getAttribute('data-accion-blur')) {
        case 'restaurarTextoInsumo': restaurarTextoInsumo(Number(control.dataset.valor)); break;
    }
}, true);

document.addEventListener('mousedown', event => {
    const control = event.target.closest?.('[data-accion-mousedown]');
    if (!control) return;
    switch (control.getAttribute('data-accion-mousedown')) {
        case 'mantenerFoco': event.preventDefault(); break;
        case 'seleccionarInsumoFila': event.preventDefault(); seleccionarInsumoFila(Number(control.dataset.valor), control.dataset.insId); break;
    }
}, true);
