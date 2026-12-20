from pathlib import Path
import os
import subprocess
import sys
from zipfile import ZipFile, ZIP_DEFLATED

os.chdir(Path(__file__).resolve().parent)
subprocess.run([sys.executable, '-m', 'PyInstaller', '--clean', '--noconfirm', '--windowed', '--onedir',
                '--name', 'PanelAPIs', '--icon', '../galerias-180.png','--add-data', '../galerias-180.png:.',
                '--hidden-import', 'pystray._win32', '--log-level', 'WARN', 'panel_apis.py'], check=True)
with ZipFile('PanelAPIs-2.0.zip', 'w', ZIP_DEFLATED) as zipfile:
    for archivo in Path('dist/PanelAPIs').rglob('*'):
        if archivo.is_file():
            zipfile.write(archivo, archivo.relative_to('dist'))
    for nombre in ['README.md','instalar_inicio_automatico.bat','quitar_inicio_automatico.bat']:
        zipfile.write(nombre)
print('Listo: PanelAPIs-2.0.zip')
