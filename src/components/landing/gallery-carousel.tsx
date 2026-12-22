"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

// =========================================================================
// Fixed Scene Constants
// =========================================================================
const CARD_COUNT = 8;
const RADIUS = 3.2;
const CARD_SLOT_ANGLE = (Math.PI * 2) / CARD_COUNT;
const CARD_ARC_ANGLE = CARD_SLOT_ANGLE * 0.88; // small clean gap between cards
const CARD_WIDTH = RADIUS * CARD_ARC_ANGLE;
const CARD_HEIGHT = 1.42;
const CORNER_RADIUS = 0.065;
const CURVE_SEGMENTS = 36;

const CAMERA_FOV = 24;
const CAMERA_POS = new THREE.Vector3(0, 2.05, 12.2);
const CAMERA_LOOK_AT = new THREE.Vector3(0, -0.04, 0);

const AUTO_ROTATE_SPEED = 0.22; // rad / sec when idle
const ROTATION_LERP = 0.065;
const MOUSE_LERP = 0.05;
const CURSOR_LERP = 0.2;

// =========================================================================
// Procedural High-Resolution Card Artworks (Zero CORS / 100% Standalone)
// =========================================================================
function makeCanvas(w = 1024, h = 658) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { canvas: c, ctx: c.getContext("2d") as CanvasRenderingContext2D, w, h };
}

function drawGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  colorInner: string,
  colorOuter = "rgba(0,0,0,0)",
) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, colorInner);
  g.addColorStop(1, colorOuter);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// 1. Torii Gate on Sunset Lake
function createToriiLakeTexture() {
  const { canvas: c, ctx, w, h } = makeCanvas();
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#5a3a2e");
  sky.addColorStop(0.45, "#d49a6a");
  sky.addColorStop(0.56, "#f6d2a2");
  sky.addColorStop(0.6, "#b57b52");
  sky.addColorStop(1, "#261814");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  drawGlow(ctx, w * 0.5, h * 0.52, w * 0.38, "rgba(255,220,175,0.55)");

  ctx.fillStyle = "rgba(65, 40, 32, 0.55)";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.56);
  ctx.quadraticCurveTo(w * 0.22, h * 0.44, w * 0.45, h * 0.55);
  ctx.quadraticCurveTo(w * 0.72, h * 0.42, w, h * 0.56);
  ctx.lineTo(w, h * 0.59);
  ctx.lineTo(0, h * 0.59);
  ctx.fill();

  for (let i = 0; i < 45; i++) {
    const ry = h * 0.6 + i * 6;
    ctx.fillStyle = `rgba(255, 200, 145, ${0.06 - i * 0.001})`;
    ctx.fillRect(w * 0.25 + Math.sin(i) * 40, ry, w * 0.5, 2);
  }

  const drawTorii = (alpha: number, scaleY: number, offsetY: number) => {
    ctx.save();
    ctx.translate(w * 0.5, offsetY);
    ctx.scale(1, scaleY);
    ctx.fillStyle = `rgba(22, 12, 10, ${alpha})`;
    ctx.fillRect(-130, -240, 26, 250);
    ctx.fillRect(104, -240, 26, 250);
    ctx.fillRect(-140, -18, 46, 24);
    ctx.fillRect(94, -18, 46, 24);
    ctx.fillRect(-185, -185, 370, 20);
    ctx.beginPath();
    ctx.moveTo(-225, -262);
    ctx.quadraticCurveTo(0, -236, 225, -262);
    ctx.lineTo(212, -230);
    ctx.quadraticCurveTo(0, -214, -212, -230);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-13, -235, 26, 52);
    ctx.restore();
  };
  drawTorii(0.95, 1, h * 0.62);
  drawTorii(0.28, -0.7, h * 0.63);

  return new THREE.CanvasTexture(c);
}

