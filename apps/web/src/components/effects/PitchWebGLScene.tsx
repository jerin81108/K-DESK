import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { shaderState } from './ShaderBackdrop';

const BG_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BG_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uScroll;
  uniform float uIntensity;
  uniform float uDarkMode;
  uniform vec2 uResolution;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.2113248654, 0.3660254038, -0.5773502692, 0.0243902439);
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m * m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.7928429140 - 0.8537347210 * (a0 * a0 + h * h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * snoise(p);
      p *= 2.02;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
    vec2 p = (vUv - 0.5) * aspect;

    float speed = 0.06 + uScroll * 0.09;
    float t = uTime * speed;

    vec2 mousePos = uMouse * 0.5 * aspect;
    float dist = length(p - mousePos);
    float ripple = sin(dist * 18.0 - uTime * 2.6) * exp(-dist * 3.8) * 0.04;

    vec2 warped = p * 1.45 + vec2(t * 0.6, -t * 0.4) + ripple;
    float n1 = fbm(warped);
    float n2 = fbm(warped + vec2(n1 * 0.8 + uScroll * 1.4, -n1 * 0.6));
    float field = clamp(n2 * 0.5 + 0.5, 0.0, 1.0);

    vec3 lightBase = vec3(0.980, 0.980, 0.988);
    vec3 lightLav = vec3(0.871, 0.863, 0.941);
    vec3 primaryIndigo = vec3(0.294, 0.310, 0.749);
    vec3 deepIndigo = vec3(0.180, 0.184, 0.561);
    vec3 darkNavy = vec3(0.078, 0.078, 0.227);

    vec3 scrollAccent = mix(primaryIndigo, vec3(0.38, 0.34, 0.85), sin(uScroll * 3.14159) * 0.5 + 0.5);

    vec3 lightCol = mix(lightBase, lightLav, smoothstep(0.24, 0.84, field) * (0.55 + uIntensity * 0.35));
    lightCol = mix(lightCol, scrollAccent, smoothstep(0.62, 1.0, field) * (0.14 + uIntensity * 0.28));

    vec3 darkCol = mix(darkNavy, deepIndigo, smoothstep(0.2, 0.85, field) * (0.52 + uIntensity * 0.4));
    darkCol = mix(darkCol, scrollAccent, smoothstep(0.55, 1.0, field) * (0.2 + uIntensity * 0.3));

    float glow = exp(-dist * 3.2) * (0.12 + uIntensity * 0.12) + abs(ripple) * 1.2;
    lightCol = mix(lightCol, primaryIndigo, clamp(glow, 0.0, 0.35));
    darkCol += scrollAccent * clamp(glow, 0.0, 0.55);

    gl_FragColor = vec4(mix(lightCol, darkCol, clamp(uDarkMode, 0.0, 1.0)), 1.0);
  }
