import github from './data/github.json';
import { Pixels, inkIndex, type Ink, textWidth } from './pixels';

export interface Cell {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  ink: Ink;
  tag?: number;
}

export type Paint = (index: number, ink: number, lift: number) => void;

export interface Formation {
  cells: Cell[];
  size: [number, number];
  tilt: [number, number];
  button?: [number, number];
  stillAt?: number;
  onTouch?: boolean;
  reset?: () => void;
  live?: (seconds: number, paint: Paint) => void;
}

export const TILE_COUNT = 2600;

export const heroRows = ['OPTICS', 'MODEL', 'DRIVER', 'FIXES', 'WORK'] as const;
const heroInks: Ink[] = ['sky', 'rose', 'white', 'marigold', 'mist'];

const cell = (x: number, y: number, ink: Ink, extra: Partial<Cell> = {}): Cell => ({
  x, y, z: 0, w: 1, h: 1, d: 1, ink, ...extra,
});

function insideRounded(col: number, row: number, w: number, h: number, r: number) {
  const dx = Math.max(r - col - 0.5, col + 0.5 - (w - r), 0);
  const dy = Math.max(r - row - 0.5, row + 0.5 - (h - r), 0);
  return dx * dx + dy * dy <= r * r;
}

interface Device {
  w: number;
  h: number;
  bezel: number;
  radius: number;
  body: Ink;
  depth: number;
  tilt: [number, number];
  draw: (screen: Pixels, seconds: number) => void;
  tag?: (col: number, row: number) => number;
  stand?: Cell[];
  button: [number, number];
}

function device({ w, h, bezel, radius, body, depth, tilt, draw, tag, button, stand = [] }: Device): Formation {
  const screen = new Pixels(w - bezel * 2, h - bezel * 2);
  const cells: Cell[] = [];
  const source: number[] = [];
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      if (!insideRounded(col, row, w, h, radius)) continue;
      const sx = col - bezel;
      const sy = row - bezel;
      const onScreen = sx >= 0 && sy >= 0 && sx < screen.w && sy < screen.h;
      const at = { x: col - (w - 1) / 2, y: (h - 1) / 2 - row };
      cells.push(cell(at.x, at.y, body, {
        z: -depth,
        d: onScreen ? depth : depth + 1.2,
        tag: onScreen ? tag?.(sx, sy) ?? -1 : -1,
      }));
      source.push(onScreen ? sy * screen.w + sx : -1);
    }
  }
  const standHeight = stand.length ? 5 : 0;
  return {
    cells: [...cells, ...stand],
    size: [w, h + standHeight * 2],
    tilt,
    button,
    live(seconds, paint) {
      draw(screen, seconds);
      for (let i = 0; i < source.length; i++) {
        if (source[i] >= 0) paint(i, screen.ink[source[i]], screen.lift[source[i]]);
      }
    },
  };
}

const press = (phase: number) => (phase > 0.55 && phase < 0.72 ? -1.1 : phase > 0.22 ? 0.7 : 0);

const heroRowAt = (sy: number) => {
  const row = Math.floor((sy - 8) / 9);
  return sy >= 8 && row < heroRows.length && (sy - 8) % 9 < 8 ? row : -1;
};

const phone = device({
  w: 30, h: 57, bezel: 2, radius: 5, body: 'ink', depth: 3, tilt: [0.14, -0.46], button: [0, -4],
  tag: (_, sy) => heroRowAt(sy),
  draw(s, t) {
    s.clear('navy');
    s.text('HI', 2, 1, 'white');
    s.rect(18, 2, 6, 3, 'white');
    s.rect(19, 3, Math.floor(t % 5), 1, 'leaf');
    const beat = t / 1.7;
    const current = Math.floor(beat) % heroRows.length;
    const phase = beat % 1;
    heroRows.forEach((label, i) => {
      const y = 8 + i * 9;
      const active = i === current;
      const pressed = active && phase > 0.55 && phase < 0.72;
      s.rect(0, y, 26, 8, heroInks[i], active ? press(phase) : 0);
      s.text(label, 1 + Math.floor((25 - textWidth(label)) / 2), y + 2, pressed ? 'signal' : 'ink');
      if (active && phase > 0.22 && phase < 0.9) s.ring(0, y - 1, 26, 10, 'signal', 1.6);
    });
  },
});

