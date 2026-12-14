'use client';

import { FileCode2, ShieldCheck, Lock, KeyRound, Copy, Check } from 'lucide-react';
import MagneticLink from './MagneticLink';
import { CORE_POOL_ADDRESS, CORE_POOL_SHORT } from '../../lib/aselo-market';

interface SecurityGalleryProps {
  onOpenSecurityNotes: () => void;
  copiedAddress: boolean;
  onCopyAddress: () => void;
}

const SECURITY_ITEMS = [
  {
    icon: FileCode2,
    title: 'Source is on-chain',
    description:
      'Asentum stores contract source in plain JavaScript and verifies it directly with a hash comparison. The code you inspect is the code that executes.',
  },
  {
    icon: ShieldCheck,
    title: 'Signatures are post-quantum',
    description:
      'Every transaction is signed natively with ML-DSA-65 (NIST FIPS 204). There is no classical fallback to migrate away from later.',
  },
  {
    icon: Lock,
    title: 'Reentrancy has no surface',
    description:
      'Contracts execute inside a deterministic Hardened JavaScript sandbox, leaving classic external callback attacks nothing to call back into.',
  },
  {
    icon: KeyRound,
    title: 'Your keys stay yours',
    description:
      'Aselo holds zero private keys. Supplied balances remain accounting entries against your address, withdrawable solely by you.',
  },
] as const;

export default function SecurityGallery({
  onOpenSecurityNotes,
  copiedAddress,
  onCopyAddress,
}: SecurityGalleryProps) {
  return (
    <section id="security" className="relative py-28 sm:py-36">
      <div className="mx-auto max-w-[1220px] px-6 sm:px-10 space-y-20">
        <div className="max-w-2xl space-y-4">
          <h2 className="text-3xl sm:text-5xl font-light tracking-[-0.025em] text-[#F5F3EE] [text-wrap:balance]">
            Verify from chain state.
          </h2>
          <p className="text-base text-[#9E9A93] leading-relaxed">
            Four properties of the Asentum chain and contracts you can inspect directly from a block explorer or deployed source.
          </p>
        </div>

        {/* Airy 2x2 Gallery Layout — No rectangular cards, thin copper line-art icons */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-16 lg:gap-x-28 gap-y-16 lg:gap-y-20">
          {SECURITY_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <article key={item.title} className="space-y-5">
                <Icon
                  className="h-6 w-6 text-[#B87A5A]"
                  strokeWidth={1.25}
                  aria-hidden="true"
                />
                <h3 className="text-2xl font-light tracking-tight text-[#F5F3EE]">
                  {item.title}
                </h3>
                <p className="text-sm sm:text-base text-[#9E9A93] leading-relaxed">
                  {item.description}
                </p>
              </article>
            );
          })}
        </div>

        {/* Technical Verification Strip moved out of Hero */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 border-t border-[#B87A5A]/20 pt-10 font-mono text-xs">
          <div className="space-y-1.5">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#6E6A64]">
              Deployed Contract
            </p>
            <div className="flex items-center gap-3">
              <span className="text-sm text-[#F5F3EE]" title={CORE_POOL_ADDRESS}>
                {CORE_POOL_SHORT}
              </span>
              <button
                type="button"
                onClick={onCopyAddress}
                aria-label="Copy Core Pool address"
                className="inline-flex items-center gap-1 text-[#B87A5A] hover:text-[#F5F3EE] transition-colors cursor-pointer"
              >
                {copiedAddress ? (
                  <>
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#6E6A64]">
              Cryptography
            </p>
            <p className="text-sm text-[#F5F3EE]">ML-DSA-65 · NIST FIPS 204</p>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#6E6A64]">
              Verification Suite
            </p>
            <p className="text-sm text-[#B87A5A] tabular-nums">
              44 / 44 Risk Checks · Zero Reentrancy
            </p>
          </div>
        </div>

        {/* Minimal Typographic Audit Disclosure Link */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 border-t border-[#B87A5A]/20 pt-10">
          <p className="text-sm text-[#9E9A93] max-w-xl">
            An external audit is not published yet. When it lands, the report hash will be linked directly here.
          </p>
          <MagneticLink
            onClick={onOpenSecurityNotes}
            showArrow
            className="font-mono text-xs uppercase tracking-[0.12em]"
          >
            Read the security review
          </MagneticLink>
        </div>
      </div>
    </section>
  );
}
