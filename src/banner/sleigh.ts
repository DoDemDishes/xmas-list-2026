// The papercraft banner: Santa's sleigh and four reindeer crossing a paper night sky, built from cut cards
// with real thickness, printed cut edges and soft shadows (the vendored papercraft kit, see
// src/vendor/papercraft/SOURCE.md).
//
// It only renders while it can be seen. The loop stops when the banner scrolls out of view or the tab is
// hidden, and between passes nothing renders at all. With prefers-reduced-motion it draws one still frame
// with the sleigh parked mid-sky. If WebGL is unavailable, the CSS banner stays as it is.
import {
  ACESFilmicToneMapping,
  BasicShadowMap,
  Color,
  Group,
  PerspectiveCamera,
  PointLight,
  Scene,
  Vector3,
  WebGLRenderer,
  type Material,
  type Mesh,
  type Object3D,
} from 'three';
import { drawnPiece, fromDrawing, rng, shape, type Ink, type Paint, type Printer, type Pt } from '../vendor/papercraft/lib/paperkit-2d.js';
import {
  PAPER_LIGHT,
  enableSoftShadows,
  makeCard,
  paperLights,
  paperTextures,
  type CardOptions,
  type PaperTextures,
} from '../vendor/papercraft/lib/paperkit-3d.js';

type Stop = () => void;
type G = CanvasRenderingContext2D;

// ---- Scene layout -------------------------------------------------------------------------------------
// One unit is a tenth of the banner's height. The camera looks straight at the sky; x runs left to right,
// y from the bottom of the banner (0) to the top (10), z towards the viewer.

const VIEW_HEIGHT = 10;
const FOV = 18;
const CAMERA_Z = VIEW_HEIGHT / 2 / Math.tan(((FOV / 2) * Math.PI) / 180);
const TEAM_Z = 1.5;
const PASS_SECONDS = 14;
const GAP_MS = 8000;
const FIRST_PASS_DELAY_MS = 1200;

// Night colours. Shadows lean navy, never grey; warmth comes from the lantern and the windows.
const NIGHT_SHADE = '#141c48';
const LAYER = { light: [0.55, 0.83], depth: 0.45, shadowColor: 'rgba(16,22,60,0.45)', shadeColor: '#141c48' };

// ---- Small drawing helpers (shape units, y up) -----------------------------------------------------------

function ellipse(g: G, x: number, y: number, rx: number, ry: number, rot = 0): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  g.fill();
}

function circle(g: G, x: number, y: number, r: number): void {
  ellipse(g, x, y, r, r);
}

function poly(g: G, pts: Pt[]): void {
  g.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  g.closePath();
  g.fill();
}

/** A rounded bar from a to b, w wide: one simple outline, so it prints as one paper layer. */
function bar(g: G, ax: number, ay: number, bx: number, by: number, w: number): void {
  const a = Math.atan2(by - ay, bx - ax);
  const r = w / 2;
  g.beginPath();
  g.arc(bx, by, r, a - Math.PI / 2, a + Math.PI / 2);
  g.arc(ax, ay, r, a + Math.PI / 2, a + (3 * Math.PI) / 2);
  g.closePath();
  g.fill();
}

// ---- Pieces ----------------------------------------------------------------------------------------------

type Piece = { pts: Pt[]; paint: Paint };

/** Cut and print a piece drawn part by part (every fill is its own paper layer), with a navy night shade. */
function piece(name: string, w: number, h: number, draw: (g: G, ink: Ink) => void, extra?: (P: Printer) => void): Piece {
  const [pts, paint] = drawnPiece(draw, { w, h, res: 90, simplify: 0.7, finish: false, layer: LAYER, name });
  return {
    pts,
    paint: (P) => {
      paint(P);
      P.marks('dot', { color: '#10173a', alpha: 0.1, size: 0.025, density: 0.4 });
      P.innerShade(NIGHT_SHADE, { alpha: 0.32, blurPx: 6 });
      extra?.(P);
    },
  };
}

const REINDEER_BROWN = '#8b5a34';
const REINDEER_DARK = '#6a4227';

