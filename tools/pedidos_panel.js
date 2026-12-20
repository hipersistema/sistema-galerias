'use strict';
require('./sync_pedidos.js').main(['--servicio']).catch(error=>{
    console.error('Pedidos:',error.message);
    process.exit(1);
});
