import json
import logging
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
from logging.handlers import RotatingFileHandler
from pathlib import Path

import psutil


def leer(ruta):
    config = json.loads(ruta.read_text(encoding='utf-8-sig'))
    if not isinstance(config, dict) or not isinstance(config.get('servicios'), list):
        raise ValueError('Falta la lista de servicios en panel_config.json')
    ids, archivos = set(), set()
    for s in config['servicios']:
        if not isinstance(s, dict) or not re.fullmatch(r'[A-Za-z0-9_-]+', s.get('id', '')):
            raise ValueError('Identificador de servicio inválido')
        if not isinstance(s.get('encendido', False), bool):
            raise ValueError('encendido debe ser true o false')
        archivo = (ruta.parent / s['archivo']).resolve()
        cwd = (ruta.parent / s.get('cwd', '.')).resolve()
        if not archivo.is_relative_to(ruta.parent) or not cwd.is_relative_to(ruta.parent) or archivo.suffix.lower() != '.js':
            raise ValueError(f'Ruta inválida: {archivo}')
        if s['id'].lower() in ids or archivo in archivos:
            raise ValueError(f'Servicio duplicado: {s["id"]}')
        ids.add(s['id'].lower())
        archivos.add(archivo)
    return config


def cambiar(ruta, servicio, activo):
    config = leer(ruta)
    actual = next((s for s in config['servicios'] if s['id'] == servicio['id']), None)
    if not actual or actual['archivo'] != servicio['archivo']:
        raise ValueError('La configuración cambió. Pulsa Actualizar lista.')
    actual['encendido'] = activo
    with tempfile.NamedTemporaryFile('w', encoding='utf8', dir=ruta.parent, delete=False) as tmp:
        json.dump(config, tmp, ensure_ascii=False, indent=2)
    try:
        os.replace(tmp.name, ruta)
    finally:
        Path(tmp.name).unlink(missing_ok=True)


def node_exe(base, valor):
    if valor:
        return (base / valor).resolve() if (base / valor).is_file() else shutil.which(valor)
    for candidato in [base / 'node/node.exe', base / 'node.exe']:
        if candidato.is_file():
            return candidato
    return shutil.which('node.exe')


def ocupado(archivo):
    for p in psutil.process_iter(['name', 'cmdline']):
        if (p.info['name'] or '').lower() != 'node.exe':
            continue
        try:
            for arg in (p.info['cmdline'] or [])[1:]:
                if arg.lower().endswith('.js') and (Path(p.cwd()) / arg).resolve() == archivo:
                    return True
        except (psutil.Error, OSError, ValueError):
            continue
    return False


class Servicio:
    def __init__(self, ruta, datos, node):
        self.ruta, self.datos, self.node = ruta, datos, node
        self.archivo = (ruta.parent / datos['archivo']).resolve()
        self.cwd = ruta.parent / datos.get('cwd', '.')
        self.log = ruta.parent / 'logs' / (datos['id'] + '.log')
        self.log.parent.mkdir(exist_ok=True)
        self.registro = logging.Logger(datos['id'])
        handler = RotatingFileHandler(self.log, maxBytes=2*1024**2, backupCount=3, encoding='utf8', delay=True)
        handler.setFormatter(logging.Formatter('%(asctime)s  %(message)s', '%Y-%m-%d %H:%M:%S'))
        self.registro.addHandler(handler)
        self.proceso = None
        self.intentos = self.plazo = self.ram = 0
        self.error = ''

    @property
    def activo(self):
        return self.datos.get('encendido', False)

    def alternar(self):
        cambiar(self.ruta, self.datos, not self.activo)
        self.datos['encendido'] = not self.activo
        self.reiniciar()

    def _salida(self, proc):
        with proc.stdout as salida:
            for linea in salida:
                self.registro.info(linea.rstrip())

    def _fallo(self, motivo):
        self.error = motivo
        self.registro.warning(motivo)
        self.plazo = time.monotonic() + min(300, 10 * 2**min(self.intentos, 5))
        self.intentos += 1

    def actualizar(self):
        if not self.activo:
            return 'Apagado'
        proc = self.proceso
        if proc and proc.poll() is not None:
            self.proceso = None
            self.ram = 0
            if time.monotonic() - self.inicio > 120:
                self.intentos = 0
            self._fallo(f'Proceso terminado · código {proc.returncode}')
        if not self.proceso:
            if time.monotonic() >= self.plazo:
                try:
                    if not self.node:
                        raise OSError('No se encontró node.exe')
                    if not self.archivo.is_file() or not self.cwd.is_dir():
                        raise OSError('Falta el archivo JS o su directorio')
                    if ocupado(self.archivo):
                        raise OSError('Ya se ejecuta fuera del panel')
                    self.proceso = psutil.Popen([str(self.node), str(self.archivo)], cwd=self.cwd,
                        creationflags=subprocess.CREATE_NO_WINDOW, stdin=subprocess.DEVNULL,
                        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf8', errors='replace')
                    self.inicio = time.monotonic()
                    self.hora = time.strftime('%H:%M:%S')
                    self.registro.info('Inicio · PID %d', self.proceso.pid)
                    threading.Thread(target=self._salida, args=(self.proceso,), daemon=True).start()
                except (OSError, psutil.Error) as e:
                    self._fallo(str(e))
            if not self.proceso:
                return f'{self.error} · Reintento en {max(1, round(self.plazo-time.monotonic()))} s'
        try:
            self.ram = self.proceso.memory_info().rss / 1048576
        except psutil.Error:
            self.ram = 0
        return f'Encendido · PID {self.proceso.pid} · {self.ram:.0f} MB · desde {self.hora}'

    def parar(self):
        proc = self.proceso
        if proc and proc.poll() is None:
            try:
                hijos = proc.children(recursive=True)
                proc.terminate()
                for hijo in hijos:
                    try:
                        hijo.terminate()
                    except psutil.NoSuchProcess:
                        pass
                proc.wait(timeout=3)
            except psutil.NoSuchProcess:
                pass
            self.registro.info('Detenido por el panel')
        self.proceso = None
        self.ram = 0

    def reiniciar(self):
        self.parar()
        self.plazo = self.intentos = 0
        self.error = ''
        self.actualizar()

    def cerrar(self):
        self.parar()
        for h in self.registro.handlers:
            h.close()


class Supervisor:
    def __init__(self, base):
        self.ruta = base.resolve() / 'panel_config.json'
        self.lista = {}

    def recargar(self):
        config = leer(self.ruta)
        node = node_exe(self.ruta.parent, config.get('node'))
        nuevos = {}
        for s in config['servicios']:
            anterior = self.lista.get(s['id'])
            if anterior and anterior.node == node and anterior.datos == s:
                nuevos[s['id']] = anterior
            else:
                nuevos[s['id']] = Servicio(self.ruta, s, node)
        for k, anterior in self.lista.items():
            if nuevos.get(k) is not anterior:
                anterior.cerrar()
        self.lista = nuevos

    def cerrar(self):
        for servicio in self.lista.values():
            servicio.cerrar()
