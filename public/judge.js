// Justice Noel Fairisle, the sweater, and the gingerbread witness.
// The sweater is knitted from the record: one cocoa mug per sealed day, one new horror per conviction.

export const YARN = {
  R: '#c8102e', G: '#0f7a4d', Y: '#f6b817', W: '#f4faff', P: '#ff5fa2', N: '#c98b4b', C: '#4a2412', B: '#2f6fd0', K: '#2a0f35',
};

const FONT = {
  A: '01110 10001 10001 11111 10001 10001 10001', E: '11111 10000 10000 11110 10000 10000 11111',
  G: '01111 10000 10000 10011 10001 10001 01110', I: '111 010 010 010 010 010 111',
  L: '10000 10000 10000 10000 10000 10000 11111', N: '10001 11001 10101 10011 10001 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000',
  R: '11110 10001 10001 11110 10100 10010 10001', S: '01111 10000 10000 01110 00001 00001 11110',
  T: '11111 00100 00100 00100 00100 00100 00100', U: '10001 10001 10001 10001 10001 10001 01110',
  V: '10001 10001 10001 10001 10001 01010 00100', Y: '10001 10001 01010 00100 00100 00100 00100',
  '.': '0 0 0 0 0 0 1', ' ': '00 00 00 00 00 00 00',
};

export function letters(word) {
  return Array.from({ length: 7 }, (_, row) => [...word].map((c) => FONT[c].split(' ')[row]).join('0'));
}

export const convictions = (trials) => trials.filter((t) => t.verdict?.verdict === 'guilty').length;

const REINDEER = [
  'Y...Y...........Y...Y', 'Y.Y.Y...........Y.Y.Y', 'YYYYY...........YYYYY', '..YYY..Y.....Y..YYY..', '...YYYYY.....YYYYY...', '.....YYY.....YYY.....',
  '....NNNNNNNNNNNNN....', '.NNNNNNNNNNNNNNNNNNN.', 'NNNNNNNNNNNNNNNNNNNNN', '..NNNNNNNNNNNNNNNNN..', '...NNNNNNNNNNNNNNN...', '...NNNNNNNNNNNNNNN...',
  '....NNNNNNNNNNNNN....', '....NNNNWWWWWNNNN....', '.....NNWWWWWWWNN.....', '.....NNWWWWWWWNN.....', '......NWWWWWWWN......', '........WWWWW........',
];
const TREE = ['....Y....', '....G....', '...GPG...', '..GGGGG..', '...GGG...', '..GYGGG..', '.GGGGGPG.', '...GGG...', '..GGGYG..', '.GPGGGGG.', 'GGGGGGGGG', '....N....', '....N....'];
const MUG = ['.W..W...', 'WWWWWW..', 'WCCCCWWW', 'WWWWWW.W', 'WWWWWWWW', '.WWWW...'];

export function sweaterChart(mugs) {
  const wide = 50;
  const chart = Array.from({ length: 42 }, (_, y) => Array.from({ length: wide }, (_, x) => {
    if (y < 4) return (x + (y % 2) * 2) % 4 === 0 ? 'Y' : 'G';
    if (y < 8) return Math.abs((x % 8) - 4) === y - 4 ? 'W' : 'P';
    if (y === 8 || y === 30) return x % 2 ? 'Y' : 'W';
    if (y > 30 && y < 38) return 'B';
    if (y >= 38) return Math.floor((x + y) / 3) % 2 ? 'R' : 'W';
    return (x * 7 + y * 5) % 23 === 0 ? 'W' : 'R';
  }));
  const sew = (motif, left, top) => motif.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') chart[top + y][left + x] = c; }));
  sew(TREE, 3, 14); sew(TREE, 38, 14); sew(REINDEER, 14, 11);
  for (const place of [2, 3, 1, 4, 5, 0].slice(0, mugs)) sew(MUG, 1 + place * 8, 31); // middle first: the mittens hide the ends
  return chart.map((row) => row.join(''));
}

