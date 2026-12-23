        (() => {
            const key = 'hipergalerias_theme';
            function applyTheme(dark) {
                document.body.classList.toggle('dark-mode', dark);
                document.querySelector('meta[name="theme-color"]').content = dark ? '#0a1310' : '#f3f6f4';
            }
            try { applyTheme(localStorage.getItem(key) === 'dark'); } catch {}
            window.addEventListener('storage', e => {
                if (e.key === key) applyTheme(e.newValue === 'dark');
            });
            document.addEventListener('DOMContentLoaded', () => {
                document.getElementById('btnTheme').addEventListener('click', () => {
                    const dark = !document.body.classList.contains('dark-mode');
                    applyTheme(dark);
                    try { localStorage.setItem(key, dark ? 'dark' : 'light'); } catch {}
                });
            });
        })();