const appPhone = device({
  w: 30, h: 57, bezel: 2, radius: 5, body: 'white', depth: 3, tilt: [0.14, 0.44], button: [0, -16],
  draw(s, t) {
    const phase = (t / 4.2) % 1;
    s.clear('mist');
    if (phase < 0.62) {
      s.rect(2, 3, 22, 18, 'sky');
      s.rect(5, 9, 7, 7, 'marigold');
      s.rect(13, 7, 8, 9, 'white');
      s.rect(2, 24, 16, 2, 'slate');
      s.rect(2, 28, 21, 2, 'slate');
      const down = phase > 0.48 && phase < 0.58;
      s.rect(3, 38, 20, 9, 'marigold', down ? -1.1 : 0);
      s.text('PAY', 8, 40, 'ink');
      if (phase > 0.24) s.ring(2, 37, 22, 11, 'signal', 1.6);
    } else {
      s.rect(0, 0, 26, 53, 'leaf');
      const mark: [number, number][] = [[6, 26], [7, 27], [8, 28], [9, 29], [10, 30], [11, 29], [12, 28], [13, 27], [14, 26], [15, 25], [16, 24], [17, 23], [18, 22], [19, 21]];
      const shown = Math.floor((phase - 0.62) * 90);
      mark.slice(0, shown).forEach(([x, y]) => s.rect(x, y, 2, 3, 'white', 1));
    }
  },
});

const browser = device({
  w: 60, h: 40, bezel: 1, radius: 2, body: 'white', depth: 1.6, tilt: [0.16, 0.36], button: [14, -10],
  draw(s, t) {
    const phase = (t / 4.2) % 1;
    s.clear('white');
    s.rect(0, 0, 58, 6, 'mist');
    (['signal', 'marigold', 'leaf'] as Ink[]).forEach((ink, i) => s.rect(2 + i * 3, 2, 2, 2, ink));
    s.rect(14, 1, 32, 4, 'white');
    const typed = Math.min(24, Math.floor(phase * 80));
    s.rect(16, 2, typed, 2, 'slate');
    s.rect(3, 9, 24, 26, 'navy');
    s.rect(7, 14, 9, 9, 'rose');
    s.rect(13, 20, 10, 11, 'marigold');
    s.rect(31, 10, 23, 3, 'ink');
    s.rect(31, 15, 20, 2, 'mist');
    s.rect(31, 19, 22, 2, 'mist');
    const done = phase > 0.6;
    const down = phase > 0.5 && phase < 0.6;
    s.rect(32, 26, 21, 8, done ? 'leaf' : 'marigold', down ? -1 : 0);
    s.text(done ? 'DONE' : 'OPEN', 35, 28, done ? 'white' : 'ink');
    if (phase > 0.3 && phase < 0.66) s.ring(31, 25, 23, 10, 'signal', 1.5);
  },
});

const posterInks: [Ink, Ink][] = [
  ['rose', 'ink'], ['marigold', 'teal'], ['sky', 'white'], ['leaf', 'marigold'],
  ['white', 'signal'], ['teal', 'rose'], ['slate', 'marigold'], ['mist', 'navy'],
];
const tvPath = [0, 1, 2, 6, 7, 3, 2, 1, 5, 4];

const television = device({
  w: 66, h: 36, bezel: 1, radius: 1.5, body: 'white', depth: 1.2, tilt: [0.1, 0.34], button: [-8, -7],
  draw(s, t) {
    s.clear('ink');
    const focus = tvPath[Math.floor(t / 0.9) % tvPath.length];
    posterInks.forEach(([ground, art], i) => {
      const x = 3 + (i % 4) * 15;
      const y = 3 + Math.floor(i / 4) * 15;
      const lift = i === focus ? 1.5 : 0;
      if (i === focus) s.rect(x - 1, y - 1, 15, 15, 'signal', lift);
      s.rect(x, y, 13, 13, ground, lift);
      if (i % 3 === 0) s.rect(x + 3, y + 3, 7, 7, art, lift);
      else if (i % 3 === 1) for (let k = 0; k < 13; k += 4) s.rect(x + k, y, 2, 13, art, lift);
      else for (let k = 0; k < 6; k++) s.rect(x + 6 - k, y + 3 + k, 1 + k * 2, 1, art, lift);
    });
  },
  stand: [-20, 20].flatMap((x) => [0, 1, 2, 3].flatMap((row) => [0, 1, 2].map((col) =>
    cell(x + col - 1 + (x > 0 ? row : -row) * 0.4, -18.5 - row, 'white', { z: -1 })))),
});