// Each stitch is two leaning loops, like real stockinette.
export function knit(canvas, rows, { cell = [18, 15], colour = (c) => YARN[c] } = {}) {
  const [w, h] = cell;
  canvas.width = rows[0].length * w; canvas.height = rows.length * h;
  const ctx = canvas.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    const yarn = colour(c); if (!yarn) return;
    ctx.fillStyle = yarn; ctx.fillRect(x * w, y * h, w, h);
    ctx.fillStyle = 'rgba(20,0,30,.38)'; ctx.fillRect(x * w, y * h, w, h);
    ctx.fillStyle = yarn;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse((x + 0.5 + side * 0.24) * w, (y + 0.5) * h, w * 0.2, h * 0.66, side * 0.5, 0, Math.PI * 2); ctx.fill();
    }
  }));
  return canvas;
}

export function knitWords(canvas, word, { wool = 'W', back = 'R', edge = 'Y', margin = 4 } = {}) {
  const blank = back.repeat(margin);
  const lines = letters(word).map((row) => blank + row.replace(/1/g, wool).replace(/0/g, back) + blank);
  const wide = lines[0].length;
  const trim = Array.from({ length: wide }, (_, x) => (x % 4 < 2 ? edge : back)).join('');
  return knit(canvas, [trim, back.repeat(wide), ...lines, back.repeat(wide), trim]);
}

