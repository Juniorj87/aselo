import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  LayoutGrid,
  PieChart,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { toAse1 } from '@asentum/sdk';
import { AseloLogo } from '../AseloLogo';
import { Theme, ThemeToggle } from '../ui/ThemeToggle';
import { OverviewChart } from './OverviewChart';
import { ChartPoint, Timeframe } from './marketModel';
import { CollateralSnapshot, useAseloProtocol } from '../../lib/useAseloProtocol';
import { PositionSnapshot } from '../../lib/protocol';
import { formatPlainUnits, formatUnits, parseUnits, weiToNumber } from '../../lib/protocol';
import { clearDeployment, DEPLOY_UI_ENABLED, GUARD_ADDRESS, PROTOCOL_ADDRESSES, RPC_URL } from '../../lib/protocolConfig';
import { deployGuard } from '../../lib/deployProtocol';
import { DeployPanel } from './DeployPanel';
import { SplitPlanner } from './SplitPlanner';
import { SplitMarketInput } from '../../lib/splitPlanner';
import { computeSlippageAdjustedRisk, DEPTH_WARNING_SLIPPAGE_PCT } from '../../lib/riskDepth';

function formatAmountInput(input: string): string {
  const value = Number(input);
  if (!Number.isFinite(value) || value <= 0) return '0';
  return value.toLocaleString('en-US', { maximumFractionDigits: 4 });
}

type AppTab = 'overview' | 'portfolio' | 'risk' | 'supplied' | 'split' | 'settings';

interface AseloAppProps {
  onBackToSite: () => void;
  onOpenModal: (context: string) => void;
  theme: Theme;
  onToggleTheme: () => void;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'portfolio', label: 'Portfolio', icon: PieChart },
  { id: 'risk', label: 'Risk', icon: ShieldCheck },
  { id: 'supplied', label: 'Earn / Borrow', icon: ArrowUpRight },
  { id: 'split', label: 'Split', icon: LayoutGrid },
  { id: 'settings', label: 'Settings', icon: Settings },
];

/** Asentum accounts are `ase1…`; the 0x form is only how contracts store them. */
function nativeAddress(address: string): string {
  try {
    return toAse1(address);
  } catch {
    return address;
  }
}

function shortAddress(address: string): string {
  const native = nativeAddress(address);
  return native.length > 16 ? `${native.slice(0, 10)}…${native.slice(-6)}` : native;
}