const reindeerBody = (): Piece =>
  piece('reindeer body', 2.2, 1.6, (g, ink) => {
    g.fillStyle = ink('#efe4d0');
    ellipse(g, -0.8, 1.0, 0.13, 0.07, 0.5); // tail
    g.fillStyle = ink(REINDEER_BROWN);
    ellipse(g, -0.52, 0.82, 0.26, 0.27); // rump
    ellipse(g, 0, 0.76, 0.72, 0.31); // body
    ellipse(g, 0.52, 0.8, 0.26, 0.28); // chest
    poly(g, [[0.36, 1.0], [0.62, 0.6], [1.0, 1.2], [0.8, 1.42]]); // neck
    g.fillStyle = ink('#c99a6a', 'print');
    ellipse(g, 0.05, 0.56, 0.46, 0.09); // pale belly
    g.fillStyle = ink('#b3302a');
    poly(g, [[0.16, 0.47], [0.32, 0.47], [0.38, 1.06], [0.22, 1.06]]); // harness strap
    g.fillStyle = ink('#e9b754');
    circle(g, 0.3, 0.5, 0.07); // bell
  });

const reindeerHead = (): Piece =>
  piece('reindeer head', 1.4, 1.45, (g, ink) => {
    // Pin point (where the head meets the neck) is (-0.25, 0.25).
    g.fillStyle = ink('#d6c196');
    bar(g, -0.2, 0.5, -0.38, 1.26, 0.08); // far antler, behind
    bar(g, -0.3, 0.98, -0.54, 1.14, 0.07);
    g.fillStyle = ink('#ead9b2');
    bar(g, -0.08, 0.48, -0.18, 1.3, 0.09); // near antler
    bar(g, -0.11, 0.8, 0.1, 1.0, 0.075);
    bar(g, -0.15, 1.06, 0.05, 1.24, 0.07);
    g.fillStyle = ink(REINDEER_BROWN);
    ellipse(g, -0.18, 0.28, 0.2, 0.17); // back of the head over the neck
    ellipse(g, 0.02, 0.3, 0.3, 0.19, -0.45); // head
    ellipse(g, -0.24, 0.46, 0.14, 0.06, 0.6); // ear
    g.fillStyle = ink('#a06a40');
    ellipse(g, 0.26, 0.14, 0.15, 0.11, -0.45); // muzzle
    g.fillStyle = ink('#2a1f1a', 'print');
    circle(g, 0.38, 0.09, 0.05); // nose
    circle(g, 0.06, 0.36, 0.035); // eye
  });

const reindeerLeg = (colour: string, name: string): Piece =>
  piece(name, 0.5, 1.05, (g, ink) => {
    // Pin point (the hip or shoulder) is (0, 0.9).
    g.fillStyle = ink(colour);
    circle(g, 0, 0.9, 0.12);
    poly(g, [[-0.11, 0.9], [0.11, 0.9], [0.06, 0.12], [-0.05, 0.12]]);
    g.fillStyle = ink('#3a2a20');
    ellipse(g, 0.01, 0.1, 0.075, 0.06);
  });

const sleighBody = (): Piece =>
  piece('sleigh', 3.6, 2.05, (g, ink) => {
    g.fillStyle = ink('#d9a441');
    bar(g, -1.5, 0.1, 1.2, 0.1, 0.09); // runner
    bar(g, 1.2, 0.1, 1.52, 0.28, 0.09);
    bar(g, 1.52, 0.28, 1.6, 0.52, 0.09);
    bar(g, 1.6, 0.52, 1.46, 0.66, 0.09);
    bar(g, -1.5, 0.1, -1.64, 0.2, 0.09);
    bar(g, -1.0, 0.1, -0.96, 0.48, 0.07); // struts
    bar(g, 0.7, 0.1, 0.74, 0.48, 0.07);
    g.fillStyle = ink('#b3302a');
    g.beginPath(); // body: low front scroll, dipped seat, high curled back
    g.moveTo(-1.45, 0.42);
    g.lineTo(1.0, 0.42);
    g.quadraticCurveTo(1.42, 0.5, 1.34, 0.98);
    g.quadraticCurveTo(1.3, 1.16, 1.12, 1.06);
    g.quadraticCurveTo(0.2, 0.84, -0.6, 1.02);
    g.quadraticCurveTo(-1.18, 1.14, -1.32, 1.72);
    g.quadraticCurveTo(-1.4, 1.98, -1.62, 1.84);
    g.quadraticCurveTo(-1.62, 1.1, -1.45, 0.42);
    g.closePath();
    g.fill();
    g.fillStyle = ink('#9c2722');
    poly(g, [[-1.2, 0.56], [0.95, 0.56], [1.08, 0.86], [0.2, 0.78], [-0.6, 0.9], [-1.12, 1.02]]); // inset panel
    g.fillStyle = ink('#e9b754');
    poly(g, [[-1.44, 0.47], [1.06, 0.47], [1.1, 0.55], [-1.42, 0.55]]); // gold trim
    circle(g, 1.24, 0.98, 0.1); // front scroll
    circle(g, -1.5, 1.8, 0.09); // back scroll
  });