const screenLines = ['LOGON', '> CHINMAY', 'CICS READY', '> RUN AGENT', '12 ORDERS'];
const terminal = device({
  w: 58, h: 42, bezel: 4, radius: 5, body: 'mist', depth: 9, tilt: [0.18, 0.5], button: [-6, -11],
  draw(s, t) {
    s.clear('tube');
    let budget = Math.floor((t % 7) * 11);
    screenLines.forEach((line, i) => {
      const shown = line.slice(0, Math.max(0, budget));
      budget -= line.length;
      const y = 2 + i * 6;
      s.text(shown, 2, y, 'phosphor');
      if (shown && budget < 0 && t % 0.6 < 0.35) s.rect(2 + textWidth(shown), y, 3, 5, 'phosphor');
    });
    if (budget > 6) s.ring(0, 24, 38, 9, 'signal', 1.2);
  },
});

const dockInks: Ink[] = ['signal', 'marigold', 'leaf', 'sky', 'rose', 'white'];
const calculatorKeys = ['7', '8', '9', '4', '5', '6', '1', '2', '='];

const desktop = device({
  w: 64, h: 38, bezel: 1, radius: 1.5, body: 'white', depth: 1.4, tilt: [0.12, 0.36], button: [18, -7],
  draw(s, t) {
    const phase = (t / 4.6) % 1;
    s.clear('teal');
    s.rect(0, 0, 62, 3, 'mist');
    s.rect(2, 1, 3, 1, 'ink');
    s.rect(7, 1, 5, 1, 'slate');
    s.rect(14, 1, 5, 1, 'slate');
    s.rect(4, 6, 30, 23, 'white', 0.8);
    s.rect(4, 6, 30, 3, 'navy', 0.8);
    s.rect(4, 9, 8, 20, 'mist', 0.8);
    for (let i = 0; i < 4; i++) s.rect(5, 11 + i * 4, 6, 2, i === 1 ? 'marigold' : 'slate', 0.8);
    s.rect(14, 12, 14, 3, 'sky', 0.8);
    s.rect(18, 17, 14, 3, 'rose', 0.8);
    s.rect(14, 22, 11, 3, 'sky', 0.8);
    s.rect(37, 5, 21, 25, 'ink', 2.2);
    s.rect(38, 6, 19, 7, 'mist', 2.2);
    const done = phase > 0.66;
    const sum = '7+5'.slice(0, Math.floor(phase * 9));
    if (done) s.text('12', 49, 7, 'ink');
    else s.text(sum, 57 - sum.length * 4, 7, 'ink');
    calculatorKeys.forEach((key, i) => {
      const x = 38 + (i % 3) * 7;
      const y = 15 + Math.floor(i / 3) * 5;
      const equals = key === '=';
      const down = equals ? phase > 0.56 && phase < 0.66
        : (key === '7' && phase > 0.1 && phase < 0.17) || (key === '5' && phase > 0.32 && phase < 0.39);
      s.rect(x, y, 5, 4, down ? 'signal' : equals ? 'marigold' : 'white', down ? 1.2 : 3);
    });
    if (phase > 0.42 && phase < 0.72) s.ring(51, 24, 7, 6, 'signal', 4);
    dockInks.forEach((ink, i) => s.rect(17 + i * 5, 32, 3, 3, ink, 1.2));
  },
  stand: Array.from({ length: 5 }, (_, row) => {
    const half = row < 3 ? 4 : 10;
    return Array.from({ length: half * 2 }, (_, col) => cell(col - half + 0.5, -19.5 - row, 'mist', { z: -1.4 }));
  }).flat(),
});

