const select = selector => document.querySelector(selector);
const zone = 'Australia/Sydney';
const day = new Intl.DateTimeFormat('en-AU', { timeZone: zone, day: 'numeric', month: 'short' });
const movementDay = new Intl.DateTimeFormat('en-AU', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'short' });
const clock = new Intl.DateTimeFormat('en-AU', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const stamp = time => day.format(time) + ' · ' + clock.format(time);
const filters = document.querySelectorAll('[data-filter]');
const list = select('.movements');
select('.ship-media').append(select('.hero .tracker').cloneNode(true));
let filter = 'all';
let listPage = 0;
const pageSize = 10;
const listLimit = 30;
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
const identities = fetch('./vessels/identities.json')
  .then(response => response.json())
  .catch(() => ({}));

function captionLink(label, url) {
  if (!/^https:\/\//i.test(String(url || ''))) {
    const text = document.createElement('span');
    text.textContent = label;
    return text;
  }
  const link = document.createElement('a');
  link.href = url;
  link.textContent = label;
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

const contribute = select('.contribute');
const addPhoto = select('#add-photo');
const retryCommons = select('#retry-commons');
const photoStatus = select('#commons-photo-status');
const photoGallery = select('#commons-photo-gallery');
const photoDraft = select('#photo-draft');
const photoDescription = select('#photo-description');
const photoTitle = select('#photo-title');
const uploadLink = select('#commons-upload');
const photoInputs = {
  name: select('#photo-name'),
  buildYear: select('#photo-build-year'),
  imo: select('#photo-imo'),
  location: select('#photo-location'),
  year: select('#photo-year')
};
const commonsPhotoCache = new Map();
let currentGallery = null;
let portraitVersion = 0;

function composePhotoDescription() {
  const name = photoInputs.name.value.trim();
  const buildYear = photoInputs.buildYear.value.trim();
  const imo = photoInputs.imo.value.trim();
  const location = photoInputs.location.value.trim();
  const year = photoInputs.year.value.trim();
  return [
    name && (name + (buildYear ? ' (ship, ' + buildYear + ')' : '') + (imo ? ' IMO ' + imo : '')),
    !name && imo && 'IMO ' + imo,
    location && 'in ' + location,
    year
  ].filter(Boolean).join(', ');
}

function updateUploadLink() {
  const params = new URLSearchParams({
    captionlang: 'en', caption: photoDescription.value,
    descriptionlang: 'en', description: photoDescription.value
  });
  const imo = photoInputs.imo.value.trim();
  if (imo) params.set('categories', 'IMO ' + imo);
  uploadLink.href = 'https://commons.wikimedia.org/wiki/Special:UploadWizard?' + params.toString().replace(/\+/g, '%20');
}

function updateGeneratedDescription() {
  photoDescription.value = composePhotoDescription();
  const name = photoInputs.name.value.trim();
  photoTitle.value = name ? name + ' at Newcastle Harbour' : '';
  select('#copy-photo-title').disabled = !name;
  select('#photo-title-status').textContent = '';
  updateUploadLink();
}

select('#copy-photo-title').onclick = async () => {
  try {
    await navigator.clipboard.writeText(photoTitle.value);
    select('#photo-title-status').textContent = 'Title copied. Paste it into the Commons file title.';
  } catch {
    photoTitle.select();
    select('#photo-title-status').textContent = 'Select and copy this title, then paste it into the Commons file title.';
  }
};

async function preparePhotoDraft(ship) {
  photoDraft.hidden = true;
  addPhoto.setAttribute('aria-expanded', 'false');
  for (const field of Object.values(photoInputs)) field.value = '';
  photoInputs.name.value = ship.name;
  photoInputs.location.value = 'Newcastle Harbour';
  photoInputs.year.value = String(new Date().getFullYear());

  const verified = await identities;
  if (selectedShip !== ship) return;
  let imo = ship.imo ? String(ship.imo) : '';
  let record = imo ? verified[imo] : null;
  if (!record) {
    const matches = Object.entries(verified).filter(([, vessel]) =>
      vessel.name.toLowerCase() === ship.name.toLowerCase() &&
      String(vessel.type || '').toLowerCase() === String(ship.type || '').toLowerCase());
    if (matches.length === 1) [imo, record] = matches[0];
  }
  let imoSuggestion = false;
  if (!imo && window.shipComingAISIMO) {
    imo = String(window.shipComingAISIMO(ship) || '');
    imoSuggestion = Boolean(imo);
  }
  photoInputs.imo.value = imo;
  select('#photo-imo-note').textContent = imoSuggestion ? 'AIS match · confirm this number before using it.' : '';
  photoInputs.buildYear.value = record?.buildYear || '';
  updateGeneratedDescription();

  if (!photoInputs.buildYear.value && window.shipComingAISBuildYear) {
    const built = await window.shipComingAISBuildYear(ship, imo);
    if (selectedShip !== ship) return;
    if (!photoInputs.buildYear.value && built?.year) {
      photoInputs.buildYear.value = String(built.year);
      updateGeneratedDescription();
    }
  }
}

addPhoto.onclick = () => {
  photoDraft.hidden = !photoDraft.hidden;
  addPhoto.setAttribute('aria-expanded', String(!photoDraft.hidden));
  if (!photoDraft.hidden) photoInputs.name.focus();
};
for (const field of Object.values(photoInputs)) field.addEventListener('input', updateGeneratedDescription);
photoDescription.addEventListener('input', updateUploadLink);

retryCommons.onclick = () => selectedShip && showPortrait(selectedShip, true);
select('#previous-photo').onclick = () => currentGallery && showCommonsPhoto(currentGallery, currentGallery.index - 1);
select('#next-photo').onclick = () => currentGallery && showCommonsPhoto(currentGallery, currentGallery.index + 1);

function photoText(value) {
  if (!value) return '';
  return new DOMParser().parseFromString(String(value), 'text/html').body.textContent.trim();
}

function photoMetadata(metadata, key) {
  return photoText(metadata?.[key]?.value);
}

function isIMO(value) {
  return /^\d{7}$/.test(String(value || ''));
}

function normalizeMatchText(value) {
  return String(value || '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function containsPhrase(text, phrase) {
  const normalized = normalizeMatchText(text);
  const target = normalizeMatchText(phrase);
  return Boolean(target && (' ' + normalized + ' ').includes(' ' + target + ' '));
}

function commonsPhoto(page, imo, shipName, shipType, verifiedCategory) {
  const info = page.imageinfo?.[0];
  const metadata = info?.extmetadata || {};
  if (!info?.thumburl || !info?.descriptionurl) return null;
  const description = photoMetadata(metadata, 'ImageDescription');
  const categories = photoMetadata(metadata, 'Categories');
  const title = String(page.title || '').replace(/^File:/, '');
  const escapedIMO = String(imo || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exactIMO = escapedIMO && new RegExp('(?:IMO\\s*[:#]?\\s*|\\b)' + escapedIMO + '\\b', 'i');
  const categoryHasIMO = escapedIMO && new RegExp('(?:^|[|;])\\s*IMO[_ ]+' + escapedIMO + '(?:\\s*[|;]|$)', 'i').test(categories);
  const hasName = [title, description, categories].some(value => containsPhrase(value, shipName));
  const shipText = [title, description, categories].join(' ');
  const hasShipContext = containsPhrase(shipText, shipType) ||
    /\b(?:ship|vessel|boat|ferry|tanker|freighter|cargo|bulk carrier|container ship|cruise ship)\b/i.test(shipText);
  const identityEvidence = escapedIMO
    ? verifiedCategory || categoryHasIMO || exactIMO.test(description) ||
      (containsPhrase(title, shipName) && exactIMO.test(title))
    : hasName && hasShipContext;
  if (!identityEvidence) return null;
  const artist = photoMetadata(metadata, 'Artist') || photoMetadata(metadata, 'Credit');
  const license = photoMetadata(metadata, 'LicenseShortName');
  const licenseUrl = photoMetadata(metadata, 'LicenseUrl');
  const date = photoMetadata(metadata, 'DateTimeOriginal') || photoMetadata(metadata, 'DateTime');
  const timestamp = Date.parse(date) || Date.parse(info.timestamp) || 0;
  return {
    title,
    description: description.replace(/\s+/g, ' '),
    artist: artist.replace(/\s+/g, ' '),
    license,
    licenseUrl,
    date,
    timestamp,
    thumbnail: info.thumburl,
    pageUrl: info.descriptionurl,
    matchBasis: escapedIMO ? 'IMO' : 'vessel name'
  };
}

function lookupCommonsPhotos(imo, shipName, refresh = false) {
  const key = imo ? 'imo:' + imo : 'name:' + normalizeMatchText(shipName);
  if (refresh) commonsPhotoCache.delete(key);
  if (commonsPhotoCache.has(key)) return commonsPhotoCache.get(key);
  const request = (async () => {
    async function fetchPages(searchParams) {
      const pages = [];
      let continuation;
      do {
        const params = new URLSearchParams(searchParams);
        if (continuation) {
          for (const [key, value] of Object.entries(continuation)) params.set(key, value);
        }
        const response = await fetch('https://commons.wikimedia.org/w/api.php?' + params, {
          signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) throw new Error('Commons API ' + response.status);
        const data = await response.json();
        if (data.error) throw new Error('Commons API ' + data.error.code);
        const batch = data.query?.pages || [];
        pages.push(...(Array.isArray(batch) ? batch : Object.values(batch)));
        continuation = data.continue;
      } while (continuation);
      return pages;
    }
    const shared = {
      action: 'query', format: 'json', formatversion: '2',
      prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960', origin: '*'
    };
    const categoryPromise = imo ? fetchPages(new URLSearchParams({
      ...shared, generator: 'categorymembers', gcmtitle: 'Category:IMO_' + imo,
      gcmtype: 'file', gcmnamespace: '6', gcmlimit: '50'
    })) : Promise.resolve([]);
    const searchTerm = imo ? imo : '"' + String(shipName).replace(/["\\]/g, ' ').trim() + '"';
    const [categoryPages, searchPages] = await Promise.all([
      categoryPromise,
      fetchPages(new URLSearchParams({
        ...shared, generator: 'search', gsrsearch: searchTerm,
        gsrnamespace: '6', gsrlimit: '50'
      }))
    ]);
    const categoryTitles = new Set(categoryPages.map(page => page.title));
    const pagesByTitle = new Map([...categoryPages, ...searchPages].map(page => [page.title, page]));
    const pages = [...pagesByTitle.values()];
    const shipIdentities = new Set();
    if (!imo) {
      for (const page of pages) {
        const categories = photoMetadata(page.imageinfo?.[0]?.extmetadata, 'Categories').split('|');
        for (const category of categories) {
          if (containsPhrase(category, shipName) && /\bship\s*,\s*\d{4}\b/i.test(category)) {
            shipIdentities.add(normalizeMatchText(category));
          }
        }
      }
    }
    return {pages, categoryTitles, ambiguous: shipIdentities.size > 1};
  })();
  commonsPhotoCache.set(key, request);
  request.catch(() => {
    if (commonsPhotoCache.get(key) === request) commonsPhotoCache.delete(key);
  });
  return request;
}

function setPhotoState(message, {add = false, retry = false} = {}) {
  contribute.hidden = false;
  addPhoto.hidden = !add;
  retryCommons.hidden = !retry;
  photoStatus.textContent = message;
  photoGallery.hidden = true;
}

function setCommonsCredit(photo) {
  const caption = select('#ship-credit');
  caption.replaceChildren();
  if (photo.description) {
    const description = photo.description.length > 180 ? photo.description.slice(0, 177) + '…' : photo.description;
    caption.append(description, ' · ');
  }
  caption.append('Matched by ', photo.matchBasis, ' · ');
  if (photo.date) caption.append(photo.date, ' · ');
  caption.append(photo.artist ? captionLink(photo.artist, photo.pageUrl) : captionLink('Commons file', photo.pageUrl));
  caption.append(' · ', photo.license
    ? captionLink(photo.license, photo.licenseUrl || photo.pageUrl)
    : captionLink('License details', photo.pageUrl));
}

function updateGalleryControls(gallery) {
  photoGallery.hidden = false;
  select('#photo-count').textContent = `Photo ${gallery.index + 1} of ${gallery.photos.length}`;
  select('#previous-photo').disabled = gallery.index <= 0;
  select('#next-photo').disabled = gallery.index >= gallery.photos.length - 1;
}

async function showCommonsPhoto(gallery, requestedIndex) {
  const requestId = gallery.requestId = (gallery.requestId || 0) + 1;
  const count = gallery.photos.length;
  const first = Math.max(0, Math.min(requestedIndex, count - 1));
  for (let offset = 0; offset < count; offset++) {
    const index = Math.min(count - 1, first + offset);
    if (gallery.failed.has(index)) continue;
    const record = gallery.photos[index];
    const image = new Image();
    image.alt = gallery.ship.name + (record.date ? ', photo dated ' + record.date : ', Wikimedia Commons photo');
    image.loading = 'eager';
    image.src = record.thumbnail;
    try {
      await image.decode();
    } catch {
      gallery.failed.add(index);
      continue;
    }
    if (currentGallery !== gallery || selectedShip !== gallery.ship || gallery.requestId !== requestId) return false;
    gallery.index = index;
    const link = captionLink('', record.pageUrl);
    link.setAttribute('aria-label', 'Open ' + record.title + ' on Wikimedia Commons');
    link.append(image);
    select('#ship-image').replaceChildren(link);
    setCommonsCredit(record);
    updateGalleryControls(gallery);
    photoStatus.textContent = '';
    retryCommons.hidden = true;
    contribute.hidden = true;
    return true;
  }
  if (currentGallery === gallery && selectedShip === gallery.ship && gallery.requestId === requestId) {
    if (gallery.index >= 0) {
      contribute.hidden = false;
      addPhoto.hidden = true;
      retryCommons.hidden = false;
      photoStatus.textContent = 'Other thumbnails could not be loaded. You can keep viewing this photo or retry.';
    } else {
      setPhotoState('Commons photos were found, but their thumbnails could not be loaded. Try the lookup again.', {retry: true});
    }
  }
  return false;
}

function legacyPhotoRecord(ship, imo, records) {
  if (imo && records[imo]) return [imo, records[imo]];
  const matches = Object.entries(records).filter(([, record]) =>
    record.name.toLowerCase() === ship.name.toLowerCase() &&
    String(record.type || '').toLowerCase() === String(ship.type || '').toLowerCase());
  return matches.length === 1 ? matches[0] : null;
}

async function showLegacyPhoto(ship, imo, records, figure, canvas, version) {
  const match = legacyPhotoRecord(ship, imo, records);
  if (!match) return false;
  const [recordIMO, record] = match;
  const photo = new Image();
  photo.alt = record.picturedAs + (record.date ? ', ' + record.date : '');
  photo.src = './vessels/' + recordIMO + '.jpg';
  try {
    await photo.decode();
  } catch {
    return false;
  }
  if (version !== portraitVersion || selectedShip !== ship || !figure.contains(canvas)) return false;
  const licence = record.licenseUrl ? captionLink(record.license, record.licenseUrl) : record.license;
  const caption = select('#ship-credit');
  caption.replaceChildren();
  if (record.name !== record.picturedAs) caption.append('Photographed as ' + record.picturedAs + ' · ');
  if (record.date) caption.append(record.date.slice(0, 4) + ' · ');
  caption.append(captionLink(record.credit, record.source), ' · ', licence);
  figure.replaceChildren(photo);
  contribute.hidden = true;
  return true;
}

async function showPortrait(ship, refresh = false) {
  const version = ++portraitVersion;
  currentGallery = null;
  contribute.hidden = true;
  addPhoto.hidden = false;
  retryCommons.hidden = true;
  photoStatus.textContent = '';
  photoGallery.hidden = true;
  const figure = select('#ship-image');
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 84;
  canvas.setAttribute('role', 'img');
  const caption = select('#ship-credit');
  caption.textContent = drawVessel(canvas, ship.type) + ' · Illustration';
  figure.replaceChildren(canvas);
  const [verified, records] = await Promise.all([identities, library]);
  if (version !== portraitVersion || selectedShip !== ship) return;
  const explicitIMO = String(ship.imo || '');
  const nameMatches = Object.entries(verified).filter(([, record]) =>
    record.name.toLowerCase() === ship.name.toLowerCase() &&
    String(record.type || '').toLowerCase() === String(ship.type || '').toLowerCase());
  const imo = isIMO(explicitIMO) ? explicitIMO :
    nameMatches.length === 1 ? nameMatches[0][0] : '';
  if (!imo && await showLegacyPhoto(ship, '', records, figure, canvas, version)) return;
  try {
    const result = await lookupCommonsPhotos(imo, ship.name, refresh);
    if (version !== portraitVersion || selectedShip !== ship) return;
    if (result.ambiguous) {
      setPhotoState('Commons results point to more than one ship with this name. No photo shown.');
      return;
    }
    const photos = result.pages
      .map(page => commonsPhoto(page, imo, ship.name, ship.type, result.categoryTitles.has(page.title)))
      .filter(Boolean)
      .sort((a, b) => b.timestamp - a.timestamp || a.title.localeCompare(b.title));
    if (photos.length) {
      const gallery = {ship, photos, index: -1, failed: new Set()};
      currentGallery = gallery;
      await showCommonsPhoto(gallery, 0);
      return;
    }
    if (await showLegacyPhoto(ship, imo, records, figure, canvas, version)) return;
    if (version === portraitVersion && selectedShip === ship) {
      setPhotoState('No confidently matched Commons photos found for this vessel.', {add: true});
    }
  } catch {
    if (await showLegacyPhoto(ship, imo, records, figure, canvas, version)) return;
    if (version === portraitVersion && selectedShip === ship) {
      setPhotoState('Could not check Commons photos. Try again.', {retry: true});
    }
  }
}

const dialog = select('dialog');
let visibleShips = [];
let selectedShip;

function details(ship) {
  selectedShip = ship;
  preparePhotoDraft(ship);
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
  const matches = upcoming.slice(1, listLimit + 1).filter(ship => filter === 'all' || ship.direction === filter);
  const pageCount = Math.ceil(matches.length / pageSize);
  listPage = Math.min(listPage, Math.max(0, pageCount - 1));
  const start = listPage * pageSize;
  visibleShips = matches.slice(start, start + pageSize);
  list.replaceChildren(...visibleShips.map(row));
  select('#empty').hidden = matches.length > 0;
  const pagination = select('#pagination');
  pagination.hidden = matches.length <= pageSize;
  select('#page-label').textContent = `${start + 1}–${Math.min(start + pageSize, matches.length)} of ${matches.length} movements`;
  select('#previous-page').disabled = listPage === 0;
  select('#next-page').disabled = listPage >= pageCount - 1;
}

select('#previous-page').onclick = () => { listPage--; renderRows(); };
select('#next-page').onclick = () => { listPage++; renderRows(); };

for (const button of filters) {
  button.onclick = () => {
    filter = button.dataset.filter;
    listPage = 0;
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
