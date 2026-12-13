const select = selector => document.querySelector(selector);
const zone = 'Australia/Sydney';
const day = new Intl.DateTimeFormat('en-AU', { timeZone: zone, day: 'numeric', month: 'short' });
const movementDay = new Intl.DateTimeFormat('en-AU', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'short' });
const clock = new Intl.DateTimeFormat('en-AU', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const stamp = time => day.format(time) + ' · ' + clock.format(time);
const filters = document.querySelectorAll('[data-filter]');
const list = select('.movements');
select('.ship-media').append(select('.hero .tracker').cloneNode(true));
document.querySelectorAll('.chart').forEach((chart, index) => {
  const tip = chart.querySelector('.map-tip');
  tip.id = 'map-tip-' + index;
  chart.setAttribute('aria-describedby', tip.id);
  const show = () => { tip.hidden = false; };
  const hide = () => { tip.hidden = true; };
  chart.addEventListener('mouseenter', show);
  chart.addEventListener('focus', show);
  chart.addEventListener('mouseleave', hide);
  chart.addEventListener('blur', hide);
  chart.closest('dialog')?.addEventListener('close', hide);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !tip.hidden) {
      event.preventDefault();
      hide();
    }
  });
});
let filter = 'all';
let schedule;
let upcoming = [];

function setDirection(element, ship) {
  const departure = ship.direction === 'out';
  element.textContent = departure ? 'Departure' : 'Arrival';
  element.classList.toggle('outbound', departure);
}

const library = fetch('./vessels/index.json')
  .then(response => response.json())
  .catch(() => ({}));

