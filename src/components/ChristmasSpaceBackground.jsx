import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function checkWebGLAvailable() {
  if (typeof window === 'undefined') return false;
  try {
    const testCanvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (testCanvas.getContext('webgl2') ||
          testCanvas.getContext('webgl') ||
          testCanvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

function seededRandom(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// Fuller, wider 8-tier evergreen silhouette (t = 0 at base, t = 1 at apex)
function getTreeRadius(t) {
  const u = Math.max(0, Math.min(1, 1 - t));
  const macro = 1.92 * Math.pow(u, 0.86);
  const theta = u * 8.0 * Math.PI * 2.0;
  const apexSmooth = Math.min(1, u / 0.12);
  const boughMod =
    1.0 + apexSmooth * (0.165 * Math.sin(theta - 0.65) - 0.045 * Math.cos(2.0 * theta));
  return macro * boughMod;
}

// Builds a smooth 3D tube whose radius tapers gracefully from baseRadius -> tipRadius
function buildTaperedTubeGeometry(
  curve,
  tubularSegments,
  baseRadius,
  tipRadius,
  radialSegments = 8,
  closed = false
) {
  const frames = curve.computeFrenetFrames(tubularSegments, closed);
  const vertexCount = (tubularSegments + 1) * (radialSegments + 1);
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices = [];

  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(closed ? u % 1 : u, point);

    const N = frames.normals[i];
    const B = frames.binormals[i];

    let endTaper = 1.0;
    if (!closed) {
      const startCap = Math.sin(Math.min(1, u / 0.045) * Math.PI * 0.5);
      const endCap = Math.sin(Math.min(1, (1 - u) / 0.045) * Math.PI * 0.5);
      endTaper = startCap * endCap;
    }

    const r = THREE.MathUtils.lerp(baseRadius, tipRadius, Math.pow(u, 0.85)) * endTaper;

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2.0;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      normal.x = cos * N.x + sin * B.x;
      normal.y = cos * N.y + sin * B.y;
      normal.z = cos * N.z + sin * B.z;
      normal.normalize();

      const idx = i * (radialSegments + 1) + j;
      positions[idx * 3] = point.x + r * normal.x;
      positions[idx * 3 + 1] = point.y + r * normal.y;
      positions[idx * 3 + 2] = point.z + r * normal.z;

      normals[idx * 3] = normal.x;
      normals[idx * 3 + 1] = normal.y;
      normals[idx * 3 + 2] = normal.z;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = j / radialSegments;
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = (i + 1) * (radialSegments + 1) + j;
      const c = (i + 1) * (radialSegments + 1) + (j + 1);
      const d = i * (radialSegments + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// Builds a faceted 3D multi-ray golden star mesh for the apex crown
function build3DStarGeometry(primaryOuter, secondaryOuter, innerRadius, depth) {
  const positions = [];
  const rayTips = [];
  const RAY_COUNT = 8;

  for (let i = 0; i < RAY_COUNT; i++) {
    const angle = (i / RAY_COUNT) * Math.PI * 2.0 + Math.PI * 0.5;
    const len = i % 2 === 0 ? primaryOuter : secondaryOuter;
    rayTips.push(new THREE.Vector3(Math.cos(angle) * len, Math.sin(angle) * len, 0));
  }

  const valleys = [];
  for (let i = 0; i < RAY_COUNT; i++) {
    const angle = ((i + 0.5) / RAY_COUNT) * Math.PI * 2.0 + Math.PI * 0.5;
    valleys.push(
      new THREE.Vector3(Math.cos(angle) * innerRadius, Math.sin(angle) * innerRadius, 0)
    );
  }

  const frontCenter = new THREE.Vector3(0, 0, depth);
  const backCenter = new THREE.Vector3(0, 0, -depth);

  const pushTri = (a, b, c) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  for (let i = 0; i < RAY_COUNT; i++) {
    const prevValley = valleys[(i + RAY_COUNT - 1) % RAY_COUNT];
    const tip = rayTips[i];
    const nextValley = valleys[i];

    pushTri(frontCenter, prevValley, tip);
    pushTri(frontCenter, tip, nextValley);
    pushTri(backCenter, tip, prevValley);
    pushTri(backCenter, nextValley, tip);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

// Builds 4 swept 3D delta stabilizer fins around the rocket tail
function buildRocketFinsGeometry() {
  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  const FIN_COUNT = 4;
  for (let f = 0; f < FIN_COUNT; f++) {
    const ang = (f / FIN_COUNT) * Math.PI * 2.0 + Math.PI * 0.25;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const perpX = -sin;
    const perpZ = cos;

    const toWorld = (rad, y, sideOffset) =>
      new THREE.Vector3(
        cos * rad + perpX * sideOffset,
        y,
        sin * rad + perpZ * sideOffset
      );

    const rootTopL = toWorld(0.056, -0.02, 0.008);
    const rootTopR = toWorld(0.056, -0.02, -0.008);
    const rootBotL = toWorld(0.046, -0.175, 0.009);
    const rootBotR = toWorld(0.046, -0.175, -0.009);
    const tipOuter = toWorld(0.165, -0.225, 0.0);
    const tipMid = toWorld(0.155, -0.135, 0.0);

    // Left faces
    pushTri(rootTopL, tipMid, rootBotL);
    pushTri(rootBotL, tipMid, tipOuter);
    // Right faces
    pushTri(rootTopR, rootBotR, tipMid);
    pushTri(rootBotR, tipOuter, tipMid);
    // Trailing edge cap
    pushTri(rootBotL, tipOuter, rootBotR);
    // Leading edge cap
    pushTri(rootTopL, rootTopR, tipMid);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

const CANVAS_STYLE = {
  position: 'fixed',
  top: 0,
  left: 0,
  width: '100%',
  maxWidth: '100%',
  height: '100vh',
  zIndex: -1,
  pointerEvents: 'none',
  display: 'block',
  mixBlendMode: 'screen',
  opacity: 0.64,
};

// Soft feathered optical cushion right behind the narrow centered reading column;
// leaves the crown star at top, wide outer boughs, and orbiting rocket vivid and untouched.
const READING_VEIL_STYLE = {
  position: 'fixed',
  top: 0,
  left: 0,
  width: '100%',
  maxWidth: '100%',
  height: '100vh',
  zIndex: -1,
  pointerEvents: 'none',
  background:
    'radial-gradient(ellipse 36% 64% at 50% 52%, rgba(10, 4, 20, 0.54) 0%, rgba(10, 4, 20, 0.22) 56%, rgba(10, 4, 20, 0.0) 100%)',
};

const FALLBACK_STYLE = {
  position: 'fixed',
  top: 0,
  left: 0,
  width: '100%',
  maxWidth: '100%',
  height: '100vh',
  zIndex: -1,
  pointerEvents: 'none',
  background: 'transparent',
};

export default function ChristmasSpaceBackground() {
  const canvasRef = useRef(null);
  const [webglSupported, setWebglSupported] = useState(() => checkWebGLAvailable());
  const [isCompiled, setIsCompiled] = useState(false);

  useEffect(() => {
    if (!webglSupported) {
      return undefined;
    }

    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        stencil: false,
      });
    } catch {
      const fallbackFrame = requestAnimationFrame(() => setWebglSupported(false));
      return () => cancelAnimationFrame(fallbackFrame);
    }

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const getCappedDpr = () => Math.min(window.devicePixelRatio || 1, 2);
    let currentDpr = getCappedDpr();

    renderer.setPixelRatio(currentDpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.setClearColor(0x000000, 1);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      40,
      window.innerWidth / Math.max(window.innerHeight, 1),
      0.1,
      40
    );

    const disposables = [];
    const track = (resource) => {
      if (resource) disposables.push(resource);
      return resource;
    };

    // Radiant glowing yellow, warm gold & CODX violet accents
    const COL_BRIGHT_GOLD = new THREE.Color(0xffd700); // #FFD700
    const COL_LEMON_YELLOW = new THREE.Color(0xffe95c); // #FFE95C
    const COL_WARM_AMBER = new THREE.Color(0xffae00); // #FFAE00
    const COL_HOT_CORE = new THREE.Color(0xfff9d6); // #FFF9D6
    const COL_CODX_VIOLET = new THREE.Color(0x8b5cf6); // #8B5CF6
    const COL_FLAME_ORANGE = new THREE.Color(0xff7a00); // #FF7A00

    const sharedTimeUniform = { value: 0 };
    const sharedPixelRatioUniform = { value: currentDpr };
    const sharedFocusUniform = { value: 6.5 };
    const rocketBoostUniform = { value: 0.7 };

    // -------------------------------------------------------------------------
    // Centered Sculptural Glowing Yellow Christmas Tree Group
    // -------------------------------------------------------------------------
    const treeGroup = new THREE.Group();
    treeGroup.position.set(0, -0.10, 0);
    scene.add(treeGroup);

    const TREE_BASE_Y = -2.02;
    const TREE_HEIGHT = 3.88;
    const TREE_APEX_Y = TREE_BASE_Y + TREE_HEIGHT; // +1.86
    const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

    // -------------------------------------------------------------------------
    // 1. Thick Volumetric 3D Glowing Yellow Spiral Garland Ribbons
    // -------------------------------------------------------------------------
    const coreTubeMat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: sharedTimeUniform,
          uFocusDist: sharedFocusUniform,
          uHotCore: { value: COL_HOT_CORE },
          uLemon: { value: COL_LEMON_YELLOW },
          uGold: { value: COL_BRIGHT_GOLD },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vViewNormal;
          varying vec3 vViewDir;
          varying float vDepthFade;

          uniform float uFocusDist;

          void main() {
            vUv = uv;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vViewNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPosition.xyz);

            float signedDefocus = (-mvPosition.z) - uFocusDist;
            vDepthFade = mix(0.42, 1.0, 1.0 - smoothstep(-0.8, 1.8, signedDefocus));

            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uHotCore;
          uniform vec3 uLemon;
          uniform vec3 uGold;

          varying vec2 vUv;
          varying vec3 vViewNormal;
          varying vec3 vViewDir;
          varying float vDepthFade;

          void main() {
            float facing = max(dot(normalize(vViewNormal), normalize(vViewDir)), 0.0);
            float centerHot = pow(facing, 1.6);

            float wave = 0.5 + 0.5 * sin(uTime * 1.5 - vUv.x * 16.0);
            float shimmer = 0.78 + 0.32 * pow(max(wave, 0.0), 2.5);

            vec3 col = mix(uGold, uLemon, facing);
            col = mix(col, uHotCore, centerHot * 0.55);

            float alpha = (0.45 + 0.50 * centerHot) * shimmer * vDepthFade;
            gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
          }
        `,
      })
    );

    const auraTubeMat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: sharedTimeUniform,
          uFocusDist: sharedFocusUniform,
          uGold: { value: COL_BRIGHT_GOLD },
          uAmber: { value: COL_WARM_AMBER },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vViewNormal;
          varying vec3 vViewDir;
          varying float vDepthFade;

          uniform float uFocusDist;

          void main() {
            vUv = uv;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vViewNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPosition.xyz);

            float signedDefocus = (-mvPosition.z) - uFocusDist;
            vDepthFade = mix(0.36, 1.0, 1.0 - smoothstep(-0.8, 1.8, signedDefocus));

            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uGold;
          uniform vec3 uAmber;

          varying vec2 vUv;
          varying vec3 vViewNormal;
          varying vec3 vViewDir;
          varying float vDepthFade;

          void main() {
            float facing = max(dot(normalize(vViewNormal), normalize(vViewDir)), 0.0);
            float softBloom = pow(facing, 2.5);
            float pulse = 0.85 + 0.15 * sin(uTime * 1.4 - vUv.x * 14.0);

            vec3 col = mix(uAmber, uGold, facing);
            float intensity = softBloom * 0.40 * pulse * vDepthFade;
            gl_FragColor = vec4(col, clamp(intensity, 0.0, 1.0));
          }
        `,
      })
    );

    // Batch identical tube shaders (spiral ribbons, bough swags, pedestal rings) into 2 single draw calls
    const coreGeometries = [];
    const auraGeometries = [];

    const GARLAND_COUNT = 3;
    const CURVE_POINTS = 90;
    for (let g = 0; g < GARLAND_COUNT; g++) {
      const pts = [];
      const phaseOffset = (g / GARLAND_COUNT) * Math.PI * 2.0;

      for (let j = 0; j <= CURVE_POINTS; j++) {
        const t = j / CURVE_POINTS;
        const radius = getTreeRadius(t) * 1.01;
        const angle = phaseOffset + Math.pow(1.0 - t, 0.90) * Math.PI * 2.0 * 3.15;
        const droop = radius * 0.05;

        pts.push(
          new THREE.Vector3(
            Math.cos(angle) * radius,
            TREE_BASE_Y + t * TREE_HEIGHT - droop,
            Math.sin(angle) * radius
          )
        );
      }

      const curve = new THREE.CatmullRomCurve3(pts);

      coreGeometries.push(buildTaperedTubeGeometry(curve, 210, 0.025, 0.008, 8, false));
      auraGeometries.push(buildTaperedTubeGeometry(curve, 160, 0.098, 0.036, 8, false));
    }

    // -------------------------------------------------------------------------
    // 2. Sculpted Festooned Golden Bough Swags Across 7 Evergreen Tiers
    // -------------------------------------------------------------------------
    const swagPointsList = [];
    const SWAG_TIERS = 7;

    for (let tier = 1; tier <= SWAG_TIERS; tier++) {
      const u = (tier + 0.18) / (SWAG_TIERS + 0.45);
      const t = 1.0 - u;
      const tierRadius = getTreeRadius(t) * 0.99;
      const baseY = TREE_BASE_Y + t * TREE_HEIGHT - tierRadius * 0.05;
      const scallops = Math.max(5, Math.round(5 + u * 5));
      const tierPhase = tier * 0.85;

      const loopPts = [];
      const SAMPLES = scallops * 12;
      for (let s = 0; s < SAMPLES; s++) {
        const frac = s / SAMPLES;
        const theta = tierPhase + frac * Math.PI * 2.0;
        const scallopWave = Math.abs(Math.sin(frac * scallops * Math.PI));
        const dipY = -scallopWave * (0.055 + 0.085 * u);
        const flareR = tierRadius * (1.02 - 0.07 * scallopWave);

        const pos = new THREE.Vector3(
          Math.cos(theta) * flareR,
          baseY + dipY,
          Math.sin(theta) * flareR
        );
        loopPts.push(pos);

        if (s % 6 === 0) {
          swagPointsList.push({ pos: pos.clone(), isTip: s % 12 === 0, tierU: u });
        }
      }

      const swagCurve = new THREE.CatmullRomCurve3(loopPts, true);
      coreGeometries.push(buildTaperedTubeGeometry(swagCurve, SAMPLES, 0.011, 0.011, 6, true));
      auraGeometries.push(
        buildTaperedTubeGeometry(swagCurve, Math.round(SAMPLES * 0.75), 0.044, 0.044, 6, true)
      );
    }

    // -------------------------------------------------------------------------
    // 3. Concentric Glowing Golden Pedestal Rings at Base
    // -------------------------------------------------------------------------
    const baseRingRadii = [1.42, 1.88];
    baseRingRadii.forEach((ringR, idx) => {
      const ringPts = [];
      const RING_SAMPLES = 72;
      for (let s = 0; s < RING_SAMPLES; s++) {
        const ang = (s / RING_SAMPLES) * Math.PI * 2.0;
        ringPts.push(
          new THREE.Vector3(
            Math.cos(ang) * ringR,
            TREE_BASE_Y - 0.14 - idx * 0.04,
            Math.sin(ang) * ringR
          )
        );
      }
      const ringCurve = new THREE.CatmullRomCurve3(ringPts, true);
      auraGeometries.push(
        buildTaperedTubeGeometry(ringCurve, 72, idx === 0 ? 0.036 : 0.028, 0.028, 6, true)
      );
    });

    const mergedCoreGeo = track(mergeGeometries(coreGeometries, false));
    coreGeometries.forEach((g) => g.dispose());
    if (mergedCoreGeo) treeGroup.add(new THREE.Mesh(mergedCoreGeo, coreTubeMat));

    const mergedAuraGeo = track(mergeGeometries(auraGeometries, false));
    auraGeometries.forEach((g) => g.dispose());
    if (mergedAuraGeo) treeGroup.add(new THREE.Mesh(mergedAuraGeo, auraTubeMat));

    // -------------------------------------------------------------------------
    // 4. Lush Glowing Yellow Foliage Particles, Twinkling Baubles & Inner Aura
    // -------------------------------------------------------------------------
    const FOLIAGE_COUNT = 2750;
    const ORNAMENT_COUNT = swagPointsList.length;
    const INNER_GLOW_COUNT = 65;
    const TOTAL_TREE_POINTS = FOLIAGE_COUNT + ORNAMENT_COUNT + INNER_GLOW_COUNT;

    const pPositions = new Float32Array(TOTAL_TREE_POINTS * 3);
    const pColors = new Float32Array(TOTAL_TREE_POINTS * 3);
    const pSizes = new Float32Array(TOTAL_TREE_POINTS);
    const pAlphas = new Float32Array(TOTAL_TREE_POINTS);
    const pPhases = new Float32Array(TOTAL_TREE_POINTS);
    const pSoftness = new Float32Array(TOTAL_TREE_POINTS);

    let ptr = 0;

    for (let i = 0; i < FOLIAGE_COUNT; i++) {
      const s = (i + 0.5) / FOLIAGE_COUNT;
      const u = Math.pow(s, 0.56);
      const t = 1.0 - u;

      const r1 = seededRandom(i * 3.17 + 1.1);
      const r2 = seededRandom(i * 7.31 + 2.9);
      const r3 = seededRandom(i * 11.73 + 5.3);
      const r4 = seededRandom(i * 17.19 + 8.7);

      const envelopeR = getTreeRadius(t);
      const radialScale = r1 < 0.25 ? 0.35 + 0.50 * r2 : 0.82 + 0.22 * r2;
      const radius = envelopeR * radialScale;

      const baseAngle = i * GOLDEN_ANGLE;
      const ribSnap = Math.sin(baseAngle * 14.0) * 0.045;
      const theta = baseAngle + ribSnap + (r3 - 0.5) * 0.08;

      const droop = radius * 0.055;
      pPositions[ptr * 3] = Math.cos(theta) * radius;
      pPositions[ptr * 3 + 1] = TREE_BASE_Y + t * TREE_HEIGHT - droop + (r4 - 0.5) * 0.04;
      pPositions[ptr * 3 + 2] = Math.sin(theta) * radius;

      const cMix = seededRandom(i * 23.4 + 4.2);
      const col = new THREE.Color();
      if (cMix < 0.45) {
        col.copy(COL_BRIGHT_GOLD);
      } else if (cMix < 0.78) {
        col.copy(COL_LEMON_YELLOW);
      } else if (cMix < 0.92) {
        col.copy(COL_WARM_AMBER).lerp(COL_BRIGHT_GOLD, 0.4);
      } else {
        col.copy(COL_HOT_CORE);
      }

      pColors[ptr * 3] = col.r;
      pColors[ptr * 3 + 1] = col.g;
      pColors[ptr * 3 + 2] = col.b;

      const baseFade = THREE.MathUtils.smoothstep(t, 0.0, 0.06);
      pSizes[ptr] = 2.8 + Math.pow(r3, 1.3) * 4.4;
      pAlphas[ptr] = (0.36 + r4 * 0.42) * baseFade;
      pPhases[ptr] = r1 * Math.PI * 2.0;
      pSoftness[ptr] = 0.25;
      ptr++;
    }

    for (let i = 0; i < ORNAMENT_COUNT; i++) {
      const item = swagPointsList[i];
      pPositions[ptr * 3] = item.pos.x;
      pPositions[ptr * 3 + 1] = item.pos.y;
      pPositions[ptr * 3 + 2] = item.pos.z;

      const col = new THREE.Color().copy(item.isTip ? COL_HOT_CORE : COL_LEMON_YELLOW);
      col.lerp(COL_BRIGHT_GOLD, 0.35);

      pColors[ptr * 3] = col.r;
      pColors[ptr * 3 + 1] = col.g;
      pColors[ptr * 3 + 2] = col.b;

      pSizes[ptr] =
        item.isTip ? 13.0 + seededRandom(i * 5.1) * 4.5 : 9.0 + seededRandom(i * 8.3) * 3.5;
      pAlphas[ptr] = item.isTip ? 0.88 : 0.72;
      pPhases[ptr] = seededRandom(i * 12.7) * Math.PI * 2.0;
      pSoftness[ptr] = 0.55;
      ptr++;
    }

    for (let i = 0; i < INNER_GLOW_COUNT; i++) {
      const t = 0.06 + (i / INNER_GLOW_COUNT) * 0.88;
      const spread = getTreeRadius(t) * 0.22;
      const ang = i * GOLDEN_ANGLE;

      pPositions[ptr * 3] = Math.cos(ang) * spread * seededRandom(i * 4.1);
      pPositions[ptr * 3 + 1] = TREE_BASE_Y + t * TREE_HEIGHT;
      pPositions[ptr * 3 + 2] = Math.sin(ang) * spread * seededRandom(i * 9.7);

      pColors[ptr * 3] = COL_WARM_AMBER.r;
      pColors[ptr * 3 + 1] = COL_BRIGHT_GOLD.g * 0.92;
      pColors[ptr * 3 + 2] = 0.08;

      pSizes[ptr] = 28.0 + (1.0 - t) * 24.0;
      pAlphas[ptr] = 0.068;
      pPhases[ptr] = i * 0.4;
      pSoftness[ptr] = 0.95;
      ptr++;
    }

    const treePointsGeo = track(new THREE.BufferGeometry());
    treePointsGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    treePointsGeo.setAttribute('aColor', new THREE.BufferAttribute(pColors, 3));
    treePointsGeo.setAttribute('aSize', new THREE.BufferAttribute(pSizes, 1));
    treePointsGeo.setAttribute('aAlpha', new THREE.BufferAttribute(pAlphas, 1));
    treePointsGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhases, 1));
    treePointsGeo.setAttribute('aSoftness', new THREE.BufferAttribute(pSoftness, 1));

    const treePointsMat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: sharedTimeUniform,
          uPixelRatio: sharedPixelRatioUniform,
          uFocusDist: sharedFocusUniform,
          uHotCore: { value: COL_HOT_CORE },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aColor;
          attribute float aSize;
          attribute float aAlpha;
          attribute float aPhase;
          attribute float aSoftness;

          uniform float uTime;
          uniform float uPixelRatio;
          uniform float uFocusDist;

          varying vec3 vColor;
          varying float vAlpha;
          varying float vSoftness;

          void main() {
            vColor = aColor;
            vSoftness = aSoftness;

            vec3 pos = position;
            float breath = sin(uTime * 0.7 - pos.y * 2.0 + aPhase) * 0.01;
            pos.xz *= (1.0 + breath);

            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            float viewDist = max(-mvPosition.z, 0.2);

            float signedDefocus = viewDist - uFocusDist;
            float depthFade = mix(0.45, 1.0, 1.0 - smoothstep(-0.8, 1.8, signedDefocus));
            float twinkle = 0.76 + 0.24 * sin(uTime * 1.6 + aPhase * 3.7);

            vAlpha = aAlpha * depthFade * twinkle;

            gl_PointSize = aSize * uPixelRatio * (5.8 / viewDist);
            gl_PointSize = clamp(gl_PointSize, 1.2, 64.0);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uHotCore;
          varying vec3 vColor;
          varying float vAlpha;
          varying float vSoftness;

          void main() {
            vec2 uv = gl_PointCoord - vec2(0.5);
            float d = length(uv) * 2.0;
            if (d > 1.0) discard;

            float rim = 1.0 - smoothstep(0.0, 1.0, d);
            float sharpCore = exp(-d * mix(6.8, 2.2, vSoftness));
            float warmHalo = exp(-d * mix(2.2, 1.4, vSoftness)) * 0.65;

            float intensity = (sharpCore + warmHalo) * rim * vAlpha;
            vec3 col = mix(vColor, uHotCore, clamp(sharpCore * (1.0 - vSoftness * 0.85), 0.0, 1.0));

            gl_FragColor = vec4(col, clamp(intensity, 0.0, 1.0));
          }
        `,
      })
    );

    treeGroup.add(new THREE.Points(treePointsGeo, treePointsMat));

    // -------------------------------------------------------------------------
    // 5. Sculpted 3D 8-Pointed Golden Crown Star & Radiant Yellow Sunburst
    // -------------------------------------------------------------------------
    const APEX_POS_Y = TREE_APEX_Y + 0.14;
    const starHolder = new THREE.Group();
    starHolder.position.set(0, APEX_POS_Y, 0);
    treeGroup.add(starHolder);

    const starMat = track(
      new THREE.ShaderMaterial({
        transparent: false,
        depthWrite: true,
        uniforms: {
          uHotCore: { value: COL_HOT_CORE },
          uLemon: { value: COL_LEMON_YELLOW },
          uGold: { value: COL_BRIGHT_GOLD },
        },
        vertexShader: /* glsl */ `
          varying vec3 vViewNormal;
          varying vec3 vViewDir;
          varying vec3 vLocalPos;

          void main() {
            vLocalPos = position;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vViewNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPosition.xyz);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uHotCore;
          uniform vec3 uLemon;
          uniform vec3 uGold;

          varying vec3 vViewNormal;
          varying vec3 vViewDir;
          varying vec3 vLocalPos;

          void main() {
            float facetLight = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
            float centerDist = length(vLocalPos.xy);
            float coreGlow = 1.0 - smoothstep(0.0, 0.24, centerDist);

            vec3 col = mix(uGold, uLemon, facetLight);
            col = mix(col, uHotCore, clamp(coreGlow * 0.85 + pow(facetLight, 3.0) * 0.45, 0.0, 1.0));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );

    const starGeoFront = track(build3DStarGeometry(0.26, 0.14, 0.055, 0.052));
    const starMeshA = new THREE.Mesh(starGeoFront, starMat);
    const starMeshB = new THREE.Mesh(starGeoFront, starMat);
    starMeshB.rotation.y = Math.PI * 0.5;
    starHolder.add(starMeshA, starMeshB);

    const glintGeo = track(new THREE.PlaneGeometry(1.75, 1.75));
    const glintMat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: sharedTimeUniform,
          uHotCore: { value: COL_HOT_CORE },
          uLemon: { value: COL_LEMON_YELLOW },
          uGold: { value: COL_BRIGHT_GOLD },
          uAmber: { value: COL_WARM_AMBER },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = (uv - 0.5) * 2.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uHotCore;
          uniform vec3 uLemon;
          uniform vec3 uGold;
          uniform vec3 uAmber;
          varying vec2 vUv;

          void main() {
            float r = length(vUv);
            if (r > 1.0) discard;

            float radialMask = 1.0 - smoothstep(0.05, 1.0, r);
            float core = exp(-r * 16.0);
            float goldenCorona = exp(-r * 3.8) * 0.52;

            float spikeH = exp(-abs(vUv.y) * 42.0) * exp(-abs(vUv.x) * 2.8);
            float spikeV = exp(-abs(vUv.x) * 42.0) * exp(-abs(vUv.y) * 2.8);

            vec2 rotUv = vec2(vUv.x - vUv.y, vUv.x + vUv.y) * 0.70710678;
            float diagA = exp(-abs(rotUv.x) * 68.0) * exp(-abs(rotUv.y) * 5.2) * 0.55;
            float diagB = exp(-abs(rotUv.y) * 68.0) * exp(-abs(rotUv.x) * 5.2) * 0.55;

            float breath = 0.90 + 0.10 * sin(uTime * 1.5);
            float rays = (spikeH + spikeV + diagA + diagB) * breath;
            float intensity = clamp((core + goldenCorona + rays * 0.92) * radialMask, 0.0, 1.0);

            vec3 col = mix(uAmber, uGold, 1.0 - smoothstep(0.0, 0.75, r));
            col = mix(col, uLemon, clamp(rays * 0.75, 0.0, 1.0));
            col = mix(col, uHotCore, clamp(core * 1.25, 0.0, 1.0));

            gl_FragColor = vec4(col, intensity);
          }
        `,
      })
    );

    const apexGlint = new THREE.Mesh(glintGeo, glintMat);
    apexGlint.renderOrder = 5;
    scene.add(apexGlint);

    // -------------------------------------------------------------------------
    // 6. 3D Orbiting CODX Gold & Violet Rocket + Scroll-Boosted Contrail
    // -------------------------------------------------------------------------
    const rocketGroup = new THREE.Group();
    scene.add(rocketGroup);

    // 6A. Aerodynamic Ogive Fuselage (local +Y = nose tip, -Y = thruster)
    const hullProfile = [];
    const HULL_STEPS = 26;
    for (let i = 0; i <= HULL_STEPS; i++) {
      const f = i / HULL_STEPS; // 0 at tail (-0.18), 1 at nose tip (+0.26)
      const y = -0.18 + f * 0.44;
      let r;
      if (f < 0.14) {
        // Boat-tail taper near thruster
        const k = f / 0.14;
        r = THREE.MathUtils.lerp(0.044, 0.068, Math.sin(k * Math.PI * 0.5));
      } else if (f < 0.52) {
        // Sleek mid-body cylinder
        r = 0.068;
      } else {
        // Smooth tangent-ogive nosecone
        const k = (f - 0.52) / 0.48;
        r = 0.068 * Math.cos(k * Math.PI * 0.5);
      }
      hullProfile.push(new THREE.Vector2(Math.max(r, 0.0005), y));
    }

    const hullGeo = track(new THREE.LatheGeometry(hullProfile, 24));
    const rocketHullMat = track(
      new THREE.ShaderMaterial({
        transparent: false,
        depthWrite: true,
        uniforms: {
          uGold: { value: COL_BRIGHT_GOLD },
          uLemon: { value: COL_LEMON_YELLOW },
          uHotCore: { value: COL_HOT_CORE },
          uViolet: { value: COL_CODX_VIOLET },
        },
        vertexShader: /* glsl */ `
          varying vec3 vViewNormal;
          varying vec3 vViewDir;
          varying vec3 vLocalPos;

          void main() {
            vLocalPos = position;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vViewNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPosition.xyz);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uGold;
          uniform vec3 uLemon;
          uniform vec3 uHotCore;
          uniform vec3 uViolet;

          varying vec3 vViewNormal;
          varying vec3 vViewDir;
          varying vec3 vLocalPos;

          void main() {
            vec3 N = normalize(vViewNormal);
            vec3 V = normalize(vViewDir);
            float ndotv = max(dot(N, V), 0.0);
            float rim = pow(1.0 - ndotv, 1.75);

            // Key light from upper-front-left for crisp 3D cylindrical shading
            vec3 keyDir = normalize(vec3(0.45, 0.65, 0.62));
            float key = max(dot(N, keyDir), 0.0);
            float spec = pow(max(dot(reflect(-keyDir, N), V), 0.0), 18.0);

            // Base deep royal-violet hull with gleaming golden rim & specular highlights
            vec3 baseHull = vec3(0.16, 0.07, 0.34) + uViolet * (key * 0.38);
            vec3 goldSheen = mix(uGold, uLemon, key) * (0.42 + key * 0.65 + rim * 1.15);
            vec3 col = mix(baseHull, goldSheen, clamp(0.48 + rim * 0.65, 0.0, 1.0));

            // Solid gleaming gold nosecone (y > 0.145)
            float noseMask = smoothstep(0.135, 0.155, vLocalPos.y);
            vec3 noseCol = mix(uGold, uHotCore, clamp(key * 0.7 + rim * 0.5, 0.0, 1.0));
            col = mix(col, noseCol, noseMask);

            // Luminous CODX violet aerospace accent bands
            float upperBand = smoothstep(0.095, 0.105, vLocalPos.y) * (1.0 - smoothstep(0.122, 0.132, vLocalPos.y));
            float lowerBand = smoothstep(-0.115, -0.105, vLocalPos.y) * (1.0 - smoothstep(-0.082, -0.072, vLocalPos.y));
            float bandMask = clamp(upperBand + lowerBand, 0.0, 1.0);
            col = mix(col, mix(uViolet, vec3(0.88, 0.78, 1.0), key * 0.6 + 0.25), bandMask * 0.9);

            col += uHotCore * spec * 0.75;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    rocketGroup.add(new THREE.Mesh(hullGeo, rocketHullMat));

    // 6B. 4 Swept 3D Golden Delta Stabilizer Fins
    const finsGeo = track(buildRocketFinsGeometry());
    const finsMat = track(
      new THREE.ShaderMaterial({
        transparent: false,
        depthWrite: true,
        uniforms: {
          uGold: { value: COL_BRIGHT_GOLD },
          uHotCore: { value: COL_HOT_CORE },
          uViolet: { value: COL_CODX_VIOLET },
        },
        vertexShader: /* glsl */ `
          varying vec3 vViewNormal;
          varying vec3 vViewDir;

          void main() {
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vViewNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPosition.xyz);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uGold;
          uniform vec3 uHotCore;
          uniform vec3 uViolet;
          varying vec3 vViewNormal;
          varying vec3 vViewDir;

          void main() {
            float facing = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
            float rim = pow(1.0 - facing, 1.5);
            vec3 col = mix(uViolet * 0.65, uGold, 0.58 + facing * 0.42);
            col = mix(col, uHotCore, rim * 0.65);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    rocketGroup.add(new THREE.Mesh(finsGeo, finsMat));

    // 6C. Glowing Porthole Windows (front & back hull sides so always visible while banking)
    const portholeFrameGeo = track(new THREE.TorusGeometry(0.024, 0.0055, 10, 20));
    const portholeLensGeo = track(new THREE.CircleGeometry(0.019, 18));
    const portholeGoldMat = track(new THREE.MeshBasicMaterial({ color: 0xffe95c }));
    const portholeLensMat = track(new THREE.MeshBasicMaterial({ color: 0xe9d5ff }));

    [1, -1].forEach((dir) => {
      const frame = new THREE.Mesh(portholeFrameGeo, portholeGoldMat);
      frame.position.set(0, 0.025, dir * 0.066);
      if (dir < 0) frame.rotation.y = Math.PI;
      rocketGroup.add(frame);

      const lens = new THREE.Mesh(portholeLensGeo, portholeLensMat);
      lens.position.set(0, 0.025, dir * 0.068);
      if (dir < 0) lens.rotation.y = Math.PI;
      rocketGroup.add(lens);
    });

    // 6D. Thruster Nozzle Bell
    const nozzleProfile = [
      new THREE.Vector2(0.030, -0.175),
      new THREE.Vector2(0.044, -0.225),
      new THREE.Vector2(0.038, -0.228),
    ];
    const nozzleGeo = track(new THREE.LatheGeometry(nozzleProfile, 18));
    rocketGroup.add(new THREE.Mesh(nozzleGeo, portholeGoldMat));

    // 6E. Dynamic Scroll-Boosted 3D Plasma Exhaust Flame + Soft Rocket Halo
    const flameHolder = new THREE.Group();
    flameHolder.position.set(0, -0.225, 0);
    rocketGroup.add(flameHolder);

    const nozzleAnchor = new THREE.Object3D();
    nozzleAnchor.position.set(0, -0.24, 0);
    rocketGroup.add(nozzleAnchor);

    // ConeGeometry points +Y by default; rotate X by PI so the flame shoots out along -Y
    const outerFlameGeo = track(new THREE.ConeGeometry(0.062, 0.44, 16, 1, true));
    outerFlameGeo.translate(0, 0.22, 0);
    outerFlameGeo.rotateX(Math.PI);

    const flameMat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: sharedTimeUniform,
          uBoost: rocketBoostUniform,
          uHotCore: { value: COL_HOT_CORE },
          uGold: { value: COL_BRIGHT_GOLD },
          uOrange: { value: COL_FLAME_ORANGE },
          uViolet: { value: COL_CODX_VIOLET },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          uniform float uTime;
          uniform float uBoost;

          void main() {
            vUv = uv;
            vec3 pos = position;
            // Cone base is at y=0 (uv.y=0), tip is at y=-0.44 (uv.y=1)
            float tipFactor = uv.y;
            float flicker = sin(uTime * 42.0 - tipFactor * 14.0) * 0.008 * tipFactor;
            pos.x += flicker;
            pos.z += cos(uTime * 37.0 - tipFactor * 12.0) * 0.008 * tipFactor;
            pos.y *= uBoost;
            pos.xz *= (0.85 + 0.25 * min(uBoost, 1.6));

            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uHotCore;
          uniform vec3 uGold;
          uniform vec3 uOrange;
          uniform vec3 uViolet;
          varying vec2 vUv;

          void main() {
            // vUv.y = 0 at nozzle exit, 1 at flame tip
            float t = vUv.y;
            float pulse = 0.85 + 0.15 * sin(uTime * 48.0 - t * 18.0);
            float taperAlpha = (1.0 - smoothstep(0.08, 1.0, t)) * smoothstep(0.0, 0.08, t + 0.06);

            vec3 col = mix(uHotCore, uGold, smoothstep(0.0, 0.28, t));
            col = mix(col, uOrange, smoothstep(0.25, 0.65, t));
            col = mix(col, uViolet, smoothstep(0.58, 0.98, t));

            float alpha = taperAlpha * pulse * 0.92;
            gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
          }
        `,
      })
    );

    const outerFlameMesh = new THREE.Mesh(outerFlameGeo, flameMat);
    flameHolder.add(outerFlameMesh);

    const innerFlameGeo = track(new THREE.ConeGeometry(0.032, 0.24, 12, 1, true));
    innerFlameGeo.translate(0, 0.12, 0);
    innerFlameGeo.rotateX(Math.PI);
    const innerFlameMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xfffbe0,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    const innerFlameMesh = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    flameHolder.add(innerFlameMesh);

    // 6F. Luminous Golden & Violet Spiral Exhaust Contrail Around the Tree
    const TRAIL_COUNT = 180;
    const trPos = new Float32Array(TRAIL_COUNT * 3);
    const trVel = new Float32Array(TRAIL_COUNT * 3);
    const trAge = new Float32Array(TRAIL_COUNT);
    const trLife = new Float32Array(TRAIL_COUNT);
    const trCol = new Float32Array(TRAIL_COUNT * 3);
    const trSize = new Float32Array(TRAIL_COUNT);

    for (let i = 0; i < TRAIL_COUNT; i++) {
      trAge[i] = 999; // start inactive until spawned from thruster
      trLife[i] = 1.0;
      trPos[i * 3 + 1] = -999;
      const mixV = seededRandom(i * 7.7);
      const c = new THREE.Color();
      if (mixV < 0.48) {
        c.copy(COL_BRIGHT_GOLD);
      } else if (mixV < 0.78) {
        c.copy(COL_LEMON_YELLOW);
      } else {
        c.copy(COL_CODX_VIOLET).lerp(COL_HOT_CORE, 0.28);
      }
      trCol[i * 3] = c.r;
      trCol[i * 3 + 1] = c.g;
      trCol[i * 3 + 2] = c.b;
      trSize[i] = 5.5 + seededRandom(i * 13.3) * 7.5;
    }

    const trailGeo = track(new THREE.BufferGeometry());
    const trailPosAttr = new THREE.BufferAttribute(trPos, 3);
    trailPosAttr.setUsage(THREE.DynamicDrawUsage);
    const trailAlphaArr = new Float32Array(TRAIL_COUNT);
    const trailAlphaAttr = new THREE.BufferAttribute(trailAlphaArr, 1);
    trailAlphaAttr.setUsage(THREE.DynamicDrawUsage);

    trailGeo.setAttribute('position', trailPosAttr);
    trailGeo.setAttribute('aColor', new THREE.BufferAttribute(trCol, 3));
    trailGeo.setAttribute('aSize', new THREE.BufferAttribute(trSize, 1));
    trailGeo.setAttribute('aAlpha', trailAlphaAttr);

    const trailMat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uPixelRatio: sharedPixelRatioUniform,
          uHotCore: { value: COL_HOT_CORE },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aColor;
          attribute float aSize;
          attribute float aAlpha;

          uniform float uPixelRatio;

          varying vec3 vColor;
          varying float vAlpha;

          void main() {
            vColor = aColor;
            vAlpha = aAlpha;

            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            float viewDist = max(-mvPosition.z, 0.2);

            gl_PointSize = aSize * (0.45 + 0.65 * aAlpha) * uPixelRatio * (5.6 / viewDist);
            gl_PointSize = clamp(gl_PointSize, 0.0, 42.0);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uHotCore;
          varying vec3 vColor;
          varying float vAlpha;

          void main() {
            if (vAlpha <= 0.002) discard;
            vec2 uv = gl_PointCoord - vec2(0.5);
            float d = length(uv) * 2.0;
            if (d > 1.0) discard;

            float core = exp(-d * 4.2);
            float rim = 1.0 - smoothstep(0.0, 1.0, d);
            float intensity = core * rim * vAlpha;
            vec3 col = mix(vColor, uHotCore, clamp(core * vAlpha * 0.65, 0.0, 1.0));
            gl_FragColor = vec4(col, clamp(intensity, 0.0, 1.0));
          }
        `,
      })
    );

    const trailPoints = new THREE.Points(trailGeo, trailMat);
    scene.add(trailPoints);

    let trailCursor = 0;
    const spawnTrailParticle = (origin, backwardDir, boost) => {
      const idx = trailCursor;
      trailCursor = (trailCursor + 1) % TRAIL_COUNT;

      const jitter = 0.022;
      trPos[idx * 3] = origin.x + (Math.random() - 0.5) * jitter;
      trPos[idx * 3 + 1] = origin.y + (Math.random() - 0.5) * jitter;
      trPos[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * jitter;

      const kick = (0.18 + Math.random() * 0.24) * boost;
      trVel[idx * 3] = backwardDir.x * kick + (Math.random() - 0.5) * 0.09;
      trVel[idx * 3 + 1] = backwardDir.y * kick + (Math.random() - 0.5) * 0.09;
      trVel[idx * 3 + 2] = backwardDir.z * kick + (Math.random() - 0.5) * 0.09;

      trAge[idx] = 0;
      trLife[idx] = 0.75 + Math.random() * 0.65;
    };

    // -------------------------------------------------------------------------
    // 7. Floating Golden Stardust Embers Rising Around the Centered Tree
    // -------------------------------------------------------------------------
    const EMBER_COUNT = 420;
    const ePos = new Float32Array(EMBER_COUNT * 3);
    const eCol = new Float32Array(EMBER_COUNT * 3);
    const eSize = new Float32Array(EMBER_COUNT);
    const eAlpha = new Float32Array(EMBER_COUNT);
    const eSeed = new Float32Array(EMBER_COUNT);

    for (let i = 0; i < EMBER_COUNT; i++) {
      const rx = seededRandom(i * 5.13 + 0.7);
      const ry = seededRandom(i * 9.41 + 1.9);
      const rz = seededRandom(i * 13.87 + 3.3);
      const rc = seededRandom(i * 19.29 + 6.1);
      const rs = seededRandom(i * 29.11 + 9.4);

      const isNearTree = i < EMBER_COUNT * 0.55;
      if (isNearTree) {
        const ang = rx * Math.PI * 2.0;
        const dist = 0.6 + Math.sqrt(rz) * 2.4;
        ePos[i * 3] = Math.cos(ang) * dist;
        ePos[i * 3 + 1] = (ry - 0.5) * 5.4;
        ePos[i * 3 + 2] = Math.sin(ang) * dist;
      } else {
        ePos[i * 3] = (rx - 0.5) * 14.0;
        ePos[i * 3 + 1] = (ry - 0.5) * 9.5;
        ePos[i * 3 + 2] = -4.5 + rz * 9.8;
      }

      const c = new THREE.Color();
      if (rc < 0.55) {
        c.copy(COL_BRIGHT_GOLD);
      } else if (rc < 0.85) {
        c.copy(COL_LEMON_YELLOW);
      } else {
        c.copy(COL_HOT_CORE);
      }

      eCol[i * 3] = c.r;
      eCol[i * 3 + 1] = c.g;
      eCol[i * 3 + 2] = c.b;

      eSize[i] = 1.6 + Math.pow(rs, 1.8) * 3.2;
      eAlpha[i] = 0.16 + Math.pow(seededRandom(i * 37.7 + 2.2), 1.3) * 0.44;
      eSeed[i] = rx * Math.PI * 2.0;
    }

    const emberGeo = track(new THREE.BufferGeometry());
    emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
    emberGeo.setAttribute('aColor', new THREE.BufferAttribute(eCol, 3));
    emberGeo.setAttribute('aSize', new THREE.BufferAttribute(eSize, 1));
    emberGeo.setAttribute('aAlpha', new THREE.BufferAttribute(eAlpha, 1));
    emberGeo.setAttribute('aSeed', new THREE.BufferAttribute(eSeed, 1));

    const emberMat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: sharedTimeUniform,
          uPixelRatio: sharedPixelRatioUniform,
        },
        vertexShader: /* glsl */ `
          attribute vec3 aColor;
          attribute float aSize;
          attribute float aAlpha;
          attribute float aSeed;

          uniform float uTime;
          uniform float uPixelRatio;

          varying vec3 vColor;
          varying float vAlpha;

          void main() {
            vColor = aColor;

            vec3 pos = position;
            float speed = 0.035 + 0.025 * (0.5 + 0.5 * sin(aSeed));
            float wrappedY = mod(position.y + uTime * speed + 4.75, 9.5) - 4.75;
            pos.y = wrappedY;
            pos.x += sin(uTime * 0.22 + aSeed * 2.0) * 0.12;
            pos.z += cos(uTime * 0.18 + aSeed * 1.7) * 0.12;

            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            float viewDist = -mvPosition.z;

            float nearFade = smoothstep(0.6, 2.0, viewDist);
            float farFade = 1.0 - smoothstep(8.5, 14.0, viewDist);
            float edgeWrapFade = 1.0 - smoothstep(3.5, 4.75, abs(wrappedY));
            float twinkle = 0.72 + 0.28 * sin(uTime * 1.1 + aSeed * 4.3);

            vAlpha = aAlpha * nearFade * farFade * edgeWrapFade * twinkle;

            gl_PointSize = aSize * uPixelRatio * (5.4 / max(viewDist, 0.35));
            gl_PointSize = clamp(gl_PointSize, 1.0, 12.0);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          varying float vAlpha;

          void main() {
            vec2 uv = gl_PointCoord - vec2(0.5);
            float d = length(uv) * 2.0;
            if (d > 1.0) discard;

            float intensity = exp(-d * 2.8) * (1.0 - smoothstep(0.0, 1.0, d)) * vAlpha;
            gl_FragColor = vec4(vColor, clamp(intensity, 0.0, 1.0));
          }
        `,
      })
    );

    scene.add(new THREE.Points(emberGeo, emberMat));

    // -------------------------------------------------------------------------
    // 8. Responsive Framing, Scroll Choreography & Rocket Helical Orbit
    // -------------------------------------------------------------------------
    let targetScrollY = window.scrollY || window.pageYOffset || 0;

    const getScrollProgress = (scrollY) => {
      const docHeight = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        window.innerHeight
      );
      return THREE.MathUtils.clamp(scrollY / docHeight, 0, 1);
    };

    let smoothScrollProgress = getScrollProgress(targetScrollY);

    const handleScroll = () => {
      targetScrollY = window.scrollY || window.pageYOffset || 0;
    };

    const handleResize = () => {
      const width = window.innerWidth;
      const height = Math.max(window.innerHeight, 1);
      currentDpr = getCappedDpr();

      renderer.setPixelRatio(currentDpr);
      renderer.setSize(width, height, false);

      camera.aspect = width / height;
      camera.updateProjectionMatrix();

      sharedPixelRatioUniform.value = currentDpr;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    let animationFrameId = 0;
    let lastTime = performance.now();
    let elapsedTime = 0;
    let isFirstFrame = true;

    const treeWorldPos = new THREE.Vector3();
    const prevRocketPos = new THREE.Vector3();
    const rocketDelta = new THREE.Vector3();
    const rocketForward = new THREE.Vector3(0, 1, 0);
    const rocketBackward = new THREE.Vector3(0, -1, 0);
    const radialOut = new THREE.Vector3(0, 0, 1);
    const basisX = new THREE.Vector3();
    const basisZ = new THREE.Vector3();
    const rotMatrix = new THREE.Matrix4();
    const targetRocketQuat = new THREE.Quaternion();
    const nozzleWorldPos = new THREE.Vector3();

    const computeRocketPosition = (time, scrollProg, outVec) => {
      // 3.25 full 360-degree orbits around the tree from top to bottom of page + calm idle cruise
      const orbitAngle = 0.58 + time * 0.34 + scrollProg * Math.PI * 2.0 * 3.25;
      // Climbs gracefully from lower-mid boughs (t=0.22) up near the crown star (t=0.88) as you scroll
      const heightT = THREE.MathUtils.clamp(
        0.22 + scrollProg * 0.66 + Math.sin(time * 0.75) * 0.03,
        0.10,
        0.93
      );
      const orbitR = getTreeRadius(heightT) + 0.52;
      const y = treeGroup.position.y + TREE_BASE_Y + heightT * TREE_HEIGHT;

      outVec.set(Math.cos(orbitAngle) * orbitR, y, Math.sin(orbitAngle) * orbitR);
      return outVec;
    };

    const animate = (now) => {
      const dt = Math.min((now - lastTime) * 0.001, 0.05);
      lastTime = now;

      const motionScale = prefersReducedMotion ? 0.12 : 1.0;
      elapsedTime += dt * motionScale;
      sharedTimeUniform.value = elapsedTime;

      const targetProgress = getScrollProgress(targetScrollY);
      const prevSmoothScroll = smoothScrollProgress;
      const lerpAlpha = 1.0 - Math.exp(-3.4 * dt);
      smoothScrollProgress = THREE.MathUtils.lerp(
        smoothScrollProgress,
        targetProgress,
        lerpAlpha
      );

      const scrollSpeed = Math.abs(smoothScrollProgress - prevSmoothScroll) / Math.max(dt, 0.001);

      // Centered tree rotation & gentle float
      treeGroup.position.x = 0;
      treeGroup.position.y = -0.10 + Math.sin(elapsedTime * 0.38) * 0.025;
      treeGroup.rotation.y = elapsedTime * 0.11 + smoothScrollProgress * Math.PI * 1.65;
      starHolder.rotation.y = -elapsedTime * 0.35;

      // Rocket 3D helical orbit around the Christmas tree
      prevRocketPos.copy(rocketGroup.position);
      computeRocketPosition(elapsedTime, smoothScrollProgress, rocketGroup.position);

      const wasFirstFrame = isFirstFrame;
      if (isFirstFrame) {
        // Seed initial orientation cleanly along forward orbit tangent
        const aheadPos = new THREE.Vector3();
        computeRocketPosition(elapsedTime + 0.05, smoothScrollProgress, aheadPos);
        rocketForward.subVectors(aheadPos, rocketGroup.position).normalize();
        prevRocketPos.copy(rocketGroup.position);
        isFirstFrame = false;
      } else {
        rocketDelta.subVectors(rocketGroup.position, prevRocketPos);
        if (rocketDelta.lengthSq() > 1e-7) {
          rocketForward.copy(rocketDelta).normalize();
        }
      }

      // Bank wings gracefully outward/inward relative to the tree center axis
      radialOut.set(rocketGroup.position.x, 0.22, rocketGroup.position.z).normalize();
      basisX.crossVectors(rocketForward, radialOut);
      if (basisX.lengthSq() > 1e-6) {
        basisX.normalize();
        basisZ.crossVectors(basisX, rocketForward).normalize();
        rotMatrix.makeBasis(basisX, rocketForward, basisZ);
        targetRocketQuat.setFromRotationMatrix(rotMatrix);
        if (wasFirstFrame) {
          rocketGroup.quaternion.copy(targetRocketQuat);
        } else {
          rocketGroup.quaternion.slerp(targetRocketQuat, 1.0 - Math.exp(-12.0 * dt));
        }
      }

      // Surge booster plasma flame & contrail emission when scrolling
      const targetBoost = THREE.MathUtils.clamp(0.68 + scrollSpeed * 2.8, 0.68, 2.15);
      rocketBoostUniform.value = THREE.MathUtils.lerp(
        rocketBoostUniform.value,
        targetBoost,
        1.0 - Math.exp(-10.0 * dt)
      );
      innerFlameMesh.scale.y = rocketBoostUniform.value;

      const mobilePullback = camera.aspect < 1 ? (1 - camera.aspect) * 2.2 : 0;
      camera.position.x = 0;
      camera.position.y = THREE.MathUtils.lerp(0.02, 0.18, smoothScrollProgress);
      camera.position.z =
        THREE.MathUtils.lerp(6.55, 5.05, smoothScrollProgress) + mobilePullback;

      scene.updateMatrixWorld();
      treeGroup.getWorldPosition(treeWorldPos);
      sharedFocusUniform.value = camera.position.distanceTo(treeWorldPos);

      // Emit & update rocket stardust exhaust contrail
      nozzleAnchor.getWorldPosition(nozzleWorldPos);
      rocketBackward.copy(rocketForward).negate();
      const particlesToEmit = scrollSpeed > 0.04 ? 3 : 1;
      for (let p = 0; p < particlesToEmit; p++) {
        spawnTrailParticle(nozzleWorldPos, rocketBackward, rocketBoostUniform.value);
      }

      for (let i = 0; i < TRAIL_COUNT; i++) {
        if (trAge[i] < trLife[i]) {
          trAge[i] += dt;
          const lifeRatio = trAge[i] / trLife[i];
          if (lifeRatio >= 1.0) {
            trailAlphaArr[i] = 0.0;
          } else {
            trPos[i * 3] += trVel[i * 3] * dt;
            trPos[i * 3 + 1] += trVel[i * 3 + 1] * dt;
            trPos[i * 3 + 2] += trVel[i * 3 + 2] * dt;
            // Smooth aerodynamic drag on exhaust puffs
            const drag = Math.exp(-2.2 * dt);
            trVel[i * 3] *= drag;
            trVel[i * 3 + 1] *= drag;
            trVel[i * 3 + 2] *= drag;
            trailAlphaArr[i] = Math.pow(1.0 - lifeRatio, 1.45) * 0.88;
          }
        } else {
          trailAlphaArr[i] = 0.0;
        }
      }
      trailPosAttr.needsUpdate = true;
      trailAlphaAttr.needsUpdate = true;

      // Lock warm golden sunburst glint to the exact world-space crown star center
      starHolder.getWorldPosition(apexGlint.position);
      apexGlint.quaternion.copy(camera.quaternion);

      renderer.render(scene, camera);
      animationFrameId = requestAnimationFrame(animate);
    };

    let isCancelled = false;
    let isContextLost = false;

    const handleContextLost = (event) => {
      event.preventDefault();
      isContextLost = true;
      cancelAnimationFrame(animationFrameId);
    };

    const handleContextRestored = () => {
      isContextLost = false;
      if (!isCancelled) {
        lastTime = performance.now();
        animationFrameId = requestAnimationFrame(animate);
      }
    };

    canvas.addEventListener('webglcontextlost', handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

    const bootScene = async () => {
      // Precompile WebGL shaders behind the intro overlay so the first frame does not stall on iOS WebKit
      if (typeof renderer.compileAsync === 'function') {
        try {
          await renderer.compileAsync(scene, camera);
        } catch {
          // continue cleanly if driver doesn't support async shader compile
        }
      }
      if (isCancelled || isContextLost) return;
      setIsCompiled(true);
      lastTime = performance.now();
      animationFrameId = requestAnimationFrame(animate);
    };
    bootScene();

    return () => {
      isCancelled = true;
      cancelAnimationFrame(animationFrameId);
      canvas.removeEventListener('webglcontextlost', handleContextLost, false);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored, false);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
      disposables.forEach((item) => {
        if (item && typeof item.dispose === 'function') {
          item.dispose();
        }
      });
      renderer.dispose();
    };
  }, [webglSupported]);

  if (!webglSupported) {
    return <div aria-hidden="true" style={FALLBACK_STYLE} />;
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          ...CANVAS_STYLE,
          opacity: isCompiled ? CANVAS_STYLE.opacity : 0,
          transition: 'opacity 0.55s ease-out',
        }}
      />
      <div aria-hidden="true" style={READING_VEIL_STYLE} />
    </>
  );
}
