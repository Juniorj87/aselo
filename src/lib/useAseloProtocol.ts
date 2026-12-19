// React state for a live ASELO deployment.
// Every displayed value comes from a contract read; nothing is simulated.
// When no deployment is configured the hook reports `deployed: false`.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AsentumClient as WalletClient } from '@asentum/connect';
import { toHexAddress } from '@asentum/sdk';
import {
  EMPTY_MARKET,
  CollateralConfig,
  EMPTY_POSITION,
  HistoryPoint,
  MarketSnapshot,
  OraclePrice,
  PositionSnapshot,
  ProtocolReader,
  ProtocolWriter,
  TokenMarketSnapshot,
  TxProgress,
  WALLET_STORAGE_KEY,
  parseUnits,
} from './protocol';
import {
  ACTIVE_ASSETS,
  IS_DEPLOYED,
  NOT_DEPLOYED_REASON,
  PROTOCOL_ADDRESSES,
  RPC_URL,
} from './protocolConfig';
import { CollateralAsset } from './assets';

export type ActionKind =
  | 'supply'
  | 'withdraw'
  | 'borrow'
  | 'repay'
  | 'supplyToken'
  | 'withdrawToken'
  | 'borrowToken'
  | 'repayToken'
  | 'refreshPrice'
  | 'liquidate';

interface ActionState {
  kind: ActionKind | null;
  status: 'idle' | 'submitting' | 'pending' | 'success' | 'error';
  hash?: string;
  message?: string;
}

export interface CollateralSnapshot {
  asset: CollateralAsset;
  config: CollateralConfig | null;
  /** Wallet balance of the token. */
  balance: bigint;
  /** Amount currently deposited into the pool. */
  deposited: bigint;
  /** Amount currently supplied to the token's supply market. */
  supplied: bigint;
  /** Amount currently borrowed from the token's borrow market. */
  borrowed: bigint;
  /** Per-token market state, or null when no token market is configured. */
  market: TokenMarketSnapshot | null;
  price: OraclePrice | null;
  ammAssetReserve?: bigint;
  ammAseReserve?: bigint;
}

const IDLE_ACTION: ActionState = { kind: null, status: 'idle' };

function emptyCollaterals(): CollateralSnapshot[] {
  return ACTIVE_ASSETS.map((asset) => ({
    asset, config: null, balance: 0n, deposited: 0n, supplied: 0n, borrowed: 0n, market: null, price: null,
  }));
}