const PIN = [4, 8, 0, 10];
const bluetooth: Formation = (() => {
  const w = 24;
  const h = 45;
  const screen = new Pixels(w - 2, h - 2);
  const cells: Cell[] = [];
  const source: number[] = [];
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      if (!insideRounded(col, row, w, h, 4)) continue;
      const edge = row === 0 || col === 0 || row === h - 1 || col === w - 1;
      cells.push(cell(col - 30, 22 - row, 'white', { z: -2.4, d: edge ? 3.4 : 2.4 }));
      source.push(edge ? -1 : (row - 1) * screen.w + col - 1);
    }
  }
  const waves: { index: number; ring: number }[] = [];
  [5, 8.4, 11.8].forEach((radius, ring) => {
    for (let y = -10; y <= 10; y++) {
      const x = Math.sqrt(radius * radius - y * y);
      if (Number.isNaN(x) || Math.abs(y) > radius * 0.78) continue;
      waves.push({ index: cells.length, ring });
      cells.push(cell(11 - x, y - 8, 'sky', { z: -1 }));
    }
  });
  const board = { x: 13, y: 5, w: 16, h: 27 };
  const blink = cells.length;
  cells.push(cell(board.x + 13, board.y - 17, 'signal', { z: 0, d: 1.4 }));
  for (let row = 0; row < board.h; row++) {
    for (let col = 0; col < board.w; col++) {
      const pin = (col === 0 || col === board.w - 1) && row > 8 && row < 25 && row % 2 === 0;
      const antenna = row > 0 && row < 5 && col > 2 && col < 13 && (row % 2 === 1 || col % 4 === (row === 2 ? 3 : 1));
      const chip = row > 5 && row < 16 && col > 2 && col < 13;
      const usb = row > 23 && col > 4 && col < 11;
      const ink: Ink = pin || antenna ? 'marigold' : chip || usb ? 'mist' : 'leaf';
      cells.push(cell(board.x + col, board.y - row, ink, { z: -1.4, d: chip ? 3 : usb ? 2.6 : 1.4 }));
    }
  }
  for (let row = 0; row < 11; row++) {
    for (let col = 0; col < 14; col++) {
      if (!insideRounded(col, row, 14, 11, 3)) continue;
      const lens = Math.hypot(col - 6.5, row - 5);
      const ink: Ink = lens < 1.6 ? 'sky' : lens < 3.6 ? 'ink' : 'white';
      cells.push(cell(14 + col, 21 - row, ink, { z: -3, d: lens < 3.6 ? 6 : 4.5 }));
    }
  }
  return {
    cells,
    size: [60, 47],
    tilt: [0.14, 0.4],
    button: [-19, -8],
    live(t, paint) {
      const beat = (t / 0.85) % 7;
      const entered = Math.min(4, Math.floor(beat));
      const down = beat < 4 && beat % 1 > 0.45 && beat % 1 < 0.8 ? PIN[entered] : -1;
      const open = beat > 4.6;
      screen.clear(open ? 'leaf' : 'ink');
      if (open) [[6, 21], [7, 22], [8, 23], [9, 22], [10, 21], [11, 20], [12, 19], [13, 18], [14, 17]].forEach(([x, y]) => screen.rect(x, y, 2, 3, 'white', 1));
      else {
        for (let i = 0; i < 4; i++) screen.rect(3 + i * 4, 6, 3, 3, i < entered + (down >= 0 ? 1 : 0) ? 'marigold' : 'slate');
        for (let i = 0; i < 12; i++) {
          if (i === 9 || i === 11) continue;
          screen.rect(2 + (i % 3) * 7, 14 + Math.floor(i / 3) * 7, 5, 5, i === down ? 'signal' : 'mist', i === down ? -1 : 0.6);
        }
      }
      for (let i = 0; i < source.length; i++) if (source[i] >= 0) paint(i, screen.ink[source[i]], screen.lift[source[i]]);
      const pulse = beat < 4 ? Math.floor((beat % 1) * 6) : -1;
      waves.forEach(({ index, ring }) => paint(index, inkIndex[ring === pulse ? 'signal' : 'sky'], ring === pulse ? 1.6 : 0));
      paint(blink, inkIndex[beat < 4 && beat % 1 < 0.5 ? 'signal' : 'ink'], 0);
    },
  };
})();

