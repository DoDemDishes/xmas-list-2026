// Gentle falling snow and a few soft twinkling lights behind the whole page.
//
// One full-screen canvas, fixed behind everything (see #bg in styles.css). All motion happens in the vertex
// shader, so the CPU does almost nothing per frame. The loop stops while the tab is hidden, and with
// prefers-reduced-motion it draws one still frame and never animates. If WebGL is unavailable, the canvas is
// removed and the CSS night gradient stays.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Camera,
  Points,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from 'three';

const SNOW_VERTEX = /* glsl */ `
  attribute vec3 seed;     // x start (0..1), y start (0..1), depth (0 far .. 1 near)
  attribute float phase;
  uniform float uTime;
  uniform vec2 uViewport;  // CSS pixels
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    float depth = seed.z;
    float fall = mix(0.018, 0.075, depth);          // screen heights per second
    float y = fract(seed.y - uTime * fall);
    float sway = sin(uTime * mix(0.35, 0.8, depth) + phase) * mix(6.0, 22.0, depth) / uViewport.x;
    float drift = uTime * 0.004;                     // a faint breeze to the right
    float x = fract(seed.x + sway + drift);
    // Map 0..1 to clip space with a margin, so flakes enter and leave off screen.
    gl_Position = vec4(x * 2.2 - 1.1, y * 2.2 - 1.1, 0.0, 1.0);
    gl_PointSize = mix(1.6, 5.2, depth * depth) * uPixelRatio;
    vAlpha = mix(0.35, 0.9, depth);
  }
`;

const SNOW_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.12, d) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(0.95, 0.97, 1.0, a);
  }
`;

const LIGHT_VERTEX = /* glsl */ `
  attribute vec3 seed;     // x, y (0..1), size (0..1)
  attribute vec3 tint;
  attribute float phase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying vec3 vTint;
  varying float vGlow;

  void main() {
    gl_Position = vec4(seed.x * 2.0 - 1.0, seed.y * 2.0 - 1.0, 0.0, 1.0);
    gl_PointSize = mix(10.0, 22.0, seed.z) * uPixelRatio;
    // A slow breathe with a quick sparkle now and then.
    float breathe = 0.55 + 0.45 * sin(uTime * (0.6 + seed.z * 0.5) + phase);
    float sparkle = pow(max(0.0, sin(uTime * 0.37 + phase * 3.1)), 24.0);
    vGlow = clamp(breathe * 0.7 + sparkle * 0.6, 0.0, 1.0);
    vTint = tint;
  }
`;

const LIGHT_FRAGMENT = /* glsl */ `
  varying vec3 vTint;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float core = smoothstep(0.35, 0.0, d);
    float halo = smoothstep(1.0, 0.0, d) * 0.35;
    float a = (core + halo) * vGlow * 0.55;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vTint * a, a);
  }
