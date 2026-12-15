import { useState } from 'react';
import { Check, Copy, FileCode2, ShieldCheck } from 'lucide-react';
import { ActionButton } from './ui/ActionButton';
import { HeroVaultCanvas } from './HeroVaultCanvas';
import { PROTOCOL_ADDRESSES } from '../lib/protocolConfig';

interface HeroSectionProps {
  onOpenModal: (context: string) => void;
}

const CORE_ADDRESS = PROTOCOL_ADDRESSES.pool;
const CORE_SHORT =
  CORE_ADDRESS.length > 14
    ? `${CORE_ADDRESS.slice(0, 8)}...${CORE_ADDRESS.slice(-4)}`
    : CORE_ADDRESS;

const TRUST_RAIL = [
  {
    label: 'Core Pool · Chain 1423',
    value: CORE_SHORT || 'Not set',
    meta: 'Deployed on Asentum Testnet',
    copyable: true,
  },
  {
    label: 'Cryptographic Layer',
    value: 'ML-DSA-65',
    meta: 'NIST FIPS 204 post-quantum',
  },
  {
    label: 'Execution Sandbox',
    value: 'Zero Reentrancy',
    meta: 'Deterministic on-chain JS',
  },
  {
    label: 'Verification Status',
    value: '47 / 47 Checks',
    meta: 'Risk-model suite · Pre-audit',
  },
];

export function HeroSection({ onOpenModal }: HeroSectionProps) {
  const [copied, setCopied] = useState(false);

  const copyCoreAddress = () => {
    navigator.clipboard?.writeText(CORE_ADDRESS).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section
      id="top"
      className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#06070a] pb-0 pt-24 sm:pt-28 lg:pt-32"
    >
      {/* Blackout atmosphere: auroral cobalt glow + fine grain */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="blackout-aurora absolute inset-0" />
        <div className="blackout-grain absolute inset-0 opacity-75" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#06070a] to-transparent" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1240px] flex-1 px-5 sm:px-6 lg:px-8">
        <div className="rise flex flex-wrap items-center gap-3" style={{ animationDelay: '0.04s' }}>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#0b0d12] px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#9aa3b2]">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-[#3b82f6]" aria-hidden="true" />
            Asentum Testnet · Chain 1423
          </span>
          <button
            type="button"
            onClick={() => onOpenModal('Security Notes')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-transparent px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#8a93a6] transition-colors hover:border-[#3b82f6]/40 hover:text-[#f2f4f8]"
          >
            <ShieldCheck className="h-3 w-3 text-[#3b82f6]" aria-hidden="true" />
            On-Chain Source &amp; Security
          </button>
        </div>

        <div className="relative mt-8 grid grid-cols-1 items-center gap-10 lg:mt-10 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-12">
          <div className="relative z-10">
            <h1
              className="rise max-w-[12ch] text-[clamp(3.1rem,7.2vw,6.2rem)] font-semibold leading-[0.88] tracking-[-0.045em] text-[#f2f4f8]"
              style={{ animationDelay: '0.08s' }}
            >
              Your ASE,
              <br />
              put to work.
            </h1>

            <p
              className="rise mt-8 max-w-[30rem] text-[16.5px] leading-[1.6] text-[#9aa3b2]"
              style={{ animationDelay: '0.16s' }}
            >
              Non-custodial lending on Asentum. Supply native ASE to earn from real borrowing
              demand, or supply tokens as collateral and borrow against them without selling your position.
            </p>

            <div
              className="rise mt-9 flex flex-col gap-3 sm:flex-row sm:items-center"
              style={{ animationDelay: '0.22s' }}
            >
              <ActionButton size="lg" onClick={() => onOpenModal('Launch App')}>
                Open the app
              </ActionButton>
              <ActionButton href="#flow" variant="outline" size="lg" showArrow={false}>
                Explore mechanics
              </ActionButton>
              <button
                type="button"
                onClick={() => onOpenModal('Documentation')}
                className="inline-flex cursor-pointer items-center gap-2 px-3 py-2 font-mono text-[11.5px] uppercase tracking-[0.14em] text-[#8a93a6] transition-colors hover:text-[#f2f4f8]"
              >
                <FileCode2 className="h-3.5 w-3.5 text-[#3b82f6]" aria-hidden="true" />
                Architecture
              </button>
            </div>

            <p
              className="rise mt-7 max-w-md font-mono text-[11px] leading-relaxed text-[#6b7280]"
              style={{ animationDelay: '0.28s' }}
            >
              Testnet protocol. Variable APR follows pool utilization; no yield or principal is
              guaranteed.
            </p>
          </div>

          <div className="rise relative z-0" style={{ animationDelay: '0.14s' }}>
            <HeroVaultCanvas />
          </div>
        </div>
      </div>

      {/* Trust-First Verifiable Rail */}
      <div className="relative z-10 mx-auto mt-14 w-full max-w-[1240px] px-5 sm:px-6 lg:mt-16 lg:px-8">
        <div className="grid grid-cols-1 border-t border-white/10 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_RAIL.map((item, index) => (
            <div
              key={item.label}
              className={`flex flex-col justify-between gap-1.5 py-5 sm:px-5 ${
                index > 0 ? 'border-t border-white/[0.06] lg:border-l lg:border-t-0' : 'lg:pl-0'
              } ${index === 1 ? 'sm:border-l sm:border-t-0' : ''} ${
                index === 2 ? 'sm:pl-0 lg:pl-5' : ''
              }`}
            >
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6b7280]">
                {item.label}
              </span>
              <div className="flex items-center gap-2">
                <span className="tnum font-mono text-[1.05rem] font-medium text-[#f2f4f8]">
                  {item.value}
                </span>
                {item.copyable && (
                  <button
                    type="button"
                    onClick={copyCoreAddress}
                    aria-label="Copy Core Pool contract address"
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/10 bg-[#0b0d12] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#9aa3b2] transition-colors hover:border-[#3b82f6]/50 hover:text-[#f2f4f8]"
                  >
                    {copied ? (
                      <>
                        <Check className="h-2.5 w-2.5 text-[#38bdf8]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-2.5 w-2.5" />
                        Copy
                      </>
                    )}
                  </button>
                )}
              </div>
              <span className="text-[12px] text-[#8a93a6]">{item.meta}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