`;

const WOBBLE_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vWobble;
  uniform float uTime;
  uniform float uSnap;
  void main() {
    vec3 pos = position;
    float amp = (1.0 - clamp(uSnap, 0.0, 1.0)) * 0.09;
    float wave = sin(pos.x * 3.4 + uTime * 2.2) * cos(pos.y * 2.9 - uTime * 1.7);
    pos += normal * wave * amp;
    vWobble = wave * amp;
    vNormal = normalize(normalMatrix * normal);
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WOBBLE_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vWobble;
  uniform vec3 uColor;
  uniform vec3 uAccent;
  uniform float uSnap;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 l = normalize(vec3(0.6, 0.85, 0.9));
    vec3 v = normalize(cameraPosition - vWorldPos);
    float diff = max(dot(n, l), 0.0);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 2.5);
    vec3 base = mix(uColor, uAccent, rim * 0.55 + abs(vWobble) * 1.8);
    vec3 col = base * (0.45 + diff * 0.65) + uAccent * rim * (0.28 + uSnap * 0.22);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const GLITCH_VERT = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uGlitch;
  void main() {
    vUv = uv;
    vec3 pos = position;
    float slice = floor(uv.y * 10.0);
    float jitter = sin(slice * 19.3 + uTime * 18.0) * cos(uTime * 11.0);
    float spike = step(0.72, fract(sin(slice * 91.7 + floor(uTime * 8.0)) * 43758.5453));
    pos.x += jitter * spike * 0.09 * uGlitch;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const GLITCH_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uTexture;
  uniform float uTime;
  uniform float uGlitch;
  float hash(float n) { return fract(sin(n) * 43758.5453123); }
  void main() {
    vec2 uv = vUv;
    float band = floor(uv.y * 16.0);
    float trigger = step(0.78, hash(band + floor(uTime * 7.5)));
    float offset = (hash(band * 3.1 + floor(uTime * 12.0)) - 0.5) * 0.14 * trigger * uGlitch;
    uv.x = clamp(uv.x + offset, 0.0, 1.0);
    float split = (0.008 + 0.022 * trigger) * uGlitch;
    float r = texture2D(uTexture, vec2(clamp(uv.x + split, 0.0, 1.0), uv.y)).r;
    float g = texture2D(uTexture, uv).g;
    float b = texture2D(uTexture, vec2(clamp(uv.x - split, 0.0, 1.0), uv.y)).b;
    float a = texture2D(uTexture, uv).a;
    float scanline = 0.94 + 0.06 * sin(uv.y * 180.0 + uTime * 20.0);
    if (a < 0.05) discard;
    gl_FragColor = vec4(vec3(r, g, b) * scanline, a);
  }
`;

const PARTICLES_VERT = /* glsl */ `
  attribute float aPhase;
  attribute float aScale;
  varying float vPhase;
  varying float vAlpha;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSize;
  uniform float uDrift;
  void main() {
    vPhase = aPhase;
    vec3 pos = position;
    pos.y += sin(uTime * 1.4 + aPhase * 6.2831) * 0.18 * uDrift;
    pos.x += cos(uTime * 1.1 + aPhase * 4.712) * 0.14 * uDrift;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    float pulse = 0.65 + 0.35 * sin(uTime * 2.8 + aPhase * 12.566);
    vAlpha = pulse;
    gl_PointSize = uSize * aScale * pulse * uPixelRatio * (1.0 / max(-mv.z, 0.6));
  }
`;

const PARTICLES_FRAG = /* glsl */ `
  precision highp float;
  varying float vPhase;
  varying float vAlpha;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    float radial = pow(1.0 - dist * 2.0, 1.8);
    vec3 col = mix(uColorA, uColorB, fract(vPhase));
    gl_FragColor = vec4(col, radial * vAlpha * uOpacity);
  }
`;

function createPuzzleShape(tabTop: number, tabRight: number, tabBottom: number, tabLeft: number) {
  const s = new THREE.Shape();
  const half = 0.62;
  const r = 0.14;
  s.moveTo(-half, -half);
  if (tabBottom !== 0) {
    s.lineTo(-r, -half);
    s.absarc(0, -half, r, Math.PI, tabBottom > 0 ? 0 : Math.PI * 2, tabBottom < 0);
  }
  s.lineTo(half, -half);
  if (tabRight !== 0) {
    s.lineTo(half, -r);
    s.absarc(half, 0, r, -Math.PI / 2, tabRight > 0 ? Math.PI / 2 : -Math.PI * 1.5, tabRight < 0);
  }
  s.lineTo(half, half);
  if (tabTop !== 0) {
    s.lineTo(r, half);
    s.absarc(0, half, r, 0, tabTop > 0 ? Math.PI : -Math.PI, tabTop < 0);
  }
  s.lineTo(-half, half);
  if (tabLeft !== 0) {
    s.lineTo(-half, r);
    s.absarc(-half, 0, r, Math.PI / 2, tabLeft > 0 ? Math.PI * 1.5 : -Math.PI / 2, tabLeft < 0);
  }
  s.closePath();
  return s;
}