const layered: Formation = (() => {
  const w = 58;
  const h = 42;
  const level = new Pixels(w, h);
  level.clear('white');
  level.rect(0, 0, w, 6, 'ink', 1);
  (['signal', 'marigold', 'leaf'] as Ink[]).forEach((ink, i) => level.rect(2 + i * 4, 2, 2, 2, ink, 2));
  level.rect(0, 6, 15, h - 6, 'navy', 1);
  for (let i = 0; i < 5; i++) level.rect(2, 9 + i * 6, 11, 4, i === 1 ? 'marigold' : 'sky', i === 1 ? 3 : 2);
  level.rect(18, 9, 37, 13, 'mist', 1);
  level.rect(20, 11, 11, 9, 'teal', 2);
  level.rect(34, 12, 18, 2, 'ink', 2);
  level.rect(34, 16, 13, 2, 'slate', 2);
  level.rect(18, 25, 37, 14, 'mist', 1);
  level.rect(20, 28, 15, 8, 'white', 2);
  level.text('NO', 24, 29, 'slate');
  level.rect(38, 28, 15, 8, 'marigold', 3);
  level.text('OK', 42, 29, 'ink');
  const cells: Cell[] = [];
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const depth = level.lift[row * w + col];
      cells.push(cell(col - (w - 1) / 2, (h - 1) / 2 - row, 'white', { z: -2, d: 1 + depth * 0.6 }));
    }
  }
  return {
    cells,
    size: [w + 6, h + 8],
    tilt: [-0.5, -0.5],
    button: [16, -11],
    stillAt: 3.5,
    live(t, paint) {
      const open = 0.5 - 0.5 * Math.cos(Math.min(1, (t % 7) / 2.4) * Math.PI) * (t % 7 < 4.6 ? 1 : Math.cos(((t % 7) - 4.6) / 2.4 * Math.PI));
      for (let i = 0; i < cells.length; i++) paint(i, level.ink[i], level.lift[i] * 3.4 * open);
    },
  };
})();

const KEY_COLS = 13;
const KEY_ROWS = 4;
const STRIP_W = 63;
const STRIP_H = 11;
const keyboardRows = ['1234567890-=!', 'QWERTYUIOP/:?', 'ASDFGHJKL@_>,', 'ZXCVBNM.     '];
export const typing = { text: '', last: '', at: 0, manual: false };

const keyboard: Formation = (() => {
  const strip = new Pixels(STRIP_W - 2, STRIP_H - 2);
  const cells: Cell[] = [];
  const stripSource: number[] = [];
  for (let row = 0; row < STRIP_H; row++) {
    for (let col = 0; col < STRIP_W; col++) {
      const edge = row === 0 || col === 0 || row === STRIP_H - 1 || col === STRIP_W - 1;
      cells.push(cell(col - (STRIP_W - 1) / 2, 17 - row, 'white', { z: -1, d: edge ? 2.4 : 1.4 }));
      stripSource.push(edge ? -1 : (row - 1) * strip.w + col - 1);
    }
  }
  for (let r = 0; r < KEY_ROWS; r++) {
    for (let k = 0; k < KEY_COLS; k++) {
      const space = r === 3 && k >= 8;
      const tag = space ? 3 * KEY_COLS + 8 : r * KEY_COLS + k;
      const span = space && k < 12 ? 5 : 4;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < span; x++) {
          cells.push(cell(k * 4.92 - 30.6 + x, 2.5 - r * 5.3 - y, 'white', { z: -2, d: 1.8, tag }));
        }
      }
    }
  }
  return {
    cells,
    size: [STRIP_W, 40],
    tilt: [-0.36, 0.34],
    button: [20, -15],
    stillAt: 2.36,
    reset: () => (typing.manual = false),
    live(t, paint) {
      if (typing.manual && t - typing.at > 6) typing.manual = false;
      const script = 'HELLO PHONE';
      const step = Math.floor(t * 5) % (script.length + 12);
      const text = typing.manual ? typing.text : script.slice(0, step);
      const down = typing.manual
        ? t - typing.at < 0.16 ? typing.last : ''
        : step > 0 && step <= script.length && (t * 5) % 1 < 0.6 ? script[step - 1] : '';
      strip.clear('ink');
      strip.text(text, 2, 2, 'marigold');
      if (t % 1 < 0.55) strip.rect(2 + textWidth(text), 2, 1, 5, 'white');
      for (let i = 0; i < stripSource.length; i++) {
        if (stripSource[i] >= 0) paint(i, strip.ink[stripSource[i]], 0);
      }
      const key = down === ' ' ? 3 * KEY_COLS + 8 : down ? keyboardRows.join('').indexOf(down) : -1;
      for (let i = stripSource.length; i < cells.length; i++) {
        const hit = cells[i].tag === key;
        const row = Math.floor(cells[i].tag! / KEY_COLS);
        const space = cells[i].tag === 3 * KEY_COLS + 8;
        paint(i, inkIndex[hit ? 'signal' : space ? 'marigold' : row === 0 ? 'sky' : 'white'], hit ? -1.3 : 0);
      }
    },
  };
})();