const santa = (): Piece =>
  piece('santa', 1.4, 1.95, (g, ink) => {
    g.fillStyle = ink('#c0392b');
    ellipse(g, 0, 0.6, 0.45, 0.58); // coat
    g.fillStyle = ink('#f4eee2');
    bar(g, 0.3, 0.25, 0.36, 1.0, 0.1); // coat trim
    g.fillStyle = ink('#f2c9a5');
    circle(g, 0.12, 1.3, 0.19); // face
    g.fillStyle = ink('#f6f1e7');
    ellipse(g, 0.2, 1.12, 0.21, 0.25, -0.25); // beard
    ellipse(g, 0.28, 1.23, 0.11, 0.05); // moustache
    g.fillStyle = ink('#c0392b');
    poly(g, [[-0.12, 1.38], [0.32, 1.44], [0.08, 1.64], [-0.36, 1.74], [-0.5, 1.6]]); // hat
    g.fillStyle = ink('#f6f1e7');
    bar(g, -0.12, 1.41, 0.32, 1.45, 0.1); // hat brim
    circle(g, -0.52, 1.6, 0.08); // pompom
    g.fillStyle = ink('#e08a74', 'print');
    circle(g, 0.3, 1.29, 0.045); // nose
    g.fillStyle = ink('#2a1f1a', 'print');
    circle(g, 0.2, 1.36, 0.025); // eye
  });

const santaArm = (): Piece =>
  piece('santa arm', 1.2, 0.6, (g, ink) => {
    // Pin point (the shoulder) is (-0.4, 0.3).
    g.fillStyle = ink('#b8352a');
    bar(g, -0.4, 0.3, 0.24, 0.2, 0.2);
    g.fillStyle = ink('#f4eee2');
    bar(g, 0.22, 0.2, 0.3, 0.19, 0.22);
    g.fillStyle = ink('#2c6a48');
    ellipse(g, 0.4, 0.18, 0.12, 0.1);
  });

const giftSack = (): Piece =>
  piece('gift sack', 1.3, 1.35, (g, ink) => {
    g.fillStyle = ink('#c0392b');
    poly(g, [[-0.28, 0.8], [0.06, 0.82], [0.04, 1.22], [-0.3, 1.2]]); // red gift
    g.fillStyle = ink('#2c6a48');
    poly(g, [[0.0, 0.78], [0.38, 0.76], [0.4, 1.1], [0.02, 1.12]]); // green gift
    g.fillStyle = ink('#e9b754');
    poly(g, [[-0.15, 0.8], [-0.09, 0.8], [-0.1, 1.21], [-0.16, 1.21]]); // ribbons
    poly(g, [[0.17, 0.77], [0.23, 0.77], [0.24, 1.11], [0.18, 1.11]]);
    g.fillStyle = ink('#7a5a3a');
    ellipse(g, 0, 0.48, 0.5, 0.48); // sack
    g.fillStyle = ink('#5f452c');
    bar(g, -0.32, 0.86, 0.32, 0.86, 0.09); // the sack's tie
  });

const lantern = (): Piece =>
  piece(
    'lantern',
    0.5,
    0.75,
    (g, ink) => {
      g.fillStyle = ink('#3a2a20');
      bar(g, 0, 0.5, 0, 0.7, 0.05); // hook
      poly(g, [[-0.13, 0.08], [0.13, 0.08], [0.13, 0.48], [-0.13, 0.48]]);
      poly(g, [[-0.17, 0.46], [0.17, 0.46], [0, 0.6]]);
      g.fillStyle = ink('#ffd27a');
      poly(g, [[-0.08, 0.13], [0.08, 0.13], [0.08, 0.42], [-0.08, 0.42]]);
    },
    (P) => P.glow((g) => g.fillRect(-0.08, 0.13, 0.16, 0.29)),
  );

