        /* PARCHE-OFERTAS-IMAGEN: sube la imagen de la oferta al bucket "ofertas" */
        async function subirImagenOferta(file) {
            const blob = await new Promise((res, rej) => {
                const img = new Image(), u = URL.createObjectURL(file);
                img.onload = () => {
                    const k = Math.min(1, 1000 / Math.max(img.width, img.height));
                    const c = document.createElement('canvas');
                    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
                    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                    URL.revokeObjectURL(u);
                    c.toBlob(b => b ? res(b) : rej(new Error('No se pudo procesar la imagen')), 'image/jpeg', 0.82);
                };
                img.onerror = () => rej(new Error('Imagen no válida'));
                img.src = u;
            });
            const ruta = Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.jpg';
            const { error } = await supabaseClient.storage.from('ofertas').upload(ruta, blob, { contentType: 'image/jpeg' });
            if (error) throw error;
            return supabaseClient.storage.from('ofertas').getPublicUrl(ruta).data.publicUrl;
        }
