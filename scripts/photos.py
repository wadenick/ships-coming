"""Search Commons for review, or import an explicitly reviewed IMO and Commons page."""
import argparse
import json
from html import unescape
from pathlib import Path
import re
import subprocess
import time
from urllib.parse import urlencode, urlparse

ROOT = Path(__file__).resolve().parents[1]
LIBRARY = ROOT / 'vessels'
AGENT = 'ShipsComing/1.0 (https://github.com/wadenick/ships-coming)'


def fetch(url):
    return subprocess.check_output(['curl', '-fsS', '--max-time', '20', '-A', AGENT, url])


def commons(**params):
    query = urlencode(dict(action='query', format='json', **params))
    return json.loads(fetch('https://commons.wikimedia.org/w/api.php?' + query))['query']


def search(schedule, registry):
    known = {(v['name'].casefold(), v['type'].casefold()) for v in registry.values()}
    seen = set()
    for ship in json.loads(schedule.read_text())['movements']:
        name = ship['name']
        key = name.casefold(), ship['type'].casefold()
        if key in known or key in seen:
            continue
        seen.add(key)
        query = '"' + name.replace('"', '') + '" ship'
        result = commons(list='search', srsearch=query, srnamespace='6|14', srlimit=5, srprop='')
        print(name, ship['type'])
        for match in result['search']:
            print(' ', match['title'], 'https://commons.wikimedia.org/?curid=' + str(match['pageid']))
        if len(seen) == 20:
            break
        time.sleep(1)


def import_photo(registry, imo, page, name, kind, pictured_as):
    if not re.fullmatch(r'[0-9]{7}', imo) or sum(int(n)*(7-i) for i,n in enumerate(imo[:6])) % 10 != int(imo[-1]):
        raise ValueError('Invalid IMO')
    fields = 'Artist|LicenseShortName|LicenseUrl|DateTimeOriginal|Restrictions|Attribution'
    record = commons(pageids=page, prop='imageinfo', iiprop='url|extmetadata',
                     iiurlwidth=960, iiextmetadatafilter=fields)['pages'][page]
    if record['ns'] != 6 or not re.search(r'\bIMO '+imo+r'\b', record['title']):
        raise ValueError('Photo title must identify the reviewed IMO')
    info = record['imageinfo'][0]
    meta = {k: unescape(re.sub('<[^>]+>', '', v['value'])).strip() for k,v in info['extmetadata'].items()}
    license_name = meta['LicenseShortName']
    if meta.get('Restrictions') or not re.fullmatch(r'Public domain|CC0|CC BY(?:-SA)? [34]\.0', license_name):
        raise ValueError('Review licence and restrictions manually')
    credit = meta.get('Attribution') or meta['Artist']
    license_url = meta.get('LicenseUrl', '')
    if not credit or (license_name != 'Public domain' and urlparse(license_url).hostname != 'creativecommons.org'):
        raise ValueError('Missing or invalid attribution')
    url = info['thumburl']
    if urlparse(url).hostname not in ('thumb.wikimedia.org', 'upload.wikimedia.org'):
        raise ValueError('Unexpected image host')
    image = fetch(url)
    if not image.startswith(b'\xff\xd8\xff') or not image.endswith(b'\xff\xd9'):
        raise ValueError('Expected a JPEG thumbnail')
    registry[imo] = dict(name=name, type=kind, picturedAs=pictured_as or name,
                         date=meta.get('DateTimeOriginal', '')[:10], credit=credit,
                         source=info['descriptionurl'], license=license_name, licenseUrl=license_url)
    (LIBRARY / (imo + '.jpg')).write_bytes(image)
    (LIBRARY / 'index.json').write_text(json.dumps(registry, indent=2, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--search', type=Path, metavar='SCHEDULE')
    mode.add_argument('--reviewed', nargs=4, metavar=('IMO', 'PAGE_ID', 'NAME', 'TYPE'))
    parser.add_argument('--pictured-as')
    args = parser.parse_args()
    registry = json.loads((LIBRARY / 'index.json').read_text())
    if args.search:
        search(args.search, registry)
    else:
        import_photo(registry, *args.reviewed, args.pictured_as)
