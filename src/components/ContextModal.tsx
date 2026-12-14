import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { VeyraLogo } from './VeyraLogo';
import { ActionButton } from './ui/ActionButton';

interface ContextModalProps {
  context: string | null;
  onClose: () => void;
}

export function ContextModal({ context, onClose }: ContextModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!context) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [context, onClose]);

  if (!context) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={onClose}
    >
      <div
        className="surface relative w-full max-w-md p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="absolute right-4 top-4 cursor-pointer rounded-full border border-line p-1.5 text-ink/60 transition-colors hover:bg-ink/[0.05] hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>

        <VeyraLogo className="mb-6" />

        <span className="stamp text-berry">{context}</span>

        <h3 id="modal-title" className="mt-3 text-[1.55rem] leading-tight text-ink">
          {context}
        </h3>

        <p className="mt-3 text-[13.5px] leading-[1.65] text-ink/60">
          Live balances, market rates and wallet-signed transactions are available in the app. This panel is an overview, not a transaction screen.
        </p>

        <div className="mt-6 flex items-center justify-between gap-3 border-t border-line-soft pt-5">
          <span className="text-[11px] text-ink/45">Built on Asentum</span>
          <ActionButton size="sm" onClick={onClose} showArrow={false}>
            Close
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