`;

const LIGHT_COLOURS: [number, number, number][] = [
  [1.0, 0.78, 0.36], // warm gold
  [1.0, 0.42, 0.36], // berry red
  [0.5, 0.9, 0.62], // pine green
  [1.0, 0.9, 0.7], // candle
];

export type Stop = () => void;

export function startSnow(canvas: HTMLCanvasElement): Stop {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
  } catch (error) {
    console.info('Snow is off: WebGL is not available.', error);
    canvas.remove();
    return () => {};
  }
  renderer.setClearColor(0x000000, 0);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);

  const scene = new Scene();
  const camera = new Camera(); // the shaders write clip space directly
  const viewport = { x: window.innerWidth, y: window.innerHeight };
  const shared = { uTime: { value: 0 }, uPixelRatio: { value: pixelRatio } };

  // Snow: roughly one flake per 2,200 square CSS pixels, between 90 and 380.
  const count = Math.round(Math.min(380, Math.max(90, (viewport.x * viewport.y) / 2200)));
  const snowGeometry = new BufferGeometry();
  const seeds = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    seeds[i * 3] = Math.random();
    seeds[i * 3 + 1] = Math.random();
    seeds[i * 3 + 2] = Math.pow(Math.random(), 1.6); // more small, far flakes than big near ones
    phases[i] = Math.random() * Math.PI * 2;
  }
  snowGeometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  snowGeometry.setAttribute('seed', new BufferAttribute(seeds, 3));
  snowGeometry.setAttribute('phase', new BufferAttribute(phases, 1));
  const snowMaterial = new ShaderMaterial({
    vertexShader: SNOW_VERTEX,
    fragmentShader: SNOW_FRAGMENT,
    uniforms: { ...shared, uViewport: { value: [viewport.x, viewport.y] } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const snow = new Points(snowGeometry, snowMaterial);
  snow.frustumCulled = false;

  // A handful of soft fairy lights, low on the screen and away from the middle where the cards are.
  const lightCount = viewport.x < 720 ? 7 : 12;
  const lightGeometry = new BufferGeometry();
  const lightSeeds = new Float32Array(lightCount * 3);
  const tints = new Float32Array(lightCount * 3);
  const lightPhases = new Float32Array(lightCount);
  for (let i = 0; i < lightCount; i++) {
    const side = i % 2 === 0 ? Math.random() * 0.16 : 0.84 + Math.random() * 0.16;
    lightSeeds[i * 3] = side;
    lightSeeds[i * 3 + 1] = 0.04 + Math.random() * 0.55;
    lightSeeds[i * 3 + 2] = Math.random();
    const colour = LIGHT_COLOURS[i % LIGHT_COLOURS.length] ?? [1, 1, 1];
    tints.set(colour, i * 3);
    lightPhases[i] = Math.random() * Math.PI * 2;
  }
  lightGeometry.setAttribute('position', new BufferAttribute(new Float32Array(lightCount * 3), 3));
  lightGeometry.setAttribute('seed', new BufferAttribute(lightSeeds, 3));
  lightGeometry.setAttribute('tint', new BufferAttribute(tints, 3));
  lightGeometry.setAttribute('phase', new BufferAttribute(lightPhases, 1));
  const lightMaterial = new ShaderMaterial({
    vertexShader: LIGHT_VERTEX,
    fragmentShader: LIGHT_FRAGMENT,
    uniforms: shared,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: AdditiveBlending,
    premultipliedAlpha: true,
  });
  const lights = new Points(lightGeometry, lightMaterial);
  lights.frustumCulled = false;
  scene.add(lights, snow);

  function resize(): void {
    viewport.x = canvas.clientWidth || window.innerWidth;
    viewport.y = canvas.clientHeight || window.innerHeight;
    renderer.setSize(viewport.x, viewport.y, false);
    snowMaterial.uniforms.uViewport!.value = [viewport.x, viewport.y];
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Start part-way through, so the first frame already has snow all over the screen.
  let time = 40;
  let last = 0;
  let running = false;

  function frame(now: number): void {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    time += dt;
    shared.uTime.value = time;
    renderer.render(scene, camera);
  }

  function update(): void {
    const shouldRun = !document.hidden && !reducedMotion.matches && !lost;
    if (shouldRun === running) {
      if (!running && !lost) renderer.render(scene, camera); // keep the still frame current
      return;
    }
    running = shouldRun;
    last = 0;
    renderer.setAnimationLoop(running ? frame : null);
    if (!running && !lost) renderer.render(scene, camera);
  }

  let resizeTimer = 0;
  const onResize = (): void => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resize();
      if (!running) renderer.render(scene, camera);
    }, 150);
  };

  let lost = false;
  const onLost = (event: Event): void => {
    event.preventDefault();
    lost = true;
    update();
    canvas.hidden = true;
  };
  const onRestored = (): void => {
    lost = false;
    canvas.hidden = false;
    resize();
    update();
  };

  resize();
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', update);
  reducedMotion.addEventListener('change', update);
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  update();
  canvas.classList.add('is-ready');

  return () => {
    renderer.setAnimationLoop(null);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', update);
    reducedMotion.removeEventListener('change', update);
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    snowGeometry.dispose();
    snowMaterial.dispose();
    lightGeometry.dispose();
    lightMaterial.dispose();
    renderer.dispose();
  };
}
