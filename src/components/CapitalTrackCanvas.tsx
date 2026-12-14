import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface CapitalTrackCanvasProps {
  activeStation: number | null;
}

function createTrackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0d111a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle longitudinal lane lines
    ctx.strokeStyle = 'rgba(242, 244, 248, 0.12)';
    ctx.lineWidth = 2;
    for (const x of [32, 88, 128, 168, 224]) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }

    // Crisp cross-segments like a precision conveyor/rail
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.24)';
    ctx.lineWidth = 2;
    for (let y = 0; y < canvas.height; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Edge shading
    const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
    grad.addColorStop(0, 'rgba(6, 7, 10, 0.72)');
    grad.addColorStop(0.14, 'rgba(6, 7, 10, 0)');
    grad.addColorStop(0.86, 'rgba(6, 7, 10, 0)');
    grad.addColorStop(1, 'rgba(6, 7, 10, 0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 14);
  texture.anisotropy = 4;
  return texture;
}

function buildRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  halfWidth: number,
  thickness: number
): THREE.BufferGeometry {
  const points = curve.getSpacedPoints(segments);
  const tangents = points.map((_, i) => curve.getTangentAt(i / segments).normalize());
  const worldUp = new THREE.Vector3(0, 1, 0);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const p = points[i];
    const t = tangents[i];
    const binormal = new THREE.Vector3().crossVectors(t, worldUp).normalize();
    const normal = new THREE.Vector3().crossVectors(binormal, t).normalize();

    // Gentle banking proportional to curvature
    const bank = Math.sin((i / segments) * Math.PI * 2) * 0.18;
    const bankedRight = binormal.clone().applyAxisAngle(t, bank);
    const bankedUp = normal.clone().applyAxisAngle(t, bank);

    const leftTop = p.clone().addScaledVector(bankedRight, -halfWidth).addScaledVector(bankedUp, thickness * 0.5);
    const rightTop = p.clone().addScaledVector(bankedRight, halfWidth).addScaledVector(bankedUp, thickness * 0.5);
    const leftBot = p.clone().addScaledVector(bankedRight, -halfWidth).addScaledVector(bankedUp, -thickness * 0.5);
    const rightBot = p.clone().addScaledVector(bankedRight, halfWidth).addScaledVector(bankedUp, -thickness * 0.5);

    positions.push(
      leftTop.x, leftTop.y, leftTop.z,
      rightTop.x, rightTop.y, rightTop.z,
      leftBot.x, leftBot.y, leftBot.z,
      rightBot.x, rightBot.y, rightBot.z
    );

    const v = i / segments;
    uvs.push(0, v, 1, v, 0, v, 1, v);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;

    // Top face
    indices.push(a, a + 1, b, a + 1, b + 1, b);
    // Bottom face
    indices.push(a + 2, b + 2, a + 3, a + 3, b + 2, b + 3);
    // Left side
    indices.push(a, b, a + 2, b, b + 2, a + 2);
    // Right side
    indices.push(a + 1, a + 3, b + 1, b + 1, a + 3, b + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createCoinMesh(bodyHex: number, accentHex: number): THREE.Group {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    roughness: 0.32,
    metalness: 0.25,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.25,
    metalness: 0.35,
  });

  // Main disc (oriented so its rolling axis is Z)
  const discGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.14, 48);
  discGeo.rotateX(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, bodyMat);
  disc.castShadow = true;
  group.add(disc);

  // Outer bevel rim
  const rimGeo = new THREE.TorusGeometry(0.44, 0.045, 16, 48);
  const rim = new THREE.Mesh(rimGeo, accentMat);
  group.add(rim);

  // VEYRA orbital emblem on both faces
  for (const side of [-1, 1]) {
    const ringGeo = new THREE.TorusGeometry(0.2, 0.024, 12, 36);
    const ring = new THREE.Mesh(ringGeo, accentMat);
    ring.position.z = side * 0.074;
    group.add(ring);

    const dotGeo = new THREE.SphereGeometry(0.055, 16, 16);
    const dot = new THREE.Mesh(dotGeo, accentMat);
    dot.position.set(0.16, 0.16, side * 0.076);
    group.add(dot);
  }

  return group;
}

