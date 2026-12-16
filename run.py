"""Arranca la app en http://127.0.0.1:8000 y abre el navegador."""
import os
import socket
import threading
import webbrowser

import uvicorn

HOST = "127.0.0.1"  # solo local: nunca 0.0.0.0
PUERTO = 8000
URL = f"http://{HOST}:{PUERTO}"


def puerto_ocupado() -> bool:
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex((HOST, PUERTO)) == 0


if __name__ == "__main__":
    abrir = not os.environ.get("CUENTAS_SIN_NAVEGADOR")
    if puerto_ocupado():
        print(f"La app ya está abierta en {URL}")
        if abrir:
            webbrowser.open(URL)
    else:
        if abrir:
            threading.Timer(1.5, webbrowser.open, [URL]).start()
        uvicorn.run("app.main:app", host=HOST, port=PUERTO)