function moonPiece(): Piece {
  const pts = fromDrawing(
    (g) => {
      circle(g, 0, 1.2, 1.1);
      g.globalCompositeOperation = 'destination-out';
      circle(g, 0.5, 1.48, 0.95);
    },
    { w: 2.4, h: 2.4, res: 90, simplify: 0.6, name: 'moon' },
  );
  return {
    pts,
    paint: (P) => {
      P.fill('#f3e7c6');
      P.marks('dab', { color: '#d6c597', alpha: 0.35, size: 0.1, density: 0.35 });
      P.innerShade('#7b6f8c', { alpha: 0.3, blurPx: 8 });
      P.glow((g) => {
        g.globalAlpha = 0.55;
        g.fillRect(-2, -1, 4, 4);
      });
    },
  };
}

/** A floating cloud: a row of puffs on a rounded base (no flat fold line, it isn't standing on anything). */
function cloudPiece(seed: number, w: number, h: number, colour: string, top: string): Piece {
  const r = rng(seed);
  const puffs = 4 + Math.floor(r() * 2);
  const pts = fromDrawing(
    (g) => {
      ellipse(g, 0, h * 0.32, w * 0.46, h * 0.29);
      for (let i = 0; i < puffs; i++) {
        const k = (i + 0.5) / puffs;
        const rad = h * (0.24 + 0.2 * Math.sin(Math.PI * k)) * (0.9 + r() * 0.15);
        circle(g, (k - 0.5) * w * 0.74 + (r() - 0.5) * 0.15, h * 0.45 + rad * 0.1, rad);
      }
    },
    { w, h, res: 60, simplify: 0.6, name: 'cloud' },
  );
  return {
    pts,
    paint: (P) => {
      P.gradient(colour, top, 0);
      P.innerShade(NIGHT_SHADE, { alpha: 0.4, blurPx: 10, dy: -0.06 });
    },
  };
}

type Pane = [number, number, number, number];

function roofStrip(seed: number): Piece {
  const r = rng(seed);
  const houses: { x: number; w: number; wall: number; roof: number; chimney: number | null }[] = [];
  const windows: Pane[] = [];
  for (let x = -4.3; ; ) {
    const w = 1.1 + r() * 0.7;
    if (x + w > 4.3) break;
    const wall = 0.55 + r() * 0.5;
    const roof = 0.4 + r() * 0.3;
    houses.push({ x, w, wall, roof, chimney: r() < 0.6 ? x + w * (0.2 + r() * 0.5) : null });
    const lit = 1 + Math.floor(r() * 2);
    for (let i = 0; i < lit; i++) {
      const wx = x + w * (0.2 + i * 0.4) + r() * 0.1;
      if (wx + 0.18 < x + w - 0.08) windows.push([wx, 0.3 + r() * (wall - 0.5), 0.18, 0.2]);
    }
    x += w + 0.1 + r() * 0.35;
  }
  return piece(
    `rooftops ${seed}`,
    9,
    2.3,
    (g, ink) => {
      for (const hs of houses) {
        if (hs.chimney !== null) {
          g.fillStyle = ink('#22304f');
          poly(g, [[hs.chimney, hs.wall], [hs.chimney + 0.16, hs.wall], [hs.chimney + 0.16, hs.wall + hs.roof + 0.15], [hs.chimney, hs.wall + hs.roof + 0.15]]);
          g.fillStyle = ink('#aebdd3');
          poly(g, [[hs.chimney - 0.03, hs.wall + hs.roof + 0.12], [hs.chimney + 0.19, hs.wall + hs.roof + 0.12], [hs.chimney + 0.17, hs.wall + hs.roof + 0.2], [hs.chimney - 0.01, hs.wall + hs.roof + 0.2]]);
        }
        g.fillStyle = ink('#1b2945');
        poly(g, [[hs.x, 0], [hs.x + hs.w, 0], [hs.x + hs.w, hs.wall], [hs.x, hs.wall]]);
        g.fillStyle = ink('#9fb0c8'); // moonlit snow on the roof
        poly(g, [[hs.x - 0.1, hs.wall - 0.04], [hs.x + hs.w + 0.1, hs.wall - 0.04], [hs.x + hs.w / 2, hs.wall + hs.roof]]);
      }
      g.fillStyle = ink('#f4b860', 'print');
      for (const [x, y, w, h] of windows) g.fillRect(x, y, w, h);
      g.fillStyle = ink('#8fa0bb');
      poly(g, [[-4.5, 0], [4.5, 0], [4.5, 0.12], [-4.5, 0.12]]); // ground strip joins the houses into one cut
    },
    (P) =>
      P.glow((g) => {
        for (const [x, y, w, h] of windows) g.fillRect(x, y, w, h);
      }),
  );
}