function blocks(count: number, cols: number, size: number, gap: number, tilt: [number, number], depth: number) {
  const rows = Math.ceil(count / cols);
  const pitch = size + gap;
  const cells: Cell[] = [];
  for (let n = 0; n < count; n++) {
    const col = n % cols;
    const row = Math.floor(n / cols);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        cells.push(cell(
          col * pitch + x - (cols * pitch - gap - 1) / 2,
          (rows * pitch - gap - 1) / 2 - row * pitch - y,
          'white',
          { tag: n, z: -depth, d: depth },
        ));
      }
    }
  }
  return { cells, size: [cols * pitch, rows * pitch] as [number, number], tilt };
}

const HEALED_FIRST_STEP = 109;
const LOCATORS = 114;
const missed = 67;

const healing: Formation = (() => {
  const base = blocks(LOCATORS, 12, 4, 1, [-0.42, -0.5], 2.4);
  const order = Array.from({ length: LOCATORS }, (_, i) => i).filter((i) => i !== missed);
  const shuffled = order.toSorted((a, b) => Math.sin(a * 78.233) - Math.sin(b * 78.233));
  const rank = new Map(shuffled.map((tag, i) => [tag, i]));
  return {
    ...base,
    live(t, paint) {
      const cycle = t % 18;
      base.cells.forEach((c, i) => {
        const tag = c.tag!;
        const place = rank.get(tag);
        if (place === undefined) return paint(i, inkIndex.ink, -1.8);
        const at = place < HEALED_FIRST_STEP ? 1.6 + place * 0.012 : 3.7 + (place - HEALED_FIRST_STEP) * 0.45;
        const healed = cycle > at;
        paint(i, inkIndex[healed ? 'marigold' : 'mist'], healed ? 1.6 : -1.4);
      });
    },
  };
})();

export const pulls = github.projects.flatMap((project, p) => project.pulls.map((pull) => ({ ...pull, repo: project.repo, project: p })));
export const selection = { project: 0, pull: -1 };
const projectInks: Ink[] = ['marigold', 'sky', 'rose', 'white', 'leaf', 'mist', 'teal', 'slate'];

const fixes: Formation = (() => {
  const base = blocks(pulls.length, 9, 5, 1, [-0.4, 0.42], 2.6);
  return {
    ...base,
    onTouch: true,
    live(_, paint) {
      base.cells.forEach((c, i) => {
        const pull = pulls[c.tag!];
        const chosen = pull.project === selection.project;
        const hot = c.tag === selection.pull;
        paint(i, inkIndex[hot ? 'signal' : projectInks[pull.project % projectInks.length]], hot ? 5.5 : chosen ? 3.4 : 0);
      });
    },
  };
})();

const jobs: { from: number; to: number; ink: Ink }[] = [
  { from: 2, to: 5, ink: 'rose' },
  { from: 11, to: 14, ink: 'sky' },
  { from: 17, to: 25, ink: 'white' },
  { from: 26, to: 29, ink: 'marigold' },
  { from: 28, to: 34, ink: 'teal' },
];
export const activeJob = { index: 4 };
const MONTHS = 34;

