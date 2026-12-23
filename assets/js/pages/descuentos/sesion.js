        /* PARCHE-SIN-RECARGA-AL-FOCO: ignora el SIGNED_IN repetido del mismo usuario al volver a la pestaña */
        (function () {
            const original = window.gestionarEstadoSesion;
            let uidActual = null;
            window.gestionarEstadoSesion = async function (session, eventName) {
                const uid = session && session.user ? session.user.id : null;
                if (uid && uid === uidActual && eventName === 'SIGNED_IN') return;
                uidActual = uid;
                return original(session, eventName);
            };
        })();