// ---- Rig -------------------------------------------------------------------------------------------------

type Rig = {
  team: Group;
  legs: { pivot: Group; base: number; offset: number; reindeer: number }[];
  heads: { pivot: Group; reindeer: number }[];
  bodies: Group[];
  arm: Group;
  layout: (width: number) => void;
};

const tick = (): Promise<void> =>
  new Promise((resolve) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(() => resolve(), { timeout: 200 });
    else setTimeout(resolve, 0);
  });

async function buildRig(scene: Scene, paper: PaperTextures): Promise<Rig> {
  const card = (p: Piece, opts: CardOptions = {}): Mesh =>
    makeCard(p.pts, {
      paper,
      paint: p.paint,
      thickness: 0.04,
      edgeWidth: 0.028,
      pxPerUnit: 56,
      back: false,
      folds: [],
      contact: false,
      rimLight: [0.55, 0.83],
      ...opts,
    });
  const copy = (m: Mesh): Mesh => {
    const c = makeCard((m.userData.card as { outline: Pt[] }).outline, { materials: m.material as Material[], thickness: 0.04 });
    return c;
  };
  const staticCard = (m: Mesh): Mesh => {
    m.castShadow = false; // only the team casts shadows, so the shadow box can follow it
    return m;
  };

  // Backdrop: moon, clouds, rooftops and snow drifts.
  const moon = staticCard(card(moonPiece(), { glowColor: '#fff1cc', glow: 0.9 }));
  moon.position.z = -6;
  scene.add(moon);
  await tick();

  const cloudSpecs = [
    { seed: 3, w: 6.2, h: 1.7, z: -3.2, colour: '#2a3349', top: '#4b5672' },
    { seed: 8, w: 4.4, h: 1.35, z: -2.6, colour: '#2e384f', top: '#515d7a' },
    { seed: 13, w: 5.2, h: 1.5, z: -2.1, colour: '#2c354c', top: '#4e5976' },
  ];
  const clouds: Mesh[] = [];
  for (const spec of cloudSpecs) {
    const m = staticCard(card(cloudPiece(spec.seed, spec.w, spec.h, spec.colour, spec.top), { edgeWidth: 0.04 }));
    m.position.z = spec.z;
    clouds.push(m);
    scene.add(m);
    await tick();
  }

  const roofPrints = [card(roofStrip(5), { glow: 1.4, glowColor: '#ffc45a' }), card(roofStrip(21), { glow: 1.4, glowColor: '#ffc45a' })];
  const roofs: Mesh[] = [];
  for (let i = 0; i < 16; i++) {
    const src = roofPrints[i % 2]!;
    const m = staticCard(i < 2 ? src : copy(src));
    m.position.z = -0.6 - (i % 2) * 0.07;
    if (i % 4 >= 2) m.scale.x = -1; // mirrored: four different-looking streets from two prints
    roofs.push(m);
    scene.add(m);
  }
  await tick();

  const driftPrint = staticCard(
    card(
      {
        pts: shape.cloud(rng(31), { w: 12, h: 0.55, puffs: 6 }),
        paint: (P) => {
          P.gradient('#7f90ad', '#b9c5da', 0);
          P.innerShade(NIGHT_SHADE, { alpha: 0.3, blurPx: 6, dy: -0.08 });
        },
      },
      { edgeWidth: 0.03 },
    ),
  );
  const drifts: Mesh[] = [driftPrint];
  for (let i = 1; i < 12; i++) drifts.push(staticCard(copy(driftPrint)));
  drifts.forEach((m, i) => {
    m.position.z = -0.25 + (i % 2) * 0.06;
    scene.add(m);
  });
  await tick();

  // The team. Everything faces +x; the inner group is shifted so the team pitches about its middle.
  const team = new Group();
  const inner = new Group();
  inner.position.x = -4.8;
  team.add(inner);
  team.position.z = TEAM_Z;

  const sleigh = card(sleighBody());
  inner.add(sleigh);
  const santaCard = card(santa());
  santaCard.position.set(-0.2, 0.42, -0.12);
  inner.add(santaCard);
  const sack = card(giftSack());
  sack.position.set(-0.95, 0.7, -0.24);
  inner.add(sack);
  await tick();

  const arm = new Group();
  arm.position.set(-0.2, 0.42 + 0.95, 0.09); // Santa's shoulder, in front of the sleigh's side
  const armCard = card(santaArm());
  armCard.position.set(0.4, -0.3, 0);
  arm.add(armCard);
  inner.add(arm);

  const lanternCard = card(lantern(), { glow: 1.6, glowColor: '#ffc45a' });
  lanternCard.position.set(1.55, 0.95, 0.07);
  inner.add(lanternCard);
  const glow = new PointLight('#ffb070', 3.2, 5, 1);
  glow.position.set(1.6, 1.2, 0.9);
  inner.add(glow);
  await tick();

  const bodyPrint = card(reindeerBody());
  const headPrint = card(reindeerHead());
  const nearLegPrint = card(reindeerLeg(REINDEER_BROWN, 'near leg'));
  const farLegPrint = card(reindeerLeg(REINDEER_DARK, 'far leg'));
  await tick();

  const legs: Rig['legs'] = [];
  const heads: Rig['heads'] = [];
  const bodies: Group[] = [];
  const REINDEER_X = [3.3, 5.5, 7.7, 9.9];
  REINDEER_X.forEach((x, i) => {
    const deer = new Group();
    deer.position.set(x, 0.42, 0);
    const body = i === 0 ? bodyPrint : copy(bodyPrint);
    deer.add(body);

    const head = new Group();
    head.position.set(0.88, 1.32, 0.05);
    const headCard = i === 0 ? headPrint : copy(headPrint);
    headCard.position.set(0.25, -0.25, 0);
    head.add(headCard);
    deer.add(head);
    heads.push({ pivot: head, reindeer: i });

    const leg = (src: Mesh, first: boolean, at: [number, number, number], base: number, offset: number): void => {
      const pivot = new Group();
      pivot.position.set(...at);
      const m = first ? src : copy(src);
      m.position.set(0, -0.9, 0);
      pivot.add(m);
      deer.add(pivot);
      legs.push({ pivot, base, offset, reindeer: i });
    };
    leg(farLegPrint, i === 0, [0.44, 0.78, -0.08], 0.55, -0.5);
    leg(farLegPrint, false, [-0.46, 0.8, -0.08], -0.5, Math.PI - 0.5);
    leg(nearLegPrint, i === 0, [0.52, 0.76, 0.15], 0.55, 0);
    leg(nearLegPrint, false, [-0.52, 0.8, 0.15], -0.5, Math.PI);

    inner.add(deer);
    bodies.push(deer);
  });

  // The traces: one long red strip with gold bells, from the sleigh to the lead reindeer.
  const traceLength = REINDEER_X[3]! + 0.4 - 1.3;
  const trace = card(
    {
      pts: shape.rect(traceLength, 0.07).map(([x, y]) => [x + traceLength / 2, y] as Pt),
      paint: (P) => {
        P.fill('#a82a25');
        P.draw((g) => {
          g.fillStyle = '#e9b754';
          for (let x = 2.2; x < traceLength; x += 2.2) {
            g.beginPath();
            g.arc(x, 0.035, 0.04, 0, Math.PI * 2);
            g.fill();
          }
        });
      },
    },
    { edgeWidth: 0.01 },
  );
  trace.position.set(1.3, 1.12, 0.1);
  inner.add(trace);
  scene.add(team);

  // Backdrop pieces sit at fixed fractions of the banner, so they follow its width.
  const layout = (width: number): void => {
    const at = (u: number, v: number, z: number): [number, number] => {
      const k = (CAMERA_Z - z) / CAMERA_Z; // how much more sky a deeper layer covers
      return [(u - 0.5) * width * k, VIEW_HEIGHT / 2 + (v - 0.5) * VIEW_HEIGHT * k];
    };
    const narrow = width < 40;
    const [mx, my] = at(narrow ? 0.84 : 0.8, 0.52, moon.position.z);
    moon.position.set(mx, my, moon.position.z);
    const cloudAt: [number, number][] = narrow
      ? [[0.12, 0.56], [0.62, 0.68], [0.95, 0.3]]
      : [[0.16, 0.6], [0.5, 0.74], [0.9, 0.36]];
    clouds.forEach((m, i) => {
      const [u, v] = cloudAt[i]!;
      const [x, y] = at(u, v, m.position.z);
      m.position.set(x, y, m.position.z);
    });
    const span = width * 1.2;
    roofs.forEach((m, i) => {
      m.position.x = -span / 2 + 4.5 + i * 8.6;
      m.position.y = -0.35;
      m.visible = m.position.x - 4.5 < span / 2;
    });
    drifts.forEach((m, i) => {
      m.position.x = -span / 2 + 6 + i * 10.5;
      m.position.y = -0.38;
      m.visible = m.position.x - 6 < span / 2;
    });
  };

  return { team, legs, heads, bodies, arm, layout };
}

