// Typed read/write layer over the deployed ASELO contracts.
// Reads go through @asentum/sdk (no wallet). Writes go through @asentum/connect
// so the user signs with their own wallet extension — the app never holds keys.

import { AsentumClient as ReadClient, toAse1 } from '@asentum/sdk';
import { AsentumClient as WalletClient } from '@asentum/connect';
import { AURAS_AMM } from './assets';
import {
  COLLATERAL_DECIMALS,
  PROJECT_FEE_RECIPIENT,
  PROTOCOL_ADDRESSES,
  RPC_URL,
  TESTNET_CHAIN_ID,
} from './protocolConfig';

const WAD = 10n ** 18n;

export interface MarketSnapshot {
  availableLiquidity: bigint;
  totalSupplied: bigint;
  totalBorrows: bigint;
  totalReserves: bigint;
  safetyFund: bigint;
  totalBadDebt: bigint;
  socializedLoss: bigint;
  insolvent: bigint;
  supplyCap: bigint;
  borrowCap: bigint;
  supplyIndex: bigint;
  borrowIndex: bigint;
  utilization: bigint;
  borrowApr: bigint;
  supplyApr: bigint;
  reserveFactorBps: bigint;
  marketPaused: boolean;
  borrowPaused: boolean;
  lastAccrualTs: bigint;
}

export interface PositionSnapshot {
  supplied: bigint;
  borrowed: bigint;
  totalCollateralAse: bigint;
  maxBorrowAse: bigint;
  /** Borrow limit that ignores native ASE supply (ASE borrows cannot use it). */
  maxBorrowAseNoAse: bigint;
  liquidationPowerAse: bigint;
  healthFactor: bigint;
  /** Per-token supplied amounts, keyed by lowercase token address. Supply backs the borrow limit. */
  tokenSupplied: Record<string, bigint>;
  /** Per-token borrowed amounts, keyed by lowercase token address. */
  tokenBorrowed: Record<string, bigint>;
  oracleOk: boolean;
  pricesAsOf: bigint;
}

/** Per-token supply/borrow market (mirrors the contract's getTokenMarketState). */
export interface TokenMarketSnapshot {
  token: string;
  availableLiquidity: bigint;
  totalSupplied: bigint;
  totalBorrows: bigint;
  totalReserves: bigint;
  safetyFund: bigint;
  totalBadDebt: bigint;
  socializedLoss: bigint;
  insolvent: bigint;
  supplyCap: bigint;
  borrowCap: bigint;
  supplyIndex: bigint;
  borrowIndex: bigint;
  utilization: bigint;
  borrowApr: bigint;
  supplyApr: bigint;
  reserveFactorBps: bigint;
  marketPaused: boolean;
  borrowPaused: boolean;
  lastAccrualTs: bigint;
}

export interface CollateralConfig {
  token: string;
  ltvBps: bigint;
  liqThresholdBps: bigint;
  liqBonusBps: bigint;
  cap: bigint;
  totalDeposited: bigint;
  enabled: boolean;
}

export interface OraclePrice {
  price: bigint;
  isValid: boolean;
  reason: string;
  spotPrice?: bigint;
  twapPrice?: bigint;
  updatedAt?: bigint;
}

export const EMPTY_MARKET: MarketSnapshot = {
  availableLiquidity: 0n,
  totalSupplied: 0n,
  totalBorrows: 0n,
  totalReserves: 0n,
  safetyFund: 0n,
  totalBadDebt: 0n,
  socializedLoss: 0n,
  insolvent: 0n,
  supplyCap: 0n,
  borrowCap: 0n,
  supplyIndex: WAD,
  borrowIndex: WAD,
  utilization: 0n,
  borrowApr: 0n,
  supplyApr: 0n,
  reserveFactorBps: 0n,
  marketPaused: false,
  borrowPaused: false,
  lastAccrualTs: 0n,
};

export const EMPTY_POSITION: PositionSnapshot = {
  supplied: 0n,
  borrowed: 0n,
  totalCollateralAse: 0n,
  maxBorrowAse: 0n,
  maxBorrowAseNoAse: 0n,
  liquidationPowerAse: 0n,
  healthFactor: 100n * WAD,
  tokenSupplied: {},
  tokenBorrowed: {},
  oracleOk: true,
  pricesAsOf: 0n,
};

export const WALLET_STORAGE_KEY = 'aselo.walletAddress';
const LEGACY_WALLET_STORAGE_KEY = 'lendos.walletAddress';

