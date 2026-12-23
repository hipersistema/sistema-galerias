        /* ---------- Inicio ---------- */
        (async function init() {
            applyLang();
            const { data } = await sb.auth.getSession();
            if (data.session) await entrar(data.session.user); else $('login').classList.remove('hide');
            sb.auth.onAuthStateChange((event,session)=>{if(user&&(event==='SIGNED_OUT'||(session?.user?.id&&session.user.id!==user.id))){++epoch;$('app').classList.add('hide');setTimeout(resetSession,0);}});
        })();
