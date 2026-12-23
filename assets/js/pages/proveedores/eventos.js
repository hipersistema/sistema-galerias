document.querySelector('[data-error="error"]').addEventListener('error', function (event) { this.src='logo.jpeg' }, { once: true });
document.querySelector('[data-click="cambiarIdioma"]').addEventListener('click', function (event) { cambiarIdioma() });
document.querySelector('#ut').addEventListener('click', function (event) { $('um').hidden=!$('um').hidden });
document.querySelector('[data-click="salir"]').addEventListener('click', function (event) { salir() });
document.querySelector('[data-click="irTab"]').addEventListener('click', function (event) { irTab('scan') });
document.querySelector('[data-click="irTab-2"]').addEventListener('click', function (event) { irTab('averias') });
document.querySelector('[data-click="irTab-3"]').addEventListener('click', function (event) { irTab('dir') });
document.querySelector('[data-click="abrirAveria"]').addEventListener('click', function (event) { abrirAveria() });

document.addEventListener('click', event => {
    const control = event.target.closest?.('[data-accion-click]');
    if (!control) return;
    switch (control.getAttribute('data-accion-click')) {
        case 'cerrar': cerrar(); break;
        case 'foto': if (event.target !== $('aF')) $('aF').click(); break;
        case 'otraAveria': cerrar();abrirAveria(); break;
    }
}, true);