function parseJson<T>(raw: unknown): T {
  if (typeof raw === 'string') return JSON.parse(raw) as T;
  if (raw && typeof raw === 'object') return raw as T;
  throw new Error('contract returned an unexpected value');
}

function big(value: unknown): bigint {
  return BigInt(String(value ?? '0'));
}

function mapMarket(raw: Record<string, unknown>): MarketSnapshot {
  return {
    availableLiquidity: big(raw.availableLiquidity),
    totalSupplied: big(raw.totalSupplied),
    totalBorrows: big(raw.totalBorrows),
    totalReserves: big(raw.totalReserves),
    safetyFund: big(raw.safetyFund),
    totalBadDebt: big(raw.totalBadDebt),
    socializedLoss: big(raw.socializedLoss),
    insolvent: big(raw.insolvent),
    supplyCap: big(raw.supplyCap),
    borrowCap: big(raw.borrowCap),
    supplyIndex: big(raw.supplyIndex),
    borrowIndex: big(raw.borrowIndex),
    utilization: big(raw.utilization),
    borrowApr: big(raw.borrowApr),
    supplyApr: big(raw.supplyApr),
    reserveFactorBps: big(raw.reserveFactorBps),
    marketPaused: Boolean(raw.marketPaused),
    borrowPaused: Boolean(raw.borrowPaused),
    lastAccrualTs: big(raw.lastAccrualTs),
  };
}

function mapTokenMap(raw: unknown): Record<string, bigint> {
  const out: Record<string, bigint> = {};
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) out[k.toLowerCase()] = big(v);
  }
  return out;
}

function mapPosition(raw: Record<string, unknown>): PositionSnapshot {
  return {
    supplied: big(raw.supplied),
    borrowed: big(raw.borrowed),
    totalCollateralAse: big(raw.totalCollateralAse),
    maxBorrowAse: big(raw.maxBorrowAse),
    // Older deployments do not return the ASE-free limit; fall back to the full one.
    maxBorrowAseNoAse:
      raw.maxBorrowAseNoAse === undefined ? big(raw.maxBorrowAse) : big(raw.maxBorrowAseNoAse),
    liquidationPowerAse: big(raw.liquidationPowerAse),
    healthFactor: big(raw.healthFactor),
    tokenSupplied: mapTokenMap(raw.tokenSupplied),
    tokenBorrowed: mapTokenMap(raw.tokenBorrowed),
    oracleOk: raw.oracleOk === undefined ? true : Boolean(raw.oracleOk),
    pricesAsOf: big(raw.pricesAsOf),
  };
}

function mapTokenMarket(raw: Record<string, unknown>): TokenMarketSnapshot {
  return {
    token: String(raw.token ?? ''),
    availableLiquidity: big(raw.availableLiquidity),
    totalSupplied: big(raw.totalSupplied),
    totalBorrows: big(raw.totalBorrows),
    totalReserves: big(raw.totalReserves),
    safetyFund: big(raw.safetyFund),
    totalBadDebt: big(raw.totalBadDebt),
    socializedLoss: big(raw.socializedLoss),
    insolvent: big(raw.insolvent),
    supplyCap: big(raw.supplyCap),
    borrowCap: big(raw.borrowCap),
    supplyIndex: big(raw.supplyIndex),
    borrowIndex: big(raw.borrowIndex),
    utilization: big(raw.utilization),
    borrowApr: big(raw.borrowApr),
    supplyApr: big(raw.supplyApr),
    reserveFactorBps: big(raw.reserveFactorBps),
    marketPaused: Boolean(raw.marketPaused),
    borrowPaused: Boolean(raw.borrowPaused),
    lastAccrualTs: big(raw.lastAccrualTs),
  };
}

function mapCollateral(raw: Record<string, unknown>): CollateralConfig {
  return {
    token: String(raw.token),
    ltvBps: big(raw.ltvBps),
    liqThresholdBps: big(raw.liqThresholdBps),
    liqBonusBps: big(raw.liqBonusBps),
    cap: big(raw.cap),
    totalDeposited: big(raw.totalDeposited),
    enabled: Boolean(raw.enabled),
  };
}

function isRateLimitError(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const record = err as { status?: unknown; code?: unknown; retryAfterMs?: unknown; message?: unknown };
  if (record.status === 429 || record.code === 'RATE_LIMITED') {
    const ms = Number(record.retryAfterMs);
    return Number.isFinite(ms) && ms > 0 ? ms : 1100;
  }
  const msg = typeof record.message === 'string' ? record.message : '';
  if (msg.includes('429') || msg.includes('RATE_LIMITED') || msg.includes('slow down')) {
    return 1100;
  }
  return null;
}