function captionLink(label, url) {
  const link = document.createElement('a');
  link.href = url;
  link.textContent = label;
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

const contribute = select('.contribute');
const addPhoto = contribute.querySelector('button');
const photoTip = select('#photo-tip');
function showPhotoTip() { photoTip.hidden = false; }
function hidePhotoTip() { photoTip.hidden = true; }
contribute.onmouseenter = addPhoto.onfocus = addPhoto.onclick = showPhotoTip;
contribute.onmouseleave = addPhoto.onblur = select('dialog').onclose = hidePhotoTip;
select('dialog').addEventListener('pointerdown', event => {
  if (!contribute.contains(event.target)) hidePhotoTip();
});
select('dialog').addEventListener('keydown', event => {
  if (event.key === 'Escape' && !photoTip.hidden) {
    event.preventDefault();
    hidePhotoTip();
  }
});

async function showPortrait(ship) {
  contribute.hidden = true;
  const figure = select('#ship-image');
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 84;
  canvas.setAttribute('role', 'img');
  const caption = select('#ship-credit');
  caption.textContent = drawVessel(canvas, ship.type) + ' · Illustration';
  figure.replaceChildren(canvas);

  // The published schedule lacks IMO numbers. Require a unique, reviewed
  // name and type pair, and prefer an explicit IMO when available.
  const matches = Object.entries(await library).filter(([imo, record]) =>
    ship.imo ? String(ship.imo) === imo :
      record.name.toLowerCase() === ship.name.toLowerCase() &&
      record.type.toLowerCase() === ship.type.toLowerCase());
  if (!figure.contains(canvas)) return;
  if (matches.length !== 1) {
    contribute.hidden = false;
    return;
  }

  const [imo, record] = matches[0];
  const photo = new Image();
  photo.alt = record.picturedAs + (record.date ? ', ' + record.date : '');
  photo.src = './vessels/' + imo + '.jpg';
  try {
    await photo.decode();
  } catch {
    return;
  }
  // A slow photo may finish after the visitor opens another vessel.
  if (!figure.contains(canvas)) return;
  const licence = record.licenseUrl ? captionLink(record.license, record.licenseUrl) : record.license;
  caption.replaceChildren();
  if (record.name !== record.picturedAs) caption.append('Photographed as ' + record.picturedAs + ' · ');
  if (record.date) caption.append(record.date.slice(0, 4) + ' · ');
  caption.append(captionLink(record.credit, record.source), ' · ', licence);
  canvas.replaceWith(photo);
}

const dialog = select('dialog');
let visibleShips = [];
let selectedShip;

function details(ship) {
  selectedShip = ship;
  hidePhotoTip();
  showPortrait(ship);
  setDirection(select('#ship-direction'), ship);
  select('#ship-name').textContent = ship.name;
  select('#ship-time-label').textContent = ship.direction === 'in' ? 'Scheduled arrival' : 'Scheduled departure';
  select('#ship-time').textContent = stamp(ship.time);
  select('#ship-type').textContent = ship.type || '—';
  select('#origin').textContent = ship.origin || '—';
  select('#destination').textContent = ship.destination || '—';
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function movementIndex(ship) {
  return visibleShips.findIndex(item => item.name === ship.name &&
    item.time === ship.time && item.direction === ship.direction);
}

function arrowStep(event) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return 0;
  return event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
}

list.addEventListener('keydown', event => {
  const step = arrowStep(event);
  const button = event.target.closest('.row');
  if (!step || !button) return;
  event.preventDefault();
  const rows = [...list.querySelectorAll('.row')];
  rows[rows.indexOf(button) + step]?.focus();
});

dialog.addEventListener('keydown', event => {
  const step = arrowStep(event);
  if (!step) return;
  event.preventDefault();
  const next = visibleShips[movementIndex(selectedShip) + step];
  if (next) details(next);
});

dialog.addEventListener('close', () => {
  const index = movementIndex(selectedShip);
  if (index >= 0) list.querySelectorAll('.row')[index]?.focus();
});

function row(ship, index, ships) {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.className = 'row';
  button.innerHTML = '<span class="date"></span><time></time><span class="direction"></span>' +
    '<span class="name"></span><span class="type"></span><span class="port"></span>';
  button.querySelector('.date').textContent = day.format(ship.time);
  button.querySelector('time').textContent = clock.format(ship.time);
  setDirection(button.querySelector('.direction'), ship);
  button.querySelector('.name').textContent = ship.name;
  button.querySelector('.type').textContent = ship.type || '—';
  const inbound = ship.direction === 'in';
  const port = inbound ? ship.origin : ship.destination;
  button.querySelector('.port').textContent = port ? (inbound ? 'From ' : 'To ') + port : '—';
  button.onclick = () => details(ship);
  if (index === 0 || day.format(ships[index - 1].time) !== day.format(ship.time)) {
    const heading = document.createElement('span');
    heading.className = 'movement-day';
    heading.textContent = movementDay.format(ship.time);
    item.append(heading);
  }
  item.append(button);
  return item;
}

function renderRows() {
  const matches = upcoming.slice(1).filter(ship => filter === 'all' || ship.direction === filter);
  visibleShips = matches.slice(0, 10);
  list.replaceChildren(...visibleShips.map(row));
  select('#empty').hidden = matches.length > 0;
}

for (const button of filters) {
  button.onclick = () => {
    filter = button.dataset.filter;
    for (const option of filters) option.setAttribute('aria-pressed', String(option === button));
    renderRows();
  };
}

function render() {
  const now = Date.now();
  const future = schedule?.movements.filter(ship => ship.time >= now - 59999) || [];
  const next = future[0];
  select('.hero-copy').hidden = !next;
  select('#fallback').hidden = Boolean(next);
  select('.eyebrow').textContent = next ? 'Next expected ship movement' : 'Newcastle Harbour';
  select('.more').hidden = !next;
  if (!next) {
    upcoming = [];
    visibleShips = [];
    select('main > .section-heading .subtle').textContent = 'Newcastle local time';
  }
  select('.later').hidden = future.length < 2;
  const status = select('#status');
  if (!schedule) {
    status.textContent = '';
    return;
  }
  const stale = now - schedule.updatedAt >= 30 * 60 * 1000;
  status.textContent = (stale ? 'Schedule may be outdated. ' : '') + 'Updated ' + stamp(schedule.updatedAt) + ' · Port Authority of NSW';
  if (!next) {
    status.textContent = 'No upcoming movements in this update. ' + status.textContent;
    return;
  }
  if (next === upcoming[0]) return;
  upcoming = future;
  select('main > .section-heading .subtle').textContent = day.format(next.time) + ' · Newcastle local time';
  setDirection(select('.hero .direction'), next);
  select('.hero time').textContent = clock.format(next.time);
  select('#next-ship').textContent = next.name;
  select('.hero-copy .hero-note').textContent = next.direction === 'in'
    ? 'Scheduled arrival. The ship may pass Nobby’s breakwall earlier.'
    : 'Scheduled departure. The ship may pass Nobby’s breakwall later.';
  select('#details').onclick = () => details(next);
  renderRows();
}

async function refresh() {
  try {
    const response = await fetch('./movements.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('Schedule unavailable');
    const data = await response.json();
    if (data.updatedAt) {
      const updatedAt = Date.parse(data.updatedAt);
      const movements = data.movements.map(ship => ({ ...ship, time: Date.parse(ship.time) }));
      if (!Number.isFinite(updatedAt) || movements.some(ship => !Number.isFinite(ship.time))) {
        throw new Error('Invalid schedule dates');
      }
      schedule = { updatedAt, movements };
    } else {
      schedule = null;
    }
  } catch (error) {
    console.warn(error);
  }
  render();
}
refresh();
setInterval(render, 30000);
setInterval(refresh, 300000);