const career: Formation = (() => {
  const cells: Cell[] = [];
  const month = 1.9;
  const left = -(MONTHS * month) / 2 + 0.5;
  jobs.forEach((job, j) => {
    const y = -12 + j * 7;
    for (let m = 0; m < MONTHS; m++) {
      const worked = m >= job.from && m < job.to;
      for (let col = 0; col < 2; col++) {
        for (let row = 0; row < 5; row++) {
          cells.push(cell(left + (m * 2 + col) * (month / 2), y + row, worked ? job.ink : 'ink', {
            w: 0.95, z: worked ? 0 : -1, d: worked ? 3 + j * 1.3 : 0.5, tag: worked ? j : -1,
          }));
        }
      }
    }
  });
  const years = new Pixels(Math.ceil(MONTHS * month), 5);
  years.clear('ink');
  for (const [label, from] of [['2024', 0], ['2025', 10], ['2026', 22]] as const) years.text(label, Math.round(from * month), 0, 'white');
  years.ink.forEach((ink, i) => {
    if (ink === inkIndex.white) cells.push(cell(left + (i % years.w), -16 - Math.floor(i / years.w), 'ink'));
  });
  return {
    cells,
    size: [MONTHS * month, 54],
    tilt: [-0.52, -0.42],
    onTouch: true,
    live(_, paint) {
      cells.forEach((c, i) => {
        const on = c.tag === activeJob.index;
        paint(i, inkIndex[on ? 'signal' : c.ink], on ? 3 : 0);
      });
    },
  };
})();

export const aversion = { lambda: 2.25 };
const CURVE_HALF = 30;
const CURVE_DEPTH = 6;
const CURVE_RISE = 7;

const curve: Formation = (() => {
  const cells: Cell[] = [];
  for (let col = -CURVE_HALF; col <= CURVE_HALF; col++) {
    for (let row = 0; row < CURVE_DEPTH; row++) {
      cells.push(cell(col, 0, col < 0 ? 'signal' : 'white', { z: -row, tag: col, h: 1.1 }));
    }
  }
  for (let col = -CURVE_HALF; col <= CURVE_HALF; col++) cells.push(cell(col, CURVE_RISE, 'mist', { z: 1.5, h: 0.4, d: 0.4 }));
  for (let row = -20; row <= 18; row++) cells.push(cell(0, row, 'mist', { z: 1.5, w: 0.4, d: 0.4 }));
  for (const [word, left, top] of [['LOSS', -26, 8], ['GAIN', 11, -2]] as const) {
    const sign = new Pixels(16, 5);
    sign.clear('ink');
    sign.text(word, 0, 0, 'white');
    sign.ink.forEach((ink, i) => {
      if (ink === inkIndex.white) cells.push(cell(left + (i % sign.w), CURVE_RISE + top - Math.floor(i / sign.w), 'ink', { z: 1.5 }));
    });
  }
  return { cells, size: [64, 48], tilt: [0.12, 0.3] };
})();

function curveHeight(col: number) {
  const value = Math.abs(col / CURVE_HALF) ** 0.88 * 9;
  return col < 0 ? -aversion.lambda * value : value;
}

export function shapeCurve() {
  for (const c of curve.cells) if (c.tag !== undefined) c.y = CURVE_RISE + curveHeight(c.tag);
}
shapeCurve();

const arrowRows = [
  '1', '11', '121', '1221', '12221', '122221', '1222221', '12222221', '122222221', '1222222221',
  '12222211111', '1221221', '121 1221', '11  1221', '1    1221', '     1221', '      11',
];
const pointer: Formation = (() => {
  const cells: Cell[] = [];
  const scale = 4;
  arrowRows.forEach((line, row) => [...line].forEach((mark, col) => {
    if (mark === ' ') return;
    for (let y = 0; y < scale; y++) {
      for (let x = 0; x < scale; x++) {
        cells.push(cell(col * scale + x - 21, 33 - row * scale - y, mark === '1' ? 'ink' : 'white', {
          z: -2, d: mark === '1' ? 4 : 3,
        }));
      }
    }
  }));
  return { cells, size: [44, 82], tilt: [0.1, -0.4], button: [-21, 33] };
})();

