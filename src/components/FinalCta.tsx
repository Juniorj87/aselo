import { ActionButton } from './ui/ActionButton';

interface FinalCtaProps {
  onOpenModal: (context: string) => void;
}

export function FinalCta({ onOpenModal }: FinalCtaProps) {
  return (
    <section className="relative overflow-hidden border-t border-white/[0.08] bg-[#0b0d12] py-24 lg:py-32">
      <div className="relative mx-auto max-w-[1240px] px-5 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-end gap-8 border-t border-line pt-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] lg:gap-16">
          <h2 className="max-w-[15ch] text-[clamp(2.4rem,6vw,4.6rem)] leading-[0.88] tracking-[-0.045em] text-ink">
            Put your ASE in motion.
          </h2>

          <div className="lg:justify-self-end">
            <p className="max-w-xs text-[15px] leading-[1.6] text-ink/70">
              The protocol is built for Asentum Testnet. Open the app to check deployment status and current market state, or read
              the mechanics first.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <ActionButton size="lg" onClick={() => onOpenModal('Launch App')}>
                Open the app
              </ActionButton>
              <ActionButton href="#flow" variant="outline" size="lg" showArrow={false}>
                Read the flow
              </ActionButton>
            </div>
            <p className="mt-5 text-[12.5px] leading-relaxed text-ink/55">
              Borrowing against volatile collateral can end in liquidation. Rates are not fixed.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
