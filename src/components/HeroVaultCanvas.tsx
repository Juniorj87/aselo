import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CORE_POOL_SHORT } from '../lib/aselo-market';

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uInspect;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  varying float vDisplacement;

  // Compact 3D harmonic wave displacement for liquid-metal / crystal refraction
  float surfaceWave(vec3 p, float t) {
    float w1 = sin(p.x * 3.1 + t * 1.15) * cos(p.y * 2.7 - t * 0.9);
    float w2 = sin(p.z * 3.6 - t * 1.35) * cos(p.x * 2.2 + t * 0.7);
    return (w1 + w2) * 0.5;
  }

  void main() {
    float wave = surfaceWave(position, uTime);
    float amp = mix(0.045, 0.11, uInspect);
    vec3 displaced = position + normal * (wave * amp);

    // Subtle pointer magnetic pull
    displaced.x += uPointer.x * 0.04 * (1.0 - abs(normal.z));
    displaced.y += uPointer.y * 0.04 * (1.0 - abs(normal.z));

    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(cameraPosition - worldPosition.xyz);
    vDisplacement = wave;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uInspect;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  varying float vDisplacement;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewDir);

    // Dynamic key light tracking pointer + rim light
    vec3 lightPos = normalize(vec3(1.8 + uPointer.x * 1.6, 1.6 + uPointer.y * 1.4, 2.4));
    vec3 rimLight = normalize(vec3(-2.0, -1.2, 1.0));

    float NdotV = max(dot(N, V), 0.0);
    float fresnel = pow(1.0 - NdotV, 3.2);

    // Specular highlights (liquid titanium / obsidian glass)
    vec3 H1 = normalize(lightPos + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 48.0);

    vec3 H2 = normalize(rimLight + V);
    float spec2 = pow(max(dot(N, H2), 0.0), 24.0);

    // Chromatic dispersion across Fresnel edge: cobalt -> ice cyan -> platinum
    vec3 voidBase = vec3(0.032, 0.038, 0.055);
    vec3 obsidianMid = vec3(0.075, 0.095, 0.145);
    vec3 cobalt = vec3(0.231, 0.510, 0.965);
    vec3 iceCyan = vec3(0.380, 0.810, 0.980);
    vec3 platinum = vec3(0.949, 0.957, 0.973);

    float band = 0.5 + 0.5 * sin(vDisplacement * 4.5 + uTime * 0.8 + N.y * 3.0);
    vec3 refractTint = mix(cobalt, iceCyan, band);

    vec3 color = mix(voidBase, obsidianMid, max(dot(N, lightPos), 0.0) * 0.65);
    color = mix(color, refractTint, fresnel * (0.72 + uInspect * 0.28));
    color += platinum * spec1 * 0.85;
    color += cobalt * spec2 * 0.45;

    // Subtle internal caustic scanline when inspecting (long-press / toggle)
    float scan = smoothstep(0.92, 1.0, sin(vWorldPos.y * 16.0 - uTime * 3.2));
    color += iceCyan * scan * uInspect * 0.35;

    float alpha = mix(0.94, 0.99, fresnel);
    gl_FragColor = vec4(color, alpha);
  }