export const activeLayer = { index: -1 };
const LAYER_W = 30;
const LAYER_D = 14;
const LAYER_PITCH = 7.6;
const layers: { ink: Ink; draw: (top: Pixels, seconds: number) => void }[] = [
  {
    ink: 'marigold',
    draw(top, t) {
      const columns = [[4, 9], [2, 6, 10], [2, 6, 10], [4, 9]];
      const firing = Math.floor(t * 2.4) % 6;
      columns.forEach((nodes, i) => nodes.forEach((y) => {
        if (i < 3) top.rect(5 + i * 7, y, 7, 1, 'ink');
        top.rect(3 + i * 7, y - 1, 3, 3, i === firing ? 'signal' : 'white');
      }));
    },
  },
  {
    ink: 'navy',
    draw(top, t) {
      for (let lane = 0; lane < 4; lane++) {
        const x = Math.floor(t * (7 + lane * 2) + lane * 11) % (LAYER_W + 8) - 6;
        top.rect(1, 2 + lane * 3, LAYER_W - 2, 1, 'slate');
        top.rect(x, 2 + lane * 3, 5, 1, lane % 2 ? 'marigold' : 'sky');
      }
    },
  },
  {
    ink: 'sky',
    draw(top, t) {
      top.rect(2, 1, 26, 11, 'white');
      top.rect(2, 1, 26, 2, 'ink');
      top.rect(4, 5, 8, 5, 'marigold');
      top.rect(15, 5, 11, 1, 'slate');
      top.rect(15, 7, 7, 1, 'slate');
      top.rect(15, 9, t % 1.2 < 0.6 ? 8 : 5, 2, 'signal');
    },
  },
  {
    ink: 'teal',
    draw(top, t) {
      const row = Math.floor(t * 1.8) % 4;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 5; x++) top.rect(1 + x * 6, 1 + y * 3, 4, 2, y === row ? 'marigold' : 'mist');
      }
    },
  },
  {
    ink: 'white',
    draw(top, t) {
      const running = 4 + Math.round(3 * Math.sin(t * 0.9));
      for (let i = 0; i < 8; i++) top.rect(4 + (i % 4) * 6, 2 + Math.floor(i / 4) * 6, 4, 4, i <= running ? 'leaf' : 'mist');
    },
  },
  {
    ink: 'signal',
    draw(top, t) {
      top.rect(9, 3, 12, 7, 'ink');
      for (let pin = 0; pin < 6; pin++) {
        top.rect(9 + pin * 2, 1, 1, 2, 'white');
        top.rect(9 + pin * 2, 10, 1, 2, 'white');
      }
      top.rect(12, 5, 2, 2, t % 1 < 0.5 ? 'phosphor' : 'teal');
    },
  },
];

const stack: Formation = (() => {
  const top = new Pixels(LAYER_W, LAYER_D);
  const each = LAYER_W * LAYER_D;
  const cells = layers.flatMap(({ ink }, layer) => Array.from({ length: each }, (_, i) => cell(
    (i % LAYER_W) - (LAYER_W - 1) / 2,
    ((layers.length - 1) / 2 - layer) * LAYER_PITCH,
    ink,
    { z: Math.floor(i / LAYER_W) - LAYER_D / 2, h: 2.6, tag: layer },
  )));
  return {
    cells,
    size: [37, 51],
    tilt: [0.52, -0.5],
    live(t, paint) {
      layers.forEach(({ ink, draw }, layer) => {
        top.clear(ink);
        draw(top, t);
        const rest = activeLayer.index < 0 ? 1.4 * Math.sin(t * 1.5 - layer * 0.8) : 0;
        const out = layer === activeLayer.index ? 9 : rest;
        for (let i = 0; i < each; i++) {
          const front = i >= each - LAYER_W;
          paint(layer * each + i, front ? inkIndex[ink] : top.ink[i], out);
        }
      });
    },
  };
})();

export const formations = {
  phone, stack, appPhone, browser, desktop, television, terminal, bluetooth, layered, keyboard, healing, fixes, career, curve, pointer,
} satisfies Record<string, Formation>;

export type FormationName = keyof typeof formations;

for (const [name, { cells }] of Object.entries(formations)) {
  if (cells.length > TILE_COUNT) throw new Error(`${name} needs ${cells.length} tiles`);
}

export function typeKey(char: string, seconds: number) {
  const key = char.toUpperCase();
  if (key !== ' ' && !keyboardRows.join('').includes(key)) return false;
  typing.text = `${typing.manual ? typing.text : ''}${key}`.slice(-14);
  typing.last = key;
  typing.at = seconds;
  typing.manual = true;
  return true;
}

export const keyAt = (tag: number) => keyboardRows.join('')[tag] ?? '';
