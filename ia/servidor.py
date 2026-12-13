import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from modelo import predecir, recomendar_compras

class Manejador(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path not in ("/analizar", "/analizar-compras"):
            return self.responder(404, {"error": "Ruta no encontrada"})
        try:
            d = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            if self.path == "/analizar":
                self.responder(200, predecir(d["historial"], d["fecha"]))
            else:
                self.responder(200, {"recomendaciones": recomendar_compras(d["productos"])})
        except (ValueError, KeyError, TypeError) as e:
            self.responder(400, {"error": str(e)})

    def responder(self, estado, cuerpo):
        datos = json.dumps(cuerpo).encode()
        self.send_response(estado)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

ThreadingHTTPServer(("127.0.0.1", 8001), Manejador).serve_forever()