export function AseloApp({ onBackToSite, onOpenModal, theme, onToggleTheme }: AseloAppProps) {
  const protocol = useAseloProtocol();
  const {
    deployed,
    address,
    connecting,
    loadError,
    market,
    position,
    history,
    collaterals,
    walletBalance,
    walletBalanceAvailable,
    walletBalanceError,
    deployClient,
    action,
    connect,
    disconnect,
    refresh,
    supply,
    withdraw,
    borrow,
    repay,
    supplyToken,
    withdrawToken,
    borrowToken,
    repayToken,
    refreshPrice,
    liquidate,
    checkPosition,
    resetAction,
  } = protocol;

  const connected = Boolean(address);
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [timeframe, setTimeframe] = useState<Timeframe>('30D');
  const [copied, setCopied] = useState(false);
  const [supplyMode, setSupplyMode] = useState<'supply' | 'withdraw'>('supply');
  const [supplyAmount, setSupplyAmount] = useState('1000');
  const [borrowMode, setBorrowMode] = useState<'borrow' | 'repay'>('borrow');
  const [borrowAmount, setBorrowAmount] = useState('500');
  const [supplyAsset, setSupplyAsset] = useState<string>('ASE');
  const [borrowAsset, setBorrowAsset] = useState<string>('ASE');
  const [selectedAsset, setSelectedAsset] = useState<string>(collaterals[0]?.asset.address ?? '');
  const activeCollateral =
    collaterals.find((entry) => entry.asset.address === selectedAsset) ?? collaterals[0] ?? null;
  const activePrice = activeCollateral?.price ?? null;
  const activeSymbol = activeCollateral?.asset.symbol ?? 'collateral';
  const [warnThreshold, setWarnThreshold] = useState<1.25 | 1.5>(1.5);
  const [guardAddress, setGuardAddress] = useState<string>(GUARD_ADDRESS);
  const [guardDeploying, setGuardDeploying] = useState(false);
  const [guardStatus, setGuardStatus] = useState<string | null>(null);

  const fmt = (value: bigint, digits = 2) => (deployed ? formatUnits(value, 18, digits) : '—');
  const toNum = (value: bigint) => weiToNumber(value, 18);
  // bps values are plain integers (1000 = 10%), not 1e18-scaled.
  const bpsPct = (bps: bigint, digits = 0) => (deployed ? (Number(bps) / 100).toFixed(digits) : '—');

  const suppliedNum = toNum(position.supplied);
  const borrowedNum = toNum(position.borrowed);
  const collateralNum = toNum(position.totalCollateralAse);
  const walletNum = walletBalanceAvailable ? toNum(walletBalance) : 0;
  const supplyApr = toNum(market.supplyApr) * 100;
  const borrowApr = toNum(market.borrowApr) * 100;
  const utilisation = toNum(market.utilization) * 100;
  const healthFactor = toNum(position.healthFactor);
  const borrowLimitNum = toNum(position.maxBorrowAse);
  const borrowUsedPct = borrowLimitNum > 0 ? Math.min(100, Math.round((borrowedNum / borrowLimitNum) * 100)) : 0;
  const currentLtv = collateralNum > 0 ? Math.round((borrowedNum / collateralNum) * 100) : 0;
  const WAD = 10n ** 18n;
  const tokenValueAse = (amount: bigint, entry: CollateralSnapshot) =>
    entry.price?.isValid && entry.price.price > 0n
      ? (amount * entry.price.price) / (10n ** BigInt(entry.asset.decimals))
      : 0n;
  const tokenSupplyValueAse = collaterals.reduce((sum, entry) => sum + tokenValueAse(entry.supplied, entry), 0n);
  const tokenWalletValueAse = collaterals.reduce((sum, entry) => sum + tokenValueAse(entry.balance, entry), 0n);
  const tokenDebtValueAse = collaterals.reduce((sum, entry) => sum + tokenValueAse(entry.borrowed, entry), 0n);
  const totalSupplyValueAse = position.supplied + tokenSupplyValueAse;
  const nativeDebtValueAse = position.borrowed > tokenDebtValueAse ? position.borrowed - tokenDebtValueAse : 0n;
  const annualSupplyAseWei =
    (position.supplied * market.supplyApr) / WAD +
    collaterals.reduce((sum, entry) => {
      if (!entry.market || !entry.price?.isValid) return sum;
      const interestToken = (entry.supplied * entry.market.supplyApr) / WAD;
      return sum + tokenValueAse(interestToken, entry);
    }, 0n);
  const annualBorrowAseWei =
    (nativeDebtValueAse * market.borrowApr) / WAD +
    collaterals.reduce((sum, entry) => {
      if (!entry.market || !entry.price?.isValid) return sum;
      const interestToken = (entry.borrowed * entry.market.borrowApr) / WAD;
      return sum + tokenValueAse(interestToken, entry);
    }, 0n);
  const annualYield = weiToNumber(annualSupplyAseWei, 18);
  const annualBorrowCost = weiToNumber(annualBorrowAseWei, 18);
  const netAnnual = annualYield - annualBorrowCost;
  const carryBaseAse = totalSupplyValueAse > position.borrowed ? totalSupplyValueAse : position.borrowed;
  const netApr = carryBaseAse > 0n
    ? Number(((netAnnual / Math.max(1, weiToNumber(carryBaseAse, 18))) * 100).toFixed(2))
    : 0;
  const portfolioPriceIncomplete =
    !walletBalanceAvailable ||
    !position.oracleOk ||
    collaterals.some(
      (entry) => (entry.balance > 0n || entry.supplied > 0n || entry.borrowed > 0n) && !entry.price?.isValid,
    );
  const portfolioNetWorthAse =
    walletBalance + totalSupplyValueAse + tokenWalletValueAse - position.borrowed;
  const maxLtvPct = activeCollateral
    ? Number(activeCollateral.config?.ltvBps ?? BigInt(activeCollateral.asset.ltvBps)) / 100
    : null;
  const liqThresholdPct = activeCollateral
    ? Number(activeCollateral.config?.liqThresholdBps ?? BigInt(activeCollateral.asset.liqThresholdBps)) / 100
    : null;

  const depthRisk = useMemo(
    () =>
      computeSlippageAdjustedRisk(
        position.supplied,
        6500n,
        collaterals.map((entry) => ({
          symbol: entry.asset.symbol,
          supplied: entry.supplied,
          liqThresholdBps: entry.config?.liqThresholdBps ?? BigInt(entry.asset.liqThresholdBps),
          ammAssetReserve: entry.ammAssetReserve ?? 0n,
          ammAseReserve: entry.ammAseReserve ?? 0n,
        })),
        position.borrowed,
      ),
    [position.supplied, position.borrowed, collaterals],
  );

  // Selected asset per panel: 'ASE' (native market) or a collateral token
  // address (its per-token supply/borrow market). Collateral snapshots are
  // keyed by lowercase token address.
  const supplyCollateral =
    supplyAsset === 'ASE' ? null : collaterals.find((entry) => entry.asset.address === supplyAsset) ?? null;
  const borrowCollateral =
    borrowAsset === 'ASE' ? null : collaterals.find((entry) => entry.asset.address === borrowAsset) ?? null;
  const supplySymbol = supplyCollateral?.asset.symbol ?? 'ASE';
  const borrowSymbol = borrowCollateral?.asset.symbol ?? 'ASE';
  const supplyWallet = supplyCollateral ? supplyCollateral.balance : walletBalance;
  const supplyDeposited = supplyCollateral ? supplyCollateral.supplied : position.supplied;
  const supplyAvailable = supplyCollateral
    ? (supplyCollateral.market?.availableLiquidity ?? 0n)
    : market.availableLiquidity;
  const selectedSupplyMarket = supplyCollateral ? supplyCollateral.market : market;
  const supplyAprForPanel = selectedSupplyMarket ? toNum(selectedSupplyMarket.supplyApr) * 100 : null;
  const selectedBorrowMarket = borrowCollateral ? borrowCollateral.market : market;
  const supplyDecimals = supplyCollateral?.asset.decimals ?? 18;
  const borrowDecimals = borrowCollateral?.asset.decimals ?? 18;
// Free borrow capacity in ASE terms (used directly for ASE, converted via
  // the oracle price (18-dec) for token borrows).
  const freeBorrowAse =
    position.maxBorrowAse > position.borrowed ? position.maxBorrowAse - position.borrowed : 0n;
  // ASE supply backs token borrows only, so an ASE borrow uses the smaller limit.
  const freeAseBorrow =
    position.maxBorrowAseNoAse > position.borrowed ? position.maxBorrowAseNoAse - position.borrowed : 0n;
  const borrowWallet = borrowCollateral ? borrowCollateral.balance : walletBalance;
  const borrowOutstanding = borrowCollateral ? borrowCollateral.borrowed : position.borrowed;
  const borrowPrice = borrowCollateral?.price ?? null;
  // Contracts enforce MAX_BORROW_UTILIZATION = 90% (utilGuard).
  const maxBorrowByUtil = (availableLiquidity: bigint, totalBorrows: bigint): bigint => {
    const total = availableLiquidity + totalBorrows;
    if (total <= 0n) return 0n;
    const maxTotal = (total * 90n) / 100n;
    if (maxTotal <= totalBorrows) return 0n;
    const headroom = maxTotal - totalBorrows;
    return headroom < availableLiquidity ? headroom : availableLiquidity;
  };

  // Token borrow cap in token units: min(free ASE capacity / price, 90%-util pool cap, remaining borrowCap).
  const tokenByCollateral =
    borrowCollateral && borrowPrice && borrowPrice.price > 0n
      ? (freeBorrowAse * 10n ** BigInt(borrowDecimals)) / borrowPrice.price
      : null;
  const tokenPoolCap = (() => {
    if (!borrowCollateral?.market) return 0n;
    const byUtil = maxBorrowByUtil(
      borrowCollateral.market.availableLiquidity,
      borrowCollateral.market.totalBorrows,
    );
    const remCap =
      borrowCollateral.market.borrowCap > borrowCollateral.market.totalBorrows
        ? borrowCollateral.market.borrowCap - borrowCollateral.market.totalBorrows
        : 0n;
    return byUtil < remCap ? byUtil : remCap;
  })();
  const tokenBorrowCap =
    tokenByCollateral !== null
      ? tokenByCollateral < tokenPoolCap
        ? tokenByCollateral
        : tokenPoolCap
      : null;

  const asePoolCap = (() => {
    const byUtil = maxBorrowByUtil(market.availableLiquidity, market.totalBorrows);
    const remCap =
      market.borrowCap > market.totalBorrows ? market.borrowCap - market.totalBorrows : 0n;
    return byUtil < remCap ? byUtil : remCap;
  })();
  const maxAseBorrowable = freeAseBorrow < asePoolCap ? freeAseBorrow : asePoolCap;
  const maxSupplyInput =
    supplyMode === 'supply'
      ? supplyWallet
      : supplyDeposited < supplyAvailable
        ? supplyDeposited
        : supplyAvailable;
  const maxBorrowInput =
    borrowMode === 'borrow'
      ? borrowCollateral
        ? (tokenBorrowCap ?? 0n)
        : maxAseBorrowable
      : borrowOutstanding < borrowWallet
        ? borrowOutstanding
        : borrowWallet;

  const parsedSupplyWei = parseUnits(supplyAmount, supplyDecimals);
  const supplyDisabledReason = !deployed || !connected
    ? null
    : supplyCollateral && !supplyCollateral.market
      ? `${supplySymbol} supply market is not configured on the deployed contracts — redeploy to enable it.`
      : selectedSupplyMarket?.marketPaused
          ? 'This market is paused. Supply and withdrawals are temporarily disabled.'
          : parsedSupplyWei <= 0n
            ? 'Enter a positive amount.'
        : supplyMode === 'supply'
          ? parsedSupplyWei > supplyWallet
            ? `Wallet holds only ${formatUnits(supplyWallet, supplyDecimals, 2)} ${supplySymbol}.`
            : null
          : parsedSupplyWei > supplyDeposited
            ? `Only ${formatUnits(supplyDeposited, supplyDecimals, 2)} ${supplySymbol} supplied.`
            : parsedSupplyWei > supplyAvailable
              ? `Only ${formatUnits(supplyAvailable, supplyDecimals, 2)} ${supplySymbol} available in the pool.`
              : null;
  const canExecuteSupply = deployed && connected && supplyDisabledReason === null;

  const parsedBorrowWei = parseUnits(borrowAmount, borrowDecimals);
  const borrowDisabledReason = !deployed || !connected
    ? null
    : borrowCollateral && !borrowCollateral.market
      ? `${borrowSymbol} borrow market is not configured on the deployed contracts — redeploy to enable it.`
      : selectedBorrowMarket?.borrowPaused || selectedBorrowMarket?.marketPaused
        ? 'Borrowing is paused.'
        : borrowMode === 'borrow' && borrowCollateral && (!borrowPrice || !borrowPrice.isValid)
          ? `No valid ${borrowSymbol}/ASE oracle price — refresh the price first.`
          : borrowMode === 'borrow' && (selectedBorrowMarket?.availableLiquidity ?? 0n) === 0n
            ? `No ${borrowSymbol} liquidity in the pool yet — supply ${borrowSymbol} first.`
            : parsedBorrowWei <= 0n
              ? 'Enter a positive amount.'
              : borrowMode === 'borrow'
                ? borrowCollateral
                  ? parsedBorrowWei > tokenPoolCap
                    ? `Only ${formatUnits(tokenPoolCap, borrowDecimals, 2)} ${borrowSymbol} borrowable (90% pool utilization / cap).`
                    : tokenByCollateral !== null && parsedBorrowWei > tokenByCollateral
                      ? `Borrow limit reached: at most ${formatUnits(tokenByCollateral, borrowDecimals, 2)} ${borrowSymbol} by collateral.`
                      : null
                  : parsedBorrowWei > asePoolCap
                    ? `Only ${formatUnits(asePoolCap, 18, 2)} ASE borrowable (90% pool utilization / cap).`
                    : parsedBorrowWei > freeAseBorrow
                      ? `Borrow limit reached: ${formatUnits(freeAseBorrow, 18, 2)} ASE free. ASE supply backs token borrows only.`
                      : null
                : borrowMode === 'repay' && borrowCollateral
                  ? parsedBorrowWei > borrowOutstanding
                    ? `No ${borrowSymbol} debt to repay.`
                    : parsedBorrowWei > borrowWallet
                      ? `Wallet holds only ${formatUnits(borrowWallet, borrowDecimals, 2)} ${borrowSymbol}.`
                      : null
                  : parsedBorrowWei > position.borrowed
                    ? 'No ASE debt to repay.'
                    : parsedBorrowWei > walletBalance
                      ? `Wallet holds only ${walletBalanceAvailable ? `${formatUnits(walletBalance, 18, 2)} ASE` : 'Balance unavailable'}.`
                      : null;
  const canExecuteBorrow = deployed && connected && borrowDisabledReason === null;

  const splitMarkets: SplitMarketInput[] = useMemo(() => [
    { id: 'ASE', symbol: 'ASE', decimals: 18, priceAse: WAD, walletBalance, availableLiquidity: market.availableLiquidity, totalBorrows: market.totalBorrows, remainingSupplyCap: market.supplyCap > market.totalSupplied ? market.supplyCap - market.totalSupplied : 0n, remainingBorrowCap: market.borrowCap > market.totalBorrows ? market.borrowCap - market.totalBorrows : 0n, supplyApr: market.supplyApr, borrowApr: market.borrowApr, supplyEnabled: deployed && !market.marketPaused, borrowEnabled: deployed && !market.marketPaused && !market.borrowPaused, oracleValid: true },
    ...collaterals.map((entry) => ({
      id: entry.asset.address, symbol: entry.asset.symbol, decimals: entry.asset.decimals,
      priceAse: entry.price?.price ?? 0n, walletBalance: entry.balance,
      availableLiquidity: entry.market?.availableLiquidity ?? 0n,
      totalBorrows: entry.market?.totalBorrows ?? 0n,
      remainingSupplyCap: entry.market && entry.market.supplyCap > entry.market.totalSupplied ? entry.market.supplyCap - entry.market.totalSupplied : 0n,
      remainingBorrowCap: entry.market && entry.market.borrowCap > entry.market.totalBorrows ? entry.market.borrowCap - entry.market.totalBorrows : 0n,
      supplyApr: entry.market?.supplyApr ?? 0n, borrowApr: entry.market?.borrowApr ?? 0n,
      supplyEnabled: deployed && Boolean(entry.market) && !entry.market?.marketPaused && !market.marketPaused,
      borrowEnabled: deployed && Boolean(entry.market) && !entry.market?.marketPaused && !entry.market?.borrowPaused && !market.marketPaused && !market.borrowPaused,
      oracleValid: Boolean(entry.price?.isValid && entry.price.price > 0n),
    })),
  ], [deployed, walletBalance, walletBalanceAvailable, market, collaterals]);
  const splitFreeBorrowAse = (freeBorrowAse * 90n) / 100n; // keep 10% collateral headroom against price movement and per-market rounding

  const chartPoints: ChartPoint[] = useMemo(
    () =>
      history.map((point, index) => ({
        day: index + 1,
        label: point.label,
        supplied: weiToNumber(point.supplied, 18),
        available: weiToNumber(point.available, 18),
      })),
    [history],
  );

  const copyAddress = () => {
    if (!address) return;
    navigator.clipboard?.writeText(address).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const actionNotice =
    action.status === 'submitting'
      ? 'Waiting for wallet approval…'
      : action.status === 'pending'
        ? `Transaction ${action.hash ? shortAddress(action.hash) : ''} submitted — waiting for the block`
        : action.status === 'success'
          ? `Confirmed on-chain${action.hash ? ` · ${shortAddress(action.hash)}` : ''}`
          : action.status === 'error'
            ? `Failed: ${action.message ?? 'transaction error'}`
            : null;

  const busy = action.status === 'submitting' || action.status === 'pending';

  return (
    <div className="landing-quantum flex min-h-screen flex-col bg-paper text-ink">
      {/* Top App Bar */}
      <header className="sticky top-0 z-40 border-b border-[#B87A5A]/20 bg-[#0A0A0F]/90 backdrop-blur-xl text-[#F5F3EE]">
        <div className="flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={onBackToSite}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#B87A5A]/30 px-3 py-1.5 font-mono text-[12px] text-[#9E9A93] transition-colors hover:border-[#B87A5A] hover:text-[#F5F3EE]"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#B87A5A]" />
              <span>Site</span>
            </button>

            <div className="hidden h-4 w-px bg-[#B87A5A]/25 sm:block" aria-hidden="true" />

            <div className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#B87A5A]" aria-hidden="true" />
              <span className="font-mono text-[12.5px] tracking-wider text-[#9E9A93]">app.aselo.protocol</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenModal('Documentation')}
              className="hidden cursor-pointer border border-[#B87A5A]/25 px-3 py-1.5 font-mono text-[12px] text-[#9E9A93] transition-colors hover:border-[#B87A5A] hover:text-[#F5F3EE] sm:inline-flex"
            >
              Docs
            </button>

            <div className="hidden items-center gap-2 border border-[#B87A5A]/25 bg-[#F5F3EE]/[0.03] px-3 py-1.5 font-mono text-[12px] text-[#9E9A93] md:inline-flex">
              <span className={`h-1.5 w-1.5 rounded-full ${deployed ? 'bg-[#B87A5A]' : 'bg-amber-400'}`} aria-hidden="true" />
              <span>{deployed ? 'Asentum · testnet 1423' : 'No deployment configured'}</span>
            </div>

            <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="chrome" />

            {connected ? (
              <div className="inline-flex items-center overflow-hidden border border-[#B87A5A]/30 bg-[#F5F3EE]/[0.03] font-mono text-[12px]">
                <button
                  type="button"
                  onClick={copyAddress}
                  title={`Copy address · ${nativeAddress(address as string)}`}
                  className="tnum inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 font-medium text-[#F5F3EE] transition-colors hover:bg-white/[0.06]"
                >
                  <span>{shortAddress(address as string)}</span>
                  {copied ? <Check className="h-3 w-3 text-[#B87A5A]" /> : <Copy className="h-3 w-3 text-[#9E9A93]" />}
                </button>
                <button
                  type="button"
                  onClick={() => void disconnect()}
                  className="cursor-pointer border-l border-[#B87A5A]/25 px-2.5 py-1.5 text-[11px] text-[#9E9A93] transition-colors hover:bg-white/[0.06] hover:text-[#F5F3EE]"
                >
                  Disconnect
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void connect()}
                disabled={connecting}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#B87A5A] bg-[#B87A5A]/15 px-3.5 py-1.5 font-mono text-[12px] font-medium text-[#F5F3EE] transition-colors hover:bg-[#B87A5A]/25 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Wallet className="h-3.5 w-3.5 text-[#B87A5A]" />
                <span>{connecting ? 'Connecting…' : 'Connect wallet'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Fixed left navigation + full-width workspace */}
      <div className="grid w-full flex-1 grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)]">
        {/* Left Sidebar */}
        <aside className="flex flex-col justify-between border-b border-line-soft bg-chalk/70 p-4 lg:sticky lg:top-[57px] lg:h-[calc(100vh-57px)] lg:overflow-y-auto lg:border-b-0 lg:border-r lg:p-5">
          <div>
            <div className="mb-5 hidden px-2 lg:block">
              <AseloLogo />
            </div>

            <nav aria-label="App sections" className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:pb-0">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-colors ${
                      active ? 'bg-mist-deep/75 text-ink' : 'text-ink/60 hover:bg-ink/[0.04] hover:text-ink'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-ink' : 'text-ink/50'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="mt-4 hidden rounded-2xl border border-line-soft bg-paper/90 p-4 lg:block">
            <div className="flex items-center justify-between">
              <span className="stamp text-[10px] text-ink/48">Wallet</span>
              <Wallet className="h-3.5 w-3.5 text-ink/40" />
            </div>
            <div className="tnum mt-2 text-[1.1rem] font-semibold text-ink">
              {connected && walletBalanceAvailable ? `${formatUnits(walletBalance, 18, 4)} ASE` : connected ? 'Balance unavailable' : '—'}
            </div>
            <div className="mt-1 text-[11px] text-ink/48">
              {connected ? 'ML-DSA-65 · Chain 1423' : 'Wallet disconnected'}
            </div>
            {connected && (
              <div className="tnum mt-0.5 truncate font-mono text-[10.5px] text-ink/40">
                {shortAddress(address as string)}
              </div>
            )}
          </div>
        </aside>

        {/* Center Main Workspace */}
        <main className="min-w-0 p-4 sm:p-6 xl:p-7">
          <div className="mx-auto w-full max-w-[1180px]">
          {!deployed && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3">
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-ink">Contracts are not deployed</div>
                <p className="mt-0.5 max-w-xl text-[12px] text-ink/60">
                  Balances, rates and positions stay empty until AseloCore and OracleManager exist on Asentum
                  testnet.
                  {DEPLOY_UI_ENABLED
                    ? ' Deployment lives in Settings so it does not sit in front of the trading pages.'
                    : ' This build has no deployment configured.'}
                </p>
              </div>
              {DEPLOY_UI_ENABLED && (
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-berry px-3.5 py-2 text-[12.5px] font-semibold text-[#edf3ee] transition-colors hover:bg-berry-deep"
                >
                  Open deployment
                </button>
              )}
            </div>
          )}

          {deployed && loadError && (
            <div role="alert" className="mb-5 rounded-xl border border-berry/30 bg-berry/10 px-4 py-3 text-[12.5px] text-ink">
              RPC read failed: {loadError}
            </div>
          )}
          {connected && walletBalanceError && (
            <div role="status" className="mb-5 rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-[12px] text-ink/75">
              Native ASE balance unavailable. ASE Supply and Repay are disabled until the balance read succeeds. {walletBalanceError}
            </div>
          )}

          {actionNotice && (
            <div
              role="status"
              className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-[12.5px] font-medium ${
                action.status === 'error' ? 'border-berry/30 bg-berry/10 text-ink' : 'border-ink/15 bg-ice/55 text-ink'
              }`}
            >
              <span>{actionNotice}</span>
              <button type="button" onClick={resetAction} className="cursor-pointer text-ink/60 hover:text-ink">
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="text-[1.45rem] font-semibold tracking-[-0.025em] text-ink">ASE market</h1>
                  <p className="tnum mt-1 text-[13px] text-ink/55">
                    Utilisation {deployed ? `${utilisation.toFixed(1)}%` : '—'} · reserve factor{' '}
                    {deployed ? `${bpsPct(market.reserveFactorBps)}%` : '—'}
                  </p>
                </div>

                <div role="group" aria-label="Timeframe" className="inline-flex rounded-xl border border-line-soft bg-chalk p-1">
                  {(['7D', '30D', '90D'] as Timeframe[]).map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setTimeframe(tf)}
                      className={`cursor-pointer rounded-lg px-3 py-1 text-[12px] font-medium transition-colors ${
                        timeframe === tf ? 'bg-paper text-ink shadow-xs' : 'text-ink/55 hover:text-ink'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-baseline gap-3">
                {deployed ? (
                  <>
                    <span className="tnum font-[family-name:var(--font-display)] text-[2.5rem] font-semibold leading-none tracking-[-0.035em] text-ink">
                      {fmt(position.supplied)}
                    </span>
                    <span className="text-[14px] text-ink/55">ASE supply balance</span>
                    <span className="tnum inline-flex items-center gap-1 rounded-full border border-line-soft bg-chalk px-2.5 py-0.5 text-[12px] font-semibold text-ink">
                      <ArrowUpRight className="h-3 w-3 text-berry" />
                      {supplyApr.toFixed(2)}% APR
                    </span>
                  </>
                ) : (
                  <span className="text-[13.5px] text-ink/55">
                    No live deployment — supply balances and rates appear once the contracts are deployed.
                  </span>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSupplyMode('supply');
                    setActiveTab('supplied');
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-berry px-4 py-2 text-[12.5px] font-semibold text-[#F5F3EE] transition-colors hover:bg-berry-deep"
                >
                  Supply / Earn <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBorrowMode('borrow');
                    setActiveTab('supplied');
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-chalk px-4 py-2 text-[12.5px] font-medium text-ink transition-colors hover:border-berry/60"
                >
                  Borrow ASE
                </button>
                <button
                  type="button"
                  onClick={() => onOpenModal('Documentation')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line-soft px-3.5 py-2 text-[12.5px] text-ink/65 transition-colors hover:text-ink"
                >
                  How it works (Docs)
                </button>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {([
                  ['Total supplied', fmt(market.totalSupplied, 0)],
                  ['Total borrowed', fmt(market.totalBorrows, 0)],
                  ['Available', fmt(market.availableLiquidity, 0)],
                  ['Utilisation', deployed ? `${utilisation.toFixed(1)}%` : '—'],
                ] as [string, string][]).map(([label, value]) => (
                  <div key={label} className="rounded-2xl border border-line-soft bg-chalk/55 px-4 py-3">
                    <div className="stamp text-[10px] text-ink/48">{label}</div>
                    <div className="tnum mt-1 text-[15px] font-semibold text-ink">{value}</div>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                {chartPoints.length >= 2 ? (
                  <OverviewChart points={chartPoints} timeframe={timeframe} />
                ) : (
                  <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-line-soft bg-chalk/35 px-4 py-3">
                    <Activity className="h-4 w-4 shrink-0 text-ink/35" />
                    <p className="text-[12.5px] text-ink/55">
                      No pool activity yet — the chart draws itself from on-chain Supplied / Withdrawn / Borrowed /
                      Repaid events.
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-8">
                <div className="flex items-center justify-between">
                  <span className="stamp text-[10.5px] text-ink/50">Your position</span>
                  <span className="text-[12px] text-ink/48">
                    ASE + {collaterals.map((entry) => entry.asset.symbol).join(' / ') || 'collateral'}
                  </span>
                </div>

                <div className="mt-3 divide-y divide-line-soft overflow-hidden rounded-2xl border border-line-soft bg-chalk/55">
                  <button
                    type="button"
                    onClick={() => {
                      setSupplyMode('supply');
                      setActiveTab('supplied');
                    }}
                    className="flex w-full cursor-pointer items-center justify-between px-5 py-4 text-left transition-colors hover:bg-chalk"
                  >
                    <div>
                      <div className="text-[14px] font-medium text-ink">ASE supplied</div>
                      <div className="tnum mt-0.5 text-[12.5px] text-ink/52">{fmt(position.supplied)} ASE</div>
                    </div>
                    <span className="tnum text-[14px] font-medium text-ink">{deployed ? `${supplyApr.toFixed(2)}%` : '—'}</span>
                  </button>

                  <div className="flex items-center justify-between px-5 py-4">
                    <div>
                      <div className="text-[14px] font-medium text-ink">Collateral</div>
                      <div className="tnum mt-0.5 text-[12.5px] text-ink/52">
                        {fmt(position.totalCollateralAse)} ASE
                      </div>
                    </div>
                    <span className="tnum text-[14px] font-medium text-ink">
                      {deployed && position.totalCollateralAse > 0n ? `${currentLtv}% LTV` : '—'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setBorrowMode('borrow');
                      setActiveTab('supplied');
                    }}
                    className="flex w-full cursor-pointer items-center justify-between px-5 py-4 text-left transition-colors hover:bg-chalk"
                  >
                    <div>
                      <div className="text-[14px] font-medium text-ink">Borrowed</div>
                      <div className="tnum mt-0.5 text-[12.5px] text-ink/52">{fmt(position.borrowed)} ASE</div>
                    </div>
                    <span className="tnum text-[14px] font-semibold text-berry">{deployed ? `${borrowApr.toFixed(2)}%` : '—'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'portfolio' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="text-[1.45rem] font-semibold tracking-[-0.025em] text-ink">Portfolio</h1>
                  <p className="mt-1 text-[13.5px] text-ink/58">Net ASE position, yield spread, and on-chain activity.</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSupplyMode('supply');
                      setActiveTab('supplied');
                    }}
                    className="cursor-pointer rounded-xl border border-line bg-chalk px-3.5 py-2 text-[12.5px] font-medium text-ink transition-colors hover:bg-mist"
                  >
                    Supply ASE
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBorrowMode('borrow');
                      setActiveTab('supplied');
                    }}
                    className="cursor-pointer rounded-xl bg-berry px-3.5 py-2 text-[12.5px] font-semibold text-[#edf3ee] transition-colors hover:bg-berry-deep"
                  >
                    Manage debt
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-line-soft bg-chalk/60 p-4">
                  <div className="stamp text-[10px] text-ink/48">Net position (ASE value)</div>
                  <div className="tnum mt-2 text-[1.4rem] font-semibold text-ink">
                    {connected && !portfolioPriceIncomplete ? formatUnits(portfolioNetWorthAse, 18, 2) : '—'}{' '}
                    <span className="text-[12px] font-normal text-ink/55">ASE</span>
                  </div>
                  <div className="mt-1 text-[11.5px] text-ink/50">Wallet + all supplied balances − total debt (ASE and tokens), in ASE value</div>
                </div>

                <div className="rounded-2xl border border-line-soft bg-chalk/60 p-4">
                  <div className="stamp text-[10px] text-ink/48">Estimated net carry</div>
                  <div className="tnum mt-2 text-[1.4rem] font-semibold text-ink">
                    {connected && deployed && !portfolioPriceIncomplete ? `${netApr >= 0 ? '+' : ''}${netApr.toFixed(2)}% APR` : '—'}
                  </div>
                  <div className="tnum mt-1 text-[11.5px] text-ink/50">
                    {!connected ? 'Connect wallet' : deployed && !portfolioPriceIncomplete ? `${netAnnual >= 0 ? '+' : ''}${netAnnual.toFixed(2)} ASE / year` : portfolioPriceIncomplete ? 'Oracle price unavailable' : '—'}
                  </div>
                </div>

                <div className="rounded-2xl border border-line-soft bg-chalk/60 p-4">
                  <div className="stamp text-[10px] text-ink/48">Current LTV</div>
                  <div className="tnum mt-2 text-[1.4rem] font-semibold text-ink">{connected && deployed ? `${currentLtv}%` : '—'}</div>
                  <div className="tnum mt-1 text-[11.5px] text-ink/50">
                    Max {maxLtvPct !== null ? `${maxLtvPct}%` : '—'} · Liq{' '}
                    {liqThresholdPct !== null ? `${liqThresholdPct}%` : '—'}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-line-soft bg-chalk/55 p-5">
                <div className="flex items-center justify-between">
                  <span className="stamp text-[10.5px] text-ink/50">ASE capital allocation</span>
                  <span className="tnum text-[12px] text-ink/55">
                    {connected && walletBalanceAvailable ? `${formatUnits(position.supplied + walletBalance, 18, 2)} ASE gross` : '—'}
                  </span>
                </div>

                {walletBalanceAvailable ? (() => {
                  const gross = Math.max(1, suppliedNum + walletNum);
                  const suppliedPct = Math.round((suppliedNum / gross) * 100);
                  const walletPct = 100 - suppliedPct;
                  return (
                    <>
                      <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-ink/10">
                        <div className="h-full bg-ink transition-all duration-300" style={{ width: `${suppliedPct}%` }} />
                        <div className="h-full bg-berry/75 transition-all duration-300" style={{ width: `${walletPct}%` }} />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-5 text-[12px] text-ink/65">
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-ink" />
                          <span className="tnum">
                            Supplied {suppliedPct}% ({formatUnits(position.supplied, 18, 0)} ASE)
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-berry/75" />
                          <span className="tnum">
                            Idle wallet {walletPct}% ({formatUnits(walletBalance, 18, 0)} ASE)
                          </span>
                        </span>
                      </div>
                    </>
                  );
                })() : <p className="mt-3 text-[12px] text-ink/50">{!connected ? 'Connect your wallet to view capital allocation.' : 'Wallet balance unavailable; allocation is hidden until the RPC read succeeds.'}</p>}
              </div>

              <div className="divide-y divide-line-soft rounded-2xl border border-line-soft bg-chalk/50">
                <div className="flex items-center justify-between px-5 py-3.5 text-[13.5px]">
                  <span className="text-ink/65">Estimated annual supply interest (all markets)</span>
                  <span className="tnum font-medium text-ink">{deployed && !portfolioPriceIncomplete ? `+${annualYield.toFixed(2)} ASE` : '—'}</span>
                </div>
                <div className="flex items-center justify-between px-5 py-3.5 text-[13.5px]">
                  <span className="text-ink/65">Estimated annual borrow interest (all markets)</span>
                  <span className="tnum font-medium text-berry">{deployed && !portfolioPriceIncomplete ? `−${annualBorrowCost.toFixed(2)} ASE` : '—'}</span>
                </div>
                <div className="flex items-center justify-between px-5 py-3.5 text-[13.5px]">
                  <span className="font-medium text-ink">Net annual carry</span>
                  <span className="tnum font-semibold text-ink">{deployed && !portfolioPriceIncomplete ? `${netAnnual >= 0 ? '+' : ''}${netAnnual.toFixed(2)} ASE` : '—'}</span>
                </div>
              </div>

              <div className="rounded-2xl border border-line-soft bg-chalk/55 p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="stamp text-[10.5px] text-ink/50">Asset positions</span>
                  <span className="text-[11.5px] text-ink/45">Supply backs the borrow limit; debt sits in each market</span>
                </div>
                <div className="mt-3 divide-y divide-line-soft">
                  {collaterals.map((entry) => {
                    return (
                      <div key={entry.asset.address} className="grid grid-cols-2 gap-3 py-3 text-[12px] sm:grid-cols-4">
                        <div>
                          <div className="font-semibold text-ink">{entry.asset.symbol}</div>
                          <div className="mt-0.5 text-[10.5px] text-ink/45">Supply APR {entry.market ? `${(toNum(entry.market.supplyApr) * 100).toFixed(2)}%` : '—'}</div>
                        </div>
                        <div>
                          <div className="text-ink/45">Supplied</div>
                          <div className="tnum mt-0.5 font-medium text-ink">{formatUnits(entry.supplied, entry.asset.decimals, 3)}</div>
                        </div>
                        <div>
                          <div className="text-ink/45">Borrowed</div>
                          <div className="tnum mt-0.5 font-medium text-ink">{formatUnits(entry.borrowed, entry.asset.decimals, 3)}</div>
                        </div>
                        <div>
                          <div className="text-ink/45">Value in ASE</div>
                          <div className="tnum mt-0.5 font-medium text-ink">
                            {formatUnits(tokenValueAse(entry.supplied, entry), 18, 3)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="stamp text-[10.5px] text-ink/50">On-chain activity</span>
                  <span className="text-[12px] text-ink/48">From finalized events</span>
                </div>
                <div className="mt-3 divide-y divide-line-soft rounded-2xl border border-line-soft bg-chalk/50">
                  {history.length === 0 ? (
                    <div className="px-5 py-4 text-[13px] text-ink/55">No finalized protocol events found.</div>
                  ) : (
                    history
                      .slice(-6)
                      .reverse()
                      .map((point) => (
                        <div key={point.label} className="flex items-center justify-between px-5 py-3.5 text-[13px]">
                          <div className="flex items-center gap-3">
                            <span className="rounded-md bg-ink/8 px-2 py-0.5 text-[11px] font-semibold text-ink">Flow</span>
                            <span className="tnum font-medium text-ink">{formatUnits(point.supplied, 18, 2)} ASE</span>
                          </div>
                          <div className="tnum text-[12px] text-ink/50">
                            Block {point.label.replace('#', '')}
                          </div>
                        </div>
                      ))
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'risk' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[1.45rem] font-semibold tracking-[-0.025em] text-ink">Risk dashboard</h1>
                <p className="mt-1 text-[13.5px] text-ink/58">
                  Market risk, reserves, bad debt and oracle health, read directly from the contracts.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-line-soft bg-chalk/60 p-4">
                  <div className="stamp text-[10px] text-ink/48">Utilisation</div>
                  <div className="tnum mt-2 text-[1.3rem] font-semibold text-ink">{deployed ? `${utilisation.toFixed(1)}%` : '—'}</div>
                  <div className="mt-1 text-[11.5px] text-ink/50">Borrows / total market capital</div>
                </div>
                <div className="rounded-2xl border border-line-soft bg-chalk/60 p-4">
                  <div className="stamp text-[10px] text-ink/48">Protocol reserves</div>
                  <div className="tnum mt-2 text-[1.3rem] font-semibold text-ink">{fmt(market.totalReserves)} ASE</div>
                  <div className="mt-1 text-[11.5px] text-ink/50">Reserve factor share of borrow interest</div>
                </div>
                <div className="rounded-2xl border border-line-soft bg-chalk/60 p-4">
                  <div className="stamp text-[10px] text-ink/48">Safety Fund</div>
                  <div className="tnum mt-2 text-[1.3rem] font-semibold text-ink">{fmt(market.safetyFund)} ASE</div>
                  <div className="mt-1 text-[11.5px] text-ink/50">Accrued accounting allocation; not a cash guarantee</div>
                </div>
                <div className="rounded-2xl border border-line-soft bg-chalk/60 p-4">
                  <div className="stamp text-[10px] text-ink/48">Bad debt</div>
                  <div className="tnum mt-2 text-[1.3rem] font-semibold text-berry">{fmt(market.totalBadDebt)} ASE</div>
                  <div className="mt-1 text-[11.5px] text-ink/50">Cumulative debt written off</div>
                </div>
                <div className="rounded-2xl border border-line-soft bg-chalk/60 p-4">
                  <div className="stamp text-[10px] text-ink/48">Supplier loss absorbed</div>
                  <div className="tnum mt-2 text-[1.3rem] font-semibold text-berry">{fmt(market.socializedLoss)} ASE</div>
                  <div className="mt-1 text-[11.5px] text-ink/50">Cumulative reduction of supplier claims after reserves</div>
                </div>
                <div className="rounded-2xl border border-line-soft bg-chalk/60 p-4">
                  <div className="stamp text-[10px] text-ink/48">Uncovered insolvency</div>
                  <div className="tnum mt-2 text-[1.3rem] font-semibold text-berry">{fmt(market.insolvent)} ASE</div>
                  <div className="mt-1 text-[11.5px] text-ink/50">Loss beyond reserves and supplier claims</div>
                </div>
                <div className="rounded-2xl border border-line-soft bg-chalk/60 p-4">
                  <div className="stamp text-[10px] text-ink/48">Market status</div>
                  <div className="mt-2 text-[1.3rem] font-semibold text-ink">
                    {!deployed ? '—' : market.marketPaused ? 'Paused' : market.borrowPaused ? 'Borrow paused' : 'Active'}
                  </div>
                  <div className="mt-1 text-[11.5px] text-ink/50">Repay and safe exits stay open while paused</div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-line-soft bg-chalk/60 p-4">
                  <div className="stamp text-[10px] text-ink/48">Total supplied</div>
                  <div className="tnum mt-2 text-[1.3rem] font-semibold text-ink">{fmt(market.totalSupplied, 0)} ASE</div>
                </div>
                <div className="rounded-2xl border border-line-soft bg-chalk/60 p-4">
                  <div className="stamp text-[10px] text-ink/48">Total borrowed</div>
                  <div className="tnum mt-2 text-[1.3rem] font-semibold text-ink">{fmt(market.totalBorrows, 0)} ASE</div>
                </div>
                <div className="rounded-2xl border border-line-soft bg-chalk/60 p-4">
                  <div className="stamp text-[10px] text-ink/48">Available liquidity</div>
                  <div className="tnum mt-2 text-[1.3rem] font-semibold text-ink">{fmt(market.availableLiquidity, 0)} ASE</div>
                </div>
              </div>

              <div className="rounded-2xl border border-line-soft bg-chalk/55 p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-[14px] font-semibold text-ink">Rate model · ASE market</span>
                  <span className="text-[11.5px] text-ink/45">Kinked model computed on-chain from current utilisation</span>
                </div>
                <div className="mt-4">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-medium text-ink">Utilisation</span>
                    <span className="tnum font-semibold text-berry">{deployed ? `${utilisation.toFixed(1)}%` : '—'}</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-ink/10">
                    <div className="h-full rounded-full bg-berry" style={{ width: `${Math.min(100, utilisation)}%` }} />
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line-soft pt-4">
                  <div>
                    <div className="stamp text-[10px] text-ink/48">Supply APR</div>
                    <div className="tnum mt-1 text-[1.25rem] font-semibold text-ink">{deployed ? `${supplyApr.toFixed(2)}%` : '—'}</div>
                  </div>
                  <div>
                    <div className="stamp text-[10px] text-ink/48">Borrow APR</div>
                    <div className="tnum mt-1 text-[1.25rem] font-semibold text-berry">{deployed ? `${borrowApr.toFixed(2)}%` : '—'}</div>
                  </div>
                </div>
                <div className="mt-3 divide-y divide-line-soft border-t border-line-soft">
                  {[
                    ['Supply cap', deployed ? `${fmt(market.supplyCap, 0)} ASE` : '—'],
                    ['Borrow cap', deployed ? `${fmt(market.borrowCap, 0)} ASE` : '—'],
                    ['Reserve factor', deployed ? `${bpsPct(market.reserveFactorBps)}%` : '—'],
                    ['Signature scheme', 'ML-DSA-65 (NIST FIPS 204)'],
                  ].map(([label, val]) => (
                    <div key={label} className="flex items-center justify-between py-2.5 text-[12.5px]">
                      <span className="text-ink/60">{label}</span>
                      <span className="tnum font-medium text-ink">{val}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-line-soft bg-chalk/55 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-semibold text-ink">Oracle · {activeSymbol}/ASE</span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${
                      activePrice?.isValid
                        ? 'border-ink/15 bg-ice/60 text-ink'
                        : 'border-berry/30 bg-berry/10 text-berry'
                    }`}
                  >
                    {!deployed ? 'Not configured' : activePrice ? (activePrice.isValid ? 'Valid' : activePrice.reason) : 'No feed'}
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <div className="stamp text-[10px] text-ink/48">Price (ASE)</div>
                    <div className="tnum mt-1 text-[14px] font-medium text-ink">{activePrice ? formatUnits(activePrice.price, 18, 6) : '—'}</div>
                  </div>
                  <div>
                    <div className="stamp text-[10px] text-ink/48">Spot</div>
                    <div className="tnum mt-1 text-[14px] font-medium text-ink">
                      {activePrice?.spotPrice !== undefined ? formatUnits(activePrice.spotPrice, 18, 6) : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="stamp text-[10px] text-ink/48">TWAP</div>
                    <div className="tnum mt-1 text-[14px] font-medium text-ink">
                      {activePrice?.twapPrice !== undefined ? formatUnits(activePrice.twapPrice, 18, 6) : '—'}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {collaterals.map((entry) => (
                      <button
                        key={entry.asset.address}
                        type="button"
                        onClick={() => setSelectedAsset(entry.asset.address)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                          entry.asset.address === activeCollateral?.asset.address
                            ? 'border-ink bg-ink text-paper'
                            : 'border-line-soft bg-paper text-ink/65 hover:text-ink'
                        }`}
                      >
                        {entry.asset.symbol}
                      </button>
                    ))}
                  </div>
                  {deployed && activeCollateral && (
                    <button
                      type="button"
                      onClick={() => void refreshPrice(activeCollateral.asset.address)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 py-1 text-[11.5px] font-medium text-ink/70 transition-colors hover:text-ink"
                    >
                      <RefreshCw className="h-3 w-3" /> Refresh price
                    </button>
                  )}
                </div>
                <p className="mt-3 text-[11.5px] text-ink/45">
                  Risk-increasing operations revert when the oracle is stale, deviates from TWAP, or liquidity is too
                  low. Refresh rolls the TWAP window (a free read plus one signed transaction).
                </p>
              </div>

              <div className="rounded-2xl border border-line-soft bg-chalk/55 p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-[14px] font-semibold text-ink">
                    AMM depth &amp; exit slippage · {activeCollateral?.asset.symbol ?? '—'}
                  </span>
                  <span className="text-[11.5px] text-ink/50">Live AuraSwap pool reserves</span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-ink/45">Pool token reserve</div>
                    <div className="tnum mt-1 text-[14px] font-semibold text-ink">
                      {activeCollateral?.ammAssetReserve
                        ? `${formatUnits(activeCollateral.ammAssetReserve, activeCollateral.asset.decimals, 2)} ${activeCollateral.asset.symbol}`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-ink/45">Pool ASE reserve</div>
                    <div className="tnum mt-1 text-[14px] font-semibold text-ink">
                      {activeCollateral?.ammAseReserve
                        ? `${formatUnits(activeCollateral.ammAseReserve, 18, 0)} ASE`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-ink/45">Effective HF (exit-adjusted)</div>
                    <div className="tnum mt-1 text-[14px] font-semibold text-ink">
                      {connected && borrowedNum > 0 && depthRisk.effectiveHealthFactor !== null
                        ? `${depthRisk.effectiveHealthFactor.toFixed(2)} (${depthRisk.maxSlippagePct}% slip)`
                        : 'No active debt'}
                    </div>
                  </div>
                </div>
                {connected && depthRisk.maxSlippagePct >= DEPTH_WARNING_SLIPPAGE_PCT && (
                  <p className="mt-3 text-[11.5px] text-amber-600">
                    Thin AMM depth for {depthRisk.constrainedAsset}: liquidating full supplied collateral would incur ~{depthRisk.maxSlippagePct}% AuraSwap slippage.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-line-soft bg-chalk/55 p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-[14px] font-semibold text-ink">Soft-Landing Guard</span>
                  <span className="text-[11.5px] text-ink/50">
                    Alert at HF &lt; {warnThreshold.toFixed(2)} · 0.2% guard fee vs 5% liquidation penalty
                  </span>
                </div>
                <p className="mt-2 text-[12px] leading-5 text-ink/65">
                  Instead of losing the full 5% liquidation bonus at HF &lt; 1.0, <code className="font-mono text-[11px]">AseloGuard</code> rebates ~4.8% back to the borrower (keeping 0.2% for the keeper). You can also self-heal before liquidation below.
                </p>
                {guardAddress && (
                  <p className="mt-1.5 break-all font-mono text-[11px] text-ink/50">
                    Guard contract: {nativeAddress(guardAddress)}
                  </p>
                )}
                {(() => {
                  const targetHf = 130n; // 1.30x scaled by 100
                  const safeDebtMax = (position.liquidationPowerAse * 100n) / targetHf;
                  const healNeedAse =
                    position.borrowed > safeDebtMax ? position.borrowed - safeDebtMax : 0n;
                  const canSelfHeal =
                    connected &&
                    deployed &&
                    !busy &&
                    position.borrowed > 0n &&
                    healthFactor < warnThreshold &&
                    healNeedAse > 0n &&
                    nativeDebtValueAse >= healNeedAse &&
                    walletBalance >= healNeedAse;

                  return (
                    <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-line-soft bg-paper px-4 py-3 text-[12px]">
                      <div className="min-w-0 flex-1">
                        <span className="text-ink/55">Your position: </span>
                        <span className="tnum font-semibold text-ink">
                          {!connected
                            ? 'Connect wallet'
                            : position.borrowed === 0n
                              ? 'No active debt'
                              : `HF ${healthFactor.toFixed(2)}${healthFactor < warnThreshold ? ' · Below guard threshold' : ' · Protected'}`}
                        </span>
                        {connected && position.borrowed > 0n && healNeedAse > 0n && (
                          <span className="ml-2 text-ink/55">
                            (Repay {formatUnits(healNeedAse, 18, 2)} ASE to reach HF 1.30)
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={!canSelfHeal}
                        onClick={() => void repay(formatPlainUnits(healNeedAse, 18))}
                        className="shrink-0 cursor-pointer rounded-lg bg-ink px-3 py-1.5 text-[11.5px] font-semibold text-paper disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        Heal to HF 1.30
                      </button>
                    </div>
                  );
                })()}
              </div>

              <LiquidationPanel
                deployed={deployed}
                connected={connected}
                assets={collaterals}
                busy={action.status === 'submitting' || action.status === 'pending'}
                onCheck={checkPosition}
                onLiquidate={liquidate}
              />

              <div className="flex items-center justify-between rounded-2xl border border-line-soft bg-chalk/45 px-5 py-4 text-[13px]">
                <span className="text-ink/65">Refresh on-chain state</span>
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-paper px-3.5 py-2 text-[12.5px] font-medium text-ink transition-colors hover:bg-mist"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Refresh</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'supplied' && (
            <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-chalk/60 px-4 py-3 text-[12px]">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-ink/75">
                <span>
                  <strong className="font-mono text-berry">1. Supply</strong> earns APR and backs your borrow limit
                </span>
                <span>
                  <strong className="font-mono text-berry">2. Borrow</strong> draws any asset up to LTV
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-line-soft bg-chalk/55 p-4 sm:grid-cols-4">
              <div><div className="text-[10px] uppercase tracking-wider text-ink/45">Supply as collateral</div><div className="tnum mt-1 text-[15px] font-semibold text-ink">{fmt(position.totalCollateralAse, 2)} ASE</div></div>
              <div><div className="text-[10px] uppercase tracking-wider text-ink/45">Borrowed</div><div className="tnum mt-1 text-[15px] font-semibold text-ink">{fmt(position.borrowed, 2)} ASE</div></div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-ink/45">Health factor</div>
                <div className="tnum mt-1 text-[15px] font-semibold text-ink">{connected && borrowedNum > 0 ? healthFactor.toFixed(2) : '—'}</div>
                {connected && borrowedNum > 0 && depthRisk.effectiveHealthFactor !== null && (
                  <div className="tnum mt-0.5 text-[10.5px] text-ink/50">
                    Exit-adj: {depthRisk.effectiveHealthFactor.toFixed(2)}
                    {depthRisk.maxSlippagePct >= DEPTH_WARNING_SLIPPAGE_PCT ? ` (${depthRisk.maxSlippagePct}% slip)` : ''}
                  </div>
                )}
              </div>
              <div><div className="text-[10px] uppercase tracking-wider text-ink/45">Borrow capacity used</div><div className="tnum mt-1 text-[15px] font-semibold text-ink">{connected && borrowLimitNum > 0 ? `${borrowUsedPct}%` : '—'}</div></div>
            </div>
            <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col">
            <section className="flex min-w-0 flex-1 flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-[1.45rem] font-semibold tracking-[-0.025em] text-ink">Supply &amp; withdraw</h1>
                  <p className="mt-1 text-[13.5px] text-ink/58">
                    {supplySymbol} deposits earn {deployed && supplyAprForPanel !== null ? `${supplyAprForPanel.toFixed(2)}% APR` : 'rate unavailable'} from borrowers in this market.
                  </p>
                  <p className="mt-1 max-w-[46ch] text-[12px] text-ink/48">
                    {supplySymbol === 'ASE'
                      ? 'Supplied ASE earns interest from ASE borrowers and backs token borrows at 50% LTV. It does not back an ASE borrow.'
                      : `Supplied ${supplySymbol} earns interest from ${supplySymbol} borrowers and also backs your borrow limit at its LTV.`}
                  </p>
                </div>

                <div className="inline-flex rounded-xl border border-line-soft bg-chalk p-1">
                  {(['supply', 'withdraw'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSupplyMode(m)}
                      className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-[12.5px] font-medium capitalize transition-colors ${
                        supplyMode === m ? 'bg-ink text-paper' : 'text-ink/60 hover:text-ink'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-1 flex-col rounded-2xl border border-line-soft bg-chalk/60 p-5">
                <div role="group" aria-label="Supply asset" className="mb-3 flex flex-wrap gap-1.5">
                  {[{ address: 'ASE', symbol: 'ASE' }, ...collaterals.map((e) => ({ address: e.asset.address, symbol: e.asset.symbol }))].map((asset) => (
                    <button key={asset.address} type="button" onClick={() => setSupplyAsset(asset.address)} className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${supplyAsset === asset.address ? 'border-ink bg-ink text-paper' : 'border-line-soft bg-paper text-ink/65 hover:text-ink'}`}>
                      {asset.symbol}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between text-[12px] text-ink/55">
                  <span className="stamp text-[10px]">{supplyMode === 'supply' ? 'Supply amount' : 'Withdraw amount'}</span>
                  <span className="tnum">
                    {supplyMode === 'supply'
                      ? `Wallet: ${formatUnits(supplyWallet, supplyDecimals, 2)} ${supplySymbol}`
                      : `Supplied: ${formatUnits(supplyDeposited, supplyDecimals, 2)} ${supplySymbol}`}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-3 rounded-xl border border-line bg-paper px-4 py-3">
                  <input
                    type="number"
                    min="0"
                    step="10"
                    value={supplyAmount}
                    onChange={(e) => setSupplyAmount(e.target.value)}
                    aria-label="Supply or withdraw amount"
                    className="tnum w-full bg-transparent font-[family-name:var(--font-display)] text-[1.6rem] font-semibold text-ink outline-none"
                  />
                  <span className="text-[13px] font-semibold text-ink/55">{supplySymbol}</span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {[250, 500, 1000, 2500].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSupplyAmount(String(preset))}
                      className="tnum cursor-pointer rounded-lg border border-line-soft bg-paper px-3 py-1.5 text-[12px] font-medium text-ink/75 transition-colors hover:border-line hover:text-ink"
                    >
                      {preset.toLocaleString()}
                    </button>
                  ))}
                  {connected && maxSupplyInput > 0n && (
                    <button
                      type="button"
                      onClick={() => setSupplyAmount(formatPlainUnits(maxSupplyInput, supplyDecimals))}
                      className="tnum cursor-pointer rounded-lg border border-berry/40 bg-berry/10 px-3 py-1.5 text-[12px] font-semibold text-berry transition-colors hover:bg-berry/15"
                    >
                      Max
                    </button>
                  )}
                </div>

                <div className="mt-5 space-y-2 border-t border-line-soft pt-4 text-[13px]">
                  <div className="flex justify-between">
                    <span className="text-ink/60">{supplyMode === 'supply' ? 'Indicative 30-day interest (APR estimate)' : 'Current supplied balance'}</span>
                    <span className="tnum font-medium text-ink">
                      {supplyMode === 'supply' && deployed && supplyAprForPanel !== null ? `+${((toNum(parsedSupplyWei) * (supplyAprForPanel / 100)) / 12).toFixed(2)} ${supplySymbol}` : formatUnits(supplyDeposited, supplyDecimals, 2) + ' ' + supplySymbol}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink/60">New supplied balance</span>
                    <span className="tnum font-medium text-ink">
                      {supplyMode === 'supply'
                        ? formatUnits(supplyDeposited + parsedSupplyWei, supplyDecimals, 2)
                        : formatUnits(
                            supplyDeposited > parsedSupplyWei ? supplyDeposited - parsedSupplyWei : 0n,
                            supplyDecimals,
                            2,
                          )}{' '}
                      {supplySymbol}
                    </span>
                  </div>
                </div>

                {supplyDisabledReason && deployed && connected && (
                  <p role="status" className="mt-3 text-[12px] text-ink/55">{supplyDisabledReason}</p>
                )}

                <button
                  type="button"
                  disabled={!canExecuteSupply || busy}
                  onClick={() =>
                    void (supplyMode === 'supply'
                      ? supplyCollateral
                        ? supplyToken(supplyCollateral.asset.address, supplyAmount, supplyDecimals)
                        : supply(supplyAmount)
                      : supplyCollateral
                        ? withdrawToken(supplyCollateral.asset.address, supplyAmount, supplyDecimals)
                        : withdraw(supplyAmount))
                  }
                  className="mt-auto w-full cursor-pointer rounded-xl bg-berry px-5 py-3 text-[13.5px] font-semibold text-[#edf3ee] transition-colors hover:bg-berry-deep disabled:cursor-not-allowed disabled:bg-ink/10 disabled:text-ink/45"
                >
                  {!deployed
                    ? 'Contracts not configured'
                    : !connected
                      ? 'Connect wallet first'
                      : supplyMode === 'supply'
                        ? `Supply ${formatAmountInput(supplyAmount)} ${supplySymbol}`
                        : `Withdraw ${formatAmountInput(supplyAmount)} ${supplySymbol}`}
                </button>
              </div>

            </section>
            </div>
            <div className="flex min-w-0 flex-col">
            <section className="flex min-w-0 flex-1 flex-col gap-5">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-[1.45rem] font-semibold tracking-[-0.025em] text-ink">Borrow &amp; repay</h1>
                  <p className="mt-1 text-[13.5px] text-ink/58">
                    Borrow {borrowSymbol} against your supplied collateral at {deployed && selectedBorrowMarket ? `${(toNum(selectedBorrowMarket.borrowApr) * 100).toFixed(2)}% APR` : 'rate unavailable'}.
                  </p>
                  <p className="mt-1 max-w-[46ch] text-[12px] text-ink/48">You can borrow only from liquidity supplied to this asset's market. Your selected collateral secures the total debt across markets.</p>
                </div>

                <div className="inline-flex rounded-xl border border-line-soft bg-chalk p-1">
                  {(['borrow', 'repay'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setBorrowMode(m)}
                      className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-[12.5px] font-medium capitalize transition-colors ${
                        borrowMode === m ? 'bg-ink text-paper' : 'text-ink/60 hover:text-ink'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-1 flex-col rounded-2xl border border-line-soft bg-chalk/60 p-5">
                <div role="group" aria-label="Borrow asset" className="mb-3 flex flex-wrap gap-1.5">
                  {[{ address: 'ASE', symbol: 'ASE' }, ...collaterals.map((entry) => ({ address: entry.asset.address, symbol: entry.asset.symbol }))].map((asset) => (
                    <button key={asset.address} type="button" onClick={() => setBorrowAsset(asset.address)} className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${borrowAsset === asset.address ? 'border-ink bg-ink text-paper' : 'border-line-soft bg-paper text-ink/65 hover:text-ink'}`}>
                      {asset.symbol}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between text-[12px] text-ink/55">
                  <span className="stamp text-[10px]">{borrowMode === 'borrow' ? 'Borrow amount' : 'Repay amount'}</span>
                  <span className="tnum">
                    {borrowMode === 'borrow'
                      ? `Available: ${borrowCollateral && tokenBorrowCap !== null ? formatUnits(tokenBorrowCap, borrowDecimals, 2) + ' ' + borrowSymbol : formatUnits(maxAseBorrowable, 18, 2) + ' ASE'}`
                      : `Outstanding: ${formatUnits(borrowOutstanding, borrowDecimals, 2)} ${borrowSymbol}`}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-3 rounded-xl border border-line bg-paper px-4 py-3">
                  <input
                    type="number"
                    min="0"
                    step="10"
                    value={borrowAmount}
                    onChange={(e) => setBorrowAmount(e.target.value)}
                    aria-label="Borrow or repay amount"
                    className="tnum w-full bg-transparent font-[family-name:var(--font-display)] text-[1.6rem] font-semibold text-ink outline-none"
                  />
                  <span className="text-[13px] font-semibold text-ink/55">{borrowSymbol}</span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {[250, 500, 1000, 2000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBorrowAmount(String(preset))}
                      className="tnum cursor-pointer rounded-lg border border-line-soft bg-paper px-3 py-1.5 text-[12px] font-medium text-ink/75 transition-colors hover:border-line hover:text-ink"
                    >
                      {preset.toLocaleString()}
                    </button>
                  ))}
                  {connected && maxBorrowInput > 0n && (
                    <button
                      type="button"
                      onClick={() => setBorrowAmount(formatPlainUnits(maxBorrowInput, borrowDecimals))}
                      className="tnum cursor-pointer rounded-lg border border-berry/40 bg-berry/10 px-3 py-1.5 text-[12px] font-semibold text-berry transition-colors hover:bg-berry/15"
                    >
                      Max
                    </button>
                  )}
                </div>

                <div className="mt-5 space-y-2 border-t border-line-soft pt-4 text-[13px]">
                  <div className="flex justify-between">
                    <span className="text-ink/60">New borrowed balance</span>
                    <span className="tnum font-medium text-ink">
                      {borrowMode === 'borrow'
                        ? formatUnits(borrowOutstanding + parsedBorrowWei, borrowDecimals, 2)
                        : formatUnits(
                            borrowOutstanding > parsedBorrowWei ? borrowOutstanding - parsedBorrowWei : 0n,
                            borrowDecimals,
                            2,
                          )}{' '}
                      {borrowSymbol}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink/60">Current health factor</span>
                    <span className="tnum font-semibold text-ink">{borrowedNum > 0 ? healthFactor.toFixed(2) : 'No debt'}</span>
                  </div>
                  <p className="text-[11.5px] text-ink/50">The contract re-checks collateral value, total debt and Health Factor before every new borrow.</p>
                </div>

                {borrowDisabledReason && deployed && connected && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <p role="status" className="text-[12px] text-ink/55">{borrowDisabledReason}</p>
                    {borrowMode === 'borrow' && borrowCollateral && !borrowPrice?.isValid && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void refreshPrice(borrowCollateral.asset.address)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 py-1 text-[11.5px] font-medium text-ink/70 transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <RefreshCw className="h-3 w-3" /> Refresh {borrowSymbol} price
                      </button>
                    )}
                  </div>
                )}
                {borrowMode === 'borrow' && position.totalCollateralAse === 0n && (
                  <p className="mt-2 text-[12px] text-ink/55">
                    Nothing supplied yet. Supply a token (AURA, NOVA, PULSE, ZEPH, ORB) to borrow ASE, or supply ASE to
                    borrow tokens — the supplied balance is your collateral.
                  </p>
                )}

                <button
                  type="button"
                  disabled={!canExecuteBorrow || busy}
                  onClick={() =>
                    void (borrowMode === 'borrow'
                      ? borrowCollateral
                        ? borrowToken(borrowCollateral.asset.address, borrowAmount, borrowDecimals)
                        : borrow(borrowAmount)
                      : borrowCollateral
                        ? repayToken(borrowCollateral.asset.address, borrowAmount, borrowDecimals)
                        : repay(borrowAmount))
                  }
                  className="mt-auto w-full cursor-pointer rounded-xl bg-berry px-5 py-3 text-[13.5px] font-semibold text-[#edf3ee] transition-colors hover:bg-berry-deep disabled:cursor-not-allowed disabled:bg-ink/10 disabled:text-ink/45"
                >
                  {!deployed
                    ? 'Contracts not configured'
                    : !connected
                      ? 'Connect wallet first'
                      : borrowMode === 'borrow'
                        ? `Borrow ${formatAmountInput(borrowAmount)} ${borrowSymbol}`
                        : `Repay ${formatAmountInput(borrowAmount)} ${borrowSymbol}`}
                </button>
              </div>
            </section>
            </div>
            </div>
            </div>
          )}

          {activeTab === 'split' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[1.45rem] font-semibold tracking-[-0.025em] text-ink">Split allocation</h1>
                <p className="mt-1 text-[13.5px] text-ink/58">
                  Distribute a portfolio value or target debt across markets. Each row is a separate signed transaction.
                </p>
              </div>
              <SplitPlanner
                mode="supply"
                markets={splitMarkets}
                freeBorrowAse={splitFreeBorrowAse}
                enabled={deployed && connected}
                busy={busy}
                onExecute={(entry, amount) =>
                  entry.id === 'ASE'
                    ? supply(formatPlainUnits(amount, entry.decimals))
                    : supplyToken(entry.id, formatPlainUnits(amount, entry.decimals), entry.decimals)
                }
              />
              <SplitPlanner
                mode="borrow"
                markets={splitMarkets}
                freeBorrowAse={splitFreeBorrowAse}
                enabled={deployed && connected && position.oracleOk && !market.borrowPaused && !market.marketPaused}
                busy={busy}
                onExecute={(entry, amount) =>
                  entry.id === 'ASE'
                    ? borrow(formatPlainUnits(amount, entry.decimals))
                    : borrowToken(entry.id, formatPlainUnits(amount, entry.decimals), entry.decimals)
                }
              />
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="max-w-2xl space-y-6">
              <div>
                <h1 className="text-[1.45rem] font-semibold tracking-[-0.025em] text-ink">Settings</h1>
                <p className="mt-1 text-[13.5px] text-ink/58">Deployment, contract addresses and health factor alerts.</p>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="text-[14px] font-medium text-ink">Deployment</div>
                  <div className="mt-0.5 text-[12.5px] text-ink/55">
                    AseloCore and OracleManager are launched by your wallet. This is a testnet operation, not a
                    trading action, so it lives here instead of on the market page.
                  </div>
                </div>
                {deployed ? (
                  <div className="rounded-2xl border border-line-soft bg-chalk/55 p-5">
                    <div className="text-[13px] font-semibold text-ink">Contracts are deployed</div>
                    <p className="mt-1 text-[12.5px] text-ink/55">
                      This build talks to the deployment listed below. The launcher is hidden while a deployment is
                      active so a second copy is never deployed by accident.
                    </p>
                    {DEPLOY_UI_ENABLED && (
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (!window.confirm('Forget the deployment saved in this browser and show the launcher again?')) return;
                            clearDeployment();
                            window.location.reload();
                          }}
                          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line-soft bg-paper px-3.5 py-2 text-[12.5px] font-medium text-ink hover:bg-chalk"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Reset deployment manifest
                        </button>
                        <span className="text-[11.5px] text-ink/50">
                          Clears this browser only. Build variables still point at the deployment above.
                        </span>
                      </div>
                    )}
                  </div>
                ) : DEPLOY_UI_ENABLED ? (
                  <DeployPanel
                    client={deployClient}
                    account={address}
                    connecting={connecting}
                    onConnect={() => void connect()}
                  />
                ) : (
                  <div className="rounded-2xl border border-line-soft bg-chalk/55 p-5">
                    <div className="text-[13px] font-semibold text-ink">Deployment is not available in this build</div>
                    <p className="mt-1 text-[12.5px] text-ink/55">
                      The protocol owner deploys Aselo once and ships the addresses in the build. Users only connect a
                      wallet and trade. Set <span className="font-mono">VITE_ASELO_POOL</span> and{' '}
                      <span className="font-mono">VITE_ASELO_ORACLE</span> to point this build at a deployment.
                    </p>
                  </div>
                )}
              </div>

              <div className="divide-y divide-line-soft rounded-2xl border border-line-soft bg-chalk/55">
                <div className="flex items-center justify-between gap-4 p-5">
                  <div>
                    <div className="text-[14px] font-medium text-ink">Health warning threshold</div>
                    <div className="mt-0.5 text-[12.5px] text-ink/55">
                      Show caution badge when health factor drops below this level.
                    </div>
                  </div>
                  <div className="inline-flex rounded-xl border border-line-soft bg-paper p-1">
                    {([1.25, 1.5] as const).map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setWarnThreshold(val)}
                        className={`tnum cursor-pointer rounded-lg px-3 py-1 text-[12px] font-medium ${
                          warnThreshold === val ? 'bg-ink text-paper' : 'text-ink/60 hover:text-ink'
                        }`}
                      >
                        {val.toFixed(2)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 p-5">
                  <div>
                    <div className="text-[14px] font-medium text-ink">Asentum RPC</div>
                    <div className="mt-0.5 break-all text-[12.5px] text-ink/55">{RPC_URL}</div>
                  </div>
                  <span className="rounded-full border border-line-soft bg-paper px-3 py-1 text-[12px] font-medium text-ink/75">
                    {deployed ? 'Live' : 'Not configured'}
                  </span>
                </div>

                {deployed && (
                  <div className="flex items-center justify-between gap-4 p-5">
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-medium text-ink">Soft-Landing Guard (AseloGuard)</div>
                      <div className={`mt-0.5 text-[12.5px] text-ink/55 ${guardAddress ? 'break-all' : ''}`}>
                        {guardAddress
                          ? `Deployed at ${nativeAddress(guardAddress)}`
                          : 'Deploy peripheral guard contract (2 tx: deploy + init with 0.2% keeper fee).'}
                      </div>
                      {guardStatus && (
                        <div className="mt-1 break-all font-mono text-[11.5px] text-[#B87A5A]">{guardStatus}</div>
                      )}
                    </div>
                    {DEPLOY_UI_ENABLED && (
                      <button
                        type="button"
                        disabled={guardDeploying || !connected}
                        onClick={async () => {
                          setGuardDeploying(true);
                          setGuardStatus(null);
                          try {
                            const addr = await deployGuard(deployClient, PROTOCOL_ADDRESSES.pool, setGuardStatus);
                            setGuardAddress(addr);
                            setGuardStatus(`Deployed & initialized: ${nativeAddress(addr)}`);
                          } catch (err) {
                            setGuardStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
                          } finally {
                            setGuardDeploying(false);
                          }
                        }}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-paper px-3.5 py-2 text-[12.5px] font-medium text-ink transition-colors hover:bg-mist disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {guardDeploying ? 'Deploying…' : guardAddress ? 'Redeploy AseloGuard' : 'Deploy AseloGuard'}
                      </button>
                    )}
                  </div>
                )}

                <div className="p-5">
                  <div className="text-[14px] font-medium text-ink">Contract addresses</div>
                  <dl className="mt-3 space-y-1.5 text-[12px]">
                    {[
                      ['AseloCore', PROTOCOL_ADDRESSES.pool],
                      ['OracleManager', PROTOCOL_ADDRESSES.oracle],
                      ['AseloGuard', guardAddress],
                      ...collaterals.map(
                        (entry) => [`${entry.asset.symbol} collateral`, entry.asset.address] as [string, string],
                      ),
                    ].map(([label, value]) => (
                      <div key={label} className="flex items-start justify-between gap-4">
                        <dt className="shrink-0 text-ink/55">{label}</dt>
                        <dd className="tnum break-all text-right font-mono text-[11px] text-ink/80">
                          {value ? nativeAddress(value) : 'not set'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <div className="flex items-center justify-between gap-4 p-5">
                  <div>
                    <div className="text-[14px] font-medium text-ink">Refresh on-chain state</div>
                    <div className="mt-0.5 text-[12.5px] text-ink/55">State also refreshes every 12 seconds.</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refresh()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-paper px-3.5 py-2 text-[12.5px] font-medium text-ink transition-colors hover:bg-mist"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>
            </div>
          )}
          </div>
        </main>

      </div>

      {/* Bottom Status Bar */}
      <footer className="border-t border-line-soft bg-chalk/60">
        <div className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-3 text-[11.5px] text-ink/50 sm:px-6">
          <span>
            {deployed
              ? 'All balances and rates are read from the deployed Asentum testnet contracts.'
              : 'No deployment configured — values cannot be shown until contracts are deployed.'}
          </span>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => onOpenModal('Documentation')} className="cursor-pointer transition-colors hover:text-ink">
              Docs
            </button>
            <span>Settled on Asentum</span>
            <a
              href="https://github.com/Juniorj87/aselo"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub repository"
              title="GitHub"
              className="inline-flex items-center transition-colors hover:text-ink"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
              </svg>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

interface LiquidationPanelProps {
  deployed: boolean;
  connected: boolean;
  assets: CollateralSnapshot[];
  busy: boolean;
  onCheck: (user: string) => Promise<PositionSnapshot | null>;
  onLiquidate: (
    borrower: string,
    collateralToken: string,
    debtToken: string | null,
    amount: string,
    decimals?: number,
  ) => Promise<void> | void;
}

/**
 * Permissionless liquidation UI. The contract decides whether the position is
 * unsafe; this panel only reads it and sends the call. Values come from
 * getUserPosition, never from local math.
 */
function LiquidationPanel({ deployed, connected, assets, busy, onCheck, onLiquidate }: LiquidationPanelProps) {
  const [borrower, setBorrower] = useState('');
  const [collateralAddr, setCollateralAddr] = useState('');
  const [debtAsset, setDebtAsset] = useState('ASE');
  const [amount, setAmount] = useState('');
  const [preview, setPreview] = useState<PositionSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const active = assets.find((entry) => entry.asset.address === collateralAddr) ?? assets[0] ?? null;
  const symbol = active?.asset.symbol ?? 'collateral';
  const debtToken = debtAsset === 'ASE' ? null : debtAsset;
  const debtSymbol = debtToken ? active?.asset.symbol ?? 'token' : 'ASE';
  const debtDecimals = debtToken ? active?.asset.decimals ?? 18 : 18;

  const hf = preview ? Number(preview.healthFactor) / 1e18 : null;
  const unhealthy = hf !== null && hf < 1;
  const canCheck = deployed && borrower.trim().length > 0 && !checking;
  const canLiquidate =
    deployed && connected && unhealthy && Boolean(active) && Number(amount) > 0 && !busy;

  const check = async () => {
    setChecking(true);
    setError(null);
    setPreview(null);
    try {
      const position = await onCheck(borrower);
      if (!position) {
        setError('Enter a borrower address.');
      } else {
        setPreview(position);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="rounded-2xl border border-line-soft bg-chalk/55 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[14px] font-semibold text-ink">Liquidation</span>
        <span className="text-[11.5px] text-ink/45">Permissionless · anyone may repay an unsafe borrow</span>
      </div>
      <p className="mt-1 max-w-[90ch] text-[12.5px] text-ink/58">
        A position is liquidatable when its health factor falls below 1.00. The liquidator repays part of the debt and
        receives the matching collateral plus the liquidation bonus. The contract caps the repayment and re-checks
        everything on-chain.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <input
          type="text"
          value={borrower}
          onChange={(e) => setBorrower(e.target.value)}
          placeholder="Borrower address (ase1… or 0x…)"
          aria-label="Borrower address"
          className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-3.5 py-2 text-[12.5px] text-ink outline-none placeholder:text-ink/35"
        />
        <button
          type="button"
          disabled={!canCheck}
          onClick={() => void check()}
          className="cursor-pointer rounded-xl border border-line bg-paper px-3.5 py-2 text-[12.5px] font-medium text-ink transition-colors hover:bg-mist disabled:cursor-not-allowed disabled:opacity-45"
        >
          {checking ? 'Checking…' : 'Check position'}
        </button>
      </div>

      {error && <p className="mt-2 text-[12px] text-berry">{error}</p>}

      {preview && (
        <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl border border-line-soft bg-paper/70 p-3 sm:grid-cols-4">
          <div>
            <div className="stamp text-[10px] text-ink/45">Health factor</div>
            <div className={`tnum mt-1 text-[14px] font-semibold ${unhealthy ? 'text-berry' : 'text-ink'}`}>
              {hf !== null ? hf.toFixed(2) : '—'}
            </div>
          </div>
          <div>
            <div className="stamp text-[10px] text-ink/45">Debt</div>
            <div className="tnum mt-1 text-[14px] font-medium text-ink">{formatUnits(preview.borrowed, 18, 2)} ASE</div>
          </div>
          <div>
            <div className="stamp text-[10px] text-ink/45">Collateral</div>
            <div className="tnum mt-1 text-[14px] font-medium text-ink">
              {formatUnits(preview.totalCollateralAse, 18, 2)} ASE
            </div>
          </div>
          <div>
            <div className="stamp text-[10px] text-ink/45">Status</div>
            <div className={`mt-1 text-[14px] font-medium ${unhealthy ? 'text-berry' : 'text-ink'}`}>
              {BigInt(preview.borrowed) === 0n
                ? 'No debt'
                : unhealthy
                  ? 'Liquidatable'
                  : 'Healthy'}
            </div>
          </div>
        </div>
      )}

      {preview && BigInt(preview.borrowed) > 0n && !unhealthy && (
        <p className="mt-2 text-[12px] text-ink/50">
          The health factor is 1.00 or higher, so the contract rejects a liquidation right now.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {assets.map((entry) => (
            <button
              key={entry.asset.address}
              type="button"
              onClick={() => setCollateralAddr(entry.asset.address)}
              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                entry.asset.address === active?.asset.address
                  ? 'border-ink bg-ink text-paper'
                  : 'border-line-soft bg-paper text-ink/65 hover:text-ink'
              }`}
            >
              {entry.asset.symbol}
            </button>
          ))}
        </div>
        <div className="inline-flex rounded-xl border border-line-soft bg-paper p-1">
          {['ASE', ...(active ? [active.asset.address] : [])].map((choice) => (
            <button
              key={choice}
              type="button"
              onClick={() => setDebtAsset(choice)}
              className={`cursor-pointer rounded-lg px-3 py-1 text-[12px] font-medium ${
                debtAsset === choice ? 'bg-ink text-paper' : 'text-ink/60 hover:text-ink'
              }`}
            >
              {choice === 'ASE' ? 'Debt in ASE' : `Debt in ${symbol}`}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3 rounded-xl border border-line bg-paper px-4 py-3">
        <input
          type="number"
          min="0"
          step="0.0001"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.0"
          aria-label={`Repay amount in ${debtSymbol}`}
          className="tnum w-full bg-transparent font-[family-name:var(--font-display)] text-[1.25rem] font-semibold text-ink outline-none placeholder:text-ink/30"
        />
        <span className="text-[13px] font-semibold text-ink/55">{debtSymbol}</span>
      </div>
      <button
        type="button"
        disabled={!canLiquidate}
        onClick={() => active && void onLiquidate(borrower, active.asset.address, debtToken, amount, debtDecimals)}
        className="mt-3 w-full cursor-pointer rounded-xl border border-berry/40 bg-berry/10 px-5 py-2.5 text-[13px] font-semibold text-berry transition-colors hover:bg-berry/15 disabled:cursor-not-allowed disabled:opacity-45"
      >
        {connected ? 'Liquidate position' : 'Connect a wallet to liquidate'}
      </button>
      <p className="mt-2 text-[11.5px] text-ink/45">
        Over-repayment is refunded (ASE) or capped at the position size. Price feeds must be valid for that asset.
      </p>
    </div>
  );
}
