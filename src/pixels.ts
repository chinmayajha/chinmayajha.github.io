export const palette = {
  ink: '#0e1f47',
  navy: '#24407e',
  white: '#f7f9fd',
  mist: '#c9d8ea',
  sky: '#7fb4e6',
  marigold: '#ffb61e',
  signal: '#f0432a',
  teal: '#0f7c80',
  rose: '#f3a5b4',
  leaf: '#3f9c6b',
  phosphor: '#6df09a',
  tube: '#0a2a22',
  slate: '#5c6f94',
} as const;

export type Ink = keyof typeof palette;
export const inks = Object.keys(palette) as Ink[];
export const inkIndex = Object.fromEntries(inks.map((name, i) => [name, i])) as Record<Ink, number>;

const glyphs: Record<string, string> = {
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755',
  I: '72227', J: '11152', K: '55655', L: '44447', M: 'hrlhh', N: '65555', O: '25552', P: '65644',
  Q: '25563', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: 'hhlrh', X: '55255',
  Y: '55222', Z: '71247', 0: '75557', 1: '26227', 2: '61247', 3: '61216', 4: '55711', 5: '74616',
  6: '34757', 7: '71122', 8: '75757', 9: '75716', '.': '00002', ':': '02020', '>': '42124', '-': '00700',
  '/': '11244', '_': '00007', '=': '07070', '+': '02720', '!': '22202', '@': '25743', '?': '61202', ',': '00024',
};

const columns = (char: string) => (char === 'M' || char === 'W' ? 5 : 3);
export const textWidth = (value: string) => [...value.toUpperCase()].reduce((sum, char) => sum + columns(char) + 1, 0);

export class Pixels {
  readonly ink: Int8Array;
  readonly lift: Float32Array;

  constructor(readonly w: number, readonly h: number) {
    this.ink = new Int8Array(w * h);
    this.lift = new Float32Array(w * h);
  }

  clear(ink: Ink) {
    this.ink.fill(inkIndex[ink]);
    this.lift.fill(0);
  }

  rect(x: number, y: number, w: number, h: number, ink: Ink | null, lift?: number) {
    const x1 = Math.min(this.w, x + w);
    const y1 = Math.min(this.h, y + h);
    for (let row = Math.max(0, y); row < y1; row++) {
      for (let col = Math.max(0, x); col < x1; col++) {
        const i = row * this.w + col;
        if (ink) this.ink[i] = inkIndex[ink];
        if (lift !== undefined) this.lift[i] = lift;
      }
    }
  }

  ring(x: number, y: number, w: number, h: number, ink: Ink, lift: number) {
    this.rect(x, y, w, 1, ink, lift);
    this.rect(x, y + h - 1, w, 1, ink, lift);
    this.rect(x, y, 1, h, ink, lift);
    this.rect(x + w - 1, y, 1, h, ink, lift);
  }

  text(value: string, x: number, y: number, ink: Ink) {
    for (const char of value.toUpperCase()) {
      const rows = glyphs[char];
      const wide = columns(char);
      if (rows) {
        for (let r = 0; r < 5; r++) {
          const bits = parseInt(rows[r], 32);
          for (let c = 0; c < wide; c++) if (bits & (1 << (wide - 1 - c))) this.rect(x + c, y + r, 1, 1, ink);
        }
      }
      x += wide + 1;
    }
  }
}
