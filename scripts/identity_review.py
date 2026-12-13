"""Attach reviewed identifiers to movements and list distinct unresolved calls."""
from collections import defaultdict
import json
from pathlib import Path
import sys


def key(name, kind):
    return tuple(' '.join(value.split()).casefold() for value in (name, kind))


def retain_verified(registry, movements):
    """Remember identifiers supplied by trusted schedule records before enriching any row."""
    for ship in movements:
        imo = str(ship.get('imo', ''))
        if len(imo) != 7 or not imo.isascii() or not imo.isdigit():
            continue
        if sum(int(digit) * weight for digit, weight in zip(imo, range(7, 1, -1))) % 10 != int(imo[-1]):
            continue
        registry.setdefault(imo, {'name': ship['name'], 'type': ship['type'],
                                  'source': 'Previously verified schedule movement'})


def enrich(movements, registry):
    index = defaultdict(list)
    for imo, ship in registry.items():
        index[key(ship['name'], ship['type'])].append(imo)
    pending = {}
    for ship in movements:
        if ship.get('imo'):
            continue
        identity = key(ship['name'], ship['type'])
        matches = index[identity]
        if len(matches) == 1:
            ship['imo'] = matches[0]
        elif identity not in pending:
            pending[identity] = {'name': ship['name'], 'type': ship['type'],
                                 'reason': 'ambiguous' if matches else 'unreviewed'}
    return list(pending.values())


if __name__ == '__main__':
    schedule, registry, queue, published, previous = map(Path, sys.argv[1:])
    data = json.loads(schedule.read_text())
    identities = json.loads(published.read_text())
    identities.update(json.loads(registry.read_text()))
    if previous.exists():
        retain_verified(identities, json.loads(previous.read_text())['movements'])
    retain_verified(identities, data['movements'])
    pending = enrich(data['movements'], identities)
    published.write_text(json.dumps(identities, ensure_ascii=False, indent=2))
    schedule.write_text(json.dumps(data, ensure_ascii=False, indent=2))
    queue.write_text(json.dumps(pending, ensure_ascii=False, indent=2))
    print(f'{len(pending)} distinct vessel identities awaiting review.')
    for item in pending:
        print(f"- {item['name']} ({item['type']}, {item['reason']})")