// ---- Motion ----------------------------------------------------------------------------------------------

function pose(rig: Rig, width: number, u: number, t: number): void {
  const start = -width / 2 - 8;
  const end = width / 2 + 7.5;
  const x = start + (end - start) * u;
  const lift = 1.1;
  const y = 4.5 + lift * Math.sin(Math.PI * u) + 0.12 * Math.sin(t * 2.6);
  const slope = (lift * Math.PI * Math.cos(Math.PI * u)) / (end - start);
  rig.team.position.set(x, y, TEAM_Z);
  rig.team.rotation.z = Math.atan(slope) * 0.9;

  const gallop = t * Math.PI * 2 * 1.7;
  for (const leg of rig.legs) {
    const phase = gallop + leg.reindeer * 0.9 + leg.offset;
    leg.pivot.rotation.z = leg.base + 0.42 * Math.sin(phase);
  }
  for (const head of rig.heads) head.pivot.rotation.z = 0.07 * Math.sin(gallop + head.reindeer * 0.9 + 1.2);
  rig.bodies.forEach((body, i) => {
    body.position.y = 0.42 + 0.05 * Math.sin(gallop + i * 0.9 + 0.6);
  });
  rig.arm.rotation.z = 0.08 * Math.sin(t * 3.1);
}

// ---- Entry point -----------------------------------------------------------------------------------------

