'use client';

import { useEffect, useState } from 'react';

const GRAIN_TILE_PX = 256;

function buildCrispGrainTile(): { dataUrl: string; cssSize: number } | null {
  if (typeof document === 'undefined') return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = document.createElement('canvas');
  canvas.width = GRAIN_TILE_PX;
  canvas.height = GRAIN_TILE_PX;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(GRAIN_TILE_PX, GRAIN_TILE_PX);
  const data = img.data;
  const totalPixels = GRAIN_TILE_PX * GRAIN_TILE_PX;

  // Use cryptographic random bytes in chunks (getRandomValues limit is 65536 bytes)
  const rand = new Uint8Array(totalPixels);
  const chunkSize = 65536;
  for (let offset = 0; offset < totalPixels; offset += chunkSize) {
    const slice = rand.subarray(offset, Math.min(offset + chunkSize, totalPixels));
    window.crypto.getRandomValues(slice);
  }

  for (let i = 0; i < totalPixels; i++) {
    const r = rand[i];
    // Centered subtle monochrome dither + fine film grain without dark-channel crushing
    const idx = i * 4;
    const lum = r > 127 ? 245 : 18;
    const alpha = Math.round((Math.abs(r - 127.5) / 127.5) * 11);
    data[idx] = lum;
    data[idx + 1] = lum;
    data[idx + 2] = lum + (r > 127 ? 0 : 4);
    data[idx + 3] = alpha;
  }

  ctx.putImageData(img, 0, 0);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    cssSize: Math.round(GRAIN_TILE_PX / dpr),
  };
}

export default function AuroraNoiseBackdrop() {
  const [grain, setGrain] = useState<{ dataUrl: string; cssSize: number } | null>(null);

  useEffect(() => {
    setGrain(buildCrispGrainTile());
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Native-resolution Gaussian radial aurora pools (no CSS blur mipmap blocking) */}
      <div
        className="aurora-pool-violet will-change-transform absolute -top-[24%] -left-[18%] h-[78vw] w-[78vw] max-h-[1120px] max-w-[1120px] rounded-full opacity-60"
        style={{
          background:
            'radial-gradient(circle at 46% 46%, rgba(46, 26, 71, 0.72) 0%, rgba(46, 26, 71, 0.52) 18%, rgba(46, 26, 71, 0.30) 36%, rgba(46, 26, 71, 0.14) 52%, rgba(46, 26, 71, 0.04) 66%, transparent 76%)',
        }}
      />
      <div
        className="aurora-pool-copper will-change-transform absolute top-[14%] -right-[20%] h-[70vw] w-[70vw] max-h-[980px] max-w-[980px] rounded-full opacity-45"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(184, 122, 90, 0.34) 0%, rgba(140, 86, 82, 0.22) 18%, rgba(74, 42, 76, 0.15) 36%, rgba(46, 26, 71, 0.07) 54%, rgba(46, 26, 71, 0.02) 66%, transparent 76%)',
        }}
      />
      <div
        className="aurora-pool-violet will-change-transform absolute -bottom-[28%] left-[12%] h-[74vw] w-[74vw] max-h-[1040px] max-w-[1040px] rounded-full opacity-50"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(46, 26, 71, 0.62) 0%, rgba(62, 34, 74, 0.40) 20%, rgba(110, 68, 82, 0.16) 40%, rgba(46, 26, 71, 0.06) 56%, rgba(46, 26, 71, 0.015) 68%, transparent 78%)',
        }}
      />

      {/* Crisp 1:1 physical-pixel dithered film grain (eliminates 8-bit gradient banding) */}
      {grain && (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `url(${grain.dataUrl})`,
            backgroundRepeat: 'repeat',
            backgroundSize: `${grain.cssSize}px ${grain.cssSize}px`,
            imageRendering: 'pixelated',
          }}
        />
      )}
    </div>
  );
}