const curls = [[232, 150], [243, 122], [264, 102], [290, 92], [316, 93], [341, 105], [359, 125], [368, 151], [222, 178], [378, 178], [219, 206], [381, 206], [224, 233], [376, 233]]
  .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="18"/><path d="M${x - 7} ${y + 2}a7 7 0 1 1 9 6" fill="none"/>`).join('');
const bulb = (x, y, colour, i) => `<g transform="translate(${x} ${y})"><rect x="-4" y="-3" width="8" height="8" fill="#08402a"/><ellipse class="bulb" style="--i:${i}" cy="13" rx="7" ry="10" fill="${colour}"/></g>`;
const LIGHTS = [[24, 30], [72, 44], [122, 48], [172, 40], [222, 26], [272, 20], [322, 26], [372, 40], [422, 48], [472, 46], [522, 36], [574, 22]];
const pompom = (x, y, colour) => `<g transform="translate(${x} ${y})" stroke="${colour}" stroke-width="4" stroke-linecap="round">${Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; const r = i % 2 ? 15 : 12; return `<path d="M0 0L${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}"/>`; }).join('')}</g>`;
const bauble = (x, y, colour) => `<g transform="translate(${x} ${y})"><path d="M0-15v6" stroke="${YARN.Y}" stroke-width="3"/><circle r="10" fill="${colour}"/><circle cx="-3" cy="-3" r="3" fill="#fff" opacity=".8"/></g>`;

// In the order they are added, one per conviction.
const HORRORS = [
  [[186, 312], [214, 322], [243, 312], [272, 322], [329, 322], [357, 312], [386, 322], [414, 312]].map(([x, y], i) => bulb(x, y, Object.values(YARN)[[2, 4, 6, 1][i % 4]], i)).join(''),
  pompom(182, 384, YARN.P) + pompom(420, 384, YARN.Y) + pompom(200, 430, YARN.W) + pompom(402, 430, YARN.G),
  `<path d="M206 262q12 26 24 8t24 14 24 6 22 8 22-8 24-6 24-14 24-8" fill="none" stroke="${YARN.Y}" stroke-width="15" stroke-linecap="round" stroke-dasharray="1 7"/><path d="M206 262q12 26 24 8t24 14 24 6 22 8 22-8 24-6 24-14 24-8" fill="none" stroke="${YARN.P}" stroke-width="10" stroke-linecap="round" stroke-dasharray="1 9"/>`,
  `<g transform="translate(166 330) rotate(-9)"><path d="M0 0h34v34q0 8 12 10 12 3 9 15-3 9-17 8-38-3-38-26z" fill="${YARN.G}" stroke="${YARN.K}" stroke-width="3"/><rect x="-4" y="-9" width="42" height="15" rx="7" fill="${YARN.W}" stroke="${YARN.K}" stroke-width="3"/></g>`,
  `<g transform="translate(404 336)"><circle r="21" fill="#fff" stroke="${YARN.K}" stroke-width="3"/><circle class="pupil" r="10" fill="${YARN.K}"/></g>`,
];
const EXTRAS = [[250, 450], [352, 450], [170, 356], [432, 356], [300, 318], [226, 300], [376, 300]];

const SCENE = `
<svg viewBox="0 0 600 640" role="img" aria-labelledby="scene-title">
  <title id="scene-title">Justice Noel Fairisle, a snowman in a judge's wig and a hideous knitted sweater, behind a gift-wrapped bench</title>
  <defs>
    <clipPath id="torso"><path d="M206 262Q300 300 394 262L446 288 456 474H144L154 288Z"/></clipPath>
    <pattern id="dots" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="34" height="34" fill="#ff5fa2"/><circle cx="9" cy="9" r="5.5" fill="#f4faff"/><circle cx="26" cy="26" r="5.5" fill="#c8102e"/></pattern>
    <pattern id="stripe" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="18" height="18" fill="#fff"/><rect width="9" height="18" fill="#c8102e"/></pattern>
    <pattern id="sleeve-l" width="12" height="36" patternUnits="userSpaceOnUse"><rect width="12" height="36" fill="#2f6fd0"/><rect y="12" width="12" height="12" fill="#f6b817"/><path d="M0 0l6 5 6-5M0 12l6 5 6-5M0 24l6 5 6-5M0 6l6 5 6-5M0 18l6 5 6-5M0 30l6 5 6-5" fill="none" stroke="rgba(20,0,30,.3)" stroke-width="2"/></pattern>
    <pattern id="sleeve-r" width="12" height="24" patternUnits="userSpaceOnUse"><rect width="12" height="24" fill="#ff5fa2"/><rect width="12" height="12" fill="#0f7a4d"/><path d="M0 0l6 5 6-5M0 6l6 5 6-5M0 12l6 5 6-5M0 18l6 5 6-5" fill="none" stroke="rgba(20,0,30,.3)" stroke-width="2"/></pattern>
    <mask id="bite"><rect x="-80" y="-80" width="200" height="260" fill="#fff"/><g fill="#000"><circle cx="40" cy="-20" r="17"/><circle cx="24" cy="-34" r="14"/><circle cx="50" cy="4" r="13"/><circle cx="60" cy="26" r="15"/></g></mask>
  </defs>
  <path d="M-10 8L${LIGHTS.join(' ')} 610 6" fill="none" stroke="#08402a" stroke-width="5" stroke-linejoin="round"/>
  ${LIGHTS.map(([x, y], i) => bulb(x, y, [YARN.Y, YARN.P, YARN.W, YARN.R][i % 4], i)).join('')}
  <g stroke="#2a0f35" stroke-width="4" stroke-linejoin="round">
    <path d="M158 286Q92 316 80 474H166Z" fill="url(#sleeve-l)"/><path d="M442 286Q508 316 520 474H434Z" fill="url(#sleeve-r)"/>
  </g>
  <image id="sweater" x="144" y="260" width="312" height="214" preserveAspectRatio="none" clip-path="url(#torso)"/>
  <path d="M206 262Q300 300 394 262L446 288 456 474H144L154 288Z" fill="none" stroke="#2a0f35" stroke-width="4"/>
  <g class="reindeer"><g transform="translate(277 364)"><circle r="13" fill="#fff" stroke="#2a0f35" stroke-width="2.5"/><circle class="pupil" r="6" fill="#2a0f35"/></g><g transform="translate(325 364)"><circle r="10" fill="#fff" stroke="#2a0f35" stroke-width="2.5"/><circle class="pupil" r="5" fill="#2a0f35"/></g><circle class="nose" cx="300" cy="396" r="13" fill="#ff1f3d" stroke="#2a0f35" stroke-width="2.5"/></g>
  <g id="horrors"></g>
  <g class="head">
    <path d="M240 214H360L370 266Q300 306 230 266Z" fill="#f6b817" stroke="#2a0f35" stroke-width="4"/>
    <circle cx="300" cy="180" r="74" fill="#fff" stroke="#2a0f35" stroke-width="4"/>
    <g fill="#cfe3f5" stroke="#6f93b8" stroke-width="3">${curls}</g>
    <g stroke="#2a0f35" stroke-width="3"><path d="M296 84q-22-22-44-8 14 20 44 8zM304 84q22-22 44-8-14 20-44 8z" fill="#0f7a4d"/><g fill="#c8102e"><circle cx="300" cy="82" r="8"/><circle cx="289" cy="91" r="7"/><circle cx="311" cy="91" r="7"/></g></g>
    <g fill="#ff5fa2" opacity=".55"><circle cx="254" cy="205" r="12"/><circle cx="346" cy="205" r="12"/></g>
    <g transform="translate(274 172)"><circle r="19" fill="#fff" stroke="#2a0f35" stroke-width="3.5"/><circle class="pupil" r="9" fill="#2a0f35"/></g>
    <g transform="translate(326 172)"><circle r="16" fill="#fff" stroke="#2a0f35" stroke-width="3.5"/><circle class="pupil" r="8" fill="#2a0f35"/></g>
    <g fill="none" stroke="#2a0f35" stroke-width="8" stroke-linecap="round"><path class="brow left" d="M254 145h34"/><path class="brow right" d="M312 145h34"/></g>
    <path d="M296 188l62 14-60 10q-9-12-2-24z" fill="#ff8a1f" stroke="#2a0f35" stroke-width="3.5" stroke-linejoin="round"/>
    <ellipse class="mouth" cx="298" cy="230" rx="22" ry="8" fill="#2a0f35"/>
  </g>
  <rect y="472" width="600" height="168" fill="url(#dots)"/><path d="M0 472h600" stroke="#2a0f35" stroke-width="5"/>
  <g fill="#f6b817" stroke="#2a0f35" stroke-width="3"><rect x="-4" y="578" width="608" height="28"/><rect x="498" y="472" width="30" height="172"/><path d="M513 592q-46-42-50-8t50 8q46-42 50-8t-50 8z"/><circle cx="513" cy="592" r="11"/></g>
  <g transform="translate(200 497) rotate(-2)"><path d="M0 31L24 0H270V62H24Z" fill="#f4faff" stroke="#2a0f35" stroke-width="4" stroke-linejoin="round"/><circle cx="25" cy="31" r="6" fill="#2a0f35"/><text x="150" y="28" text-anchor="middle" font-size="21" font-weight="bold" fill="#2a0f35">Justice Noel Fairisle</text><text x="150" y="50" text-anchor="middle" font-size="15" fill="#2a0f35">will not be taking questions</text></g>
  <g fill="#f6b817" stroke="#2a0f35" stroke-width="4"><ellipse cx="122" cy="470" rx="44" ry="21"/><ellipse cx="150" cy="456" rx="12" ry="16" transform="rotate(35 150 456)"/></g>
  <g transform="translate(565 458)" stroke="#2a0f35" stroke-width="3.5"><ellipse cy="12" rx="32" ry="10" fill="#c98b4b"/><ellipse cy="4" rx="32" ry="10" fill="#e3ab6c"/></g>
  <g transform="translate(476 456)"><g class="gavel"><rect x="-6" y="-88" width="12" height="92" rx="6" fill="url(#stripe)" stroke="#2a0f35" stroke-width="3.5"/><rect x="-34" y="-118" width="68" height="38" rx="8" fill="url(#stripe)" stroke="#2a0f35" stroke-width="4"/></g><ellipse cx="-2" cy="8" rx="27" ry="22" fill="#ff5fa2" stroke="#2a0f35" stroke-width="4"/></g>
  <g class="stand" transform="translate(102 536)"><g class="cookie">
    <g class="dough"><path d="M0-52c22 0 34 16 30 33-2 7-6 10-6 14 12 1 34-3 40 8 5 11-4 18-16 18l-20 1c-1 14 14 34 18 50 3 14-20 20-28 6L0 48l-18 30c-8 14-31 8-28-6 4-16 19-36 18-50l-20-1c-12 0-21-7-16-18 6-11 28-7 40-8 0-4-4-7-6-14-4-17 8-33 30-33z" fill="#b5672a" stroke="#2a0f35" stroke-width="4"/>
      <g fill="none" stroke="#f4faff" stroke-width="4" stroke-linecap="round"><path d="M-58 2q-4 6 0 13M58 2q4 6 0 13M-42 64q8 7 17 6M42 64q-8 7-17 6"/><path d="M-22-40q6-9 14-4t16-1 14 5"/></g>
      <circle cx="-11" cy="-26" r="7" fill="#fff"/><circle cx="11" cy="-26" r="7" fill="#fff"/><circle class="pupil small" cx="-11" cy="-26" r="3.5" fill="#2a0f35"/><circle class="pupil small" cx="11" cy="-26" r="3.5" fill="#2a0f35"/>
      <ellipse class="cookie-mouth" cx="0" cy="-10" rx="8" ry="3" fill="#f4faff"/>
      <rect x="-31" y="5" width="62" height="23" rx="6" fill="#f4faff"/><text id="cookie-day" y="22" text-anchor="middle" font-size="15" font-weight="bold" fill="#2a0f35"></text></g>
    <g class="crumbs" fill="#b5672a" stroke="#2a0f35" stroke-width="2"><circle cx="50" cy="-36" r="4"/><circle cx="66" cy="-14" r="3"/><circle cx="74" cy="78" r="4"/><circle cx="60" cy="88" r="3"/></g>
  </g></g>