export class ProtocolReader {
  private readonly client: ReadClient;
  private active = 0;
  private readonly queue: Array<() => void> = [];
  private readonly maxConcurrent = 2;

  constructor(rpc = RPC_URL) {
    this.client = new ReadClient(rpc, { expectedChainId: TESTNET_CHAIN_ID });
  }

  private async schedule<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active++;
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          return await fn();
        } catch (err) {
          const waitMs = isRateLimitError(err);
          if (waitMs === null || attempt === 3) throw err;
          await new Promise<void>((resolve) => setTimeout(resolve, waitMs + attempt * 250));
        }
      }
      throw new Error('unreachable');
    } finally {
      this.active--;
      const next = this.queue.shift();
      if (next) next();
    }
  }

  private view<T>(address: string, method: string, args?: unknown[]): Promise<T> {
    return this.schedule(() => this.client.view<T>(address, method, args));
  }

  get rpc(): string {
    return this.client.rpcUrl;
  }

  async getMarket(): Promise<MarketSnapshot> {
    const raw = await this.view<Record<string, unknown>>(PROTOCOL_ADDRESSES.pool, 'getMarketState');
    return mapMarket(parseJson<Record<string, unknown>>(raw));
  }

  /** Null when the token has no supply/borrow market configured on-chain. */
  async getTokenMarket(token: string): Promise<TokenMarketSnapshot | null> {
    const raw = await this.view<unknown>(PROTOCOL_ADDRESSES.pool, 'getTokenMarketState', [token]);
    const parsed = parseJson<Record<string, unknown> | null>(raw);
    return parsed ? mapTokenMarket(parsed) : null;
  }

  async getPosition(address: string): Promise<PositionSnapshot> {
    const raw = await this.view<Record<string, unknown>>(
      PROTOCOL_ADDRESSES.pool,
      'getUserPosition',
      [address],
    );
    return mapPosition(parseJson<Record<string, unknown>>(raw));
  }

  async getCollateralConfigs(): Promise<CollateralConfig[]> {
    const raw = await this.view<unknown>(PROTOCOL_ADDRESSES.pool, 'getCollateralTokens');
    const list = parseJson<Record<string, unknown>[]>(raw);
    return list.map(mapCollateral);
  }

  async getPrice(asset: string): Promise<OraclePrice> {
    const raw = await this.view<unknown>(PROTOCOL_ADDRESSES.oracle, 'getPriceData', [asset]);
    const p = parseJson<Record<string, unknown>>(raw);
    return {
      price: big(p.price),
      isValid: Boolean(p.isValid),
      reason: String(p.reason ?? 'unknown'),
      spotPrice: p.spotPrice === undefined ? undefined : big(p.spotPrice),
      twapPrice: p.twapPrice === undefined ? undefined : big(p.twapPrice),
      updatedAt: p.updatedAt === undefined ? undefined : big(p.updatedAt),
    };
  }

  async getAuraPoolReserves(
    poolId: string,
    assetSide: 0 | 1,
  ): Promise<{ assetReserve: bigint; aseReserve: bigint }> {
    const raw = await this.view<unknown>(AURAS_AMM, 'consult', [poolId]);
    const snap = parseJson<Record<string, unknown>>(raw);
    const r0 = big(snap.reserve0);
    const r1 = big(snap.reserve1);
    return assetSide === 0
      ? { assetReserve: r0, aseReserve: r1 }
      : { assetReserve: r1, aseReserve: r0 };
  }

  async getAseBalance(address: string): Promise<bigint> {
    // Native account balances are queried by the canonical ase1 address.
    // Hex addresses are used for contract storage keys and ARC-20 calls only.
    const balance = await this.schedule(() => this.client.getBalance(toAse1(address)));
    return BigInt(balance.balance);
  }

  async getTokenSymbol(token: string): Promise<string> {
    try {
      return String(await this.view<string>(token, 'symbol'));
    } catch {
      return 'ARC-20';
    }
  }

  async getTokenBalance(token: string, address: string): Promise<bigint> {
    return big(await this.view<unknown>(token, 'balanceOf', [address]));
  }

  async getTokenAllowance(token: string, owner: string, spender: string): Promise<bigint> {
    return big(await this.view<unknown>(token, 'allowance', [owner, spender]));
  }

  /**
   * Real supply/borrow history derived from finalized contract events.
   * Values are cumulative net flows (Supplied − Withdrawn, Borrowed − Repaid),
   * which is what the events can prove. Not interpolated or generated.
   */
  /** Read any account's position (a liquidator needs the borrower's health). */
  async getPositionOf(user: string): Promise<PositionSnapshot> {
    return this.getPosition(user);
  }

  async getHistory(lookbackBlocks = 300): Promise<HistoryPoint[]> {
    const pool = PROTOCOL_ADDRESSES.pool;
    const tip = await this.schedule(() => this.client.getFinalizedNumber());
    const start = Math.max(1, tip - lookbackBlocks);
    // The public Asentum node returns HTTP 502 on wide getLogs ranges (>~100 blocks),
    // so scan in 100-block windows.
    const CHUNK = 100;
    const ranges: Array<[number, number]> = [];
    for (let from = start; from <= tip; from += CHUNK + 1) {
      ranges.push([from, Math.min(tip, from + CHUNK)]);
    }

    const fetchEvent = async (event: string) => {
      const batches = await Promise.all(
        ranges.map(([fromBlock, toBlock]) =>
          this.schedule(() =>
            this.client.getLogs({ address: pool, event, fromBlock, toBlock }),
          ).catch(() => []),
        ),
      );
      return batches.flat();
    };

    const [supplied, withdrawn, borrowed, repaid] = await Promise.all([
      fetchEvent('Supplied'),
      fetchEvent('Withdrawn'),
      fetchEvent('Borrowed'),
      fetchEvent('Repaid'),
    ]);

    type Entry = { block: number; index: number; supply: bigint; borrow: bigint };
    const entries: Entry[] = [];
    const push = (
      logs: typeof supplied,
      key: 'supply' | 'borrow',
      field: string,
      sign: 1n | -1n,
    ) => {
      for (const log of logs) {
        const data = log.data as Record<string, unknown> | null;
        const amount = big(data?.[field]) * sign;
        entries.push({
          block: log.blockNumber,
          index: log.logIndex,
          supply: key === 'supply' ? amount : 0n,
          borrow: key === 'borrow' ? amount : 0n,
        });
      }
    };
    push(supplied, 'supply', 'amount', 1n);
    push(withdrawn, 'supply', 'amount', -1n);
    push(borrowed, 'borrow', 'amount', 1n);
    push(repaid, 'borrow', 'repaid', -1n);

    entries.sort((a, b) => (a.block === b.block ? a.index - b.index : a.block - b.block));

    let netSupply = 0n;
    let netBorrow = 0n;
    const points: HistoryPoint[] = [];
    for (const entry of entries) {
      netSupply += entry.supply;
      netBorrow += entry.borrow;
      if (netSupply < 0n) netSupply = 0n;
      if (netBorrow < 0n) netBorrow = 0n;
      points.push({
        label: `#${entry.block}`,
        supplied: netSupply,
        available: netSupply > netBorrow ? netSupply - netBorrow : 0n,
      });
    }

    return points.slice(-60);
  }
}

