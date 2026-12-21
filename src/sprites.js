import { PAL } from './palette.js';

// 12 wide x 20 tall pixel maps. '.' = transparent, other letters are
// palette keys (see PLAYER_PAL / DEF_PAL below).
export function makePlayerSpriteMap() {
  const map = [
    "....KKKK....",
    "...KSSSSK...",
    "...KSESE....",
    "...KSSSSK...",
    "....SSSS....",
    "..KJJJJJJ...",
    ".KJJJJJJJK..",
    ".KJJJJJJJK..",
    ".KJJKKJJJK..",
    "..KJJJJJ....",
    "..KJJPPK....",
    "...KPPPP....",
    "...KP..PK...",
    "...KP..PK...",
    "...KP..PK...",
    "..KKK..KKK..",
    "..K....K....",
    "..K....K....",
    ".KKK..KKK...",
    ".K.....K....",
  ];
  return map.map((r) => (r + '............').slice(0, 12));
}

export const PLAYER_SPRITE_MAP = makePlayerSpriteMap();

export const DEFENDER_SPRITE_MAP = [
  "....KKKK....",
  "...KSSSSK...",
  "...KSESE....",
  "...KSSSSK...",
  "....SSSS....",
  "..KPPPPPP...",
  ".KPPPPPPPK..",
  ".KPPPPPPPK..",
  ".KPPKKPPPK..",
  "..KPPPPP....",
  "..KPPWWK....",
  "...KWWWW....",
  "...KW..WK...",
  "...KW..WK...",
  "...KW..WK...",
  "..KKK..KKK..",
  "..K....K....",
  "..K....K....",
  ".KKK..KKK...",
  ".K.....K....",
];

export const PLAYER_PAL = { K: PAL.black, S: PAL.skin, J: PAL.red, P: PAL.blue, W: PAL.white, E: PAL.black };
export const DEF_PAL    = { K: PAL.black, S: PAL.skin, J: PAL.blue, P: PAL.pink, W: PAL.white, E: PAL.black };

// Pre-render each pixel map to an offscreen canvas once, then draw
// with a single drawImage per sprite. The old per-pixel fillRect loop
// cost ~240 fill calls per sprite per frame — fine for 2 sprites, but
// it falls over with a crowd, 2P mode, or many entities. Sprites are
// immutable data, so baking them is always safe.
export function makeSpriteCanvas(sprite, palette, flip = false, doc = globalThis.document) {
  const c = doc.createElement('canvas');
  c.width = 12;
  c.height = sprite.length;
  const g = c.getContext('2d');
  sprite.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      if (row[rx] === '.') continue;
      g.fillStyle = palette[row[rx]] || PAL.black;
      g.fillRect(flip ? 11 - rx : rx, ry, 1, 1);
    }
  });
  return c;
}

export function createSpriteAssets(playerPalette = PLAYER_PAL) {
  return {
    player: {
      normal: makeSpriteCanvas(PLAYER_SPRITE_MAP, playerPalette),
      flipped: makeSpriteCanvas(PLAYER_SPRITE_MAP, playerPalette, true),
    },
    defender: makeSpriteCanvas(DEFENDER_SPRITE_MAP, DEF_PAL),
  };
}
