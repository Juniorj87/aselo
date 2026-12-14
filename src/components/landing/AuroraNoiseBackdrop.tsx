'use client';

export default function AuroraNoiseBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Slow-moving blurred aurora pools: Deep Violet & Muted Copper */}
      <div
        className="aurora-pool-violet absolute -top-[18%] -left-[12%] h-[62vw] w-[62vw] max-h-[880px] max-w-[880px] rounded-full opacity-55 blur-[130px]"
        style={{
          background:
            'radial-gradient(circle at 45% 45%, rgba(46, 26, 71, 0.9) 0%, rgba(46, 26, 71, 0.32) 48%, transparent 75%)',
        }}
      />
      <div
        className="aurora-pool-copper absolute top-[22%] -right-[16%] h-[54vw] w-[54vw] max-h-[760px] max-w-[760px] rounded-full opacity-35 blur-[140px]"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(184, 122, 90, 0.55) 0%, rgba(46, 26, 71, 0.25) 52%, transparent 78%)',
        }}
      />
      <div
        className="aurora-pool-violet absolute -bottom-[22%] left-[18%] h-[58vw] w-[58vw] max-h-[820px] max-w-[820px] rounded-full opacity-40 blur-[150px]"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(46, 26, 71, 0.78) 0%, rgba(184, 122, 90, 0.18) 55%, transparent 78%)',
        }}
      />

      {/* Tactile Grain / Noise Overlay */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.055] mix-blend-overlay"
        xmlns="http://www.w3.org/2000/svg"
      >
        <filter id="quantum-ledger-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#quantum-ledger-grain)" />
      </svg>
    </div>
  );
}
