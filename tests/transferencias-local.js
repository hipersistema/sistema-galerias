  const $=id=>document.getElementById(id);
  for(const btn of document.querySelectorAll('.barra button')){
    btn.hidden=!document.fullscreenEnabled;
    btn.onclick=()=>document.fullscreenElement?document.exitFullscreen():btn.closest('section').requestFullscreen();
    document.addEventListener('fullscreenchange',()=>btn.textContent=document.fullscreenElement?'Volver':'Ampliar');
  }
  $('persona').value='pedro';
  $('persona').onchange=e=>{
    $('nombre').textContent=e.target.selectedOptions[0].text;
    $('pasillero').src=$('pasillero').parentElement.querySelector('a').href='/consulta.html?rol='+e.target.value;
    $('info').textContent='';
  };
  const botones=document.querySelectorAll('[data-codigo]');
  for(const btn of botones)btn.onclick=async()=>{
    const panel=$('pasillero').contentWindow;
    $('info').textContent='';
    if(!panel.agregarPrueba||panel.document.querySelector('dialog[open]')){
      $('info').textContent='Espera a que abra el carrito o cierra la revisión.';return;
    }
    for(const b of [...botones,$('persona')])b.disabled=true;
    try{await panel.agregarPrueba(btn.dataset.codigo);}
    finally{for(const b of [...botones,$('persona')])b.disabled=false;}
  };
  $('reset').onclick=async()=>{
    if(!confirm('¿Borrar los pedidos y carritos de esta prueba local?'))return;
    $('reset').disabled=true;
    try{
      const res=await fetch('/reiniciar',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      if(!res.ok)throw Error();
      location.reload();
    }catch{$('info').textContent='No se pudo reiniciar la prueba.';$('reset').disabled=false;}
  };