// 2. Warm Lantern Izakaya Alley
function createLanternAlleyTexture() {
  const { canvas: c, ctx, w, h } = makeCanvas();
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#120806");
  bg.addColorStop(0.5, "#2b1008");
  bg.addColorStop(1, "#0d0707");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#190c08";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.42, h * 0.32);
  ctx.lineTo(w * 0.42, h * 0.72);
  ctx.lineTo(0, h);
  ctx.fill();

  ctx.fillStyle = "#140907";
  ctx.beginPath();
  ctx.moveTo(w, 0);
  ctx.lineTo(w * 0.58, h * 0.32);
  ctx.lineTo(w * 0.58, h * 0.72);
  ctx.lineTo(w, h);
  ctx.fill();

  const lanterns = [
    [0.14, 0.25, 42],
    [0.24, 0.32, 34],
    [0.33, 0.37, 26],
    [0.39, 0.41, 20],
    [0.86, 0.24, 44],
    [0.76, 0.31, 35],
    [0.67, 0.37, 26],
    [0.61, 0.41, 20],
    [0.18, 0.55, 30],
    [0.8, 0.53, 32],
  ];
  lanterns.forEach(([lx, ly, r]) => {
    drawGlow(ctx, w * lx, h * ly, r * 3.2, "rgba(255, 115, 35, 0.42)");
    ctx.fillStyle = "#ff6a26";
    ctx.beginPath();
    ctx.ellipse(w * lx, h * ly, r * 0.65, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd59e";
    ctx.beginPath();
    ctx.ellipse(w * lx, h * ly, r * 0.35, r * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  const floor = ctx.createLinearGradient(0, h * 0.7, 0, h);
  floor.addColorStop(0, "rgba(255, 130, 50, 0.22)");
  floor.addColorStop(1, "rgba(20, 10, 8, 0.95)");
  ctx.fillStyle = floor;
  ctx.beginPath();
  ctx.moveTo(w * 0.42, h * 0.72);
  ctx.lineTo(w * 0.58, h * 0.72);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();

  return new THREE.CanvasTexture(c);
}

// 3. Vermilion Torii Tunnel (Fushimi Inari)
function createVermilionTunnelTexture() {
  const { canvas: c, ctx, w, h } = makeCanvas();
  ctx.fillStyle = "#0c0302";
  ctx.fillRect(0, 0, w, h);

  drawGlow(ctx, w * 0.5, h * 0.52, w * 0.45, "rgba(255, 88, 32, 0.38)");

  for (let i = 14; i >= 0; i--) {
    const t = i / 14;
    const scale = 0.24 + (1 - t) * 0.85;
    const shade = Math.floor(225 - t * 145);
    const green = Math.floor(62 - t * 44);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.54 + (1 - t) * 40);
    ctx.scale(scale, scale);

    ctx.fillStyle = `rgb(${shade}, ${green}, 18)`;
    ctx.fillRect(-260, -280, 44, 520);
    ctx.fillRect(216, -280, 44, 520);
    ctx.fillRect(-310, -270, 620, 38);
    ctx.fillRect(-275, -190, 550, 24);
    ctx.fillStyle = "#110605";
    ctx.fillRect(-264, 150, 52, 95);
    ctx.fillRect(212, 150, 52, 95);
    ctx.restore();
  }
  return new THREE.CanvasTexture(c);
}

// 4. Crimson Dusk Silhouette
function createCrimsonSilhouetteTexture() {
  const { canvas: c, ctx, w, h } = makeCanvas();
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#8e160d");
  sky.addColorStop(0.65, "#c92e18");
  sky.addColorStop(1, "#12080e");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  drawGlow(ctx, w * 0.5, h * 0.45, w * 0.36, "rgba(255, 110, 60, 0.35)");

  ctx.fillStyle = "#090910";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.72);
  ctx.quadraticCurveTo(w * 0.5, h * 0.68, w, h * 0.74);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();

  ctx.fillStyle = "#0e1424";
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.56, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w * 0.46, h * 0.59);
  ctx.lineTo(w * 0.54, h * 0.59);
  ctx.lineTo(w * 0.57, h * 0.84);
  ctx.lineTo(w * 0.43, h * 0.84);
  ctx.closePath();
  ctx.fill();

  drawGlow(ctx, w * 0.5, h * 0.68, 90, "rgba(85, 165, 255, 0.25)");
  return new THREE.CanvasTexture(c);
}

// 5. Yakiniku Horumon Sakaba Illuminated Sign Storefront
function createSakabaSignTexture() {
  const { canvas: c, ctx, w, h } = makeCanvas();
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#091824");
  bg.addColorStop(0.55, "#132a3a");
  bg.addColorStop(1, "#080c12");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#11171f";
  ctx.fillRect(w * 0.12, h * 0.16, w * 0.76, h * 0.84);

  drawGlow(ctx, w * 0.5, h * 0.34, w * 0.42, "rgba(220, 240, 255, 0.28)");
  ctx.fillStyle = "#f2f0e8";
  ctx.fillRect(w * 0.16, h * 0.24, w * 0.68, h * 0.21);
  ctx.strokeStyle = "#1b1d22";
  ctx.lineWidth = 6;
  ctx.strokeRect(w * 0.16, h * 0.24, w * 0.68, h * 0.21);

  ctx.fillStyle = "#141416";
  ctx.font = "bold 58px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("焼肉ホルモン酒場", w * 0.5, h * 0.345);

  drawGlow(ctx, w * 0.5, h * 0.74, 150, "rgba(255, 145, 65, 0.35)");
  ctx.fillStyle = "#2d1a12";
  ctx.fillRect(w * 0.34, h * 0.52, w * 0.32, h * 0.48);
  ctx.fillStyle = "#ff9d47";
  ctx.fillRect(w * 0.39, h * 0.58, w * 0.22, h * 0.28);

  ctx.fillStyle = "#e63b24";
  ctx.beginPath();
  ctx.ellipse(w * 0.25, h * 0.64, 24, 38, 0, 0, Math.PI * 2);
  ctx.fill();

  return new THREE.CanvasTexture(c);
}

// 6. Jade-Lit Corner Building at Night
function createJadeBuildingTexture() {
  const { canvas: c, ctx, w, h } = makeCanvas();
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#051518");
  bg.addColorStop(1, "#090d10");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#144446";
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.12);
  ctx.lineTo(w * 0.22, h * 0.24);
  ctx.lineTo(w * 0.22, h * 0.92);
  ctx.lineTo(w * 0.5, h * 0.96);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#0c2a2e";
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.12);
  ctx.lineTo(w * 0.78, h * 0.26);
  ctx.lineTo(w * 0.78, h * 0.9);
  ctx.lineTo(w * 0.5, h * 0.96);
  ctx.closePath();
  ctx.fill();

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const wx = w * (0.26 + col * 0.072);
      const wy = h * (0.28 + row * 0.14) - col * 10;
      ctx.fillStyle = (row + col) % 2 === 0 ? "#ffd28a" : "#45d4c8";
      ctx.fillRect(wx, wy, 36, 48);
    }
  }
  drawGlow(ctx, w * 0.5, h * 0.8, 170, "rgba(255, 130, 60, 0.36)");
  ctx.fillStyle = "#ff6b3d";
  ctx.fillRect(w * 0.48, h * 0.32, 16, 110);

  return new THREE.CanvasTexture(c);
}