export interface HistoryPoint {
  label: string;
  supplied: bigint;
  available: bigint;
}

export interface TxProgress {
  hash: string;
  status: 'submitted' | 'confirmed' | 'failed';
  error?: string;
}

type OnProgress = (progress: TxProgress) => void;

export class ProtocolWriter {
  private readonly client: WalletClient;
  private readonly readClient: ReadClient;
  private address: string | null = null;

  constructor(rpc = RPC_URL, initialAddress?: string | null, client?: WalletClient) {
    // A shared client lets the deploy launcher and the writer use one wallet
    // session (one extension connection) instead of two competing instances.
    this.client = client ?? new WalletClient({ rpc });
    this.readClient = new ReadClient(rpc, { expectedChainId: TESTNET_CHAIN_ID });
    if (initialAddress != null && initialAddress !== '') {
      this.address = initialAddress;
    }
  }

  get walletClient(): WalletClient {
    return this.client;
  }

  /**
   * Restore a previously connected wallet WITHOUT a popup: the SDK's
   * getAddress() returns the extension's already-authorized account, or null.
   * Only runs when the user connected before (storage flag) and has not since
   * clicked Disconnect, which clears the flag and blocks auto-restore.
   */
  async restoreSilent(): Promise<string | null> {
    if (this.address) return this.address;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(WALLET_STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_WALLET_STORAGE_KEY);
    } catch {
      stored = null;
    }
    if (!stored) return null;
    const current = await this.client.getAddress().catch(() => null);
    if (!current) {
      // Extension dropped the session: forget the stale address so the next
      // explicit Connect asks again instead of silently failing later.
      try {
        window.localStorage.removeItem(WALLET_STORAGE_KEY);
        window.localStorage.removeItem(LEGACY_WALLET_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
      return null;
    }
    this.address = current;
    return current;
  }

  get connected(): boolean {
    return this.address !== null;
  }

  get account(): string | null {
    return this.address;
  }

  async connect(): Promise<string> {
    // If we already have an address stored (e.g. from localStorage), use it
    // without popping up the wallet selector.
    if (this.address != null && this.address !== '') {
      return this.address;
    }
    const address = await this.client.connect();
    this.address = address;
    // Persist to localStorage so the next mount restores without a popup.
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(WALLET_STORAGE_KEY, address);
      } catch {
        // ignore storage errors
      }
    }
    return address;
  }

  async disconnect(): Promise<void> {
    await this.client.disconnect();
    this.address = null;
    // Clean the saved address so the next connect will prompt again.
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(WALLET_STORAGE_KEY);
        window.localStorage.removeItem(LEGACY_WALLET_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    }
  }

  /** Exact network fee paid (gasUsed * effectiveGasPrice) in wei, or 0n if unavailable. */
  private async computeNetworkFeeWei(txHash: string, receiptGasUsed?: string): Promise<bigint> {
    const [tx, chainInfo] = await Promise.all([
      this.readClient.getTransaction(txHash).catch(() => null),
      this.readClient.getChainInfo().catch(() => null),
    ]);
    const receiptGas = big(receiptGasUsed);
    const gasUsed = receiptGas > 0n ? receiptGas : big(tx?.gas);
    const txGasPrice = big(tx?.gasPrice);
    const gasPrice = txGasPrice > 0n ? txGasPrice : big(chainInfo?.latestHeader?.baseFeePerGas);
    return gasUsed > 0n && gasPrice > 0n ? gasUsed * gasPrice : 0n;
  }

  private async run(
    contract: string,
    method: string,
    args: unknown[],
    valueWei: bigint,
    onProgress?: OnProgress,
    chargeProjectFee = true,
  ): Promise<string> {
    const hash = await this.client.call(contract, method, args, valueWei);
    onProgress?.({ hash, status: 'submitted' });
    try {
      const receipt = await this.client.waitReceipt(hash);
      if (!receipt.success) {
        const error = String(receipt.error ?? 'transaction reverted');
        onProgress?.({ hash, status: 'failed', error });
        throw new Error(error);
      }
      const recipientAse1 = PROJECT_FEE_RECIPIENT ? toAse1(PROJECT_FEE_RECIPIENT) : '';
      if (chargeProjectFee && recipientAse1) {
        const rawSender = this.address ?? (typeof receipt.sender === 'string' ? receipt.sender : '');
        const senderAse1 = rawSender ? toAse1(rawSender) : '';
        if (senderAse1 !== recipientAse1) {
          const feeWei = await this.computeNetworkFeeWei(
            hash,
            receipt.gasUsed == null ? undefined : String(receipt.gasUsed),
          );
          if (feeWei > 0n) {
            const feeHash = await this.client.transfer(recipientAse1, feeWei);
            const feeReceipt = await this.client.waitReceipt(feeHash);
            if (!feeReceipt.success) {
              throw new Error(String(feeReceipt.error ?? 'project fee transfer failed'));
            }
          }
        }
      }
      onProgress?.({ hash, status: 'confirmed' });
      return hash;
    } catch (err) {
      // waitReceipt throws on timeout too; surface it but keep the hash.
      const message = err instanceof Error ? err.message : String(err);
      onProgress?.({ hash, status: 'failed', error: message });
      throw err;
    }
  }

  supply(amountWei: bigint, onProgress?: OnProgress): Promise<string> {
    return this.run(PROTOCOL_ADDRESSES.pool, 'supply', [], amountWei, onProgress);
  }

  withdraw(amountWei: bigint, onProgress?: OnProgress): Promise<string> {
    return this.run(PROTOCOL_ADDRESSES.pool, 'withdraw', [amountWei.toString()], 0n, onProgress);
  }

  borrow(amountWei: bigint, onProgress?: OnProgress): Promise<string> {
    return this.run(PROTOCOL_ADDRESSES.pool, 'borrow', [amountWei.toString()], 0n, onProgress);
  }

  repay(amountWei: bigint, onProgress?: OnProgress): Promise<string> {
    return this.run(PROTOCOL_ADDRESSES.pool, 'repay', [], amountWei, onProgress);
  }

  supplyToken(token: string, amountWei: bigint, onProgress?: OnProgress): Promise<string> {
    return this.run(PROTOCOL_ADDRESSES.pool, 'supplyToken', [token, amountWei.toString()], 0n, onProgress);
  }

  withdrawToken(token: string, amountWei: bigint, onProgress?: OnProgress): Promise<string> {
    return this.run(PROTOCOL_ADDRESSES.pool, 'withdrawToken', [token, amountWei.toString()], 0n, onProgress);
  }

  borrowToken(token: string, amountWei: bigint, onProgress?: OnProgress): Promise<string> {
    return this.run(PROTOCOL_ADDRESSES.pool, 'borrowToken', [token, amountWei.toString()], 0n, onProgress);
  }

  repayToken(token: string, amountWei: bigint, onProgress?: OnProgress): Promise<string> {
    return this.run(PROTOCOL_ADDRESSES.pool, 'repayToken', [token, amountWei.toString()], 0n, onProgress);
  }

  approveCollateral(token: string, amountWei: bigint, onProgress?: OnProgress): Promise<string> {
    return this.run(token, 'approve', [PROTOCOL_ADDRESSES.pool, amountWei.toString()], 0n, onProgress, false);
  }

  /**
   * Permissionless liquidation. `debtToken` is null for native ASE debt
   * (the ASE amount is sent as msg.value); for an ARC-20 debt the contract
   * pulls the tokens with transferFrom, so approve first.
   */
  liquidate(
    borrower: string,
    collateralToken: string,
    debtToken: string | null,
    amountWei: bigint,
    onProgress?: OnProgress,
  ): Promise<string> {
    return this.run(
      PROTOCOL_ADDRESSES.pool,
      'liquidate',
      [borrower, collateralToken, debtToken ?? '', amountWei.toString()],
      debtToken ? 0n : amountWei,
      onProgress,
    );
  }

  /**
   * Permissionless refresh: the core asks the oracle for a new TWAP snapshot and
   * caches it for free views. Needed when the market reports stale_price.
   */
  refreshPrice(token: string, onProgress?: OnProgress): Promise<string> {
    return this.run(PROTOCOL_ADDRESSES.pool, 'refreshPrice', [token], 0n, onProgress, false);
  }
}