function createConfigBlockTexture(label: string, ext: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1E1F4F';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(56, 48);
  ctx.lineTo(356, 48);
  ctx.lineTo(456, 148);
  ctx.lineTo(456, 464);
  ctx.lineTo(56, 464);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(356, 48);
  ctx.lineTo(356, 148);
  ctx.lineTo(456, 148);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = accent;
  ctx.font = 'bold 74px sans-serif';
  ctx.fillText(ext, 96, 210);
  ctx.fillStyle = 'rgba(250, 250, 252, 0.8)';
  ctx.font = '600 28px monospace';
  ctx.fillText(label, 96, 285);
  ctx.fillStyle = 'rgba(222, 220, 240, 0.35)';
  ctx.fillRect(96, 325, 280, 14);
  ctx.fillRect(96, 360, 210, 14);
  ctx.fillRect(96, 395, 250, 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function drawMonitorScreen(ctx: CanvasRenderingContext2D, stepIdx: number) {
  const titles = ['Define', 'Convert', 'Verify', 'Discover'];
  const descs = [
    'Create UA-format portable definition',
    'Translate to 45+ target platforms',
    'Doctor and trust checks ensure integrity',
    'Expose via versioned catalog',
  ];
  const cmds = [
    '$ kdesk init ./my-skill --type skill',
    '$ kdesk convert ./my-skill --to cursor',
    '$ kdesk trust ./my-skill   [SCORE 95/100]',
    '$ kdesk publish ./my-skill --version 1.0.0',
  ];

  ctx.fillStyle = '#14143A';
  ctx.fillRect(0, 0, 640, 400);
  ctx.fillStyle = '#2E2F8F';
  ctx.fillRect(0, 0, 640, 48);
  ['#FF6B6B', '#FFF3B0', '#7CE8A6'].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(28 + i * 24, 24, 7, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#DEDCF0';
  ctx.font = '600 18px monospace';
  ctx.fillText(`ua://kdesk-catalog/step-0${stepIdx + 1}`, 120, 30);

  ctx.fillStyle = '#4B4FBF';
  ctx.fillRect(40, 82, 130, 34);
  ctx.fillStyle = '#FAFAFC';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(`STEP 0${stepIdx + 1}`, 62, 105);

  ctx.fillStyle = '#FAFAFC';
  ctx.font = 'bold 48px sans-serif';
  ctx.fillText(titles[stepIdx] ?? titles[0], 40, 178);

  ctx.fillStyle = '#DEDCF0';
  ctx.font = '500 22px sans-serif';
  ctx.fillText(descs[stepIdx] ?? descs[0], 40, 224);

  ctx.fillStyle = 'rgba(75, 79, 191, 0.25)';
  ctx.strokeStyle = 'rgba(222, 220, 240, 0.4)';
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 258, 560, 108);
  ctx.fillRect(40, 258, 560, 108);

  ctx.fillStyle = '#FFF3B0';
  ctx.font = '600 20px monospace';
  ctx.fillText(cmds[stepIdx] ?? cmds[0], 56, 320);
}

function buildDonutArc(startAngle: number, angleLen: number, innerR: number, outerR: number) {
  const shape = new THREE.Shape();
  const end = startAngle + angleLen;
  shape.absarc(0, 0, outerR, startAngle, end, false);
  shape.lineTo(Math.cos(end) * innerR, Math.sin(end) * innerR);
  shape.absarc(0, 0, innerR, end, startAngle, true);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 40,
  });
  geo.translate(0, 0, -0.13);
  return geo;
}

