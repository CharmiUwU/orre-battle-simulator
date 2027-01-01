/* Mt. Battle as a drawing: ten terraces with ten places each, round platforms for the masters, the crater on top for the champion. Everything is made of
 * flat facets from the few numbers below: grey rock in the valley, red rock with white falls in the middle, violet rock above the clouds.
 *
 *   const m = Mountain.create({ zones: OrreHundred.zones(), chosen: n => …, click: n => … })      without chosen: only a picture
 *   m.el                             the drawing; its height sets its size
 *   m.show({ met: '2210…', at: 37 }) what is known (0 unknown, 1 met, 2 beaten) and where the climb stands (0: nobody is climbing)
 *   m.focus(n)                       chooses the terrace of zone n
 */
(function () {
  'use strict';
  const W = 680, H = 720, FOOT = 652, STEP = 55, RISE = 19, CENTRE = 350, TOP = { x: 350, y: 92 };
  const half = z => 108 + 192 * Math.pow(1 - z / 9, 1.25);        // half the width of a terrace
  const way = z => (z % 2 ? -1 : 1);                              // the path turns at every zone
  const level = (z, u) => FOOT - z * STEP - RISE * u;             // height of the path, u: 0 at its beginning, 1 at its end
  const along = (z, x) => { const u = (x - CENTRE) / half(z) / 2 + 0.5; return way(z) > 0 ? u : 1 - u; };
  const place = (z, k) => (z === 9 && k === 9 ? TOP : { x: CENTRE + way(z) * ((k + 0.5) / 5 - 1) * half(z), y: level(z, (k + 0.5) / 10) });

  const ROCK = [['#4d5647', '#8b9279', '#b3ab8d'], ['#3f1a16', '#93492c', '#b3866a'], ['#352640', '#7e5b74', '#b1a4bd']];    // dark, light, path
  const region = z => (z < 3 ? 0 : z < 6 ? 1 : 2);

  let seed = 0;
  const chance = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => { const p = parseInt(a.substr(i, 2), 16), q = parseInt(b.substr(i, 2), 16); return Math.round(p + (q - p) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, '0'); }).join('');
  const shape = (points, fill, more = '') => `<path d="M${points.map(p => p.map(v => Math.round(v * 10) / 10).join(' ')).join('L')}Z" fill="${fill}" ${more}/>`;
  const hexagon = (x, y, r) => Array.from({ length: 6 }, (_, i) => [x + r * Math.cos(Math.PI / 3 * i + Math.PI / 6), y + r * Math.sin(Math.PI / 3 * i + Math.PI / 6)]);

  /* the rock between two lines of points, in triangles; the light comes from the left */
  function rock(upper, lower, colours, wide) {
    let out = '';
    const last = upper.length - 1, bulge = i => (i === 0 ? -1 : i === last ? 1 : 0) * (3 + chance() * 15);
    const middle = upper.map((p, i) => [(p[0] + lower[i][0]) / 2 + (chance() - 0.5) * 16 + bulge(i), (p[1] + lower[i][1]) / 2 + (chance() - 0.5) * 12]);
    for (const [a, b] of [[upper, middle], [middle, lower]]) for (let i = 0; i + 1 < a.length; i++) {
      const turn = (i + (a === middle)) % 2, two = turn ? [[a[i], a[i + 1], b[i]], [a[i + 1], b[i + 1], b[i]]] : [[a[i], a[i + 1], b[i + 1]], [a[i], b[i + 1], b[i]]];
      two.forEach((t, k) => {
        const side = 0.5 - (t[0][0] - CENTRE) / wide * 0.42, fill = mix(colours[0], colours[1], side + (k ? -0.14 : 0.12) + (chance() - 0.5) * 0.3);
        out += shape(t, fill, `stroke="${fill}" stroke-width=".8"`);
      });
    }
    return out;
  }
  const edge = (z, count) => Array.from({ length: count + 1 }, (_, i) => { const x = CENTRE + (i / count * 2 - 1) * (half(z) + 17); return [x, level(z, along(z, x))]; });

  function terrace(z) {
    const colours = ROCK[region(z)], count = Math.round(half(z) / 22), upper = edge(z, count), last = upper.length - 1;
    const lower = z ? edge(z - 1, count).map(([x, y], i) => [x + (i === 0 ? 6 : i === last ? -6 : 0), y + 6]) : upper.map(([x], i) => [x + (i === 0 ? -34 : i === last ? 34 : 0), H + 30]);
    let out = rock(upper, lower, colours, half(z));
    for (const [at, x, wide] of [[3, -130, 15], [4, 92, 19], [5, -58, 13], [6, 104, 9]]) if (at === z) out += falls(CENTRE + x, z, wide);
    const line = upper.map(([x, y]) => [x, y - 5]), front = upper.map(([x, y]) => [x, y + 4]).reverse(), rim = upper.map(([x, y]) => [x, y + 8]).reverse();
    return out + shape([...line, ...rim], '#d9a032') + shape([...line, ...front], colours[2], 'class="mt-path"');
  }
  /* a white fall with a ragged edge */
  function falls(x, z, wide) {
    const from = level(z, along(z, x)) + 6, to = level(z - 1, along(z - 1, x)) + 2, left = [], right = [];
    for (let i = 0; i <= 5; i++) { const y = from + (to - from) * i / 5, w = wide * (0.45 + i * 0.13); left.push([x - w / 2 + (i % 2 ? 3 : -2), y]); right.unshift([x + w / 2 + (i % 2 ? -2 : 3), y]); }
    return shape([...left, ...right], '#dfe9fb') + shape([...left.map(([a, b]) => [a + wide * 0.34, b]), ...left.map(([a, b]) => [a + wide * 0.5, b]).reverse()], '#9db6e6');
  }
  function stairs(from, to) {
    const dx = to.x - from.x, dy = to.y - from.y, w = 9;
    let out = shape([[from.x - w, from.y], [from.x + w, from.y], [to.x + w, to.y], [to.x - w, to.y]], '#a8501a');
    for (let i = 1; i < 6; i++) { const x = from.x + dx * i / 6, y = from.y + dy * i / 6; out += shape([[x - w, y - 1.6], [x + w, y - 1.6], [x + w, y + 1.6], [x - w, y + 1.6]], '#f0a24a'); }
    return out;
  }
  const platform = (p, rx, ry, stone, rim) => `<ellipse cx="${p.x}" cy="${p.y + 3}" rx="${rx}" ry="${ry}" fill="#5a4a30"/><ellipse cx="${p.x}" cy="${p.y}" rx="${rx}" ry="${ry}" fill="${rim}"/><ellipse cx="${p.x}" cy="${p.y}" rx="${rx - 5}" ry="${ry - 2}" fill="${stone}"/>`;

  /* the crater: a crown of spikes with fire behind the round arena */
  function crater() {
    const y = level(9, 0.5), { x } = TOP;
    const fire = shape([[x - 62, y - 26], [x - 40, 34], [x - 26, 62], [x - 8, 12], [x + 10, 56], [x + 26, 24], [x + 42, 60], [x + 60, y - 26]], '#ef6a1c') +
      shape([[x - 40, y - 26], [x - 24, 62], [x - 10, 76], [x + 2, 40], [x + 16, 78], [x + 30, 54], [x + 40, y - 26]], '#ffc23c');
    const crown = (points, t) => shape(points, mix(ROCK[2][0], ROCK[2][1], t));
    const left = crown([[x - 128, y], [x - 104, 72], [x - 94, 92], [x - 84, 30], [x - 70, 84], [x - 56, 66], [x - 30, y]], 0.72) + crown([[x - 84, 30], [x - 70, 84], [x - 74, y], [x - 96, y]], 0.36) + crown([[x - 104, 72], [x - 94, 92], [x - 100, y], [x - 128, y]], 0.5);
    const right = crown([[x + 30, y], [x + 52, 70], [x + 64, 88], [x + 82, 22], [x + 96, 84], [x + 106, 64], [x + 130, y]], 0.46) + crown([[x + 82, 22], [x + 96, 84], [x + 92, y], [x + 70, y]], 0.16) + crown([[x + 106, 64], [x + 130, y], [x + 104, y]], 0.1);
    const floor = shape([[x - 96, y], [x - 78, 88], [x + 78, 88], [x + 100, y]], mix(ROCK[2][0], ROCK[2][1], 0.3));
    return fire + left + right + floor;
  }
  const cloud = (x, y, k, fill) => [[0, 0, 150], [-34, 13, 210], [18, 26, 170]].map(([dx, dy, w]) => { const a = x + dx * k, b = y + dy * k, l = w * k, t = 14 * k; return shape([[a + t, b], [a + l, b], [a + l - t, b + t], [a, b + t]], fill); }).join('');

  function draw(zones) {
    seed = 20;
    let out = '';
    // far away: hills behind the valley, clouds on two levels
    for (const [points, fill] of [
      [[[-1100, 560], [-930, 470], [-820, 520], [-660, 430], [-520, 512], [-380, 452], [-230, 530], [-60, 470], [90, 560], [560, 540], [700, 455], [820, 520], [1000, 440], [1000, 760], [-1100, 760]], 'var(--sky-3)'],
      [[[-1100, 640], [-960, 590], [-760, 634], [-600, 566], [-430, 628], [-240, 580], [-90, 640], [600, 628], [760, 570], [1000, 620], [1000, 760], [-1100, 760]], 'var(--sky-4)']]) out += shape(points, fill);
    out += cloud(-150, 250, 1.1, 'var(--cloud-2)') + cloud(566, 208, 0.9, 'var(--cloud-2)') + `<g class="mt-far">${cloud(-560, 190, 1.4, 'var(--cloud-2)')}</g>`;
    out += crater();
    for (let z = 9; z >= 0; z--) {
      const end = z === 9 ? null : place(z, 9);
      out += `<g class="mt-zone" data-zone="${z + 1}">${terrace(z)}`;
      if (z === 9) out += stairs({ x: CENTRE - half(9) * 0.86, y: level(9, 0.93) - 4 }, { x: TOP.x - 56, y: TOP.y + 8 });
      if (z) { const from = place(z - 1, 9), x = CENTRE + way(z - 1) * (half(z) + 5); out += stairs({ x: from.x + way(z - 1) * 12, y: from.y - 6 }, { x, y: level(z, 0) - 3 }); }
      if (end) out += platform(end, 25, 9, '#cfc7ae', '#f0b52c');
      out += '</g>' + (z === 9 ? platform(TOP, 72, 19, '#8d95a8', '#e8b52c') + `<ellipse cx="${TOP.x}" cy="${TOP.y}" rx="26" ry="6.5" fill="none" stroke="#e8b52c" stroke-width="3" stroke-dasharray="22 9"/>` : '');
      if (z === 6) out += cloud(10, 372, 0.95, 'var(--cloud-1)') + cloud(552, 352, 1, 'var(--cloud-1)');
    }
    for (let z = 0; z < 10; z++) {
      const x = CENTRE - (half(z) + half(Math.min(9, z + 0.3))) / 2 - 48, y = level(z, 0.5) - 4, on = zones[z];
      out += `<g class="mt-sign${on ? '' : ' none'}" data-zone="${z + 1}">${shape(hexagon(x, y, 21), 'var(--line)')}${shape(hexagon(x, y, 18.4), 'var(--ink)', 'class="mt-sign-face"')}<text x="${x}" y="${y + 9.5}">${z + 1}</text></g>`;
      for (let k = 0; k < 10; k++) { const p = place(z, k), r = k === 9 ? 13 : z < 5 ? 9.5 : 8.6; out += shape(hexagon(p.x, p.y - r - 1, r), '', `class="mt-spot${k === 9 ? ' master' : ''}" data-n="${z * 10 + k + 1}"`); }
    }
    return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${out}<g class="mt-here"><path class="mt-pin" d="M0 -5L-15 -27V-51H15V-27Z"/><path d="M0 -46l3 6.500 7 .8-5.200 4.700 1.400 7-6.200-3.500-6.200 3.500 1.400-7-5.200-4.700 7-.8z" fill="var(--ink)"/></g></svg>`;
  }

  function create({ zones, chosen, click }) {
    const el = UI.h('div.mt-view', { html: draw(zones), 'data-group': '' }), here = el.querySelector('.mt-here'), spots = [...el.querySelectorAll('.mt-spot')];
    const rows = zones.map((zone, z) => {
      const wide = half(z), row = UI.h('div.mt-row', { tabindex: 0, 'data-say': zone.text, onclick: () => { if (click) click(zone.n); },
        style: `left:${(CENTRE - wide - 72) / W * 100}%;width:${(wide * 2 + 100) / W * 100}%;top:${(FOOT - (z + 1) * STEP + 14 - (z === 9 ? 30 : 0)) / H * 100}%;height:${(STEP + (z === 9 ? 30 : 0)) / H * 100}%` });
      row.addEventListener('chosen', () => { light(zone.n); chosen(zone.n); });
      return row;
    });
    if (chosen) el.append(...rows.slice().reverse());
    function light(n) { for (const g of el.querySelectorAll('.mt-zone,.mt-sign')) g.classList.toggle('on', +g.dataset.zone === n); }
    return {
      el, light,
      focus: n => Nav.focus(rows[Math.min(rows.length, n) - 1], { quiet: true }),
      show({ met, at }) {
        spots.forEach((spot, i) => { spot.classList.toggle('met', met[i] === '1'); spot.classList.toggle('won', met[i] === '2'); spot.classList.toggle('here', i + 1 === at); });
        here.style.display = at ? '' : 'none';
        if (!at) return;
        const z = Math.floor((at - 1) / 10), k = (at - 1) % 10, p = place(z, k);
        here.style.transform = `translate(${p.x}px, ${p.y - (k === 9 ? 24 : 16)}px)`;
      },
    };
  }

  window.Mountain = { create };
})();