// ── Formatting ────────────────────────────────────────────────────────────

export function formatPlainUnits(value: bigint, decimals = 18): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const fraction = abs % base;
  const fractionText = fraction.toString().padStart(decimals, '0').replace(/0+$/, '');
  const sign = negative ? '-' : '';
  return fractionText ? `${sign}${whole.toString()}.${fractionText}` : `${sign}${whole.toString()}`;
}

export function formatUnits(value: bigint, decimals = 18, maxFractionDigits = 2): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const fraction = abs % base;
  let fractionText = fraction.toString().padStart(decimals, '0');
  if (maxFractionDigits <= 0) {
    fractionText = '';
  } else {
    fractionText = fractionText.slice(0, maxFractionDigits).replace(/0+$/, '');
  }
  const wholeText = whole.toLocaleString('en-US');
  const sign = negative ? '-' : '';
  return fractionText ? `${sign}${wholeText}.${fractionText}` : `${sign}${wholeText}`;
}

/** Lossy numeric view for charts and simple arithmetic (never for storage). */
export function weiToNumber(value: bigint, decimals = 18): number {
  const scale = 10n ** BigInt(decimals);
  return Number((value * 1_000_000n) / scale) / 1_000_000;
}

export function parseUnits(input: string, decimals = 18): bigint {
  const trimmed = input.trim();
  if (!trimmed || !/^\d*\.?\d*$/.test(trimmed)) return 0n;
  const [wholePart, fractionPart = ''] = trimmed.split('.');
  const whole = wholePart === '' ? '0' : wholePart;
  const fraction = (fractionPart + '0'.repeat(decimals)).slice(0, decimals);
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction || '0');
}

/** 1e18-scaled ray -> basis points number (e.g. avg APR %). */
export function rayToPercent(ray: bigint, fractionDigits = 2): number {
  const scaled = Number(ray * 10_000n / WAD) / 100;
  return Number(scaled.toFixed(fractionDigits));
}

export const COLLATERAL_UNIT = 10n ** BigInt(COLLATERAL_DECIMALS);
