'use client';

import { useState, useMemo, useCallback } from 'react';
import { ArrowUpRight } from 'lucide-react';
import AuroraNoiseBackdrop from './AuroraNoiseBackdrop';
import HeroOrbitalIntro from './HeroOrbitalIntro';
import HeroRateStage from './HeroRateStage';
import CapitalFlowScroll from './CapitalFlowScroll';
import MarketTypographyStats from './MarketTypographyStats';
import QuantumSimulator from './QuantumSimulator';
import SecurityGallery from './SecurityGallery';
import HowItWorksAndFaq from './HowItWorksAndFaq';
import ProtocolDrawer, { type DrawerSection } from './ProtocolDrawer';
import {
  calculateMarketRates,
  CORE_POOL_ADDRESS,
  type MarketActionMode,
} from '../../lib/aselo-market';

interface AseloLandingProps {
  onOpenApp: () => void;
  onOpenDocs: () => void;
  onOpenDocsSection?: (section: string) => void;
}

export default function AseloLanding({ onOpenApp, onOpenDocs, onOpenDocsSection }: AseloLandingProps) {
  const [actionMode, setActionMode] = useState<MarketActionMode>('supply');
  const [utilisationPct, setUtilisationPct] = useState(62);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<DrawerSection | null>(null);

  const rates = useMemo(
    () => calculateMarketRates(utilisationPct),
    [utilisationPct]
  );

  const handleCopyPool = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(CORE_POOL_ADDRESS);
    } catch {
      // Fallback when clipboard permission is unavailable
    }
    setCopiedAddress(true);
    window.setTimeout(() => setCopiedAddress(false), 1800);
  }, []);

  const handleHeroOperation = useCallback((selectedMode: MarketActionMode) => {
    setActionMode(selectedMode);
    const sim = document.getElementById('simulator');
    if (sim) {
      sim.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      setActiveDrawer('app');
    }
  }, []);

  return (
    <div className="landing-quantum relative min-h-screen bg-[#0A0A0F] text-[#F5F3EE] overflow-x-clip">
      <AuroraNoiseBackdrop />

      {/* Minimal Header: ASELO left, thin monospace links center/right */}
      <header className="relative z-20">
        <div className="mx-auto flex max-w-[1220px] items-center justify-between gap-6 px-6 sm:px-10 py-7">
          <a
            href="#top"
            className="text-base font-medium tracking-[0.22em] text-[#F5F3EE] whitespace-nowrap shrink-0"
          >
            ASELO
          </a>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-4 sm:gap-7 font-mono text-xs tracking-wider text-[#9E9A93]"
          >
            <a
              href="#how-it-works"
              className="hidden sm:inline-block py-1 hover:text-[#F5F3EE] transition-colors whitespace-nowrap shrink-0"
            >
              How it works
            </a>
            <a
              href="#faq"
              className="hidden sm:inline-block py-1 hover:text-[#F5F3EE] transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
            <button
              type="button"
              onClick={onOpenDocs}
              className="relative py-1 hover:text-[#F5F3EE] transition-colors after:absolute after:bottom-0 after:left-0 after:h-[1px] after:w-full after:origin-left after:scale-x-0 after:bg-[#B87A5A] after:transition-transform after:duration-300 hover:after:scale-x-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Docs
            </button>
            <button
              type="button"
              onClick={onOpenApp}
              className="inline-flex items-center gap-1.5 border border-[#B87A5A]/45 px-3.5 py-1.5 text-[#F5F3EE] hover:border-[#B87A5A] hover:bg-[#B87A5A]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open App</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#B87A5A]" aria-hidden="true" />
            </button>
          </nav>
        </div>
      </header>

      <main id="top" className="relative z-10">
        {/* 1. Centered orbital intro */}
        <HeroOrbitalIntro onOpenApp={onOpenApp} />

        {/* 2. Live rate figure & draggable usage ruler */}
        <HeroRateStage
          mode={actionMode}
          onModeChange={setActionMode}
          rates={rates}
          utilisationPct={utilisationPct}
          onUtilisationChange={setUtilisationPct}
          onActionSelect={handleHeroOperation}
        />

        {/* 3. Capital doesn't sit still */}
        <CapitalFlowScroll />

        {/* 4. Three numbers explain the market */}
        <MarketTypographyStats
          utilisationPct={utilisationPct}
          onUtilisationChange={setUtilisationPct}
          rates={rates}
        />

        {/* 5. Two states. One screen. */}
        <QuantumSimulator
          mode={actionMode}
          onModeChange={setActionMode}
          rates={rates}
          onOpenApp={onOpenApp}
        />

        {/* 6. Check it, don't trust it. */}
        <SecurityGallery
          onOpenSecurityNotes={() => setActiveDrawer('security')}
          copiedAddress={copiedAddress}
          onCopyAddress={handleCopyPool}
        />

        <HowItWorksAndFaq
          onOpenApp={onOpenApp}
          onOpenDocsSection={(section) => (onOpenDocsSection ? onOpenDocsSection(section) : onOpenDocs())}
        />

        {/* 7. Quiet, Confident Footer CTA */}
        <section className="relative py-28 sm:py-40">
          <div className="mx-auto max-w-[1220px] px-6 sm:px-10 space-y-10">
            <h2 className="text-4xl sm:text-6xl lg:text-[72px] font-light tracking-[-0.03em] leading-[1.04] text-[#F5F3EE] max-w-2xl [text-wrap:balance]">
              Open the lending markets.
            </h2>

            <div>
              <button
                type="button"
                onClick={onOpenApp}
                className="group inline-flex items-center gap-3 text-2xl sm:text-3xl font-light tracking-tight cursor-pointer focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[#B87A5A]"
              >
                <span className="liquid-metal-text text-[#F5F3EE]">
                  Open the app
                </span>
                <ArrowUpRight
                  aria-hidden="true"
                  className="h-6 w-6 text-[#B87A5A] transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-1"
                />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Quiet Footer */}
      <footer className="relative z-10 border-t border-[#B87A5A]/20">
        <div className="mx-auto max-w-[1220px] px-6 sm:px-10 py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 font-mono text-xs text-[#6E6A64]">
          <span>© 2026 Aselo · Asentum Testnet</span>
          <div className="flex flex-wrap items-center gap-6">
            <a href="#how-it-works" className="hover:text-[#F5F3EE] transition-colors">
              How it works
            </a>
            <a href="#faq" className="hover:text-[#F5F3EE] transition-colors">
              FAQ
            </a>
            <a href="#mechanics" className="hover:text-[#F5F3EE] transition-colors">
              Mechanics
            </a>
            <a href="#rates" className="hover:text-[#F5F3EE] transition-colors">
              Rates
            </a>
            <button
              type="button"
              onClick={() => setActiveDrawer('security')}
              className="hover:text-[#F5F3EE] transition-colors cursor-pointer"
            >
              Security
            </button>
            <button
              type="button"
              onClick={onOpenDocs}
              className="hover:text-[#F5F3EE] transition-colors cursor-pointer"
            >
              Docs
            </button>
            <button
              type="button"
              onClick={() => setActiveDrawer('app')}
              className="hover:text-[#F5F3EE] transition-colors cursor-pointer"
            >
              Testnet
            </button>
            <button
              type="button"
              onClick={onOpenApp}
              className="text-[#B87A5A] hover:text-[#F5F3EE] transition-colors cursor-pointer"
            >
              Open App
            </button>
            <a
              href="https://github.com/Juniorj87/aselo"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub repository"
              title="GitHub"
              className="inline-flex items-center hover:text-[#F5F3EE] transition-colors"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
              </svg>
            </a>
          </div>
        </div>
      </footer>

      <ProtocolDrawer
        activeDrawer={activeDrawer}
        onClose={() => setActiveDrawer(null)}
        copiedAddress={copiedAddress}
        onCopyAddress={handleCopyPool}
        onOpenApp={onOpenApp}
        onOpenDocs={onOpenDocs}
      />
    </div>
  );
}