export function CapitalTrackCanvas({ activeStation }: CapitalTrackCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stationRef = useRef<number | null>(activeStation);

  useEffect(() => {
    stationRef.current = activeStation;
  }, [activeStation]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const width = container.clientWidth || 900;
    const height = container.clientHeight || 220;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 100);
    camera.position.set(0, 2.35, 9.2);
    camera.lookAt(0, -0.1, 0);

    // Studio lighting tuned to The Blackout obsidian & cobalt palette
    const ambient = new THREE.AmbientLight(0xf2f4f8, 0.9);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
    keyLight.position.set(4, 7, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 1.4);
    rimLight.position.set(-6, 3, -4);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0x3b82f6, 0.85);
    fillLight.position.set(2, -3, 4);
    scene.add(fillLight);

    const root = new THREE.Group();
    scene.add(root);

    // Sweeping 3D curve across the section
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-6.2, 0.65, -0.6),
      new THREE.Vector3(-3.4, -0.45, 0.55),
      new THREE.Vector3(-0.3, 0.25, 0.9),
      new THREE.Vector3(2.8, -0.5, 0.15),
      new THREE.Vector3(6.2, 0.8, -0.7),
    ]);

    const trackTexture = createTrackTexture();
    const ribbonGeo = buildRibbonGeometry(curve, 140, 0.62, 0.08);
    const ribbonMat = new THREE.MeshStandardMaterial({
      map: trackTexture,
      roughness: 0.45,
      metalness: 0.18,
    });
    const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
    root.add(ribbon);

    // Brushed titanium side rails
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      roughness: 0.28,
      metalness: 0.72,
    });

    const leftRailPoints: THREE.Vector3[] = [];
    const rightRailPoints: THREE.Vector3[] = [];
    const railSamples = 100;
    const worldUp = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i <= railSamples; i++) {
      const u = i / railSamples;
      const p = curve.getPointAt(u);
      const t = curve.getTangentAt(u).normalize();
      const binormal = new THREE.Vector3().crossVectors(t, worldUp).normalize();
      const normal = new THREE.Vector3().crossVectors(binormal, t).normalize();
      const bank = Math.sin(u * Math.PI * 2) * 0.18;
      const bankedRight = binormal.clone().applyAxisAngle(t, bank);
      const bankedUp = normal.clone().applyAxisAngle(t, bank);

      leftRailPoints.push(
        p.clone().addScaledVector(bankedRight, -0.62).addScaledVector(bankedUp, 0.055)
      );
      rightRailPoints.push(
        p.clone().addScaledVector(bankedRight, 0.62).addScaledVector(bankedUp, 0.055)
      );
    }

    const leftRailGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(leftRailPoints),
      100,
      0.028,
      8,
      false
    );
    const rightRailGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(rightRailPoints),
      100,
      0.028,
      8,
      false
    );
    root.add(new THREE.Mesh(leftRailGeo, railMat));
    root.add(new THREE.Mesh(rightRailGeo, railMat));

    // Three ASE coins rolling along the track
    const coins = [
      { mesh: createCoinMesh(0x141923, 0xf2f4f8), offset: 0.16, speed: 0.068 },
      { mesh: createCoinMesh(0x2563eb, 0xf2f4f8), offset: 0.5, speed: 0.068 },
      { mesh: createCoinMesh(0xf2f4f8, 0x06070a), offset: 0.82, speed: 0.068 },
    ];
    for (const c of coins) {
      root.add(c.mesh);
    }

    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointer.targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointer.targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    const onPointerLeave = () => {
      pointer.targetX = 0;
      pointer.targetY = 0;
    };
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerleave', onPointerLeave);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 900;
      const h = container.clientHeight || 220;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    const placeCoins = (elapsed: number) => {
      const curveLength = curve.getLength();
      const coinRadius = 0.46;

      coins.forEach((c) => {
        const u = (c.offset + elapsed * c.speed) % 1;
        const pos = curve.getPointAt(u);
        const tangent = curve.getTangentAt(u).normalize();
        const binormal = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
        const normal = new THREE.Vector3().crossVectors(binormal, tangent).normalize();
        const bank = Math.sin(u * Math.PI * 2) * 0.18;
        const bankedUp = normal.clone().applyAxisAngle(tangent, bank);
        const bankedRight = binormal.clone().applyAxisAngle(tangent, bank);

        // Sit coin on top of the ribbon
        c.mesh.position.copy(pos).addScaledVector(bankedUp, 0.48);

        // Orient coin so its rim aligns with the track direction
        const basis = new THREE.Matrix4().makeBasis(tangent, bankedUp, bankedRight);
        c.mesh.quaternion.setFromRotationMatrix(basis);

        // Spin around its local Z axis proportionally to distance rolled
        const rollAngle = -(u * curveLength) / coinRadius;
        c.mesh.rotateZ(rollAngle);
      });
    };

    let rafId = 0;
    const clock = new THREE.Clock();

    const renderFrame = () => {
      const elapsed = prefersReducedMotion ? 0 : clock.getElapsedTime();

      pointer.x += (pointer.targetX - pointer.x) * 0.06;
      pointer.y += (pointer.targetY - pointer.y) * 0.06;

      const stationTarget =
        stationRef.current === null ? 0 : (stationRef.current - 1) * 0.45;

      root.rotation.y += (pointer.x * 0.08 - stationTarget * 0.06 - root.rotation.y) * 0.06;
      root.rotation.x += (pointer.y * 0.05 - root.rotation.x) * 0.06;

      placeCoins(elapsed);
      renderer.render(scene, camera);

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(() => {
          if (isVisible) {
            renderFrame();
          } else {
            // Re-check gently when offscreen
            rafId = requestAnimationFrame(renderFrame);
          }
        });
      }
    };

    renderFrame();

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);

      ribbonGeo.dispose();
      ribbonMat.dispose();
      trackTexture.dispose();
      leftRailGeo.dispose();
      rightRailGeo.dispose();
      railMat.dispose();

      coins.forEach((c) => {
        c.mesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => m.dispose());
            } else {
              obj.material.dispose();
            }
          }
        });
      });

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative h-[180px] w-full cursor-grab active:cursor-grabbing sm:h-[220px] lg:h-[250px]"
    />
  );
}
