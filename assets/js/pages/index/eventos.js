document.querySelector('[data-error="error"]').addEventListener('error', function (event) { this.src='logo.jpeg'; }, { once: true });
document.querySelector('[data-error="error-2"]').addEventListener('error', function (event) { this.src='assets/images/logos/logo.png'; }, { once: true });
document.querySelector('[data-click="irASeccion"]').addEventListener('click', function (event) { irASeccion('top',this) });
document.querySelector('[data-click="irASeccion-2"]').addEventListener('click', function (event) { irASeccion('modulos',this) });
document.querySelector('[data-click="ejecutarLogout"]').addEventListener('click', function (event) { ejecutarLogout() });
document.querySelector('[data-click="toggleSidebar"]').addEventListener('click', function (event) { toggleSidebar() });
document.querySelector('[data-click="cambiarIdioma"]').addEventListener('click', function (event) { cambiarIdioma() });
document.querySelector('#btnTheme').addEventListener('click', function (event) { toggleDarkTheme(!document.body.classList.contains('dark-mode')) });
document.querySelector('[data-error="error-3"]').addEventListener('error', function (event) { this.src='assets/images/logos/logo.png'; }, { once: true });
document.querySelector('#buscarModulo').addEventListener('input', function (event) { renderModulos() });
document.querySelector('#vGrid').addEventListener('click', function (event) { setVista('grid') });
document.querySelector('#vList').addEventListener('click', function (event) { setVista('list') });
document.querySelector('[data-click="cambiarIdioma-2"]').addEventListener('click', function (event) { cambiarIdioma() });
document.querySelector('[data-error="error-4"]').addEventListener('error', function (event) { this.src='assets/images/logos/logo.png'; }, { once: true });
document.querySelector('#loginForm').addEventListener('submit', function (event) { ejecutarLogin(event) });
document.querySelector('#pwToggle').addEventListener('click', function (event) { alternarPassword() });

document.addEventListener('click', event => {
    const control = event.target.closest?.('[data-accion-click]');
    if (!control) return;
    switch (control.getAttribute('data-accion-click')) {
        case 'toggleUserMenu': toggleUserMenu(); break;
        case 'abrirModalLogin': abrirModalLogin(); break;
        case 'modulo': window.protegerEnlaceModulo?.(event, control.getAttribute('href')); break;
    }
}, true);
