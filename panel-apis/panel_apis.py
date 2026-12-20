import ctypes
import hashlib
import queue
import sys
import threading
import tkinter as tk
from pathlib import Path
from tkinter import messagebox, ttk
from tkinter.scrolledtext import ScrolledText

import psutil
import pystray
from PIL import Image, ImageTk
from servicios import Supervisor

AZUL, VERDE, GRIS = '#122846', '#006c56', '#4b5e6c'
FONDO = '#edf1f5'
TITULO = 'Panel de APIs · Hipergalerías'


def boton(frame, nombre, accion):
    return tk.Button(frame, text=nombre, command=accion, bg='#e3edee', fg='#164e50',
                     font=('Segoe UI', 10), relief='flat', cursor='hand2', padx=12, pady=5,
                     highlightthickness=2, highlightcolor=AZUL, highlightbackground=frame['bg'])


class Panel:
    def __init__(self, root, base, evento):
        self.root, self.evento = root, evento
        self.motor = Supervisor(base)
        self.mensajes = queue.SimpleQueue()
        self.filas = {}
        root.title(TITULO)
        root.configure(bg=FONDO)
        root.geometry(f'900x{min(820, root.winfo_screenheight()-96)}')
        root.minsize(720, 380)
        root.protocol('WM_DELETE_WINDOW', self.ocultar)
        root.bind('<Unmap>', self.minimizar)
        root.bind('<F5>', lambda _: self.recargar())
        cab = tk.Frame(root, bg=AZUL, padx=22, pady=14)
        cab.pack(fill='x')
        tk.Label(cab, text='Panel de APIs', font=('Segoe UI', 17, 'bold'), bg=AZUL, fg='white').pack(side='left')
        self.contador = tk.Label(cab, bg=AZUL, fg='#b5eedc', font=('Segoe UI', 11))
        self.contador.pack(side='right')
        pie = tk.Frame(root, bg='white', padx=12, pady=7)
        pie.pack(side='bottom', fill='x')
        self.ram = tk.Label(pie, bg='white', fg=GRIS, font=('Segoe UI', 10))
        self.ram.pack(side='left')
        boton(pie, 'Salir', self.salir).pack(side='right')
        boton(pie, 'Actualizar lista', self.recargar).pack(side='right', padx=6)
        self.canvas = tk.Canvas(root, bg=FONDO, highlightthickness=0, yscrollincrement=20)
        barra = ttk.Scrollbar(root, command=self.canvas.yview)
        barra.pack(side='right', fill='y')
        self.canvas.configure(yscrollcommand=barra.set)
        self.canvas.pack(fill='both', expand=True)
        self.contenido = tk.Frame(self.canvas, bg=FONDO, padx=14, pady=8)
        self.ventana = self.canvas.create_window(0, 0, anchor='nw', window=self.contenido)
        self.contenido.bind('<Configure>', lambda _: self.canvas.configure(scrollregion=self.canvas.bbox('all')))
        self.canvas.bind('<Configure>', lambda e: self.canvas.itemconfigure(self.ventana, width=e.width))
        root.bind('<MouseWheel>', self.rueda)
        self.icono = Image.open(Path(__file__).with_name('galerias-180.png') if getattr(sys,'frozen',False)
                                else base / 'galerias-180.png').convert('RGBA')
        self.imagen = ImageTk.PhotoImage(self.icono)
        root.iconphoto(True, self.imagen)
        self.tray = pystray.Icon('PanelAPIs', self.icono, TITULO, pystray.Menu(
            pystray.MenuItem('Mostrar panel', lambda: self.mensajes.put(self.mostrar), default=True),
            pystray.MenuItem('Actualizar lista', lambda: self.mensajes.put(self.recargar)),
            pystray.MenuItem('Salir', lambda: self.mensajes.put(self.salir))))
        threading.Thread(target=self.bandeja, daemon=True).start()
        self.recargar()
        self.tick()
        self.leer_mensajes()

    def bandeja(self):
        try:
            self.tray.run()
        finally:
            self.mensajes.put(self.mostrar)

    def leer_mensajes(self):
        if ctypes.windll.kernel32.WaitForSingleObject(ctypes.c_void_p(self.evento), 0) == 0:
            self.mostrar()
        while not self.mensajes.empty():
            self.mensajes.get()()
        if not self.fin:
            self.root.after(250, self.leer_mensajes)

    fin = False

    def ocultar(self):
        if self.tray.visible:
            self.root.withdraw()
        else:
            self.root.iconify()

    def minimizar(self, e):
        if e.widget is self.root and self.root.state() == 'iconic' and self.tray.visible:
            self.root.after_idle(self.root.withdraw)

    def mostrar(self):
        self.root.deiconify()
        self.root.lift()
        self.root.focus_force()

    def salir(self):
        self.mostrar()
        if messagebox.askyesno(TITULO, '¿Detener los servicios y salir? Se conservarán los interruptores para el próximo inicio.'):
            self.fin = True
            self.tray.stop()
            self.root.destroy()

    def rueda(self, e):
        if self.contenido.winfo_height() > self.canvas.winfo_height():
            self.canvas.yview_scroll(-int(e.delta / 40), 'units')

    def enfocar(self, marco):
        y = marco.winfo_y()
        if y < self.canvas.canvasy(0) or y + marco.winfo_height() > self.canvas.canvasy(self.canvas.winfo_height()):
            self.canvas.yview_moveto(y / max(1, self.contenido.winfo_height()))

    def registro(self, servicio):
        win = tk.Toplevel(self.root)
        win.title('Registro · '+servicio.datos.get('nombre',servicio.datos['id']))
        texto = ScrolledText(win, bg=AZUL, fg='white', font=('Consolas', 10), wrap='word')
        texto.pack(fill='both', expand=True)
        def actualizar():
            if not win.winfo_exists():
                return
            try:
                with servicio.log.open('rb') as f:
                    f.seek(max(0, servicio.log.stat().st_size - 65536))
                    valor = f.read().decode('utf8', 'replace')
            except OSError:
                valor = 'Sin registros disponibles.'
            if texto.get('1.0', 'end-1c') != valor:
                texto.config(state='normal')
                texto.delete('1.0', 'end')
                texto.insert('end', valor)
                texto.see('end')
                texto.config(state='disabled')
            win.after(2000, actualizar)
        actualizar()

    def recargar(self):
        try:
            self.motor.recargar()
        except Exception as e:
            self.mostrar()
            messagebox.showerror('Revisar panel_config.json', str(e))
            return
        for w in self.contenido.winfo_children():
            w.destroy()
        self.filas.clear()
        for s in self.motor.lista.values():
            self.tarjeta(s)
        self.refrescar()

    def tarjeta(self, s):
        marco = tk.Frame(self.contenido, bg='white', padx=12, pady=8, highlightthickness=1, highlightbackground='#d7e0e6')
        marco.pack(fill='x', pady=3)
        interruptor = tk.Canvas(marco, width=62, height=36, bg='white', cursor='hand2', takefocus=True,
                               highlightthickness=2, highlightcolor=AZUL, highlightbackground='white')
        interruptor.pack(side='left', padx=(0, 14))
        def actuar(accion):
            try:
                accion()
                self.refrescar()
            except Exception as e:
                messagebox.showerror(TITULO, str(e))
        for ev in ['<Button-1>', '<space>', '<Return>']:
            interruptor.bind(ev, lambda _: actuar(s.alternar))
        registro = boton(marco, 'Registro', lambda: self.registro(s))
        registro.pack(side='right')
        reinicio = boton(marco, 'Reiniciar', lambda: actuar(s.reiniciar))
        reinicio.pack(side='right', padx=6)
        for w in [interruptor, registro, reinicio]:
            w.bind('<FocusIn>', lambda _: self.enfocar(marco))
        tk.Label(marco, text=s.datos.get('nombre', s.datos['id']), bg='white', fg=AZUL,
                 font=('Segoe UI', 12, 'bold')).pack(anchor='w')
        tk.Label(marco, text=s.datos.get('desc', ''), bg='white', fg=GRIS, font=('Segoe UI', 10)).pack(anchor='w')
        estado = tk.Label(marco, bg='white', font=('Segoe UI', 10), justify='left')
        estado.pack(anchor='w')
        marco.bind('<Configure>', lambda e: estado.configure(wraplength=max(260, e.width-340)))
        self.filas[s] = interruptor, estado, reinicio

    def refrescar(self):
        vivos = 0
        for s, (c, estado, reinicio) in self.filas.items():
            detalle = s.actualizar()
            vivos += int(bool(s.proceso))
            color = VERDE if s.proceso else '#963e10' if s.activo else GRIS
            estado.configure(text=detalle, fg=color)
            reinicio.config(state='normal' if s.activo else 'disabled')
            c.delete('all')
            c.create_line(18, 18, 48, 18, width=30, fill=color if s.activo else '#89999f', capstyle='round')
            x = 48 if s.activo else 18
            c.create_oval(x-12, 6, x+12, 30, fill='white', outline='')
        self.contador.config(text=f'{vivos} de {len(self.filas)} encendidos')
        memoria = sum(s.ram for s in self.filas)
        libre = psutil.disk_usage(str(self.motor.ruta.parent)).free / 1024**3
        self.ram.config(text=f'RAM APIs: {memoria:.0f} MB    ·    Equipo: {psutil.virtual_memory().percent:.0f} %    ·    Disco libre: {libre:.1f} GB')

    def tick(self):
        self.refrescar()
        self.root.after(2000, self.tick)


def main():
    base = Path(sys.executable if getattr(sys,'frozen',False) else __file__).resolve().parent.parent
    nombre = 'Local\\GaleriasAPIs-' + hashlib.sha256(str(base).lower().encode()).hexdigest()[:20]
    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    kernel.CreateEventW.restype = ctypes.c_void_p
    evento = kernel.CreateEventW(None, False, False, nombre)
    if not evento:
        raise ctypes.WinError(ctypes.get_last_error())
    if ctypes.get_last_error() == 183:
        kernel.SetEvent(ctypes.c_void_p(evento))
        return
    ctypes.windll.user32.SetProcessDPIAware()
    root = tk.Tk()
    panel = Panel(root, base, evento)
    if '--minimizado' in sys.argv:
        root.after(500, panel.ocultar)
    try:
        root.mainloop()
    finally:
        panel.motor.cerrar()


if __name__ == '__main__':
    main()
