from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial
import webbrowser
from urllib.parse import parse_qs, unquote,urlsplit
import json
from noticias_rr import consultar



class Local(SimpleHTTPRequestHandler):
    def do_GET(self):
        caminho = urlsplit(self.path)
        if caminho.path != '/api/rt-noticias':
            return super().do_GET()
        if self.headers.get('Host') != '127.0.0.1:8766':
            return self.send_error(403)
        try:
            resposta = consultar(parse_qs(caminho.query))
            codigo = 200
        except RuntimeError:
            resposta = {'erro': 'Fontes de notícias indisponíveis'}
            codigo = 503
        conteudo = json.dumps(resposta, ensure_ascii=False).encode()
        self.send_response(codigo)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(conteudo)))
        self.end_headers()
        self.wfile.write(conteudo)

    def list_directory(self, path):
        self.send_error(403)
    def send_head(self):
        parts=unquote(urlsplit(self.path).path).replace(chr(92),'/').split('/')
        if any(p.startswith('.') for p in parts) or self.headers.get('Host')!='127.0.0.1:8766':
            self.send_error(403)
            return None
        return super().send_head()

if __name__=='__main__':
    addr='http://127.0.0.1:8766/#sefaz-pdf'
    with ThreadingHTTPServer(('127.0.0.1',8766),partial(Local,directory=str(Path(__file__).resolve().parents[1]))) as server:
        print('Abra',addr,'e mantenha esta janela aberta. Para sair, pressione Ctrl+C.',flush=True)
        webbrowser.open(addr)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
