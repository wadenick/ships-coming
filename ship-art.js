// Original 160 × 84 harbour scenes. All shapes stay on the pixel grid.
function drawVessel(canvas, type) {
  const ctx = canvas.getContext('2d');
  const ink = '#0e242e';
  const steel = '#385765';
  const white = '#eee8cb';
  const gold = '#e7a34c';
  const red = '#b44836';
  const foam = '#9bcbbb';
  function box(x, y, w, h, colour) {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  }
  function line(x, y, endX, endY, colour) {
    const steps = Math.max(Math.abs(endX - x), Math.abs(endY - y));
    for (let i = 0; i <= steps; i++) {
      box(Math.round(x + (endX - x) * i / steps), Math.round(y + (endY - y) * i / steps), 1, 1, colour);
    }
  }
  function windows(x, y, count, colour) {
    for (let i = 0; i < count; i++) box(x + i * 3, y, 2, 1, colour);
  }
  const sky = ['#345f74', '#48788a', '#65969a', '#86b2a5', '#b8c9a1', '#efca90', '#ffa76f'];
  sky.forEach((colour, i) => box(0, i * 8, 160, 8, colour));
  for (let y = -10; y <= 10; y++) {
    const radius = Math.round(Math.sqrt(100 - y*y));
    box(64 - radius, 27 + y, radius * 2 + 1, 1, '#ffe6a1');
  }
  for (const [x,y,w] of [[8,16,37],[28,13,9],[68,25,24],[102,32,36],[135,12,24],[3,31,15]]) {
    box(x,y,w,1,'#f8dbad');
    box(x+4,y-1,Math.floor(w/2),1,'#e5cca6');
  }
  for (const [x,y] of [[55,17],[65,12],[89,10]]) {
    box(x,y,2,1,ink);
    box(x+2,y+1,1,1,ink);
    box(x+3,y,2,1,ink);
  }
  // Looking south from Stockton. The seaward cliff is to the left,
  // with the low breakwall running inland towards Fort Scratchley.
  box(0, 44, 160, 11, '#447985');
  box(0, 44, 160, 1, '#f1c994');
  box(0, 48, 160, 2, '#ad9677');
  box(0, 50, 160, 5, '#344954');
  for (let x = 0; x < 160; x += 3) {
    box(x, 49 + (x % 4), 3, 2, x % 2 ? '#70665b' : '#596467');
    box(x, 53, 2, 1, '#1d3d49');
  }

  // Nobbys Head has a flat crown, a steep rock face and a grassy shoulder.
  for (let x = 4; x < 57; x++) {
    const top = Math.min(49, Math.max(29, 48 - (x-4)*3, 29 + Math.floor((x-27)*.72)));
    box(x, top, 1, 50-top, '#496350');
    box(x, top, 1, 3, '#809052');
    box(x, top, 1, 1, '#bfbd73');
    if (x < 15) {
      const rock = top + 1 + (x % 3);
      box(x, rock, 1, 50-rock, x%4 < 2 ? '#976b51' : '#bd8c62');
    }
  }
  // White light tower, balcony, signal mast and keeper cottages.
  box(14, 22, 4, 7, white);
  box(14, 23, 1, 6, '#96afb0');
  box(13, 21, 6, 1, ink);
  box(14, 18, 4, 3, steel);
  box(15, 18, 2, 3, '#fff4b1');
  box(14, 17, 4, 1, ink);
  box(15, 16, 2, 1, ink);
  box(10, 19, 1, 10, steel);
  box(8, 21, 5, 1, steel);
  for (const x of [20, 26]) {
    box(x, 26, 6, 3, white);
    box(x, 25, 6, 1, '#a97152');
    box(x+1, 24, 4, 1, '#d09a71');
    box(x+2, 27, 1, 2, steel);
  }

  // The lower rise at the city end carries the fort's terraces and flagstaff.
  for (let x = 105; x < 160; x++) {
    const top = Math.max(35, 49 - Math.floor((x-105)*.47));
    box(x, top, 1, 50-top, '#526b51');
    box(x, top, 1, 2, '#92a164');
  }
  box(132, 34, 28, 4, '#977357');
  box(132, 34, 28, 1, '#e0b67d');
  box(143, 30, 12, 4, '#d7b88c');
  box(142, 29, 14, 1, '#874b37');
  box(145, 28, 8, 1, '#b96845');
  windows(145, 32, 3, steel);
  box(157, 22, 1, 12, ink);
  box(152, 22, 5, 3, '#314e6a');
  box(155, 22, 2, 1, red);
  box(0,55,160,29,'#1c5363');
  for (let y = 55; y < 84; y++) {
    for (let x = (y*19)%13; x < 160; x += 11 + y%7) {
      box(x,y,2+(y*x)%7,1,Math.abs(x-64)<10 ? '#eab779' : ['#377988','#163d4e','#528f92'][y%3]);
    }
  }
  function bridge(x,y,width,decks) {
    box(x,y,width,decks*4,white);
    box(x,y,3,decks*4,'#9daea4');
    box(x-2,y-1,width+4,4,white);
    for (let i=0; i<decks; i++) windows(x+1,y+1+i*4,Math.floor(width/3),ink);
    box(x-2,y-2,width+4,1,ink);
    box(x+6,y-12,1,10,ink);
    box(x+3,y-8,7,1,ink);
    box(x+5,y-11,5,1,white);
    box(x+7,y-5,3,2,red);
  }
  function hull(start,end,top,colour) {
    for (let y=top; y<=62; y++) {
      const inset = Math.floor((y-top)*.65);
      box(start+Math.floor(inset/2),y,end-start-inset,1,y>=60 ? red : colour);
    }
    box(start,top,end-start,1,ink);
    box(end-15,top-2,15,2,colour);
    box(end-11,top+2,2,2,ink);
    box(start+4,63,end-start-8,2,ink);
    box(start-5,63,13,1,foam);
    box(end-7,62,11,1,white);
    box(end-3,61,4,1,foam);
    for (let i=0; i<5; i++) box(start+3+i*6,65+i,Math.floor((end-start)*.65)-i*8,1,i%2 ? '#204753' : '#173642');
  }
  let label = 'Cargo ship';
  if (/tug/i.test(type)) {
    label = 'Tug';
    hull(49,111,52,ink);
    box(56,47,44,5,gold);
    bridge(70,35,19,3);
    box(62,37,5,12,red);
    box(62,36,5,3,ink);
    for (let x=55; x<107; x+=9) {
      box(x,52,6,6,'#08161b');
      box(x+2,54,2,2,steel);
    }
  } else if (/passenger|cruise/i.test(type)) {
    label = 'Cruise ship';
    hull(12,150,51,'#b9c9c6');
    for(let d=0; d<6; d++) {
      const x=17+d*3;
      box(x,47-d*4,121-d*4,4,white);
      windows(x+2,48-d*4,Math.floor((117-d*4)/3),steel);
    }
    box(46,19,13,8,steel);
    box(45,18,14,2,ink);
    box(49,21,6,3,foam);
    box(110,18,1,9,ink);
    box(107,21,7,1,ink);
    for(let x=36; x<119; x+=11) box(x,45,8,3,'#e47731');
    windows(30,54,34,steel);
  } else {
    const tanker = /tanker/i.test(type);
    const container = /container/i.test(type);
    const bulk = /bulk/i.test(type);
    hull(11,150,49,tanker ? '#92392d' : '#192f40');
    box(15,48,119,1,gold);
    box(18,29,6,19,red);
    box(18,28,6,4,ink);
    bridge(26,32,15,4);
    box(22,43,7,3,'#ff953d');
    box(139,35,1,12,ink);
    line(133,46,139,36,steel);
    if (container) {
      label = 'Container ship';
      for(let i=0; i<8; i++) {
        for(let j=0; j<3+i%2; j++) {
          const x=45+i*11, y=43-j*5;
          box(x,y,10,5,[red,steel,gold,'#437e77'][(i+j*3)%4]);
          box(x,y,10,1,'#b3ad90');
          for(let k=1;k<10;k+=3) box(x+k,y+1,1,4,'#12202b44');
        }
      }
    } else if (tanker) {
      label = 'Tanker';
      box(45,44,88,2,white);
      for(let x=48;x<131;x+=8) {
        box(x,40,1,8,ink);
        box(x-1,40,3,1,red);
      }
      box(75,33,3,15,steel);
      line(77,34,98,42,steel);
    } else {
      if (bulk) label = 'Bulk carrier';
      for(let x=46;x<130;x+=18) {
        box(x,45,15,3,steel);
        box(x,44,15,1,white);
      }
      for (const x of (bulk ? [] : [56, 103])) {
        box(x,32,3,16,gold);
        box(x,32,1,16,'#8f5936');
        line(x+1,33,x+17,42,gold);
        line(x+1,31,x+17,41,ink);
        box(x+15,41,1,4,ink);
        box(x-1,34,3,3,white);
      }
    }
    windows(18,52,5,white);
    box(118,53,12,1,white);
    box(120,55,8,1,steel);
  }
  canvas.setAttribute('aria-label', label + ' illustration at Newcastle Harbour');
  return label;
}