`;

export function HeroVaultCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inspecting, setInspecting] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [webglReady, setWebglReady] = useState(true);

  const inspectingRef = useRef(false);
  const pointerRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0, rotX: 0.25, rotY: -0.35 });
  const holdTimerRef = useRef<number | null>(null);

  useEffect(() => {
    inspectingRef.current = inspecting;
  }, [inspecting]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglReady(false);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    camera.position.set(0, 0, 5.85);

    const uniforms = {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uInspect: { value: 0 },
    };

    // Primary refractive architectural torus-knot
    const knotGeom = new THREE.TorusKnotGeometry(1.08, 0.31, 220, 40, 2, 3);
    const knotMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      transparent: true,
    });
    const knotMesh = new THREE.Mesh(knotGeom, knotMat);
    scene.add(knotMesh);

    // Precision outer wireframe orbital ring
    const ringGeom = new THREE.TorusGeometry(1.78, 0.008, 12, 120);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.28,
    });
    const ringMesh = new THREE.Mesh(ringGeom, ringMat);
    ringMesh.rotation.x = Math.PI * 0.38;
    ringMesh.rotation.y = Math.PI * 0.14;
    scene.add(ringMesh);

    // Secondary hairline latitude ring
    const ring2Geom = new THREE.TorusGeometry(1.96, 0.005, 8, 120);
    const ring2Mat = new THREE.MeshBasicMaterial({
      color: 0xf2f4f8,
      transparent: true,
      opacity: 0.12,
    });
    const ring2Mesh = new THREE.Mesh(ring2Geom, ring2Mat);
    ring2Mesh.rotation.x = -Math.PI * 0.28;
    ring2Mesh.rotation.z = Math.PI * 0.22;
    scene.add(ring2Mesh);

    const resize = () => {
      const width = container.clientWidth || 440;
      const height = container.clientHeight || 440;
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();

    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      const elapsed = clock.getElapsedTime();
      const targetInspect = inspectingRef.current ? 1 : 0;
      uniforms.uInspect.value += (targetInspect - uniforms.uInspect.value) * 0.08;
      uniforms.uPointer.value.x += (pointerRef.current.x - uniforms.uPointer.value.x) * 0.08;
      uniforms.uPointer.value.y += (pointerRef.current.y - uniforms.uPointer.value.y) * 0.08;

      if (!reducedMotion) {
        uniforms.uTime.value = elapsed;
        if (!dragRef.current.active) {
          dragRef.current.rotY += 0.0028 + uniforms.uInspect.value * 0.003;
        }
      }

      knotMesh.rotation.x += (dragRef.current.rotX - knotMesh.rotation.x) * 0.09;
      knotMesh.rotation.y += (dragRef.current.rotY - knotMesh.rotation.y) * 0.09;

      ringMesh.rotation.z = elapsed * (reducedMotion ? 0 : 0.12);
      ring2Mesh.rotation.y = -elapsed * (reducedMotion ? 0 : 0.08);

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };
    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      knotGeom.dispose();
      knotMat.dispose();
      ringGeom.dispose();
      ringMat.dispose();
      ring2Geom.dispose();
      ring2Mat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const clearHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldProgress(0);
  };

  const startHold = () => {
    clearHold();
    const started = performance.now();
    holdTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((performance.now() - started) / 480) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        clearHold();
        setInspecting((prev) => !prev);
      }
    }, 16);
  };

  return (
    <div
      className="group relative mx-auto aspect-square w-full max-w-[520px] select-none"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        pointerRef.current.y = -((e.clientY - rect.top) / rect.height - 0.5) * 2;
        if (dragRef.current.active) {
          const dx = e.clientX - dragRef.current.lastX;
          const dy = e.clientY - dragRef.current.lastY;
          dragRef.current.rotY += dx * 0.008;
          dragRef.current.rotX += dy * 0.008;
          dragRef.current.lastX = e.clientX;
          dragRef.current.lastY = e.clientY;
        }
      }}
      onPointerDown={(e) => {
        dragRef.current.active = true;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        startHold();
      }}
      onPointerUp={() => {
        dragRef.current.active = false;
        clearHold();
      }}
      onPointerLeave={() => {
        dragRef.current.active = false;
        pointerRef.current = { x: 0, y: 0 };
        clearHold();
      }}
    >
      {/* Subtle radial cobalt backplate */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[12%] rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.16)_0%,rgba(6,7,10,0)_70%)] blur-xl transition-opacity duration-500 group-hover:opacity-100"
      />

      {webglReady ? (
        <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      ) : (
        <div className="flex h-full w-full items-center justify-center rounded-full border border-white/10 bg-[#0b0d12]">
          <span className="swiss-label text-[#8a93a6]">ASELO · ASE POOL</span>
        </div>
      )}

      {/* Long-press / inspect telemetry pill */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-center gap-2">
        {holdProgress > 0 && (
          <div className="h-0.5 w-28 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-[#3b82f6] transition-none"
              style={{ width: `${holdProgress}%` }}
            />
          </div>
        )}

        <button
          type="button"
          onClick={() => setInspecting((prev) => !prev)}
          className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/12 bg-[#0b0d12]/85 px-3.5 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#9aa3b2] backdrop-blur-md transition-colors hover:border-[#3b82f6]/50 hover:text-[#f2f4f8]"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full transition-colors ${
              inspecting ? 'bg-[#38bdf8]' : 'bg-[#3b82f6]'
            }`}
          />
          {inspecting ? 'State: Verifiable On-Chain' : 'Drag to rotate · Hold to inspect'}
        </button>
      </div>

      {/* Cryptographic telemetry overlay revealed on hold / inspect */}
      {inspecting && (
        <div className="pointer-events-none absolute left-4 right-4 top-6 rounded-xl border border-[#3b82f6]/35 bg-[#06070a]/88 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#60a5fa]">
              Live Testnet Telemetry
            </span>
            <span className="font-mono text-[10px] text-[#8a93a6]">Chain 1423</span>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-3 font-mono text-[11px]">
            <div>
              <span className="block text-[9.5px] uppercase tracking-[0.12em] text-[#8a93a6]">
                Core Pool
              </span>
              <span className="text-[#f2f4f8]">{CORE_POOL_SHORT}</span>
            </div>
            <div>
              <span className="block text-[9.5px] uppercase tracking-[0.12em] text-[#8a93a6]">
                Signatures
              </span>
              <span className="text-[#f2f4f8]">ML-DSA-65</span>
            </div>
            <div>
              <span className="block text-[9.5px] uppercase tracking-[0.12em] text-[#8a93a6]">
                Reserve Split
              </span>
              <span className="text-[#f2f4f8]">90% Lenders / 10%</span>
            </div>
            <div>
              <span className="block text-[9.5px] uppercase tracking-[0.12em] text-[#8a93a6]">
                Slot Finality
              </span>
              <span className="text-[#f2f4f8]">2.0s Deterministic</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
