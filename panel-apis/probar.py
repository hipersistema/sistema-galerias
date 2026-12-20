import ctypes
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
import tkinter as tk
import unittest
import zipfile

import psutil
from panel_apis import Panel


class Prueba(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.ruta = self.base / 'panel_config.json'
        self.configurar(7)

    def configurar(self, cantidad):
        servicios = []
        for i in range(cantidad):
            archivo = f's{i}.js'
            (self.base / archivo).write_text('console.log("arranque");setInterval(()=>{},1000);')
            servicios.append(dict(id=f's{i}', nombre=f'Servicio {i}', archivo=archivo, cwd='.', encendido=i in (0,3)))
        self.ruta.write_text(json.dumps({'node':shutil.which('node.exe'), 'servicios':servicios}))

    def test_interfaz(self):
        import panel_apis
        original = panel_apis.__file__
        shutil.copy(Path(original).parent.parent / 'galerias-180.png', self.base)
        evento = ctypes.windll.kernel32.CreateEventW(None, False, False, None)
        root = tk.Tk()
        panel = Panel(root, self.base, evento)
        try:
            root.geometry('780x430')
            root.update()
            self.assertEqual(panel.contador['text'], '2 de 7 encendidos')
            self.assertGreater(panel.contenido.winfo_height(),panel.canvas.winfo_height())
            pid = panel.motor.lista['s0'].proceso.pid
            self.configurar(8)
            panel.recargar()
            self.assertEqual(panel.contador['text'], '2 de 8 encendidos')
            self.assertEqual(panel.motor.lista['s0'].proceso.pid,pid)
            ultimo = panel.motor.lista['s7']
            ultimo.alternar()
            self.assertTrue(json.loads(self.ruta.read_text())['servicios'][7]['encendido'])
            ultimo.proceso.kill()
            ultimo.proceso.wait(5)
            self.assertIn('Reintento',ultimo.actualizar())
            ultimo.plazo=0
            self.assertIn('Encendido',ultimo.actualizar())
            ultimo.alternar()
            self.assertFalse(ultimo.activo)
            self.ruta.write_text('{')
            with self.assertRaises(ValueError):
                panel.motor.recargar()
            self.assertEqual(panel.motor.lista['s0'].proceso.pid,pid)
        finally:
            panel.motor.cerrar()
            panel.tray.stop()
            root.destroy()
            ctypes.windll.kernel32.CloseHandle(evento)

    def test_exe(self):
        with zipfile.ZipFile(Path(__file__).with_name('PanelAPIs-2.0.zip')) as z:
            z.extractall(self.base)
        exe = self.base / 'PanelAPIs/PanelAPIs.exe'
        proc = psutil.Popen([str(exe),'--minimizado'],cwd=self.base)
        try:
            for _ in range(80):
                time.sleep(.15)
                log = self.base / 'logs/s3.log'
                if len(proc.children())==2 and log.exists() and 'arranque' in log.read_text():
                    break
            self.assertEqual(len(proc.children()),2)
            self.assertIn('arranque',(self.base/'logs/s3.log').read_text())
            time.sleep(1)
            segundo=subprocess.run([str(exe)],timeout=8)
            self.assertEqual(segundo.returncode,0)
            self.assertEqual(len(proc.children()),2)
        finally:
            for hijo in proc.children():
                hijo.kill()
            proc.kill()
            proc.wait(5)


if __name__=='__main__':
    unittest.main(verbosity=2)
