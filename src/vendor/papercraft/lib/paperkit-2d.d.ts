// Types for the parts of paperkit-2d.js that src/banner/sleigh.ts uses (ours, not upstream).
export type Pt = [number, number];
export type Rng = () => number;
export type Ink = (color: string, how?: 'print') => string;

export interface Printer {
  g: CanvasRenderingContext2D;
  r: Rng;
  box: { x0: number; y0: number; x1: number; y1: number; w: number; h: number };
  px: number;
  fill(color: string): void;
  gradient(c0: string, c1: string, angle?: number): void;
  innerShade(color: string, opts?: { dx?: number; dy?: number; blurPx?: number; alpha?: number }): void;
  marks(kind: string, opts?: Record<string, unknown>): void;
  draw(fn: (g: CanvasRenderingContext2D, P: Printer) => void): void;
  layer(shape: Pt[] | Path2D | ((g: CanvasRenderingContext2D, P: Printer) => void), color?: string, opts?: Record<string, unknown>): void;
  parts(fn: (g: CanvasRenderingContext2D, ink: Ink) => void, opts?: Record<string, unknown>): void;
  glow(fn: (g: CanvasRenderingContext2D, P: Printer) => void): void;
}

export type Paint = (P: Printer) => void;

export function rng(seed?: number): Rng;
export function drawnPiece(
  draw: (g: CanvasRenderingContext2D, ink: Ink) => void,
  opts?: { w?: number; h?: number; res?: number; simplify?: number; finish?: boolean; layered?: boolean; layer?: Record<string, unknown>; name?: string },
): [Pt[], Paint];
export function fromDrawing(draw: (g: CanvasRenderingContext2D) => void, opts?: { w?: number; h?: number; res?: number; simplify?: number; name?: string }): Pt[];
export const shape: {
  rect(w: number, h: number): Pt[];
  cloud(r: Rng, opts?: { w?: number; h?: number; puffs?: number; n?: number }): Pt[];
};
