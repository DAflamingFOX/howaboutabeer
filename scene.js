import { makeLamp, makeVoid } from './void.js';

const width = 300;
const height = 225;
const framingWidth = 220;
const room = document.getElementById('room');
const canvas = document.getElementById('scene');
const stage = room.querySelector('.stage');
const view = canvas.getContext('2d', { alpha: false });
const foreground = document.createElement('canvas');
foreground.width = width;
foreground.height = height;
const art = foreground.getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

async function loadImage(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

async function loadTiles(template) {
  const tiles = new Map();
  let column = 0, row = 0, rowHeight = 0;
  const markup = Array.from(template.content.querySelectorAll('[data-tile]'), (node) => {
    const [name, ...values] = node.dataset.tile.split(' ');
    const [x, y, w, h] = values.map(Number);
    if (column + w > width) {
      row += rowHeight;
      column = rowHeight = 0;
    }
    const sx = column, sy = row;
    column += w;
    rowHeight = Math.max(rowHeight, h);
    tiles.set(name, { sx, sy, x, y, w, h });
    return `<svg x="${sx}" y="${sy}" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}" overflow="hidden">${node.outerHTML}</svg>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${row + rowHeight}" shape-rendering="crispEdges">${markup}</svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    return [tiles, await loadImage(url)];
  } finally {
    URL.revokeObjectURL(url);
  }
}

const [tiles, atlas] = await loadTiles(document.getElementById('sprites'));
const radioLeft = tiles.get('radio').x;
art.imageSmoothingEnabled = false;

function stamp(name, dx = 0, dy = 0) {
  const { sx, sy, x, y, w, h } = tiles.get(name);
  art.drawImage(atlas, sx, sy, w, h, x + dx, y + dy, w, h);
}

function paintGlass(level) {
  stamp('glass');
  for (let y = 150 - level; y < 150; y++) {
    const left = y >= 148 ? 163 : y >= 139 ? 162 : y >= 131 ? 161 : 160;
    const right = y >= 147 ? 173 : y >= 137 ? 174 : 175;
    art.fillStyle = y < 152 - level ? '#e1d8aa' : '#be9452';
    art.fillRect(left, y, right - left, 1);
  }
  if (level > 1) {
    art.fillStyle = '#a9a481';
    art.fillRect(166, 151 - level, 1, 1);
    art.fillRect(170, 151 - level, 2, 1);
  }
  stamp('glints');
}

function paintRoom(now, seconds, brightness) {
  const { ring, pour, pint, radio, shut, flipped, visitor, pet } = room.dataset;
  const moving = !reduced.matches;
  art.clearRect(0, 0, width, height);
  stamp('bar');
  stamp('lamp');
  if (brightness < 1) {
    art.globalAlpha = 1 - brightness;
    art.fillStyle = '#728370';
    art.fillRect(140, 67, 20, 2);
    art.globalAlpha = 1;
  }

  stamp('radio');
  art.fillStyle = '#c0c69b';
  art.fillRect(radioLeft + (radio ? 12 + Number(radio) * 2 : 13), 115, 1, 2);
  if (radio) {
    art.fillStyle = !moving || seconds % 3.8 < 2.7 ? '#d5ab6e' : '#a88b5f';
    art.fillRect(radioLeft + 18, 119, 1, 1);
  }
  stamp('sign-frame');
  stamp(shut === undefined ? 'sign-open' : 'sign-shut');
  const strike = Math.max(0, now - Number(ring));
  const shake = moving && strike < 360 ? [0, -1, 1, 0][Math.floor(strike / 75) % 4] : 0;
  stamp('bell', shake);
  if (strike < 320 && (!moving || Math.floor(strike / 80) % 2 === 0)) stamp('ripple');

  stamp('tray');
  if (pour === 'overflow') stamp('spill');
  stamp('tap');
  stamp('handle', pour === 'running' && moving ? -1 : 0);
  if (pour === 'running') {
    art.fillStyle = !moving || seconds % .28 < .17 ? '#c3a05e' : '#aa925b';
    art.fillRect(167, 127, 1, 21);
  }
  paintGlass(Number(pint ?? 0));
  stamp('coaster');
  stamp(flipped === undefined ? 'coaster-front' : 'coaster-back');

  if (visitor !== undefined) {
    const petting = pet !== undefined;
    stamp('tail', moving && petting && seconds % .32 < .16 ? 1 : 0);
    stamp('cat');
    if (!petting && (!moving || Math.abs(seconds % 6.5 - 4.3) > .12)) stamp('eyes');
  }
  if (brightness < 1) {
    art.globalCompositeOperation = 'source-atop';
    art.globalAlpha = .375 * (1 - brightness);
    art.fillStyle = '#090f12';
    art.fillRect(0, 0, width, height);
    art.globalAlpha = 1;
    art.globalCompositeOperation = 'source-over';
  }
}

const dust = [[132, 87], [165, 111], [145, 116], [159, 81], [150, 101], [137, 108], [143, 78], [158, 97], [171, 114]];
const specks = [[36,49], [65,73], [79,34], [106,81], [200,65], [204,88], [238,49], [262,87], [25,119], [56,158], [227,149], [258,170]];
const interval = 85;
const fadeInterval = 32;
let originX, originY, cell, paintVoid, lamp;
let requested = 0, dirty = true, last = -Infinity;
let from = 1, target = 1, switchedAt = 0;

function lightAt(now) {
  const progress = Math.min(1, (now - switchedAt) / (target ? 560 : 460));
  const eased = progress * progress * (3 - 2 * progress);
  return from + (target - from) * eased;
}

function flicker(seconds) {
  const phase = seconds % 8.7;
  const dip = Math.max(0, 1 - Math.abs(phase - 3.2) / .42);
  const echo = Math.max(0, 1 - Math.abs(phase - 7.45) / .32);
  return .98 + .012 * Math.sin(seconds * 2.1) + .008 * Math.sin(seconds * 4.3)
    - .074 * dip ** 2 - .048 * echo ** 2;
}

function requestFrame() {
  if (!requested && !document.hidden) requested = requestAnimationFrame(frame);
}

function invalidate() {
  dirty = true;
  requestFrame();
}

function frame(now) {
  requested = 0;
  const moving = !reduced.matches;
  const next = room.hasAttribute('data-dark') ? 0 : 1;
  if (!moving) {
    from = target = next;
  } else if (next !== target) {
    from = lightAt(now);
    target = next;
    switchedAt = now;
  }
  const level = lightAt(now);
  const cadence = level === target ? interval : fadeInterval;
  if (paintVoid && (dirty || (moving && now - last >= cadence))) {
    const seconds = moving ? now / 1000 : 0;
    const brightness = moving && level > 0 ? level * flicker(seconds) : level;
    dirty = false;
    last = now;
    paintVoid(Math.floor(seconds * 12) / 12);
    view.fillStyle = '#465e54';
    for (const [x, y] of specks) view.fillRect(originX + x, originY + y, 1, 1);
    if (brightness > 0) {
      view.globalAlpha = brightness;
      view.drawImage(lamp, originX, originY);
      view.fillStyle = '#b3c29a';
      dust.forEach(([x, y], i) => {
        const phase = (seconds / (11 + i % 3 * 3) + i * .19) % 1;
        view.globalAlpha = brightness * .55 * Math.sin(phase * Math.PI);
        view.fillRect(originX + x + Math.floor(phase * 7), originY + y - Math.floor(phase * 9), 1, 1);
      });
      view.globalAlpha = 1;
    }
    paintRoom(now, seconds, brightness);
    view.drawImage(foreground, originX, originY);
  }
  if (moving) requestFrame();
}

function resize() {
  const bounds = room.getBoundingClientRect();
  const dpr = devicePixelRatio;
  const heightScale = Math.round(bounds.height * dpr / 233);
  const widthLimit = Math.floor(bounds.width * dpr / framingWidth);
  const nextCell = Math.max(1, Math.min(heightScale, widthLimit)) / dpr;
  const columns = Math.ceil(bounds.width / nextCell);
  const rows = Math.ceil(bounds.height / nextCell);
  if (cell === nextCell && canvas.width === columns && canvas.height === rows) return;

  cell = nextCell;
  originX = Math.floor((columns - width) / 2);
  originY = Math.floor((rows - height) / 2);
  canvas.width = columns;
  canvas.height = rows;
  view.imageSmoothingEnabled = false;
  // Canvas bounds and pointer targets use the same integer-cell origin.
  canvas.style.width = `${columns * cell}px`;
  canvas.style.height = `${rows * cell}px`;
  stage.style.left = `${originX * cell}px`;
  stage.style.top = `${originY * cell}px`;
  stage.style.width = `${width * cell}px`;
  stage.style.height = `${height * cell}px`;
  paintVoid = makeVoid(view, columns, rows);
  lamp = makeLamp(width, height, originX, originY);
  invalidate();
}

new ResizeObserver(resize).observe(room);
window.addEventListener('resize', resize);
new MutationObserver(invalidate).observe(room, {
  attributeFilter: ['data-dark', 'data-ring', 'data-pour', 'data-pint', 'data-radio', 'data-shut', 'data-flipped', 'data-visitor', 'data-pet'],
});
reduced.addEventListener('change', invalidate);
document.addEventListener('visibilitychange', invalidate);
resize();