// 7. Real-Time Animated Iridescent 3D Cube Card
function createAnimatedPrismCard() {
  const { canvas: c, ctx, w, h } = makeCanvas(768, 494);
  const tex = new THREE.CanvasTexture(c);

  function update(time: number) {
    ctx.fillStyle = "#07080d";
    ctx.fillRect(0, 0, w, h);

    drawGlow(ctx, w * 0.5, h * 0.5, 220, "rgba(95, 125, 255, 0.22)");

    const cx = w * 0.5;
    const cy = h * 0.5;
    const size = 112;
    const rx = time * 0.7;
    const ry = time * 1.05;

    const vertices = [
      [-1, -1, -1],
      [1, -1, -1],
      [1, 1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
      [1, -1, 1],
      [1, 1, 1],
      [-1, 1, 1],
    ];

    const projected = vertices.map(([x, y, z]) => {
      const y1 = y * Math.cos(rx) - z * Math.sin(rx);
      const z1 = y * Math.sin(rx) + z * Math.cos(rx);
      const x2 = x * Math.cos(ry) + z1 * Math.sin(ry);
      const z2 = -x * Math.sin(ry) + z1 * Math.cos(ry);
      const scale = 3.2 / (3.2 - z2);
      return { x: cx + x2 * size * scale, y: cy + y1 * size * scale, z: z2 };
    });

    const faces = [
      { idx: [0, 1, 2, 3], col: "rgba(130, 170, 255, 0.55)" },
      { idx: [4, 5, 6, 7], col: "rgba(205, 145, 255, 0.55)" },
      { idx: [0, 1, 5, 4], col: "rgba(100, 225, 235, 0.50)" },
      { idx: [2, 3, 7, 6], col: "rgba(255, 185, 220, 0.50)" },
      { idx: [1, 2, 6, 5], col: "rgba(165, 210, 255, 0.60)" },
      { idx: [0, 3, 7, 4], col: "rgba(145, 130, 245, 0.50)" },
    ];

    faces.sort((a, b) => {
      const za = a.idx.reduce((s, i) => s + projected[i].z, 0);
      const zb = b.idx.reduce((s, i) => s + projected[i].z, 0);
      return za - zb;
    });

    faces.forEach((f) => {
      ctx.beginPath();
      f.idx.forEach((vi, k) => {
        const p = projected[vi];
        if (k === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = f.col;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    });

    tex.needsUpdate = true;
  }

  update(0);
  return { texture: tex, update };
}

// 8. Teal & Amber Narrow Street Alley
function createTealStreetTexture() {
  const { canvas: c, ctx, w, h } = makeCanvas();
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#072227");
  bg.addColorStop(0.5, "#0c373d");
  bg.addColorStop(1, "#081214");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#0c1f24";
  ctx.fillRect(0, 0, w * 0.36, h);
  ctx.fillRect(w * 0.64, 0, w * 0.36, h);

  drawGlow(ctx, w * 0.25, h * 0.58, 170, "rgba(255, 165, 75, 0.45)");
  drawGlow(ctx, w * 0.74, h * 0.42, 160, "rgba(65, 225, 210, 0.35)");
  drawGlow(ctx, w * 0.5, h * 0.5, 120, "rgba(255, 130, 50, 0.28)");

  ctx.fillStyle = "#ff923b";
  ctx.fillRect(w * 0.29, h * 0.16, 34, 155);
  ctx.fillStyle = "#5ee8df";
  ctx.fillRect(w * 0.67, h * 0.2, 30, 130);

  for (let i = 0; i < 5; i++) {
    const lx = w * (0.4 + i * 0.05);
    const ly = h * (0.3 + Math.abs(i - 2) * 0.02);
    ctx.fillStyle = "#ff4d2e";
    ctx.beginPath();
    ctx.arc(lx, ly, 15, 0, Math.PI * 2);
    ctx.fill();
  }

  return new THREE.CanvasTexture(c);
}

// =========================================================================
// Curved Cylindrical Card Geometry + Rounded-Corner Shader
// =========================================================================
function createCurvedCardGeometry() {
  const geo = new THREE.PlaneGeometry(CARD_WIDTH, CARD_HEIGHT, CURVE_SEGMENTS, 1);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const theta = x / RADIUS;

    const curvedX = RADIUS * Math.sin(theta);
    const curvedZ = RADIUS * Math.cos(theta);

    pos.setXYZ(i, curvedX, y, curvedZ);
  }

  geo.computeVertexNormals();
  return geo;
}

function createCardMaterial(texture: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uAspect: { value: CARD_WIDTH / CARD_HEIGHT },
      uRadius: { value: CORNER_RADIUS },
      uHover: { value: 0.0 },
      uFrontDist: { value: CAMERA_POS.length() - RADIUS },
      uBackDist: { value: CAMERA_POS.length() + RADIUS },
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vViewDist;

      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewDist = length(mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uAspect;
      uniform float uRadius;
      uniform float uHover;
      uniform float uFrontDist;
      uniform float uBackDist;

      varying vec2 vUv;
      varying float vViewDist;

      float roundedBoxSDF(vec2 centerPos, vec2 size, float radius) {
        vec2 q = abs(centerPos) - size + radius;
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
      }

      void main() {
        // Aspect-correct SDF for uniform rounded corners
        vec2 uvCentered = (vUv - 0.5) * vec2(uAspect, 1.0);
        vec2 halfSize = vec2(uAspect * 0.5, 0.5);
        float dist = roundedBoxSDF(uvCentered, halfSize, uRadius);

        float aa = fwidth(dist) * 1.25;
        float alpha = 1.0 - smoothstep(-aa, aa, dist);
        if (alpha < 0.01) discard;

        vec4 texColor = texture2D(uMap, vUv);

        // Subtle depth dimming on far-side cards so front cards pop cleanly
        float depthT = clamp((vViewDist - uFrontDist) / max(0.001, uBackDist - uFrontDist), 0.0, 1.0);
        float depthBrightness = mix(1.0, 0.42, smoothstep(0.05, 0.95, depthT));

        // Subtle inner edge darkening + hover lift
        float edgeShade = 1.0 - smoothstep(-0.025, 0.0, dist) * 0.18;
        float brightness = depthBrightness * edgeShade * (1.0 + uHover * 0.14);

        vec3 finalColor = texColor.rgb * brightness;
        gl_FragColor = vec4(finalColor, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: true,
  });
}

// =========================================================================
// React Component
// =========================================================================
export function GalleryCarousel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cursorInnerRef = useRef<HTMLDivElement>(null);
  const cursorOuterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const cursorInner = cursorInnerRef.current;
    const cursorOuter = cursorOuterRef.current;
    if (!container || !canvas) return;

    const sizes = {
      width: Math.max(1, container.clientWidth),
      height: Math.max(1, container.clientHeight),
    };

    const clock = new THREE.Clock();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(999, 999);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#000000");

    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, sizes.width / sizes.height, 0.1, 100);
    const cameraBase = CAMERA_POS.clone();
    camera.position.copy(cameraBase);
    camera.lookAt(CAMERA_LOOK_AT);
    scene.add(camera);

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.setSize(sizes.width, sizes.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const carouselGroup = new THREE.Group();
    scene.add(carouselGroup);

    // Build the 8-card ring
    const geometry = createCurvedCardGeometry();
    const dynamicPrismCard = createAnimatedPrismCard();

    const textures = [
      createToriiLakeTexture(),
      createLanternAlleyTexture(),
      createVermilionTunnelTexture(),
      createCrimsonSilhouetteTexture(),
      createSakabaSignTexture(),
      createJadeBuildingTexture(),
      dynamicPrismCard.texture,
      createTealStreetTexture(),
    ];

    textures.forEach((tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
    });

    const cards: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
    const pivots: THREE.Group[] = [];
    textures.forEach((tex, i) => {
      const pivot = new THREE.Group();
      pivot.rotation.y = i * CARD_SLOT_ANGLE;

      const material = createCardMaterial(tex);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData = { index: i, hover: 0, targetHover: 0 };

      pivot.add(mesh);
      carouselGroup.add(pivot);
      cards.push(mesh);
      pivots.push(pivot);
    });

    // Interaction state
    let targetRotation = 0;
    let currentRotation = 0;
    let isDragging = false;
    let dragStartX = 0;
    let dragMoved = false;
    let lastInteractionTime = -10;

    let mouseX = 0;
    let mouseY = 0;
    let targetMouseX = 0;
    let targetMouseY = 0;

    let cursorX = sizes.width / 2;
    let cursorY = sizes.height / 2;
    let outerCursorX = cursorX;
    let outerCursorY = cursorY;
    let pointerInside = false;

    let hoveredCardIndex = -1;

    const fitCameraToAspect = () => {
      const aspect = sizes.width / sizes.height;
      const baseAspect = 16 / 9;
      // Pull the camera back in narrow containers so the ring still fits.
      const distScale = aspect < baseAspect ? Math.pow(baseAspect / aspect, 0.75) : 1;
      cameraBase.copy(CAMERA_POS).multiplyScalar(distScale);
      camera.position.copy(cameraBase);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      camera.lookAt(CAMERA_LOOK_AT);
    };
    fitCameraToAspect();

    const resize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      if (w === sizes.width && h === sizes.height) return;
      sizes.width = w;
      sizes.height = h;
      fitCameraToAspect();
      renderer.setSize(w, h);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    };

    const observer = new ResizeObserver(resize);
    observer.observe(container);

    const setCursorPosition = (el: HTMLDivElement | null, x: number, y: number) => {
      if (!el) return;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    };

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      cursorX = clientX - rect.left;
      cursorY = clientY - rect.top;
      if (cursorInner) setCursorPosition(cursorInner, cursorX, cursorY);

      targetMouseX = (cursorX / sizes.width) * 2 - 1;
      targetMouseY = (cursorY / sizes.height) * 2 - 1;

      pointerNdc.x = targetMouseX;
      pointerNdc.y = -targetMouseY;
      pointerInside = true;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      isDragging = true;
      dragMoved = false;
      dragStartX = e.clientX;
      lastInteractionTime = clock.getElapsedTime();
      container.classList.add("is-dragging");
      try {
        container.setPointerCapture(e.pointerId);
      } catch {
        // Pointer capture is best-effort.
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY);

      if (isDragging) {
        const deltaX = e.clientX - dragStartX;
        if (Math.abs(deltaX) > 3) dragMoved = true;
        dragStartX = e.clientX;
        targetRotation += deltaX * 0.0055;
        lastInteractionTime = clock.getElapsedTime();
      }
    };

    const onPointerUp = () => {
      if (isDragging && !dragMoved && hoveredCardIndex !== -1) {
        const desiredAngle = -hoveredCardIndex * CARD_SLOT_ANGLE;
        const twoPi = Math.PI * 2;
        const diff = (((desiredAngle - targetRotation + Math.PI) % twoPi) + twoPi) % twoPi - Math.PI;
        targetRotation += diff;
        lastInteractionTime = clock.getElapsedTime();
      }
      isDragging = false;
      container.classList.remove("is-dragging");
    };

    const onPointerLeave = () => {
      pointerInside = false;
      pointerNdc.set(999, 999);
      container.classList.remove("is-hovering");
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      targetRotation -= delta * 0.0014;
      lastInteractionTime = clock.getElapsedTime();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        targetRotation -= CARD_SLOT_ANGLE;
        lastInteractionTime = clock.getElapsedTime();
      } else if (e.key === "ArrowLeft") {
        targetRotation += CARD_SLOT_ANGLE;
        lastInteractionTime = clock.getElapsedTime();
      }
    };

    container.addEventListener("pointerdown", onPointerDown);
    container.addEventListener("pointermove", onPointerMove);
    container.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("pointerup", onPointerUp);
    container.addEventListener("wheel", onWheel, { passive: false });
    container.addEventListener("keydown", onKeyDown);

    let animationFrame = 0;

    const animate = () => {
      animationFrame = requestAnimationFrame(animate);

      const deltaTime = Math.min(clock.getDelta(), 0.05);
      const elapsedTime = clock.getElapsedTime();

      dynamicPrismCard.update(elapsedTime);

      if (!isDragging && elapsedTime - lastInteractionTime > 1.0) {
        targetRotation -= AUTO_ROTATE_SPEED * deltaTime;
      }

      currentRotation += (targetRotation - currentRotation) * ROTATION_LERP;
      carouselGroup.rotation.y = currentRotation;

      mouseX += (targetMouseX - mouseX) * MOUSE_LERP;
      mouseY += (targetMouseY - mouseY) * MOUSE_LERP;
      camera.position.x = mouseX * 0.35 * (cameraBase.z / CAMERA_POS.z);
      camera.position.y = cameraBase.y - mouseY * 0.22;
      camera.position.z = cameraBase.z;
      camera.lookAt(CAMERA_LOOK_AT);

      outerCursorX += (cursorX - outerCursorX) * CURSOR_LERP;
      outerCursorY += (cursorY - outerCursorY) * CURSOR_LERP;
      if (cursorOuter) {
        setCursorPosition(cursorOuter, outerCursorX, outerCursorY);
        cursorOuter.style.opacity = pointerInside ? "1" : "0";
      }

      raycaster.setFromCamera(pointerNdc, camera);
      const intersects = raycaster.intersectObjects(cards, false);
      hoveredCardIndex = intersects.length > 0 ? intersects[0].object.userData.index : -1;
      container.classList.toggle("is-hovering", hoveredCardIndex !== -1);
      container.classList.toggle("is-pointer-inside", pointerInside);

      cards.forEach((card) => {
        const isHovered = card.userData.index === hoveredCardIndex;
        card.userData.targetHover = isHovered ? 1.0 : 0.0;
        card.userData.hover += (card.userData.targetHover - card.userData.hover) * 0.12;
        card.material.uniforms.uHover.value = card.userData.hover;
        card.position.z = card.userData.hover * 0.12;
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animationFrame);
      observer.disconnect();
      container.removeEventListener("pointerdown", onPointerDown);
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("pointerup", onPointerUp);
      container.removeEventListener("wheel", onWheel);
      container.removeEventListener("keydown", onKeyDown);

      geometry.dispose();
      textures.forEach((tex) => tex.dispose());
      cards.forEach((card) => card.material.dispose());
      pivots.forEach((pivot) => pivot.clear());
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="region"
      aria-label="3D gallery carousel. Drag, scroll or use the arrow keys to rotate. Click a card to bring it to the front."
      className="gallery-carousel"
    >
      <div ref={cursorInnerRef} className="cursor-inner" aria-hidden="true" />
      <div ref={cursorOuterRef} className="cursor-outer" aria-hidden="true" />
      <canvas ref={canvasRef} className="gallery-canvas" />
    </div>
  );
}