export async function startSleigh(host: HTMLElement): Promise<Stop> {
  const canvas = document.createElement('canvas');
  canvas.className = 'sky-banner-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch (error) {
    console.info('Sleigh banner is off: WebGL is not available.', error);
    return () => {};
  }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = BasicShadowMap; // the papercraft soft-shadow patch replaces the basic path

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 3, 1, 100);
  camera.position.set(0, VIEW_HEIGHT / 2, CAMERA_Z);
  camera.lookAt(0, VIEW_HEIGHT / 2, 0);

  // Moonlight from the upper right, a cool fill from the front, a blue night sky.
  PAPER_LIGHT.wrap.value = 0.4;
  PAPER_LIGHT.leak.value = new Color('#26368a');
  PAPER_LIGHT.trans.value = 0.12;
  PAPER_LIGHT.transTint.value = new Color('#9fb2ff');
  const target = new Vector3(0, VIEW_HEIGHT / 2, 0);
  const lights = paperLights(scene, {
    key: '#c8d6ff',
    keyIntensity: 2.6,
    keyDir: [0.55, 0.62, 0.62],
    fill: '#7890d0',
    fillIntensity: 1.1,
    fillDir: [-0.35, 0.25, 1],
    sky: '#5a6ea8',
    ground: '#22243a',
    skyIntensity: 1.0,
    target,
    shadowExtent: 16,
    mapSize: 1024,
    distance: 40,
  });
  enableSoftShadows(lights.key, { softness: 0.22, maxPenumbra: 1.0, blockerSamples: 10, filterSamples: 14 });

  const paper = paperTextures(renderer, { color: '#f7f0e2', unitsPerTile: 4, size: 256 });
  const rig = await buildRig(scene, paper);

  // The shadow box follows the team (the only thing that casts shadows), snapped to whole texels.
  const keyOffset = lights.key.position.clone().sub(lights.key.target.position);
  const texel = (lights.key.shadow.camera.right - lights.key.shadow.camera.left) / lights.key.shadow.mapSize.x;
  const followShadow = (): void => {
    const c = rig.team.position;
    const cx = Math.round(c.x / texel) * texel;
    lights.key.target.position.set(cx, c.y, c.z);
    lights.key.position.copy(lights.key.target.position).add(keyOffset);
    lights.key.target.updateMatrixWorld();
  };

  let width = VIEW_HEIGHT * 3;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const render = (): void => {
    followShadow();
    renderer.render(scene, camera);
  };

  const resize = (): void => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    width = VIEW_HEIGHT * camera.aspect;
    rig.layout(width);
  };

  // Pass state: the team flies for PASS_SECONDS, then the sky stays still (and unrendered) for GAP_MS.
  let u = 0;
  let t = 0;
  let inGap = true;
  let gapTimer = 0;
  let visible = true;
  let running = false;
  let last = 0;

  const showStill = (): void => {
    rig.team.visible = true;
    pose(rig, width, 0.5, 0.3);
    render();
  };

  const frame = (now: number): void => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    t += dt;
    u += dt / PASS_SECONDS;
    if (u >= 1) {
      rig.team.visible = false;
      render();
      inGap = true;
      update();
      gapTimer = window.setTimeout(() => {
        inGap = false;
        u = 0;
        update();
      }, GAP_MS);
      return;
    }
    pose(rig, width, u, t);
    render();
  };

  function update(): void {
    if (reducedMotion.matches) {
      if (running) renderer.setAnimationLoop(null);
      running = false;
      showStill();
      return;
    }
    const shouldRun = !inGap && visible && !document.hidden;
    if (shouldRun === running) return;
    running = shouldRun;
    last = 0;
    if (running) rig.team.visible = true;
    renderer.setAnimationLoop(running ? frame : null);
  }

  const onReducedMotionChange = (): void => {
    if (reducedMotion.matches) {
      update();
      return;
    }
    // Motion allowed again: hide the parked sleigh and start a fresh pass.
    rig.team.visible = false;
    render();
    inGap = false;
    u = 0;
    update();
  };

  let resizeTimer = 0;
  const resizeObserver = new ResizeObserver(() => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resize();
      if (!running) {
        if (reducedMotion.matches) showStill();
        else render();
      }
    }, 100);
  });
  const intersection = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    update();
  });

  // Warm up every shader before the canvas is shown, so the first pass doesn't stutter.
  resize();
  rig.team.visible = true;
  pose(rig, width, 0.5, 0);
  renderer.compile(scene, camera);
  rig.team.visible = false;
  render();
  host.prepend(canvas);
  host.classList.add('has-sleigh');

  resizeObserver.observe(host);
  intersection.observe(host);
  document.addEventListener('visibilitychange', update);
  reducedMotion.addEventListener('change', onReducedMotionChange);
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    renderer.setAnimationLoop(null);
    canvas.remove();
    host.classList.remove('has-sleigh');
  });

  if (reducedMotion.matches) showStill();
  else
    gapTimer = window.setTimeout(() => {
      inGap = false;
      update();
    }, FIRST_PASS_DELAY_MS);

  return () => {
    window.clearTimeout(gapTimer);
    window.clearTimeout(resizeTimer);
    renderer.setAnimationLoop(null);
    resizeObserver.disconnect();
    intersection.disconnect();
    document.removeEventListener('visibilitychange', update);
    reducedMotion.removeEventListener('change', onReducedMotionChange);
    scene.traverse((o: Object3D) => {
      const mesh = o as Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    renderer.dispose();
    canvas.remove();
  };
}
