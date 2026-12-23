    try {
      if (localStorage.getItem('hipergalerias_theme') === 'dark') {
        document.documentElement.classList.add('theme-dark');
        document.body.classList.add('theme-dark');
      }
    } catch (e) { }
