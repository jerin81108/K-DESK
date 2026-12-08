import { useEffect, useRef } from 'react';
import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uScroll;
  uniform float uDarkMix;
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
    for (int i = 0; i < 3; i++) {
      v += a * snoise(p);
      p *= 2.02;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
    vec2 p = (vUv - 0.5) * aspect;

    float speed = 0.07 + uScroll * 0.08;
    float t = uTime * speed;

    vec2 mousePos = uMouse * 0.5 * aspect;
    float dist = length(p - mousePos);
    float ripple = sin(dist * 16.0 - uTime * 2.4) * exp(-dist * 3.8) * 0.04;

    vec2 warped = p * 1.4 + vec2(t * 0.6, -t * 0.45) + ripple;
    float n1 = fbm(warped);
    float n2 = fbm(warped + vec2(n1 * 0.8 + uScroll * 1.2, -n1 * 0.6));
    float field = clamp(n2 * 0.5 + 0.5, 0.0, 1.0);

    vec3 offWhite = vec3(0.980, 0.980, 0.988);   // #FAFAFC
    vec3 lavender = vec3(0.871, 0.863, 0.941);   // #DEDCF0
    vec3 indigo   = vec3(0.294, 0.310, 0.749);   // #4B4FBF
    vec3 navy     = vec3(0.078, 0.078, 0.227);   // #14143A
    vec3 deep     = vec3(0.180, 0.184, 0.561);   // #2E2F8F

    vec3 lightCol = mix(offWhite, lavender, smoothstep(0.22, 0.82, field) * 0.72);
    lightCol = mix(lightCol, indigo, smoothstep(0.60, 1.0, field) * 0.18);
    float mouseGlow = exp(-dist * 3.0) * 0.22 + abs(ripple) * 1.4;
    lightCol = mix(lightCol, indigo, clamp(mouseGlow, 0.0, 0.35));

    vec3 darkCol = mix(navy, deep, smoothstep(0.22, 0.85, field) * 0.65);
    darkCol += indigo * clamp(mouseGlow, 0.0, 0.5) * 1.1;

    gl_FragColor = vec4(mix(lightCol, darkCol, clamp(uDarkMix, 0.0, 1.0)), 1.0);
  }
`;

export const shaderState = {
  scrollProgress: 0,
  velocity: 0,
  darkMix: 0,
  intensity: 0,
  mouseX: 0,
  mouseY: 0,
  heroProgress: 0,
  problemProgress: 0,
  solutionProgress: 0,
  techProgress: 0,
  marketProgress: 0,
  roadmapProgress: 0,
  footerProgress: 0,
  isPitchRoute: false,
  scrollToTop: () => {
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  },
};

export function ShaderBackdrop() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || /jsdom/i.test(navigator.userAgent)) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      // jsdom or headless without WebGL falls back cleanly to CSS #FAFAFC
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const uniforms = {
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uScroll: { value: 0 },
      uDarkMix: { value: 0 },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    };

    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        uniforms,
        depthWrite: false,
        depthTest: false,
      })
    );
    scene.add(mesh);

    const onResize = () => {
      if (!renderer) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
    };

    const onPointerMove = (e: PointerEvent) => {
      shaderState.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
      shaderState.mouseY = -((e.clientY / window.innerHeight) * 2 - 1);
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      if (document.hidden || !renderer) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      uniforms.uTime.value += dt;
      uniforms.uMouse.value.x += (shaderState.mouseX - uniforms.uMouse.value.x) * 0.07;
      uniforms.uMouse.value.y += (shaderState.mouseY - uniforms.uMouse.value.y) * 0.07;
      uniforms.uScroll.value += (shaderState.scrollProgress - uniforms.uScroll.value) * 0.08;
      uniforms.uDarkMix.value += (shaderState.darkMix - uniforms.uDarkMix.value) * 0.08;

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      renderer?.dispose();
      renderer?.domElement.remove();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}
