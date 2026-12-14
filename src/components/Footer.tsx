import { Github, MessageCircle, Twitter } from 'lucide-react';
import { AseloLogo } from './AseloLogo';

interface FooterProps {
  onOpenModal: (context: string) => void;
}

interface FooterLink {
  label: string;
  href?: string;
  action?: string;
  external?: boolean;
}

const COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: 'Protocol',
    links: [
      { label: 'The flow', href: '#flow' },
      { label: 'Market numbers', href: '#numbers' },
      { label: 'App preview', href: '#app' },
      { label: 'Risk', href: '#risk' },
    ],
  },
  {
    title: 'Asentum',
    links: [
      { label: 'asentum.com', href: 'https://asentum.com', external: true },
      { label: 'Network', href: 'https://asentum.com/network', external: true },
      { label: 'Documentation', href: 'https://asentum.com/docs', external: true },
    ],
  },
  {
    title: 'ASELO',
    links: [
      { label: 'Docs', action: 'Documentation' },
      { label: 'Contact', action: 'Contact' },
      { label: 'Security notes', action: 'Security Notes' },
    ],
  },
];

const SOCIALS = [
  { label: 'X', icon: Twitter },
  { label: 'Discord', icon: MessageCircle },
  { label: 'GitHub', icon: Github },
];

export function Footer({ onOpenModal }: FooterProps) {
  return (
    <footer className="border-t border-white/[0.08] bg-[#06070a] text-[#f2f4f8]">
      <div className="mx-auto max-w-[1240px] px-5 pb-10 pt-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-10 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="col-span-2 max-w-xs lg:col-span-1">
            <AseloLogo tone="light" />
            <p className="mt-4 text-[12.5px] leading-relaxed text-[#edf3ee]/55">
              An ASE credit market on Asentum — the post-quantum Layer 1 with JavaScript contracts and
              two-second slots.
            </p>
            <div className="mt-6 flex items-center gap-2">
              {SOCIALS.map((social) => {
                const Icon = social.icon;
                return (
                  <button
                    key={social.label}
                    type="button"
                    aria-label={social.label}
                    onClick={() => onOpenModal(social.label)}
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-line-light text-[#edf3ee]/55 transition-colors duration-200 hover:border-[#edf3ee]/45 hover:text-[#edf3ee]"
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>

          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h3 className="stamp text-[#edf3ee]/45">{column.title}</h3>
              <ul className="mt-5 space-y-3">
                {column.links.map((link) => (
                  <li key={link.label}>
                    {link.href ? (
                      <a
                        href={link.href}
                        {...(link.external ? { target: '_blank', rel: 'noreferrer noopener' } : {})}
                        className="text-[13px] text-[#edf3ee]/65 transition-colors duration-200 hover:text-[#edf3ee]"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenModal(link.action ?? link.label)}
                        className="cursor-pointer text-[13px] text-[#edf3ee]/65 transition-colors duration-200 hover:text-[#edf3ee]"
                      >
                        {link.label}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-line-light pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11.5px] text-[#edf3ee]/50">
            &copy; {new Date().getFullYear()} ASELO. Asentum Testnet.
          </p>
          <p className="text-[11px] text-[#edf3ee]/40">
            Modelled figures. Nothing here is a live rate until launch.
          </p>
        </div>
      </div>
    </footer>
  );
}
