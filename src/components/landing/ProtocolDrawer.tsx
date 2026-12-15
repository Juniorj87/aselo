'use client';

import { useEffect } from 'react';
import { X, Copy, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import MagneticLink from './MagneticLink';
import { CORE_POOL_ADDRESS } from '../../lib/aselo-market';

export type DrawerSection = 'app' | 'architecture' | 'security';

interface ProtocolDrawerProps {
  activeDrawer: DrawerSection | null;
  onClose: () => void;
  copiedAddress: boolean;
  onCopyAddress: () => void;
  onOpenApp?: () => void;
  onOpenDocs?: () => void;
}

export default function ProtocolDrawer({
  activeDrawer,
  onClose,
  copiedAddress,
  onCopyAddress,
  onOpenApp,
  onOpenDocs,
}: ProtocolDrawerProps) {
  useEffect(() => {
    if (!activeDrawer) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeDrawer, onClose]);

  return (
    <AnimatePresence>
      {activeDrawer && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Aselo Protocol Details"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex justify-end bg-[#0A0A0F]/80 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ x: 28, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 28, opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-lg border-l border-[#B87A5A]/20 bg-[#0A0A0F]/95 backdrop-blur-xl p-8 sm:p-10 overflow-y-auto flex flex-col justify-between gap-10"
          >
            <div className="space-y-8">
              <div className="flex items-start justify-between gap-4 border-b border-[#B87A5A]/20 pb-6">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#B87A5A]">
                    Asentum Testnet · Chain 1423
                  </p>
                  <h2 className="mt-1.5 text-2xl font-light tracking-tight text-[#F5F3EE]">
                    {activeDrawer === 'app' && 'Aselo Core Pool'}
                    {activeDrawer === 'architecture' && 'Protocol Architecture'}
                    {activeDrawer === 'security' && 'Security Review Notes'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close protocol drawer"
                  className="text-[#9E9A93] hover:text-[#B87A5A] transition-colors cursor-pointer p-1"
                >
                  <X className="h-5 w-5" strokeWidth={1.25} aria-hidden="true" />
                </button>
              </div>

              {activeDrawer === 'app' && (
                <div className="space-y-6 text-sm text-[#9E9A93]">
                  <p className="leading-relaxed">
                    Deployed natively on Asentum Testnet (Chain 1423) with two-second slots and post-quantum ML-DSA-65 signatures.
                  </p>
                  <div className="border-y border-[#B87A5A]/20 py-4 space-y-2">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#6E6A64]">
                      Core Pool Contract
                    </p>
                    <div className="flex items-center justify-between gap-4">
                      <code className="font-mono text-xs text-[#F5F3EE] break-all">
                        {CORE_POOL_ADDRESS}
                      </code>
                      <button
                        type="button"
                        onClick={onCopyAddress}
                        className="inline-flex items-center gap-1.5 font-mono text-xs text-[#B87A5A] hover:text-[#F5F3EE] shrink-0 cursor-pointer"
                      >
                        {copiedAddress ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-[#B87A5A]/15 font-mono text-xs">
                    <div className="flex justify-between py-3.5">
                      <span className="text-[#6E6A64]">Slot Time</span>
                      <span className="text-[#F5F3EE]">2.0 seconds</span>
                    </div>
                    <div className="flex justify-between py-3.5">
                      <span className="text-[#6E6A64]">Signature Layer</span>
                      <span className="text-[#B87A5A]">ML-DSA-65 (NIST FIPS 204)</span>
                    </div>
                    <div className="flex justify-between py-3.5">
                      <span className="text-[#6E6A64]">Risk Suite</span>
                      <span className="text-[#F5F3EE]">47 / 47 Pre-Audit Checks</span>
                    </div>
                  </div>
                </div>
              )}

              {activeDrawer === 'architecture' && (
                <div className="space-y-6 text-sm text-[#9E9A93] leading-relaxed">
                  <p>
                    Aselo isolates native ASE liquidity from ARC-20 asset pools so collateral volatility cannot spill across unrelated markets.
                  </p>
                  <div className="border-t border-[#B87A5A]/20 pt-5 space-y-2">
                    <p className="font-mono text-xs text-[#B87A5A]">
                      Deterministic JavaScript VM
                    </p>
                    <p>
                      Plain JS contract source stored directly on-chain and hash-verified prior to execution inside a Hardened sandbox.
                    </p>
                  </div>
                  <div className="border-t border-[#B87A5A]/20 pt-5 space-y-2">
                    <p className="font-mono text-xs text-[#B87A5A]">
                      Kink Rate Model
                    </p>
                    <p>
                      Piecewise-linear utilisation curve centered at an 80% kink with a 10% protocol reserve factor.
                    </p>
                  </div>
                </div>
              )}

              {activeDrawer === 'security' && (
                <div className="space-y-6 text-sm text-[#9E9A93] leading-relaxed">
                  <p>
                    Security assumptions minimize off-chain trust and opaque proxy governance.
                  </p>
                  <div className="divide-y divide-[#B87A5A]/15 border-t border-[#B87A5A]/20">
                    <div className="py-4">
                      <p className="font-mono text-xs text-[#B87A5A]">
                        01 · Source Verification
                      </p>
                      <p className="mt-1">
                        Compare the deployed pool hash against the published source code before signing.
                      </p>
                    </div>
                    <div className="py-4">
                      <p className="font-mono text-xs text-[#B87A5A]">
                        02 · Liquidation Thresholds
                      </p>
                      <p className="mt-1">
                        55–65% threshold with a 5% liquidation penalty keeps pool solvency intact.
                      </p>
                    </div>
                    <div className="py-4">
                      <p className="font-mono text-xs text-[#B87A5A]">
                        03 · Pre-Audit Invariants
                      </p>
                      <p className="mt-1">
                        47 of 47 invariant checks pass in the test suite; external audit report hash will appear here upon completion.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-[#B87A5A]/20 pt-6 flex flex-wrap items-center justify-between gap-4">
              <span className="font-mono text-[11px] text-[#6E6A64]">
                Asentum Testnet · Modelled parameters
              </span>
              <div className="flex items-center gap-5">
                {onOpenDocs && (
                  <MagneticLink
                    onClick={() => {
                      onClose();
                      onOpenDocs();
                    }}
                    lineColor="bone"
                    className="font-mono text-xs uppercase tracking-wider text-[#9E9A93]"
                  >
                    Docs
                  </MagneticLink>
                )}
                {onOpenApp ? (
                  <MagneticLink
                    onClick={() => {
                      onClose();
                      onOpenApp();
                    }}
                    showArrow
                    className="font-mono text-xs uppercase tracking-wider"
                  >
                    Open App
                  </MagneticLink>
                ) : (
                  <MagneticLink
                    href="#rates"
                    onClick={onClose}
                    showArrow
                    className="font-mono text-xs uppercase tracking-wider"
                  >
                    Inspect Rates
                  </MagneticLink>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
