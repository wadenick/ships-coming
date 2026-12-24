// Reports stay in this browser tab. Only display approved sources.
(() => {
  const trial = location.origin === 'http://127.0.0.1:8799';
  const centre = [151.797238, -32.918641];
  const radiusNmi = 50;
  const radiusMetres = radiusNmi * 1852;
  const reportWindowMinutes = 60;
  const reportWindowMs = reportWindowMinutes * 60 * 1000;
  // The box encloses the circle; its corners are filtered by great-circle distance.
  const noMatch = `No matching AIS report within ${radiusNmi} nmi in the last ${reportWindowMinutes} minutes`;
  function distanceFromNobbys([lon,lat]) {
    const rad = Math.PI / 180;
    const a = Math.sin((lat-centre[1])*rad/2)**2 +
      Math.cos(lat*rad)*Math.cos(centre[1]*rad)*Math.sin((lon-centre[0])*rad/2)**2;
    return 12742000*Math.asin(Math.sqrt(a));
  }
  const angularRadius = radiusMetres / 6371000;
  const latitudeDelta = angularRadius * 180 / Math.PI;
  const longitudeDelta = Math.asin(Math.sin(angularRadius) / Math.cos(centre[1]*Math.PI/180)) * 180 / Math.PI;
  const bbox = [centre[1]-latitudeDelta, centre[0]-longitudeDelta,
    centre[1]+latitudeDelta, centre[0]+longitudeDelta].map((v,i) =>
      (i<2 ? Math.floor(v*1e6) : Math.ceil(v*1e6))/1e6).join(',');
  const endpoint = 'https://ais.openwaters.io/v1/vessels?'+new URLSearchParams({bbox, max_age:`${reportWindowMinutes}m`});
  const sources = {
    aishub: ['AISHub contributors', 'https://www.aishub.net/'],

    aisstream: ['aisstream.io', 'https://aisstream.io/'],
    station: ['Open Waters AIS volunteer database', 'https://openwaters.io/ais/faq/license/']
  };
  // Volunteer reports carry the individual receiver key in their source ID.
  const sourceGroup = id => /^station:ed25519:[A-Za-z0-9_-]{43}$/.test(id) ? 'station' : id;
  const metres = ([lon, lat]) => [(lon-centre[0])*93450, (centre[1]-lat)*111200];
  const normal = s => String(s || '').trim().toUpperCase().replace(/\s+/g,' ');
  // AIS may use Arabic numerals where the schedule uses Roman numerals.
  const romanNumbers = {II:2, III:3, IV:4, V:5, VI:6, VII:7, VIII:8, IX:9, X:10};
  const vesselName = s => normal(s).replace(/ (II|III|IV|V|VI|VII|VIII|IX|X)$/, (_, n) => ' '+romanNumbers[n]);
  function reviewedIMO(ship) {
    const records = reviewed.filter(([, record]) =>
      vesselName(record.name) === vesselName(ship.name) && normal(record.type) === normal(ship.type));
    return {records, imo:ship.imo || (records.length === 1 ? records[0][0] : '')};
  }
  const validHeading = h => Number.isInteger(h) && h >= 0 && h < 360;
  let reports = [], status = 'Checking AIS…', water, reviewed = [];
  const views = [...document.querySelectorAll('.tracker')].map(figure => {
    return {chart:figure.querySelector('.chart'), caption:figure.querySelector('figcaption')};
  });

  function sourceDisclosure(caption) {
    let disclosure = caption.querySelector('.map-sources');
    if (!disclosure) {
      disclosure = document.createElement('span');
      disclosure.className = 'map-sources';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'map-sources-toggle';
      toggle.textContent = 'Sources';
      toggle.setAttribute('aria-expanded', 'false');
      const list = document.createElement('span');
      list.className = 'map-source-list';
      list.hidden = true;
      disclosure.append(toggle, list);
    }
    const toggle = disclosure.querySelector('.map-sources-toggle');
    const list = disclosure.querySelector('.map-source-list');
    toggle.onclick = () => {
      list.hidden = !list.hidden;
      toggle.setAttribute('aria-expanded', String(!list.hidden));
    };
    return {disclosure, list};
  }
  views.forEach(({caption}) => sourceDisclosure(caption));

  function match(ship) {
    if (!ship) return {};
    const {records, imo} = reviewedIMO(ship);
    if (!ship.imo && records.length > 1) return {reason:'Ambiguous vessel identity'};
    const now = Date.now();
    const local = reports.filter(report => {
      const age = now - Date.parse(report.properties.seen);
      return age >= -30000 && age < reportWindowMs &&
        distanceFromNobbys(report.geometry.coordinates) <= radiusMetres;
    });
    let candidates = imo ? local.filter(r => String(r.properties.imo) === String(imo)) : [];
    if (!candidates.length) {
      const name = vesselName(ship.name);
      candidates = local.filter(({properties:p}) => name && vesselName(p.name) === name &&
        (!imo || !Number(p.imo) || String(p.imo) === String(imo)));
    }
    if (!candidates.length) return {reason:noMatch};
    const vessels = new Set(candidates.map(r => String(r.properties.mmsi)));
    const sameVerifiedHull = imo && candidates.every(r => String(r.properties.imo) === String(imo));
    if (candidates.length > 1 && !sameVerifiedHull && (vessels.size > 1 || !candidates[0].properties.mmsi))
      return {reason:'Ambiguous AIS match'};
    const report = candidates.reduce((latest, r) =>
      Date.parse(r.properties.seen) > Date.parse(latest.properties.seen) ? r : latest);
    const method = imo ? 'IMO '+imo : Number(report.properties.imo) ?
      'Name match · AIS IMO '+report.properties.imo : 'Name match';
    return {report, method};
  }

  const buildYearLookups = new Map();
  async function fetchBuildYear(ship, verifiedIMO) {
    let report = match(ship).report;
    if (report && verifiedIMO && report.properties.imo &&
        String(report.properties.imo) !== String(verifiedIMO)) report = null;
    let mmsi = report?.properties.mmsi;
    if (!mmsi) {
      const query = new URLSearchParams({q:ship.name, around:centre.slice().reverse().join(',')});
      const response = await fetch('https://ais.openwaters.io/v1/vessels?'+query,
        {signal:AbortSignal.timeout(12000)});
      if (!response.ok) return null;
      const {features=[]} = await response.json();
      const expected = vesselTypes[normal(ship.type)];
      let candidates = features.filter(({properties:p}) => {
        if (!p || p.kind !== 'vessel' || vesselName(p.name) !== vesselName(ship.name)) return false;
        if (verifiedIMO && p.imo && String(p.imo) !== String(verifiedIMO)) return false;
        const type = Number(p.type);
        return !expected || !Number.isFinite(type) ||
          expected.includes(type >= 60 ? Math.floor(type/10)*10 : type);
      });
      // A hull can change flag and MMSI. Prefer the latest report when
      // multiple records explicitly agree with the verified IMO.
      const sameHull = verifiedIMO && candidates.filter(({properties:p}) =>
        String(p.imo) === String(verifiedIMO) && p.mmsi);
      if (sameHull && sameHull.length) {
        mmsi = sameHull.reduce((a,b) => Date.parse(a.properties.seen) >= Date.parse(b.properties.seen) ? a : b).properties.mmsi;
      } else {
        const identities = new Set(candidates.map(({properties:p}) => String(p.mmsi)));
        if (identities.size !== 1) return null;
        mmsi = [...identities][0];
      }
    }
    if (!mmsi) return null;
    const response = await fetch('https://ais.openwaters.io/v1/vessels/'+encodeURIComponent(mmsi),
      {signal:AbortSignal.timeout(12000)});
    if (!response.ok) return null;
    const {properties:p={}} = await response.json();
    if (verifiedIMO && p.imo && String(p.imo) !== String(verifiedIMO)) return null;
    const year = Number(p.particulars?.year_built);
    if (!Number.isInteger(year) || year < 1800 || year > new Date().getFullYear()) return null;
    const slug = normal(p.name).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    return {year, source:'https://openwaters.io/ais/vessels/'+mmsi+'-'+slug};
  }
  window.shipComingAISBuildYear = (ship, verifiedIMO='') => {
    const key = [normal(ship.name), normal(ship.type), verifiedIMO].join('|');
    if (!buildYearLookups.has(key))
      buildYearLookups.set(key, fetchBuildYear(ship, verifiedIMO).catch(() => null));
    return buildYearLookups.get(key);
  };

  // The Commons draft may suggest an IMO from the same uniquely matched AIS
  // report shown on the map. Keep the suggestion separate from verified data.
  window.shipComingAISIMO = ship => {
    const report = match(ship).report;
    return report?.properties.imo || '';
  };

  // OSM breakwater footprints 577454985 (Nobbys) and 577454986 (Stockton), in local metres.
  const breakwalls = [
    [[135,-60],[125,-89],[148,-102],[167,-112],[218,-141],[287,-178],[323,-197],[398,-232],[467,-273],[481,-280],[498,-288],[506,-293],[533,-306],[551,-321],[561,-337],[565,-349],[579,-363],[585,-365],[603,-363],[620,-358],[623,-348],[632,-335],[630,-317],[540,-265],[361,-179],[192,-91]],
    [[-543,-357],[-416,-338],[-354,-343],[-307,-352],[-238,-383],[-166,-428],[114,-616],[128,-627],[134,-644],[144,-652],[160,-651],[173,-646],[179,-630],[178,-617],[169,-611],[159,-610],[149,-606],[-166,-401],[-204,-379],[-236,-358],[-269,-344],[-305,-330],[-347,-322],[-380,-316],[-438,-316],[-502,-325],[-594,-342],[-646,-354],[-639,-374]]
  ];

  // Pixel coastline projected in local metres. Keep Nobbys and the fix on screen.
  function draw(chart, position, heading, colour, label) {
    const canvas = document.createElement('canvas');
    canvas.width = 160; canvas.height = 84;
    const ctx = canvas.getContext('2d');
    const [x,y] = position || [0,0];
    const scale = Math.max(33, Math.abs(x)/112, Math.abs(y)/54);
    const project = ([a,b]) => [80+(a-x/2)/scale,42+(b-y/2)/scale];
    ctx.fillStyle = '#486958'; ctx.fillRect(0,0,160,84);
    ctx.fillStyle = '#112c35';
    // Consistently wound exterior rings let one nonzero fill unite adjacent water.
    ctx.beginPath();
    for (const poly of (scale <= 80 ? water.harbour : water.offshore)) {
      for (const ring of poly) {
        ring.forEach((pt,i) => i ? ctx.lineTo(...project(pt)) : ctx.moveTo(...project(pt)));
        ctx.closePath();
      }
    }
    ctx.fill();
    // River and ocean tiles share this edge at the mouth. The offshore
    // tiles simplify it differently, leaving a sliver between the polygons.
    ctx.beginPath();
    ctx.moveTo(...project([172,-646]));
    ctx.lineTo(...project([397,-496]));
    ctx.lineTo(...project([620,-358]));
    ctx.strokeStyle = '#112c35';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Restore the surveyed footprints at the ends of the shared water edge.
    ctx.fillStyle = '#486958';
    for (const wall of breakwalls) {
      ctx.beginPath();
      wall.forEach(([a,b], i) => {
        const u = 80+(a-x/2)/scale, v = 42+(b-y/2)/scale;
        if (i === 0) ctx.moveTo(u,v);
        else ctx.lineTo(u,v);
      });
      ctx.closePath();
      ctx.fill();
    }
    const pixels = ctx.getImageData(0,0,160,84).data;
    const sea = i => pixels[i*4] < 25;
    for(let j=0;j<84;j++) for(let i=0;i<160;i++) {
      const k=j*160+i;
      const edge = (i && sea(k-1)) || (i<159 && sea(k+1)) || (j && sea(k-160)) || (j<83 && sea(k+160));
      if (!sea(k) && edge) ctx.fillStyle='#a5be86';
      else if (sea(k) && (i%20===0 || j%20===0)) ctx.fillStyle='#183943';
      else if ((i*41+j*73+i*j)%89===2) ctx.fillStyle=sea(k)?'#24515b':'#547965';
      else continue;
      ctx.fillRect(i,j,1,1);
    }
    // Trace the crest from a point inside each shore. A single chart pixel keeps the crest readable at offshore scales.
    const crests = [
      [[40,-25],[135,-75],[365,-190],[535,-285],[600,-340]],
      [[-685,-375],[-540,-349],[-417,-328],[-306,-341],[-232,-371],[-165,-415],[154,-629]]
    ];
    ctx.fillStyle = '#a5be86';
    for (const crest of crests) {
      let [u,v] = project(crest[0]);
      for (const point of crest.slice(1)) {
        const [endU,endV] = project(point);
        const steps = Math.ceil(Math.max(1, Math.abs(endU-u), Math.abs(endV-v)));
        for (let step=0; step<=steps; step++) {
          ctx.fillRect(Math.round(u+(endU-u)*step/steps), Math.round(v+(endV-v)*step/steps), 1, 1);
        }
        [u,v] = [endU,endV];
      }
    }
    chart.replaceChildren(canvas);
    function badge(cls, text, point) {
      const el = document.createElement('span');
      el.className = cls; el.textContent = text;
      if (point) {
        el.style.left = point[0]/160*100+'%';
        el.style.top = point[1]/84*100+'%';
      }
      chart.append(el);
      return el;
    }
    badge('north','↑ N');
    const fix = project([x,y]);
    const tag = badge('ais-tag',trial ? 'AIS · LOCAL' : 'AIS');
    tag.style.color=colour;
    if (position && fix[0]<55 && fix[1]<18) {
      tag.style.top='auto';
      tag.style.bottom='8px';
    }
    const scaleNm = scale > 350 ? 5 : scale > 90 ? 2 : 0.5;
    badge('ais-scale',scaleNm+' nmi').style.width=scaleNm*1852/scale/160*100+'%';
    for(const [name,pt] of [['Nobbys',[-280,240]],['Stockton',[-1220,-900]],['Kooragang',[-2900,-3350]]]) {
      const [u,v]=project(pt);
      if (u>18 && u<142 && v>12 && v<74 && (!position || Math.abs(u-fix[0])>26 || Math.abs(v-fix[1])>10))
        badge('ais-label',name,[u,v]);
    }
    if (position) {
      const marker = badge(validHeading(heading)?'fix':'fix point','',fix);
      marker.style.color = colour;
      if (validHeading(heading)) marker.style.transform='rotate('+heading+'deg)';
    }
    chart.setAttribute('aria-label',label+' · Open harbour in OpenStreetMap');
  }

  const lastReports = new Map();
  const reportDate = new Intl.DateTimeFormat('en-AU', {
    timeZone:'Australia/Sydney', dateStyle:'medium', timeStyle:'short'
  });
  const vesselTypes = {
    TUG:[52], 'BULK CARRIER':[70], 'GENERAL CARGO SHIP':[70], 'GENERAL CARGO':[70],
    'CONTAINER SHIP':[70], TANKER:[80], 'OIL TANKER':[80], 'PASSENGER/CRUISE':[60]
  };

  function previousReport(ship) {
    const name = normal(ship.name);
    const {imo} = reviewedIMO(ship);
    const key = [name, ship.type, imo].join('|');
    let entry = lastReports.get(key);
    if (entry && Date.now() < entry.expires) return entry;
    entry = {expires:Date.now()+60000, message:'Checking last reported position…'};
    lastReports.set(key,entry);
    // Search the shared name without a final number, then compare locally.
    const searchName = vesselName(name).replace(/ \d+$/, '');
    const query = new URLSearchParams({q:searchName, around:centre.slice().reverse().join(','), max_age:'all'});
    fetch('https://ais.openwaters.io/v1/vessels?'+query, {signal:AbortSignal.timeout(12000)})
      .then(response => {
        if (!response.ok) throw Error('AIS '+response.status);
        return response.json();
      }).then(({features}) => {
        const candidates = features.filter(({properties:p, geometry:g}) => {
          if (!p || p.kind!=='vessel' ||
              !Object.hasOwn(sources,sourceGroup(p.source)) || g?.type!=='Point' ||
              g.coordinates.length!==2 || !g.coordinates.every(Number.isFinite) ||
              !Number.isFinite(Date.parse(p.seen))) return false;
          if (imo && p.imo) return String(p.imo)===String(imo);
          if (vesselName(p.name)!==vesselName(name)) return false;
          const type = Number(p.type);
          const expected = vesselTypes[normal(ship.type)];
          return !expected || expected.includes(type >= 60 ? Math.floor(type/10)*10 : type);
        });
        const identities = new Set(candidates.map(f=>f.properties.mmsi));
        const sameVerifiedHull = imo && candidates.length && candidates.every(f => String(f.properties.imo)===String(imo));
        if ((identities.size===1 || sameVerifiedHull) && candidates[0]?.properties.mmsi) {
          entry.report = candidates.reduce((a,b)=>Date.parse(a.properties.seen)>=Date.parse(b.properties.seen)?a:b);
          const miles = distanceFromNobbys(entry.report.geometry.coordinates)/1852;
          entry.message = 'Last reported '+miles.toFixed(1)+' nmi from Nobbys · '+
            reportDate.format(Date.parse(entry.report.properties.seen))+' Newcastle time';
        } else {
          entry.message = candidates.length ? 'Last reported identity is ambiguous' : 'No identifiable last report';
        }
      }).catch(()=>{ entry.message='Last reported position unavailable'; })
      .finally(()=>{ if (dialog.open && selectedShip===ship) update(); });
    return entry;
  }

  function paint({chart,caption},ship) {
    if (!water) return;
    const {disclosure, list} = sourceDisclosure(caption);
    const {report,method,reason} = match(ship);
    const p = report?.properties;
    const age = p ? Math.floor((Date.now()-Date.parse(p.seen))/1000) : NaN;
    const stale = age >= 300;
    const colour = stale ? '#ffce88' : ship?.direction==='out' ? '#aac5ff' : '#b0ee95';
    const position = report && metres(report.geometry.coordinates);
    let message = status || reason || 'Harbour entrance';
    if (p) {
      if (!(age>=-30 && age<reportWindowMinutes*60)) message='No recent AIS report';
      else if (distanceFromNobbys(report.geometry.coordinates)>radiusMetres) message=noMatch;
      else message='';
    }
    const line = document.createElement('div');
    line.className='telemetry';
    caption.replaceChildren(line);
    const history = message && ship && chart===views[1].chart && reason!=='Ambiguous vessel identity'
      ? previousReport(ship) : null;
    if (message) {
      line.textContent=message;
      if (history) {
        const detail = document.createElement('div');
        detail.className='ais-match';
        if (history.report) {
          const {mmsi, name} = history.report.properties;
          const slug = name.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
          detail.append(captionLink(history.message, 'https://openwaters.io/ais/vessels/'+mmsi+'-'+slug));
        } else {
          detail.textContent=history.message;
        }
        caption.append(detail);
      }
      draw(chart,null,null,'#e1e5dc',message);
    } else {
      const hdg = validHeading(p.heading) ? String(p.heading).padStart(3,'0')+'°' : '—';
      const speed = Number.isFinite(p.sog) && p.sog>=0 && p.sog<102.3 ? p.sog.toFixed(1)+' kn' : '—';
      const when = document.createElement('span');
      when.textContent=(stale?'Stale · ':'')+(age<60?'<1':Math.floor(age/60))+' min ago';
      if(stale) when.className='aged';
      when.title=stamp(Date.parse(p.seen))+' Newcastle time';
      line.append('HDG '+hdg+' · '+speed,when);
      draw(chart,position,p.heading,colour,ship.name+' · '+line.innerText);
      const info = document.createElement('div');
      info.className='ais-match';
      info.textContent=method+' · '+clock.format(Date.parse(p.seen))+' local · '+(distanceFromNobbys(report.geometry.coordinates)/1852).toFixed(1)+' nmi from Nobbys';
      caption.append(info);
    }
    const credit = document.createElement('div');
    credit.className='credits';
    const links = [['Open Waters AIS','https://openwaters.io/ais/']];
    const credited = message ? history?.report?.properties : p;
    if (credited) {
      const group = sourceGroup(credited.source);
      links.push(sources[group]);
      if (group==='station') links.push(['ODbL 1.0','https://opendatacommons.org/licenses/odbl/1-0/']);
    }
    links.push(['OpenFreeMap','https://openfreemap.org/'],['© OpenMapTiles','https://openmaptiles.org/'],['© OpenStreetMap','https://www.openstreetmap.org/copyright']);
    links.forEach(([text,url],i) => {
      if(i) credit.append(' · ');
      credit.append(captionLink(text,url));
    });
    list.replaceChildren(credit);
    caption.append(disclosure);
  }

  const previous = document.createElement('details');
  previous.className = 'previous';
  previous.hidden = true;
  previous.innerHTML = `
    <summary><small>Last scheduled ship movement</small></summary>
    <div class="previous-body">
      <div>
        <span class="direction"></span>
        <span class="previous-ship"><time></time><strong></strong></span>
        <p class="route"></p>
        <p class="planned"></p>
        <button type="button" class="primary">Ship details</button>
      </div>
    </div>`;
  select('.hero').after(previous);
  const tracker = select('.hero .tracker').cloneNode(true);
  previous.querySelector('.previous-body').append(tracker);
  const priorView = {chart:tracker.querySelector('.chart'), caption:tracker.querySelector('figcaption')};
  let lastShip;

  function updatePrevious() {
    const now = Date.now();
    const prior = schedule?.movements.findLast(s => s.time < now-59999 && s.time > now-86400000);
    if (prior !== lastShip) {
      lastShip = prior;
      previous.hidden = !prior;
      if (!prior) return;
      const when = previous.querySelector('time');
      when.textContent = day.format(prior.time) === day.format(Date.now()) ? clock.format(prior.time) : stamp(prior.time);
      when.dateTime = new Date(prior.time).toISOString();
      previous.querySelector('strong').textContent = prior.name;
      setDirection(previous.querySelector('.direction'), prior);
      previous.querySelector('.route').textContent = [prior.origin,prior.destination].filter(Boolean).join(' → ');
      previous.querySelector('.planned').textContent = 'Scheduled time only. Passage at Nobbys is unconfirmed.';
      previous.querySelector('button').onclick = () => details(prior);
    }
    if (prior && previous.open) paint(priorView,prior);
  }
  previous.addEventListener('toggle',updatePrevious);

  function update() {
    updatePrevious();
    paint(views[0],upcoming[0]);
    if (dialog.open) paint(views[1],selectedShip);
  }
  async function poll() {
    if (!document.hidden) {
      try {
        const res = await fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(12000)});
        if (!res.ok) throw Error('AIS '+res.status);
        reports = (await res.json()).features.filter(({properties:p,geometry:g}) =>
          p?.kind==='vessel' && Object.hasOwn(sources,sourceGroup(p.source)) && g?.type==='Point' &&
          g.coordinates.length===2 && g.coordinates.every(Number.isFinite));
        status='';
      } catch (err) {
        status='AIS unavailable'; console.warn(err);
      }
      update();
    }
    setTimeout(poll,60000);
  }
  const observer = new MutationObserver(update);
  for (const id of ['#next-ship','#ship-name','#status']) observer.observe(select(id),{childList:true});
  observer.observe(dialog,{attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',update);
  setInterval(update,15000);
  Promise.all([
    fetch('water.json').then(r=>r.json()),
    fetch('vessels/identities.json').then(r=>r.json()).catch(()=>({}))
  ]).then(([data,identities])=>{
    water=data;
    reviewed=Object.entries(identities);
    update();
    poll();
  }).catch(err=>console.warn('Using the static harbour map',err));
})();
