"""Serve an isolated local preview. No AIS data is served or saved here."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import copy, copytree
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]

if __name__ == '__main__':
    with TemporaryDirectory() as tmp:
        site = Path(tmp)
        for name in ['index.html', 'bulk-carrier.svg', 'harbour-map.png', 'ship-art.js', 'ais.js', 'ais.css', 'water.json']:
            copy(ROOT / name, site)
        copytree(ROOT / 'vessels', site / 'vessels')
        js = (ROOT / 'app.js').read_text().replace(
            './movements.json', 'https://wadenick.github.io/ships-coming/movements.json')
        (site / 'app.js').write_text(js)
        handler = partial(SimpleHTTPRequestHandler, directory=tmp)
        with ThreadingHTTPServer(('127.0.0.1', 8799), handler) as server:
            print('http://127.0.0.1:8799/', flush=True)
            server.serve_forever()
