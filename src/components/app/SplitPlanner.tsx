import { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, ChevronDown, ShieldAlert, Sparkles } from 'lucide-react';
import { formatUnits } from '../../lib/protocol';
import {
  optimizeSplitWeights,
  postTradeMarketRates,
  SplitMarketInput,
  splitAmountByWeights,
  splitTotals,
  WAD,
} from '../../lib/splitPlanner';

type Mode = 'supply' | 'borrow';
interface Props {
  mode: Mode;
  markets: SplitMarketInput[];
  freeBorrowAse: bigint;
  enabled: boolean;
  busy: boolean;
  defaultExpanded?: boolean;
  onExecute: (market: SplitMarketInput, amount: bigint) => Promise<unknown> | void;
}

export function SplitPlanner({
  mode,
  markets,
  freeBorrowAse,
  enabled,
  busy,
  defaultExpanded = true,
  onExecute,
}: Props) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [totalValue, setTotalValue] = useState('1');
  const [weights, setWeights] = useState<Record<string, number>>({});

  useEffect(() => {
    if (Object.keys(weights).length > 0) return;
    const eligible = markets.filter((market) =>
      mode === 'supply'
        ? market.supplyEnabled && market.oracleValid && market.walletBalance > 0n
        : market.borrowEnabled && market.oracleValid && market.availableLiquidity > 0n,
    );
    const active = eligible.length > 0
      ? eligible
      : markets.filter((market) => (mode === 'supply' ? market.supplyEnabled : market.borrowEnabled)).slice(0, 1);
    if (active.length === 0) return;
    const each = Math.floor(10_000 / active.length);
    setWeights(
      Object.fromEntries(
        active.map((market, index) => [
          market.id,
          index === active.length - 1 ? 10_000 - each * (active.length - 1) : each,
        ]),
      ),
    );
  }, [markets, mode, weights]);

  const totalAse = (() => {
    const match = totalValue.trim().match(/^(\d+)(?:\.(\d{0,6}))?$/);
    if (!match) return 0n;
    const whole = BigInt(match[1]);
    const fraction = BigInt((match[2] ?? '').padEnd(6, '0') || '0');
    return whole * WAD + fraction * (WAD / 1_000_000n);
  })();

  const rows = useMemo(() => splitAmountByWeights(totalAse, markets, weights, mode), [totalAse, markets, weights, mode]);
  const totals = useMemo(() => splitTotals(rows, mode, freeBorrowAse), [rows, mode, freeBorrowAse]);
  const title = mode === 'supply' ? 'Split Supply' : 'Split Borrow';
  const annualLabel = mode === 'supply' ? 'Estimated annual interest' : 'Estimated annual borrowing cost';

  return (
    <section className="rounded-2xl border border-line-soft bg-chalk/55 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-ink text-paper">
              {mode === 'supply' ? <ArrowDownToLine className="h-4 w-4" /> : <ArrowUpFromLine className="h-4 w-4" />}
            </span>
            {title}
          </div>
          <p className="mt-1 max-w-2xl text-[12px] leading-5 text-ink/55">
            {mode === 'supply'
              ? 'Allocate a portfolio value across lending markets. Each asset earns only from borrowers in its own market.'
              : 'Split a target debt value across asset markets. Debt is valued together against your collateral, while each market has its own liquidity and APR.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-line-soft bg-paper px-3 py-2 text-[11px] font-medium text-ink/65 transition-colors hover:text-ink"
        >
          {expanded ? 'Hide allocation' : 'Configure split'}
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {expanded && (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
            <label className="block text-[11px] text-ink/55">
              {mode === 'supply' ? 'Total portfolio value' : 'Total target debt value'} (ASE equivalent)
              <div className="mt-1 flex items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2.5">
                <input
                  value={totalValue}
                  onChange={(event) => setTotalValue(event.target.value)}
                  inputMode="decimal"
                  className="tnum min-w-0 flex-1 bg-transparent text-[18px] font-semibold text-ink outline-none"
                />
                <span className="text-[12px] text-ink/45">ASE</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {['0.5', '1', '5', '10'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTotalValue(preset)}
                    className="rounded border border-line-soft bg-paper px-2 py-0.5 text-[10px] font-medium text-ink/65 hover:border-ink/30 hover:text-ink"
                  >
                    {preset} ASE
                  </button>
                ))}
              </div>
            </label>
            <div className="grid grid-cols-3 gap-2 self-start">
              <Metric label="Allocation" value={`${(totals.weightBps / 100).toFixed(1)}%`} />
              <Metric
                label={mode === 'supply' ? 'Weighted APR' : 'Weighted APR cost'}
                value={`${((Number(totals.weightedApr) / Number(WAD)) * 100).toFixed(2)}%`}
              />
              <Metric label={annualLabel} value={`${formatUnits(totals.annual, 18, 2)} ASE`} />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={totalAse <= 0n}
              onClick={() => setWeights(optimizeSplitWeights(totalAse, markets, mode))}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#B87A5A]/50 bg-[#B87A5A]/10 px-3 py-1.5 text-[11px] font-medium text-ink transition-colors hover:border-[#B87A5A] hover:bg-[#B87A5A]/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#B87A5A]" />
              Auto-optimize (post-trade APR)
            </button>
            <span className="text-[11px] text-ink/50">
              Accounts for how your own transaction moves pool utilization &amp; the 80% kink
            </span>
          </div>

          {!enabled && (
            <p className="mt-3 rounded-lg border border-line-soft bg-paper px-3 py-2 text-[11.5px] text-ink/70">
              {mode === 'supply'
                ? 'Connect your wallet to execute split supply transactions.'
                : 'Connect your wallet, ensure you have supplied collateral, and keep oracle prices fresh to borrow.'}
            </p>
          )}

          <div className="mt-4 space-y-2">
            {rows.map((row) => {
              const apr = (Number(mode === 'supply' ? row.market.supplyApr : row.market.borrowApr) / Number(WAD)) * 100;
              const post = row.amount > 0n && row.market.totalBorrows !== undefined
                ? postTradeMarketRates(row.market, row.amount, mode)
                : null;
              const postApr = post
                ? (Number(mode === 'supply' ? post.supplyApr : post.borrowApr) / Number(WAD)) * 100
                : null;
              const amountText = formatUnits(row.amount, row.market.decimals, Math.min(6, row.market.decimals));
              const canRun =
                enabled &&
                !busy &&
                totals.weightBps === 10_000 &&
                !row.error &&
                row.weightBps > 0 &&
                row.amount > 0n &&
                !totals.borrowOverLimit;

              return (
                <div
                  key={row.market.id}
                  className="grid gap-2 rounded-xl border border-line-soft bg-paper p-3 sm:grid-cols-[minmax(0,1fr)_88px_110px_132px] sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
                      {row.market.symbol}
                      <span className="text-[10px] font-normal text-ink/40">
                        {(mode === 'supply' ? row.market.supplyEnabled : row.market.borrowEnabled)
                          ? `Balance: ${formatUnits(row.market.walletBalance, row.market.decimals, 4)}`
                          : 'Not configured'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-ink/50">
                      {amountText} {row.market.symbol} · {formatUnits(row.valueAse, 18, 2)} ASE value ·{' '}
                      {postApr !== null && Math.abs(postApr - apr) >= 0.01 ? (
                        <span className="text-ink/80">
                          {apr.toFixed(2)}% → {postApr.toFixed(2)}% APR
                        </span>
                      ) : (
                        <span>{apr.toFixed(2)}% APR</span>
                      )}
                      {post?.crossesKink && row.weightBps > 0 && (
                        <span className="ml-1.5 font-medium text-amber-600">· crosses 80% kink</span>
                      )}
                    </div>
                    {row.error && <div className="mt-1 text-[10.5px] text-berry">{row.error}</div>}
                  </div>
                  <label className="text-[10px] text-ink/45">
                    Weight %
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      value={(weights[row.market.id] ?? 0) / 100}
                      onChange={(event) => {
                        const n = Math.max(0, Math.min(100, Number(event.target.value) || 0));
                        setWeights((prev) => ({ ...prev, [row.market.id]: Math.round(n * 100) }));
                      }}
                      className="mt-1 w-full rounded-md border border-line bg-chalk px-2 py-1.5 text-[12px] text-ink"
                    />
                  </label>
                  <div className="text-right">
                    <div className="text-[10px] text-ink/45">{mode === 'supply' ? 'Annual yield' : 'Annual cost'}</div>
                    <div className="tnum text-[12px] font-medium text-ink">
                      {formatUnits(mode === 'supply' ? row.annualSupplyInterestAse : row.annualBorrowCostAse, 18, 2)} ASE
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canRun}
                    onClick={() => {
                      void onExecute(row.market, row.amount);
                    }}
                    className="rounded-lg bg-ink px-3 py-2 text-[11px] font-semibold text-paper disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    {mode === 'supply' ? 'Supply allocation' : 'Borrow allocation'}
                  </button>
                </div>
              );
            })}
          </div>

          {totals.weightBps !== 10_000 && (
            <p className="mt-3 text-[11px] text-amber-700">Adjust allocations so the total equals exactly 100%.</p>
          )}
          {totals.borrowOverLimit && (
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-berry">
              <ShieldAlert className="h-3.5 w-3.5" /> Total split exceeds the current available collateral borrowing capacity.
            </p>
          )}
          <p className="mt-3 text-[10.5px] leading-5 text-ink/45">
            Estimates use current on-chain APR and prices; rates and liquidity change with utilization. They are not guaranteed. Each row is a separate signed transaction (ARC-20 may require a separate approval). Execution is deliberately manual: a failure in one market cannot be mistaken for an atomic success across all markets.
          </p>
        </>
      )}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line-soft bg-paper px-2.5 py-2">
      <div className="text-[9px] uppercase tracking-wide text-ink/45">{label}</div>
      <div className="tnum mt-1 truncate text-[12px] font-semibold text-ink">{value}</div>
    </div>
  );
}
