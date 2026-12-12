"""Build a Newcastle Harbour schedule snapshot from the authorised HTML table."""
from datetime import datetime
from html.parser import HTMLParser
import json
from pathlib import Path
import sys
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

SOURCE = 'https://www.portauthoritynsw.com.au/port-operations/newcastle-harbour/newcastle-harbour-daily-vessel-movements'
SYDNEY = ZoneInfo('Australia/Sydney')


class Schedule(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = []
        self.row = {}
        self.field = None

    def handle_starttag(self, tag, attrs):
        if tag == 'tr':
            self.row = {}
        elif tag == 'td':
            self.field = dict(attrs).get('headers', '').removeprefix('view-').removesuffix('-table-column')
            self.row[self.field] = ''
        elif tag == 'br':
            self.handle_data(' ')

    def handle_data(self, text):
        if self.field:
            self.row[self.field] += text

    def handle_endtag(self, tag):
        if tag == 'td':
            self.field = None
        elif tag == 'tr' and 'movement-type' in self.row:
            self.rows.append({k: ' '.join(v.split()) for k, v in self.row.items()})


def scheduled_time(text, now):
    # The table omits the year and can span New Year's Eve.
    for year in (now.year, now.year + 1, now.year - 1):
        try:
            local = datetime.strptime(f'{year} {text}', '%Y %a %d %b %H:%M').replace(tzinfo=SYDNEY)
        except ValueError:
            continue
        if abs((local - now).days) <= 31 and local.strftime('%a') == text[:3]:
            return local
    raise ValueError(f'Unexpected date: {text}')


def snapshot(html, now):
    parser = Schedule()
    parser.feed(html)
    movements = []
    for row in parser.rows:
        kind = row['movement-type']
        if kind == 'Shift':
            continue
        direction = {'Arrival': 'in', 'Departure': 'out'}[kind]
        when = scheduled_time(row['time'], now)
        if not row['vessel-name']:
            raise ValueError('Missing vessel name')
        movements.append(dict(name=row['vessel-name'], time=when.isoformat(),
                              direction=direction, type=row['vessel-type'],
                              origin=row['origin'], destination=row['destination']))
    if not any(datetime.fromisoformat(item['time']) > now for item in movements):
        raise ValueError('No upcoming movements, retaining previous deployment')
    return dict(updatedAt=now.isoformat(), movements=sorted(movements, key=lambda item: datetime.fromisoformat(item['time'])))


if __name__ == '__main__':
    if len(sys.argv) > 1:
        html = Path(sys.argv[1]).read_text()
    else:
        request = Request(SOURCE, headers={'User-Agent': 'ShipsComing/1.0 (+https://github.com/wadenick/ships-coming)'})
        with urlopen(request, timeout=30) as response:
            html = response.read().decode()
    data = snapshot(html, datetime.now(SYDNEY))
    print(json.dumps(data, ensure_ascii=False, indent=2))