</svg>`;

export function createJudge(root) {
  root.innerHTML = SCENE; // fixed artwork only: anything you wrote is added as plain text below
  const find = (q) => root.querySelector(q);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  window.addEventListener('pointermove', (event) => {
    if (calm.matches) return;
    for (const pupil of root.querySelectorAll('.pupil')) {
      const box = pupil.parentNode.getBoundingClientRect();
      const angle = Math.atan2(event.clientY - box.top - box.height / 2, event.clientX - box.left - box.width / 2);
      const far = pupil.classList.contains('small') ? 3 : pupil.r.baseVal.value * 0.75;
      pupil.style.transform = `translate(${Math.cos(angle) * far}px, ${Math.sin(angle) * far}px)`;
    }
  }, { passive: true });

  let worn = '';
  return {
    wear({ mugs, horrors }) {
      if (worn === `${mugs}/${horrors}`) return;
      worn = `${mugs}/${horrors}`;
      find('#sweater').setAttribute('href', knit(document.createElement('canvas'), sweaterChart(mugs)).toDataURL());
      const colours = [YARN.Y, YARN.P, YARN.B, YARN.W];
      find('#horrors').innerHTML = HORRORS.slice(0, horrors).join('') + EXTRAS.slice(0, Math.max(0, horrors - HORRORS.length)).map(([x, y], i) => bauble(x, y, colours[i % 4])).join('');
    },
    mood(name) { root.dataset.mood = name; },
    speaking(role) { root.dataset.speaking = role ?? ''; },
    witness(day, eaten) { root.dataset.witness = day ? (eaten ? 'eaten' : 'here') : ''; find('#cookie-day').textContent = day ?? ''; },
    bang() { const g = find('.gavel'); g.classList.remove('slam'); void g.getBoundingClientRect(); g.classList.add('slam'); },
  };
}
