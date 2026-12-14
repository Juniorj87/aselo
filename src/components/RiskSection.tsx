import { FileCode2, KeyRound, ShieldCheck, Lock } from 'lucide-react';
import { ActionButton } from './ui/ActionButton';

const FACTS = [
  {
    id: 'source',
    icon: FileCode2,
    title: 'Source is on-chain',
    detail:
      'Asentum stores contract source in plain JavaScript and verifies it with a hash compare. The code you read is the code that executes.',
  },
  {
    id: 'signatures',
    icon: ShieldCheck,
    title: 'Signatures are post-quantum',
    detail:
      'Every transaction is signed with ML-DSA-65 (NIST FIPS 204). There is no classical fallback to migrate away from later.',
  },
  {
    id: 'reentrancy',
    icon: Lock,
    title: 'Reentrancy has no surface',
    detail:
      'Contracts execute in a deterministic Hardened JavaScript sandbox, so the classic callback attack has nothing to call back into.',
  },
  {
    id: 'keys',
    icon: KeyRound,
    title: 'Your keys stay yours',
    detail:
      'ASELO holds no keys. Supplied balances are accounting entries against your address, withdrawable only by you.',
  },
];

interface RiskSectionProps {
  onOpenModal: (context: string) => void;
}

export function RiskSection({ onOpenModal }: RiskSectionProps) {
  return (
    <section id="risk" className="relative bg-[#06070a] py-24 lg:py-32">
      <div className="mx-auto max-w-[1240px] px-5 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-end lg:gap-16">
          <div>
            <h2 className="max-w-[16ch] text-[clamp(2.1rem,4.4vw,3.4rem)] leading-[0.95] text-ink">
              Check it, don&rsquo;t trust it.
            </h2>
          </div>
          <p className="max-w-md text-[15.5px] leading-[1.6] text-ink/70 lg:justify-self-end">
            No audit badge, no bounty headline. Four properties of the chain underneath that you can
            confirm from a block explorer or the deployed source.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-x-12 gap-y-0 border-t border-line sm:grid-cols-2">
          {FACTS.map((fact) => {
            const Icon = fact.icon;
            return (
              <div
                key={fact.id}
                className="group flex gap-5 border-b border-line py-7"
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-ink transition-colors duration-200 group-hover:border-berry/40 group-hover:text-berry"
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div>
                  <h3 className="text-[1.15rem] leading-tight text-ink">{fact.title}</h3>
                  <p className="mt-2 max-w-sm text-[14px] leading-[1.65] text-ink/65">{fact.detail}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-10 flex flex-col gap-5 rounded-2xl border border-dashed border-white/20 bg-[#0b0d12]/70 p-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-lg text-[13.5px] leading-relaxed text-ink/65">
            An external audit is not published yet. When it lands, the report is linked here — until
            then this page will keep saying so.
          </p>
          <ActionButton
            variant="outline"
            size="sm"
            onClick={() => onOpenModal('Security Notes')}
            className="self-start sm:self-auto"
          >
            Read the security notes
          </ActionButton>
        </div>
      </div>
    </section>
  );
}
