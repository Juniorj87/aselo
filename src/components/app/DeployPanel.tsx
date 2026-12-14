import { useState } from 'react';
import { AsentumClient } from '@asentum/connect';
import { toAse1 } from '@asentum/sdk';
import { Check, Loader2, RotateCcw, Wallet } from 'lucide-react';
import { DeployStep, initialSteps, launchProtocol } from '../../lib/deployProtocol';
import { clearManifest, Deployment, DeployManifest, loadManifest } from '../../lib/protocolConfig';
import { COLLATERAL_ASSETS } from '../../lib/assets';

function nativeAddress(address: string): string {
  try { return toAse1(address); } catch { return address; }
}

function shortAddress(address: string): string {
  const native = nativeAddress(address);
  return native.length > 16 ? `${native.slice(0, 10)}…${native.slice(-6)}` : native;
}

interface DeployPanelProps {
  client: AsentumClient;
  account: string | null;
  connecting: boolean;
  onConnect: () => void;
}

/**
 * Shown only while no deployment is configured. Uses the same wallet
 * connection as the header button, then deploys AseloCore and OracleManager
 * and saves a resumable manifest in this browser.
 */
export function DeployPanel({ client, account, connecting, onConnect }: DeployPanelProps) {
  const [steps, setSteps] = useState<DeployStep[]>(initialSteps);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deployment, setDeployment] = useState<Deployment | null>(null);
  const [manifest, setManifest] = useState<DeployManifest | null>(() => loadManifest());
  const [copiedEnv, setCopiedEnv] = useState(false);

  const launch = async () => {
    setBusy(true);
    setError(null);
    setSteps(initialSteps());
    try {
      const result = await launchProtocol(client, { onProgress: setSteps });
      setDeployment(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setManifest(loadManifest());
    }
  };

  const reset = () => {
    if (busy) return;
    clearManifest();
    setManifest(null);
    setSteps(initialSteps());
    setError(null);
  };

  if (deployment) {
    return (
      <div className="rounded-2xl border border-line-soft bg-chalk/70 p-5">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <Check className="h-4 w-4 text-ink" /> ASELO contracts deployed on Asentum testnet
        </div>
        <p className="mt-2 text-[12.5px] text-ink/55">
          Addresses and the deployment manifest are saved in this browser. Reload to trade. Another browser needs
          them as <span className="font-mono">VITE_ASELO_POOL</span> /{' '}
          <span className="font-mono">VITE_ASELO_ORACLE</span>.
        </p>
        <p className="mt-2 text-[11.5px] text-ink/55">Collateral oracle feeds require a full 5-minute TWAP window before borrowing is enabled. Supply and read-only market views are available earlier.</p>
        <div className="mt-3 rounded-xl border border-line-soft bg-paper px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink/45">
              Bake into the build (.env.local)
            </span>
            <button
              type="button"
              onClick={() => {
                const lines = `VITE_ASELO_POOL=${nativeAddress(deployment.pool)}\nVITE_ASELO_ORACLE=${nativeAddress(deployment.oracle)}`;
                void navigator.clipboard?.writeText(lines).catch(() => {});
                setCopiedEnv(true);
                setTimeout(() => setCopiedEnv(false), 1600);
              }}
              className="cursor-pointer rounded-lg border border-line bg-paper px-2.5 py-1 text-[11px] font-medium text-ink/70 transition-colors hover:text-ink"
            >
              {copiedEnv ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="mt-1.5 overflow-x-auto font-mono text-[11px] leading-5 text-ink/80">
            {`VITE_ASELO_POOL=${nativeAddress(deployment.pool)}\nVITE_ASELO_ORACLE=${nativeAddress(deployment.oracle)}`}
          </pre>
          <p className="mt-1 text-[11px] text-ink/50">
            With these two lines in <span className="font-mono">.env.local</span> and a rebuild, the deployment card
            never appears again — the app always talks to this deployment.
          </p>
        </div>
        <dl className="mt-4 grid gap-2 text-[12px] sm:grid-cols-2">
          {[
            ['AseloCore', deployment.pool],
            ['OracleManager', deployment.oracle],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border border-line-soft bg-paper px-3 py-2">
              <dt className="text-[10.5px] uppercase tracking-[0.08em] text-ink/45">{label}</dt>
              <dd className="mt-0.5 break-all font-mono text-[11.5px] text-ink/80">{nativeAddress(value)}</dd>
            </div>
          ))}
        </dl>
        {deployment.deployer && (
          <div className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-line-soft bg-paper px-3 py-2 text-[11.5px]">
            <span className="text-ink/50">Admin (deployer)</span>
            <span className="font-mono text-ink/80">{shortAddress(deployment.deployer)}</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-berry px-5 py-3 text-[13px] font-semibold text-[#edf3ee] transition-colors hover:bg-berry-deep"
        >
          <RotateCcw className="h-4 w-4" /> Reload into ASELO
        </button>
      </div>
    );
  }

  const savedCore = manifest?.contracts.core?.address;
  const savedOracle = manifest?.contracts.oracle?.address;

  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[14px] font-semibold text-ink">Deploy ASELO</div>
          <p className="mt-1 max-w-xl text-[12.5px] text-ink/60">
            Two contracts, five transactions: deploy AseloCore, deploy OracleManager, initialise both, then
            register {COLLATERAL_ASSETS.map((asset) => asset.symbol).join(', ')} in one market batch. Signed by
            your wallet — testnet ASE pays the gas.
          </p>
        </div>
        <span className="rounded-full border border-amber-500/30 bg-paper px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-[0.08em] text-amber-700">
          Testnet
        </span>
      </div>

      {(savedCore || savedOracle) && (
        <div className="mt-4 rounded-xl border border-line-soft bg-paper px-3.5 py-2.5 text-[11.5px] text-ink/60">
          <div className="font-medium text-ink/80">Saved deployment manifest</div>
          <div className="mt-1 grid gap-0.5 font-mono text-[11px]">
            <span>core {savedCore ? shortAddress(savedCore) : 'not deployed'}</span>
            <span>oracle {savedOracle ? shortAddress(savedOracle) : 'not deployed'}</span>
          </div>
          <div className="mt-1.5">
            Launching checks the chain and continues only unfinished steps. Existing contracts with matching
            source are reused, never duplicated.
          </div>
        </div>
      )}

      {!account ? (
        <button
          type="button"
          onClick={onConnect}
          disabled={connecting}
          className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-berry px-5 py-3 text-[13px] font-semibold text-[#edf3ee] transition-colors hover:bg-berry-deep disabled:cursor-not-allowed disabled:opacity-50"
        >
          {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
          {connecting ? 'Connecting…' : 'Connect wallet'}
        </button>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-soft bg-paper px-3.5 py-2.5 text-[12px]">
            <span className="text-ink/55">Deployer / Admin</span>
            <span className="font-mono text-[11.5px] text-ink/80">{shortAddress(account)}</span>
          </div>
          <p className="mt-3 text-[11.5px] text-ink/55">
            Your connected wallet becomes the protocol admin. Connect, sign the five setup transactions, done — no second
            wallet and no extra configuration.
          </p>
          <button
            type="button"
            onClick={() => void launch()}
            disabled={busy}
            className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-berry px-5 py-3 text-[13px] font-semibold text-[#edf3ee] transition-colors hover:bg-berry-deep disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {busy ? 'Deploying — approve each transaction' : savedCore || savedOracle ? 'Resume deployment' : 'Deploy contracts'}
          </button>
        </>
      )}

      {error && (
        <div role="alert" className="mt-3 rounded-lg border border-berry/30 bg-berry/10 px-3 py-2 text-[12px] text-ink">
          {error}
          <p className="mt-1 text-[11px] text-ink/55">
            Completed steps stay in the manifest. Launching again verifies the chain and continues from the failed
            step; nothing is redeployed twice.
          </p>
        </div>
      )}

      {(busy || steps.some((step) => step.status !== 'pending')) && (
        <ol className="mt-4 space-y-2">
          {steps.map((step) => (
            <li key={step.id} className="flex items-start gap-2.5 rounded-lg border border-line-soft bg-paper px-3 py-2">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                {step.status === 'done' ? (
                  <Check className="h-3.5 w-3.5 text-ink" />
                ) : step.status === 'active' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-ink/60" />
                ) : step.status === 'error' ? (
                  <span className="h-2 w-2 rounded-full bg-berry" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-ink/25" />
                )}
              </span>
              <div className="min-w-0">
                <div className="text-[12.5px] font-medium text-ink">{step.label}</div>
                <div className="text-[11px] text-ink/50">{step.error ?? step.detail}</div>
              </div>
            </li>
          ))}
        </ol>
      )}

      {(savedCore || savedOracle) && !busy && (
        <button
          type="button"
          onClick={reset}
          className="mt-3 w-full cursor-pointer rounded-xl border border-line-soft bg-paper px-4 py-2 text-[11.5px] font-medium text-ink/60 transition-colors hover:text-ink"
        >
          Reset deployment manifest
        </button>
      )}
    </div>
  );
}