export function PitchWebGLScene() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || /jsdom/i.test(navigator.userAgent)) return;

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 0, 5.4);

    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.25);
    dirLight.position.set(4, 6, 5);
    scene.add(dirLight);
    const ptLight = new THREE.PointLight(0x4b4fbf, 1.1);
    ptLight.position.set(-4, -2, 3);
    scene.add(ptLight);

    // 1. Background Shader Quad
    const bgUniforms = {
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uScroll: { value: 0 },
      uIntensity: { value: 0 },
      uDarkMode: { value: 0 },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    };
    const bgMat = new THREE.ShaderMaterial({
      vertexShader: BG_VERT,
      fragmentShader: BG_FRAG,
      uniforms: bgUniforms,
      depthWrite: false,
      depthTest: false,
    });
    const bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
    bgMesh.renderOrder = -10;
    bgMesh.frustumCulled = false;
    scene.add(bgMesh);

    // 2. Hero Extruded Puzzle Cluster (Wobble Shader)
    const heroGroup = new THREE.Group();
    scene.add(heroGroup);
    const puzzleSpecs = [
      { tabs: [0, 1, -1, 0] as [number, number, number, number], start: [-2.0, 1.25, -0.5], end: [-0.63, 0.63, 0], rot: [0.45, -0.55, 0.3], color: '#4B4FBF', accent: '#DEDCF0' },
      { tabs: [0, 0, 1, -1] as [number, number, number, number], start: [2.1, 1.1, 0.5], end: [0.63, 0.63, 0], rot: [-0.35, 0.6, -0.28], color: '#2E2F8F', accent: '#8D92FF' },
      { tabs: [1, -1, 0, 0] as [number, number, number, number], start: [-1.8, -1.15, 0.4], end: [-0.63, -0.63, 0], rot: [-0.5, -0.4, 0.42], color: '#3A3EB0', accent: '#FFF3B0' },
      { tabs: [-1, 0, 0, 1] as [number, number, number, number], start: [1.95, -1.25, -0.4], end: [0.63, -0.63, 0], rot: [0.4, 0.5, -0.35], color: '#5B5FD4', accent: '#DEDCF0' },
    ];
    const puzzleMeshes = puzzleSpecs.map((c) => {
      const geo = new THREE.ExtrudeGeometry(createPuzzleShape(...c.tabs), {
        depth: 0.24,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 3,
      });
      geo.center();
      const uniforms = {
        uTime: { value: 0 },
        uSnap: { value: 0 },
        uColor: { value: new THREE.Color(c.color) },
        uAccent: { value: new THREE.Color(c.accent) },
      };
      const mat = new THREE.ShaderMaterial({
        vertexShader: WOBBLE_VERT,
        fragmentShader: WOBBLE_FRAG,
        uniforms,
      });
      const mesh = new THREE.Mesh(geo, mat);
      heroGroup.add(mesh);
      return { ...c, mesh, uniforms };
    });

    // 3. Problem Glitch Config Blocks
    const problemGroup = new THREE.Group();
    scene.add(problemGroup);
    const blockSpecs = [
      { label: '{"agent":"v1"}', ext: '.JSON', accent: '#7D82FF', pos: [-2.3, 0.9, -0.4], rot: -0.18 },
      { label: 'skills: [lint]', ext: '.YAML', accent: '#FFF3B0', pos: [2.2, 0.95, 0.2], rot: 0.16 },
      { label: '[policy.rules]', ext: '.TOML', accent: '#DEDCF0', pos: [-2.0, -0.9, 0.3], rot: 0.14 },
      { label: '# SYSTEM.md', ext: '.MD', accent: '#9DA2FF', pos: [2.25, -0.85, -0.2], rot: -0.15 },
    ];
    const blockMeshes = blockSpecs.map((b) => {
      const tex = createConfigBlockTexture(b.label, b.ext, b.accent);
      const uniforms = {
        uTexture: { value: tex },
        uTime: { value: 0 },
        uGlitch: { value: 1 },
      };
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.35, 1.35, 1, 16),
        new THREE.ShaderMaterial({
          vertexShader: GLITCH_VERT,
          fragmentShader: GLITCH_FRAG,
          uniforms,
          transparent: true,
        })
      );
      problemGroup.add(mesh);
      return { ...b, mesh, uniforms };
    });

    // 4. Solution 3D Monitor + Sparkle Particles
    const monitorGroup = new THREE.Group();
    scene.add(monitorGroup);
    const monCanvas = document.createElement('canvas');
    monCanvas.width = 640;
    monCanvas.height = 400;
    const monCtx = monCanvas.getContext('2d')!;
    drawMonitorScreen(monCtx, 0);
    const monTex = new THREE.CanvasTexture(monCanvas);
    monTex.colorSpace = THREE.SRGBColorSpace;
    let lastMonStep = 0;

    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(2.9, 1.85, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x14143a, roughness: 0.45 })
    );
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(2.94, 1.89, 0.14)),
      new THREE.LineBasicMaterial({ color: 0x111111 })
    );
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.68, 1.66),
      new THREE.MeshBasicMaterial({ map: monTex })
    );
    screen.position.z = 0.065;
    const neck = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.52, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x2e2f8f })
    );
    neck.position.set(0, -1.16, -0.02);
    const baseStand = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.08, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x14143a })
    );
    baseStand.position.set(0, -1.44, 0.06);
    monitorGroup.add(bezel, edges, screen, neck, baseStand);

    const sparkleCount = window.innerWidth < 768 ? 60 : 140;
    const spPos = new Float32Array(sparkleCount * 3);
    const spPhase = new Float32Array(sparkleCount);
    const spScale = new Float32Array(sparkleCount);
    for (let i = 0; i < sparkleCount; i++) {
      spPos[i * 3] = (Math.random() - 0.5) * 4.2;
      spPos[i * 3 + 1] = (Math.random() - 0.5) * 2.8;
      spPos[i * 3 + 2] = (Math.random() - 0.5) * 1.8;
      spPhase[i] = Math.random();
      spScale[i] = 0.5 + Math.random() * 0.9;
    }
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    spGeo.setAttribute('aPhase', new THREE.BufferAttribute(spPhase, 1));
    spGeo.setAttribute('aScale', new THREE.BufferAttribute(spScale, 1));
    const spUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uSize: { value: 28 },
      uDrift: { value: 1 },
      uColorA: { value: new THREE.Color('#4B4FBF') },
      uColorB: { value: new THREE.Color('#DEDCF0') },
      uOpacity: { value: 0.85 },
    };
    const sparkles = new THREE.Points(
      spGeo,
      new THREE.ShaderMaterial({
        vertexShader: PARTICLES_VERT,
        fragmentShader: PARTICLES_FRAG,
        uniforms: spUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    monitorGroup.add(sparkles);

    // 5. Tech Instanced Data Packets
    const packetCount = window.innerWidth < 768 ? 16 : 32;
    const packets = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({
        color: 0x4b4fbf,
        emissive: 0x8f94ff,
        emissiveIntensity: 1.3,
        roughness: 0.25,
      }),
      packetCount
    );
    scene.add(packets);
    const dummy = new THREE.Object3D();

    // 6. Market Extruded Donut Chart
    const donutGroup = new THREE.Group();
    scene.add(donutGroup);
    const gap = 0.06;
    const totalA = Math.PI * 2 - gap * 2;
    const agentsMesh = new THREE.Mesh(
      buildDonutArc(Math.PI / 2, totalA * 0.4, 0.72, 1.18),
      new THREE.MeshStandardMaterial({ color: 0x4b4fbf, roughness: 0.3 })
    );
    const skillsMesh = new THREE.Mesh(
      buildDonutArc(Math.PI / 2 + totalA * 0.4 + gap, totalA * 0.6, 0.72, 1.18),
      new THREE.MeshStandardMaterial({ color: 0xdedcf0, roughness: 0.35 })
    );
    donutGroup.add(agentsMesh, skillsMesh);

    // 7. Roadmap 3D Rocket + Exhaust Particles
    const rocketGroup = new THREE.Group();
    scene.add(rocketGroup);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.65, 24), new THREE.MeshStandardMaterial({ color: 0x4b4fbf }));
    nose.position.y = 0.85;
    const rBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.85, 24), new THREE.MeshStandardMaterial({ color: 0xfafafc }));
    rBody.position.y = 0.12;
    const rWin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.1, 20),
      new THREE.MeshStandardMaterial({ color: 0x14143a, emissive: 0x4b4fbf, emissiveIntensity: 0.7 })
    );
    rWin.position.set(0, 0.25, 0.28);
    rocketGroup.add(nose, rBody, rWin);
    [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((a) => {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.28), new THREE.MeshStandardMaterial({ color: 0x2e2f8f }));
      fin.position.set(Math.sin(a) * 0.34, -0.22, Math.cos(a) * 0.34);
      fin.rotation.y = a;
      rocketGroup.add(fin);
    });

    const exCount = window.innerWidth < 768 ? 40 : 90;
    const exPos = new Float32Array(exCount * 3);
    const exPhase = new Float32Array(exCount);
    const exScale = new Float32Array(exCount);
    for (let i = 0; i < exCount; i++) {
      exPos[i * 3] = (Math.random() - 0.5) * 0.32;
      exPos[i * 3 + 1] = -0.8 - Math.random() * 1.3;
      exPos[i * 3 + 2] = (Math.random() - 0.5) * 0.32;
      exPhase[i] = Math.random();
      exScale[i] = 0.6 + Math.random() * 1.1;
    }
    const exGeo = new THREE.BufferGeometry();
    exGeo.setAttribute('position', new THREE.BufferAttribute(exPos, 3));
    exGeo.setAttribute('aPhase', new THREE.BufferAttribute(exPhase, 1));
    exGeo.setAttribute('aScale', new THREE.BufferAttribute(exScale, 1));
    const exUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uSize: { value: 36 },
      uDrift: { value: 1.6 },
      uColorA: { value: new THREE.Color('#FFF3B0') },
      uColorB: { value: new THREE.Color('#4B4FBF') },
      uOpacity: { value: 0.9 },
    };
    rocketGroup.add(
      new THREE.Points(
        exGeo,
        new THREE.ShaderMaterial({
          vertexShader: PARTICLES_VERT,
          fragmentShader: PARTICLES_FRAG,
          uniforms: exUniforms,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );

    const onResize = () => {
      if (!renderer) return;
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      bgUniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let last = performance.now();
    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      if (document.hidden || !renderer) return;

      const dt = reduced ? 0 : Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;
      const isMobile = window.innerWidth < 768;

      // Background shader
      bgUniforms.uTime.value += dt;
      bgUniforms.uMouse.value.x = THREE.MathUtils.lerp(bgUniforms.uMouse.value.x, shaderState.mouseX, 0.06);
      bgUniforms.uMouse.value.y = THREE.MathUtils.lerp(bgUniforms.uMouse.value.y, shaderState.mouseY, 0.06);
      bgUniforms.uScroll.value = THREE.MathUtils.lerp(bgUniforms.uScroll.value, shaderState.scrollProgress, 0.08);
      const targetInt = Math.min(1, shaderState.footerProgress * 1.15 + shaderState.roadmapProgress * 0.25);
      bgUniforms.uIntensity.value = THREE.MathUtils.lerp(bgUniforms.uIntensity.value, targetInt, 0.08);
      const inNavy =
        (shaderState.problemProgress > 0.05 && shaderState.problemProgress < 0.97) ||
        (shaderState.roadmapProgress > 0.06 && shaderState.roadmapProgress < 0.96) ||
        shaderState.footerProgress > 0.2
          ? 1
          : 0;
      bgUniforms.uDarkMode.value = THREE.MathUtils.lerp(bgUniforms.uDarkMode.value, inNavy, 0.08);

      // Hero Puzzle
      heroGroup.visible = shaderState.heroProgress < 0.98;
      if (heroGroup.visible) {
        const bx = isMobile ? 0 : 1.7;
        heroGroup.scale.setScalar(isMobile ? 0.65 : 1);
        heroGroup.position.x = THREE.MathUtils.lerp(heroGroup.position.x, bx + shaderState.mouseX * 0.25, 0.06);
        heroGroup.position.y = THREE.MathUtils.lerp(heroGroup.position.y, (isMobile ? -0.4 : 0.05) + shaderState.mouseY * 0.18, 0.06);
        heroGroup.rotation.y = THREE.MathUtils.lerp(heroGroup.rotation.y, shaderState.mouseX * 0.25 + Math.sin(t * 0.4) * 0.12, 0.05);
        heroGroup.rotation.x = THREE.MathUtils.lerp(heroGroup.rotation.x, -shaderState.mouseY * 0.14, 0.05);

        const p = THREE.MathUtils.clamp(shaderState.heroProgress * 1.35, 0, 1);
        puzzleMeshes.forEach((pc, idx) => {
          const snap = THREE.MathUtils.clamp((p - idx * 0.22) / 0.28, 0, 1);
          const eased = 1 - Math.pow(1 - snap, 3);
          const floatY = (1 - eased) * Math.sin(t * 1.1 + idx * 1.5) * 0.12;
          pc.mesh.position.set(
            THREE.MathUtils.lerp(pc.start[0], pc.end[0], eased),
            THREE.MathUtils.lerp(pc.start[1], pc.end[1], eased) + floatY,
            THREE.MathUtils.lerp(pc.start[2], pc.end[2], eased)
          );
          pc.mesh.rotation.set(
            THREE.MathUtils.lerp(pc.rot[0], 0, eased),
            THREE.MathUtils.lerp(pc.rot[1], 0, eased),
            THREE.MathUtils.lerp(pc.rot[2], 0, eased)
          );
          pc.uniforms.uTime.value += dt;
          pc.uniforms.uSnap.value = eased;
        });
      }

      // Problem Glitch Blocks
      problemGroup.visible = shaderState.problemProgress > 0.02 && shaderState.problemProgress < 0.98;
      if (problemGroup.visible) {
        const edge = Math.sin(THREE.MathUtils.clamp(shaderState.problemProgress, 0, 1) * Math.PI);
        blockMeshes.forEach((b, idx) => {
          const jx = reduced ? 0 : Math.sin(t * 9 + idx * 2.1) * 0.03;
          const jy = reduced ? 0 : Math.cos(t * 7.5 + idx * 1.7) * 0.03;
          b.mesh.position.set(b.pos[0] + jx + shaderState.mouseX * 0.15, b.pos[1] + jy + shaderState.mouseY * 0.12, b.pos[2]);
          b.mesh.rotation.z = b.rot + Math.sin(t * 2 + idx) * 0.04;
          b.mesh.scale.setScalar(0.85 + edge * 0.2);
          b.uniforms.uTime.value += dt;
          b.uniforms.uGlitch.value = reduced ? 0 : 0.75 + edge * 0.55;
        });
      }

      // Solution 3D Monitor + Sparkles
      monitorGroup.visible = shaderState.solutionProgress > 0.03 && shaderState.solutionProgress < 0.97;
      if (monitorGroup.visible) {
        const stepIdx = Math.min(3, Math.floor(THREE.MathUtils.clamp(shaderState.solutionProgress, 0, 0.999) * 4));
        if (stepIdx !== lastMonStep) {
          lastMonStep = stepIdx;
          drawMonitorScreen(monCtx, stepIdx);
          monTex.needsUpdate = true;
        }
        monitorGroup.scale.setScalar(isMobile ? 0.6 : 0.9);
        monitorGroup.position.x = THREE.MathUtils.lerp(monitorGroup.position.x, (isMobile ? 0 : 2.35) + shaderState.mouseX * 0.16, 0.06);
        monitorGroup.position.y = THREE.MathUtils.lerp(monitorGroup.position.y, -0.1 + Math.sin(t * 1.1) * 0.06 + shaderState.mouseY * 0.12, 0.06);
        monitorGroup.rotation.y = THREE.MathUtils.lerp(monitorGroup.rotation.y, -0.28 + shaderState.mouseX * 0.15, 0.06);
        spUniforms.uTime.value += dt;
      }

      // Tech Instanced Data Packets
      packets.visible = shaderState.techProgress > 0.03 && shaderState.techProgress < 0.97;
      if (packets.visible) {
        const scrollOff = shaderState.techProgress * 2.2;
        for (let i = 0; i < packetCount; i++) {
          const lane = (i % 3) - 1;
          const u = ((i / packetCount + scrollOff + t * 0.14) % 1 + 1) % 1;
          dummy.position.set(
            THREE.MathUtils.lerp(-4.6, 4.6, u),
            Math.sin(u * Math.PI * 3 + i) * 0.22 + lane * 0.24 - 0.15,
            -1.2 + Math.cos(u * 6 + i) * 0.25
          );
          dummy.scale.setScalar(0.055 + Math.sin(t * 3 + i) * 0.015);
          dummy.rotation.set(t + i, t * 0.7, 0);
          dummy.updateMatrix();
          packets.setMatrixAt(i, dummy.matrix);
        }
        packets.instanceMatrix.needsUpdate = true;
      }

      // Market Extruded Donut
      donutGroup.visible = shaderState.marketProgress > 0.04 && shaderState.marketProgress < 0.96;
      if (donutGroup.visible) {
        const sweep = THREE.MathUtils.clamp(shaderState.marketProgress * 1.45, 0.08, 1);
        donutGroup.position.set((isMobile ? 0 : -2.1) + shaderState.mouseX * 0.14, shaderState.mouseY * 0.12 + Math.sin(t * 1.2) * 0.05, -0.4);
        donutGroup.rotation.y = shaderState.mouseX * 0.28 + (1 - sweep) * 1.2;
        donutGroup.rotation.x = -shaderState.mouseY * 0.18 + 0.15;
        donutGroup.scale.setScalar((isMobile ? 0.45 : 0.65) + sweep * 0.35);
        agentsMesh.rotation.z = (1 - sweep) * -1.4;
        skillsMesh.rotation.z = (1 - sweep) * 1.1;
      }

      // Roadmap 3D Rocket + Exhaust + Velocity Shake
      rocketGroup.visible = shaderState.roadmapProgress > 0.02 && shaderState.roadmapProgress < 0.98;
      if (rocketGroup.visible) {
        exUniforms.uTime.value += dt * 2.4;
        const p = THREE.MathUtils.clamp(shaderState.roadmapProgress, 0, 1);
        const shakeAmp = reduced ? 0 : Math.min(0.06, Math.abs(shaderState.velocity) * 0.0025);
        rocketGroup.scale.setScalar(isMobile ? 0.55 : 0.78);
        rocketGroup.position.set(
          (isMobile ? 0.9 : -2.35) + shaderState.mouseX * 0.15 + Math.sin(t * 42) * shakeAmp,
          THREE.MathUtils.lerp(-1.55, 1.65, p) + Math.cos(t * 37) * shakeAmp,
          -0.5
        );
        rocketGroup.rotation.z = -0.18 + Math.sin(t * 1.5) * 0.04;
        rocketGroup.rotation.y = t * 0.45;
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer?.dispose();
      renderer?.domElement.remove();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-screen w-screen"
    />
  );
}
