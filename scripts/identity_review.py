"""Attach reviewed identifiers to movements and list distinct unresolved calls."""
from collections import defaultdict
import json
from pathlib import Path
import sys


def key(name, kind):
    return tuple(' '.join(value.split()).casefold() for value in (name, kind))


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
    schedule, registry, queue = map(Path, sys.argv[1:])
    data = json.loads(schedule.read_text())
    pending = enrich(data['movements'], json.loads(registry.read_text()))
    schedule.write_text(json.dumps(data, ensure_ascii=False, indent=2))
    queue.write_text(json.dumps(pending, ensure_ascii=False, indent=2))
    print(f'{len(pending)} distinct vessel identities awaiting review.')
    for item in pending:
        print(f"- {item['name']} ({item['type']}, {item['reason']})")
