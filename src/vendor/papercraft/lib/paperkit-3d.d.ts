// Types for the parts of paperkit-3d.js that src/banner/sleigh.ts uses (ours, not upstream).
import type * as THREE from 'three';
import type { Paint, Pt } from './paperkit-2d.js';

export interface PaperTextures {
  sheet: HTMLCanvasElement;
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  unitsPerTile: number;
}

export function paperTextures(
  renderer: THREE.WebGLRenderer,
  opts?: { color?: string; seed?: number; size?: number; unitsPerTile?: number; normalStrength?: number; fibres?: number; mottle?: number },
): PaperTextures;

export const PAPER_LIGHT: {
  wrap: { value: number };
  leak: { value: THREE.Color };
  trans: { value: number };
  transTint: { value: THREE.Color };
};

export interface CardOptions {
  paint?: Paint | null;
  paper?: PaperTextures;
  thickness?: number;
  edgeWidth?: number;
  pxPerUnit?: number;
  seed?: number;
  back?: 'kraft' | 'mirror' | false | Paint;
  folds?: string[];
  rimLight?: [number, number];
  glowColor?: string;
  glow?: number;
  effects?: 0 | 1;
  contact?: { amount: number; height: number; color?: string } | false;
  materials?: THREE.Material[] | null;
  holes?: Pt[][] | null;
}

export function makeCard(pts: Pt[], opts?: CardOptions): THREE.Mesh<THREE.ExtrudeGeometry, THREE.Material[]>;

export function enableSoftShadows(
  light: THREE.DirectionalLight,
  opts?: { softness?: number; maxPenumbra?: number; minPenumbra?: number; sheet?: number; blockerSamples?: number; filterSamples?: number },
): boolean;

export function paperLights(
  scene: THREE.Scene,
  opts?: {
    key?: string; keyIntensity?: number; keyDir?: [number, number, number];
    fill?: string; fillIntensity?: number; fillDir?: [number, number, number];
    sky?: string; ground?: string; skyIntensity?: number;
    target?: THREE.Vector3; shadowExtent?: number; mapSize?: number; distance?: number;
  },
): { key: THREE.DirectionalLight; fill: THREE.DirectionalLight; sky: THREE.HemisphereLight };