export function useAseloProtocol() {
  const reader = useMemo(() => new ProtocolReader(), []);
  // One wallet client shared by the writer, the deploy launcher and the
  // silent restore — a single extension session, no competing instances.
  const walletClient = useMemo(() => new WalletClient({ rpc: RPC_URL }), []);
  const writer = useMemo(
    () => (IS_DEPLOYED ? new ProtocolWriter(RPC_URL, null, walletClient) : null),
    [walletClient],
  );
  const deployClient = walletClient;

  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [market, setMarket] = useState<MarketSnapshot>(EMPTY_MARKET);
  const [position, setPosition] = useState<PositionSnapshot>(EMPTY_POSITION);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [collaterals, setCollaterals] = useState<CollateralSnapshot[]>(emptyCollaterals);
  const [walletBalance, setWalletBalance] = useState(0n);
  const [walletBalanceAvailable, setWalletBalanceAvailable] = useState(false);
  const [walletBalanceError, setWalletBalanceError] = useState<string | null>(null);
  const [action, setAction] = useState<ActionState>(IDLE_ACTION);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(IS_DEPLOYED);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);

  useEffect(() => {
    setWalletBalanceAvailable(false);
    setWalletBalanceError(null);
  }, [address]);

  // Contracts store balances and collateral under lowercase 0x hex, while the
  // wallet may hand back an ase1 address. Reads must use the hex form.
  const readAddress = useMemo(() => {
    if (!address) return null;
    try {
      return toHexAddress(address).toLowerCase();
    } catch {
      return address.toLowerCase();
    }
  }, [address]);

  const mounted = useRef(true);
  const refreshInFlight = useRef(false);
  const configsRef = useRef<CollateralConfig[] | null>(null);
  const lastHistoryAt = useRef(0);
  const lastAmmAt = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refreshHistory = useCallback(async () => {
    if (!IS_DEPLOYED) return;
    lastHistoryAt.current = Date.now();
    try {
      const nextHistory = await reader.getHistory();
      if (mounted.current) setHistory(nextHistory);
    } catch {
      // keep previous history on transient RPC failure
    }
  }, [reader]);

  const refresh = useCallback(async (forceHistory = false) => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    try {
      // Stage 1: fast core reads (native ASE balance, core market, user position)
      // so supplied/borrowed balances and health factor update immediately.
      const asePromise = address
        ? reader
            .getAseBalance(address)
            .then((native) => {
              if (mounted.current) {
                setWalletBalance(native);
                setWalletBalanceAvailable(true);
                setWalletBalanceError(null);
              }
            })
            .catch((err) => {
              if (mounted.current) {
                setWalletBalanceAvailable(false);
                setWalletBalanceError(err instanceof Error ? err.message : String(err));
              }
            })
        : Promise.resolve().then(() => {
            if (mounted.current) {
              setWalletBalance(0n);
              setWalletBalanceAvailable(false);
              setWalletBalanceError(null);
            }
          });

      if (!IS_DEPLOYED) {
        await asePromise;
        if (mounted.current) {
          setLoadError(null);
          setLastUpdated(Date.now());
        }
        return;
      }

      const [nextMarket, nextPosition] = await Promise.all([
        reader.getMarket(),
        readAddress ? reader.getPosition(readAddress) : Promise.resolve(EMPTY_POSITION),
        asePromise,
      ]);

      if (!mounted.current) return;
      setMarket(nextMarket);
      setPosition(nextPosition);
      setCollaterals((prev) =>
        prev.map((entry) => ({
          ...entry,
          deposited: nextPosition.tokenSupplied[entry.asset.address] ?? 0n,
          supplied: nextPosition.tokenSupplied[entry.asset.address] ?? 0n,
          borrowed: nextPosition.tokenBorrowed[entry.asset.address] ?? 0n,
        })),
      );
      setLoadError(null);
      setLoading(false);
      setLastUpdated(Date.now());

      // Stage 2: static configs (cached) + per-token market/price/wallet reads.
      // Preserve previous values on transient errors instead of zeroing to 0n/null.
      if (!configsRef.current) {
        configsRef.current = await reader.getCollateralConfigs().catch(() => null);
      }
      const nextConfigs = configsRef.current ?? [];

      const fetchAmm = Date.now() - lastAmmAt.current > 60_000;
      if (fetchAmm) lastAmmAt.current = Date.now();

      await Promise.all(
        ACTIVE_ASSETS.map(async (asset) => {
          const [priceRes, balanceRes, marketRes, ammRes] = await Promise.allSettled([
            reader.getPrice(asset.address),
            readAddress ? reader.getTokenBalance(asset.address, readAddress) : Promise.resolve(0n),
            reader.getTokenMarket(asset.address),
            fetchAmm ? reader.getAuraPoolReserves(asset.poolId, asset.assetSide) : Promise.resolve(null),
          ]);
          if (!mounted.current) return;
          setCollaterals((prev) =>
            prev.map((entry) => {
              if (entry.asset.address !== asset.address) return entry;
              const amm = ammRes.status === 'fulfilled' && ammRes.value ? ammRes.value : null;
              return {
                ...entry,
                config: nextConfigs.find((cfg) => cfg.token.toLowerCase() === asset.address) ?? entry.config,
                balance: balanceRes.status === 'fulfilled' ? balanceRes.value : readAddress ? entry.balance : 0n,
                deposited: nextPosition.tokenSupplied[asset.address] ?? 0n,
                supplied: nextPosition.tokenSupplied[asset.address] ?? 0n,
                borrowed: nextPosition.tokenBorrowed[asset.address] ?? 0n,
                market: marketRes.status === 'fulfilled' ? marketRes.value : entry.market,
                price: priceRes.status === 'fulfilled' ? priceRes.value : entry.price,
                ammAssetReserve: amm ? amm.assetReserve : entry.ammAssetReserve,
                ammAseReserve: amm ? amm.aseReserve : entry.ammAseReserve,
              };
            }),
          );
        }),
      );

      if (mounted.current) setLastUpdated(Date.now());

      // Stage 3: non-blocking chart history refresh (at most every 60s or after tx).
      if (forceHistory || Date.now() - lastHistoryAt.current > 60_000) {
        void refreshHistory();
      }
    } catch (err) {
      if (!mounted.current) return;
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      refreshInFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }, [reader, address, readAddress, refreshHistory]);

  // Silent restore: if the user connected in an earlier visit, recover the
  // account through the SDK's getAddress() — no wallet popup on reload.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const restored = writer
        ? await writer.restoreSilent()
        : await deployClient.getAddress().catch(() => null);
      if (!cancelled && restored) setAddress(restored);
    })();
    return () => {
      cancelled = true;
    };
  }, [writer, deployClient]);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => void refresh(), 12_000);
    return () => window.clearInterval(id);
  }, [refresh]);

  const connect = useCallback(async () => {
    setConnecting(true);
    setLoadError(null);
    try {
      const account = await (writer ?? deployClient).connect();
      setAddress(account);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setConnecting(false);
    }
  }, [writer, deployClient]);

  const disconnect = useCallback(async () => {
    await (writer ?? deployClient).disconnect();
    // Block silent auto-restore until the next explicit Connect (also covers
    // the pre-deploy path, where the raw client knows nothing of our key).
    try {
      window.localStorage.removeItem(WALLET_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setAddress(null);
    setPosition(EMPTY_POSITION);
    setWalletBalance(0n);
    setWalletBalanceAvailable(false);
    setWalletBalanceError(null);
    setCollaterals(emptyCollaterals());
  }, [writer, deployClient]);

  const runAction = useCallback(
    async (kind: ActionKind, fn: (onProgress: (p: TxProgress) => void) => Promise<string>): Promise<boolean> => {
      if (!writer) {
        setAction({ kind, status: 'error', message: NOT_DEPLOYED_REASON });
        return false;
      }
      setAction({ kind, status: 'submitting' });
      try {
        const hash = await fn((progress) => {
          if (!mounted.current) return;
          setAction({
            kind,
            status: progress.status === 'submitted' ? 'pending' : progress.status === 'confirmed' ? 'success' : 'error',
            hash: progress.hash,
            message: progress.error,
          });
        });
        if (mounted.current) setAction({ kind, status: 'success', hash });
        await refresh(true);
        return true;
      } catch (err) {
        if (mounted.current) {
          setAction({ kind, status: 'error', message: err instanceof Error ? err.message : String(err) });
        }
        return false;
      }
    },
    [writer, refresh],
  );

  const supply = useCallback(
    (amount: string) => runAction('supply', (p) => writer!.supply(parseUnits(amount), p)),
    [runAction, writer],
  );

  const withdraw = useCallback(
    (amount: string) => runAction('withdraw', (p) => writer!.withdraw(parseUnits(amount), p)),
    [runAction, writer],
  );

  const borrow = useCallback(
    (amount: string) => runAction('borrow', (p) => writer!.borrow(parseUnits(amount), p)),
    [runAction, writer],
  );

  const repay = useCallback(
    (amount: string) => runAction('repay', (p) => writer!.repay(parseUnits(amount), p)),
    [runAction, writer],
  );

  // Ensure the pool can pull the ARC-20: approve first when needed. The
  // allowance is read for the hex owner form the contracts store balances
  // under; if that reads zero, fall back to the ase1 form the wallet handed
  // us, in case the token books allowances under the raw address string.
  const ensureAllowance = useCallback(
    async (token: string, amountWei: bigint, kind: ActionKind) => {
      if (!writer || !reader) return false;
      let owner = readAddress ?? writer.account ?? '';
      if (!owner) {
        try {
          owner = toHexAddress(writer.account ?? '').toLowerCase();
        } catch {
          owner = writer.account ?? '';
        }
      }
      let allowance = await reader
        .getTokenAllowance(token, owner, PROTOCOL_ADDRESSES.pool)
        .catch(() => 0n);
      if (allowance < amountWei && address && address !== owner) {
        const alt = await reader
          .getTokenAllowance(token, address, PROTOCOL_ADDRESSES.pool)
          .catch(() => 0n);
        if (alt > allowance) allowance = alt;
      }
      if (allowance < amountWei) {
        return await runAction(kind, (p) => writer.approveCollateral(token, amountWei, p));
      }
      return true;
    },
    [writer, reader, runAction, readAddress, address],
  );

  const supplyToken = useCallback(
    async (token: string, amount: string, decimals = 18) => {
      if (!writer) return;
      const amountWei = parseUnits(amount, decimals);
      if (amountWei <= 0n) return;
      if (!(await ensureAllowance(token, amountWei, 'supplyToken'))) return;
      await runAction('supplyToken', (p) => writer.supplyToken(token, amountWei, p));
    },
    [writer, ensureAllowance, runAction],
  );

  const withdrawToken = useCallback(
    (token: string, amount: string, decimals = 18) =>
      runAction('withdrawToken', (p) => writer!.withdrawToken(token, parseUnits(amount, decimals), p)),
    [runAction, writer],
  );

  const borrowToken = useCallback(
    (token: string, amount: string, decimals = 18) =>
      runAction('borrowToken', (p) => writer!.borrowToken(token, parseUnits(amount, decimals), p)),
    [runAction, writer],
  );

  const repayToken = useCallback(
    async (token: string, amount: string, decimals = 18) => {
      if (!writer) return;
      const amountWei = parseUnits(amount, decimals);
      if (amountWei <= 0n) return;
      if (!(await ensureAllowance(token, amountWei, 'repayToken'))) return;
      await runAction('repayToken', (p) => writer.repayToken(token, amountWei, p));
    },
    [writer, ensureAllowance, runAction],
  );

  const refreshPrice = useCallback(
    (token: string) => runAction('refreshPrice', (p) => writer!.refreshPrice(token, p)),
    [runAction, writer],
  );

  /** Read a foreign account's position, so a liquidator can size the call. */
  const checkPosition = useCallback(
    async (user: string): Promise<PositionSnapshot | null> => {
      const trimmed = user.trim();
      if (!trimmed) return null;
      let key = trimmed.toLowerCase();
      try {
        key = toHexAddress(trimmed).toLowerCase();
      } catch {
        // keep the raw input; the node will reject a malformed address
      }
      return reader.getPositionOf(key);
    },
    [reader],
  );

  const liquidate = useCallback(
    async (borrower: string, collateralToken: string, debtToken: string | null, amount: string, decimals = 18) => {
      if (!writer) return;
      const amountWei = parseUnits(amount, decimals);
      if (amountWei <= 0n) return;
      let target = borrower.trim().toLowerCase();
      try {
        target = toHexAddress(borrower.trim()).toLowerCase();
      } catch {
        // keep the raw input; the contract will reject an unknown account
      }
      if (debtToken && !(await ensureAllowance(debtToken, amountWei, 'liquidate'))) return;
      await runAction('liquidate', (p) => writer.liquidate(target, collateralToken, debtToken, amountWei, p));
    },
    [writer, ensureAllowance, runAction],
  );

  return {
    deployed: IS_DEPLOYED,
    notDeployedReason: NOT_DEPLOYED_REASON,
    deployClient,
    address,
    connecting,
    loading,
    loadError,
    lastUpdated,
    market,
    position,
    history,
    collaterals,
    walletBalance,
    walletBalanceAvailable,
    walletBalanceError,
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
    resetAction: () => setAction(IDLE_ACTION),
  };
}

export type AseloProtocol = ReturnType<typeof useAseloProtocol>;
