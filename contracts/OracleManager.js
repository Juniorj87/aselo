// ASELO Oracle — AuraSwap TWAP + spot deviation + staleness guard.
//
// Asentum Hardened JS Smart Contract (no imports, no floats, no async, no `this`).
//
// Price discovery happens in state-changing calls only (`registerAsset`,
// `updatePrice`). `getPriceData` is a pure storage read: the node does not allow
// E() inside a view context ("cross-contract calls not available in this
// context"), so a cached, validated snapshot is what views and AseloCore read.
// Anyone may call `updatePrice`; Core exposes the same refresh for the UI.

const WAD = 1000000000000000000n; // 1e18
const BPS = 10000n;
const NATIVE_ASE = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

function lc(a) {
  return String(a).toLowerCase();
}

function isAddr(a) {
  return typeof a === 'string' && /^0x[0-9a-f]{40}$/.test(a);
}

function absDiff(a, b) {
  return a >= b ? a - b : b - a;
}

function loadFeed(asset) {
  const raw = storage.get('feed:' + lc(asset));
  assert(raw, 'unsupported oracle asset');
  return JSON.parse(raw);
}

function saveFeed(asset, feed) {
  storage.set('feed:' + lc(asset), JSON.stringify(feed));
}

// Reads the AuraSwap pool and returns the spot price plus pool reserves.
function consultPool(feed) {
  const amm = storage.get('auraSwap');
  const snap = JSON.parse(E(amm).consult(feed.poolId));
  const r0 = BigInt(snap.reserve0);
  const r1 = BigInt(snap.reserve1);
  const aseReserve = feed.assetSide === 0 ? r1 : r0;
  const assetReserve = feed.assetSide === 0 ? r0 : r1;
  const cumulative = feed.assetSide === 0 ? BigInt(snap.price0Cumulative) : BigInt(snap.price1Cumulative);
  return { aseReserve, assetReserve, cumulative };
}

({
  // `core` may be zero at init and set once by the admin afterwards.
  init(admin, auraSwap, core) {
    assert(!storage.get('init'), 'already initialised');
    const adm = lc(admin);
    const amm = lc(auraSwap);
    const coreAddr = core ? lc(core) : ZERO_ADDRESS;
    assert(isAddr(adm) && isAddr(amm), 'invalid address');
    assert(coreAddr === ZERO_ADDRESS || isAddr(coreAddr), 'invalid core');

    storage.set('init', '1');
    storage.set('admin', adm);
    storage.set('auraSwap', amm);
    storage.set('core', coreAddr);
    storage.set('globalPaused', '0');

    emit('OracleInitialised', { admin: adm, auraSwap: amm, core: coreAddr });
    return true;
  },

  // The core contract registers its markets. Admin can also call directly.
  setCore(core) {
    const caller = lc(msg.sender);
    assert(caller === storage.get('admin') || caller === storage.get('core'), 'not admin or core');
    const next = lc(core);
    assert(isAddr(next), 'invalid core');
    storage.set('core', next);
    emit('OracleCoreSet', { core: next });
    return true;
  },

  // Register an ARC-20 asset backed by an AuraSwap pool against native ASE.
  // Idempotent: registering an existing asset only refreshes nothing and returns,
  // so a resumed deployment never resets a live feed.
  registerAsset(asset, poolId, assetSide, minWindowMs, maxStalenessMs, maxDeviationBps, minAseReserveWei, minAssetReserveWei) {
    const caller = lc(msg.sender);
    assert(
      caller === storage.get('admin') || caller === storage.get('core'),
      'not admin or core',
    );
    const a = lc(asset);
    assert(isAddr(a), 'invalid asset');
    if (storage.get('feed:' + a)) {
      emit('OracleAssetAlreadyRegistered', { asset: a });
      return true;
    }

    const side = Number(assetSide);
    assert(side === 0 || side === 1, 'invalid assetSide');

    const minWin = BigInt(minWindowMs);
    const maxStale = BigInt(maxStalenessMs);
    const maxDev = BigInt(maxDeviationBps);
    const minRes = BigInt(minAseReserveWei);
    const minAssetRes = BigInt(minAssetReserveWei);
    assert(minWin >= 60000n, 'minWindow < 60s');
    assert(maxStale > minWin, 'maxStaleness <= minWindow');
    assert(maxDev > 0n && maxDev <= 2500n && minRes > 0n && minAssetRes > 0n, 'invalid oracle limits');

    // Never accept an asset whose token decimals are not the 18 this protocol
    // prices and accounts in.
    const decimals = Number(E(a).decimals());
    assert(decimals === 18, 'unsupported token decimals');

    const feed = {
      asset: a,
      poolId: String(poolId),
      assetSide: side,
      minWindowMs: minWin.toString(),
      maxStalenessMs: maxStale.toString(),
      maxDeviationBps: maxDev.toString(),
      minAseReserveWei: minRes.toString(),
      minAssetReserveWei: minAssetRes.toString(),
      currCum: '0',
      currTs: '0',
      lastTwap: '0',
      lastSpot: '0',
      updatedAt: '0',
      valid: '0',
      reason: 'warming_up',
      paused: false,
    };

    const pool = consultPool(feed);
    assert(
      pool.aseReserve >= minRes && pool.assetReserve >= minAssetRes,
      'insufficient pool liquidity '+pool.aseReserve.toString()+'/'+feed.minAseReserveWei,
    );
    const spot = (pool.aseReserve * WAD) / pool.assetReserve;
    assert(spot > 0n, 'zero spot price');

    const now = chain.blockTimestamp;
    feed.currCum = pool.cumulative.toString();
    feed.currTs = now.toString();
    feed.lastTwap = '0';
    feed.lastSpot = spot.toString();
    feed.updatedAt = now.toString();
    feed.valid = '0';
    feed.reason = 'warming_up';
    saveFeed(a, feed);

    emit('OracleAssetRegistered', { asset: a, poolId: String(poolId), initialPrice: spot.toString() });
    return true;
  },

  // Permissionless TWAP snapshot. Only this method (and registerAsset) touches
  // the AMM; the resulting snapshot is what Core and the UI read for free.
  updatePrice(asset) {
    const a = lc(asset);
    if (a === NATIVE_ASE) return WAD.toString();

    const feed = loadFeed(a);
    if (storage.get('globalPaused') === '1' || feed.paused) {
      feed.valid = '0';
      feed.reason = 'oracle_paused';
      feed.updatedAt = chain.blockTimestamp.toString();
      saveFeed(a, feed);
      emit('OraclePriceUpdated', { asset: a, valid: false, reason: 'oracle_paused' });
      return '0';
    }

    const pool = consultPool(feed);
    assert(
      pool.aseReserve >= BigInt(feed.minAseReserveWei) && pool.assetReserve >= BigInt(feed.minAssetReserveWei),
      'insufficient pool liquidity '+pool.aseReserve.toString()+'/'+feed.minAseReserveWei,
    );
    const spot = (pool.aseReserve * WAD) / pool.assetReserve;
    assert(spot > 0n, 'zero spot price');

    const now = chain.blockTimestamp;
    const windowTs = BigInt(feed.currTs);
    const dt = now - windowTs;
    const windowElapsed = dt >= BigInt(feed.minWindowMs);

    let twap = BigInt(feed.lastTwap);
    if (windowElapsed) {
      const candidate = (pool.cumulative - BigInt(feed.currCum)) / dt;
      if (candidate > 0n) twap = candidate;
    }
    feed.lastSpot = spot.toString();
    feed.updatedAt = now.toString();
    if (twap <= 0n) {
      feed.valid = '0';
      feed.reason = 'warming_up';
      saveFeed(a, feed);
      emit('OraclePriceUpdated', { asset: a, valid: false, reason: 'warming_up' });
      return '0';
    }

    const devBps = (absDiff(spot, twap) * BPS) / twap;
    if (devBps > BigInt(feed.maxDeviationBps)) {
      feed.valid = '0';
      feed.reason = 'deviation_exceeded';
      saveFeed(a, feed);
      emit('OraclePriceUpdated', {
        asset: a,
        valid: false,
        reason: 'deviation_exceeded',
        spotPrice: spot.toString(),
        twapPrice: twap.toString(),
      });
      return '0';
    }

    // Roll the TWAP window forward only on a valid update.
    if (windowElapsed) {
      feed.currCum = pool.cumulative.toString();
      feed.currTs = now.toString();
      feed.lastTwap = twap.toString();
    }
    feed.valid = '1';
    feed.reason = 'ok';
    saveFeed(a, feed);

    emit('OraclePriceUpdated', {
      asset: a,
      valid: true,
      twap: feed.lastTwap,
      spotPrice: spot.toString(),
      timestamp: now.toString(),
    });
    return feed.lastTwap;
  },

  // Pure view: cached snapshot only, no cross-contract call.
  getPriceData(asset) {
    const a = lc(asset);
    if (a === NATIVE_ASE) {
      const paused = storage.get('globalPaused') === '1';
      return JSON.stringify({
        price: paused ? '0' : WAD.toString(),
        isValid: !paused,
        reason: paused ? 'global_paused' : 'ok',
        spotPrice: WAD.toString(),
        twapPrice: WAD.toString(),
        updatedAt: chain.blockTimestamp.toString(),
        maxStalenessMs: '0',
      });
    }

    const raw = storage.get('feed:' + a);
    if (!raw) {
      return JSON.stringify({ price: '0', isValid: false, reason: 'unsupported_asset', maxStalenessMs: '0' });
    }
    const feed = JSON.parse(raw);

    if (storage.get('globalPaused') === '1' || feed.paused) {
      return JSON.stringify({
        price: '0',
        isValid: false,
        reason: 'oracle_paused',
        updatedAt: feed.updatedAt,
        maxStalenessMs: feed.maxStalenessMs,
      });
    }

    const now = chain.blockTimestamp;
    const updatedAt = BigInt(feed.updatedAt || '0');
    if (updatedAt === 0n || now - updatedAt > BigInt(feed.maxStalenessMs)) {
      return JSON.stringify({
        price: '0',
        isValid: false,
        reason: 'stale_price',
        updatedAt: feed.updatedAt,
        maxStalenessMs: feed.maxStalenessMs,
      });
    }

    if (feed.valid !== '1') {
      return JSON.stringify({
        price: '0',
        isValid: false,
        reason: feed.reason || 'invalid_price',
        spotPrice: feed.lastSpot,
        twapPrice: feed.lastTwap,
        updatedAt: feed.updatedAt,
        maxStalenessMs: feed.maxStalenessMs,
      });
    }

    return JSON.stringify({
      price: feed.lastTwap,
      isValid: true,
      reason: 'ok',
      spotPrice: feed.lastSpot,
      twapPrice: feed.lastTwap,
      updatedAt: feed.updatedAt,
      maxStalenessMs: feed.maxStalenessMs,
    });
  },

  setAssetPaused(asset, paused) {
    const caller = lc(msg.sender);
    assert(caller === storage.get('admin'), 'only admin');
    const feed = loadFeed(asset);
    feed.paused = Boolean(paused);
    saveFeed(asset, feed);
    emit('OracleAssetPaused', { asset: lc(asset), paused: feed.paused, by: caller });
    return true;
  },

  setGlobalPaused(paused) {
    const caller = lc(msg.sender);
    assert(caller === storage.get('admin'), 'only admin');
    storage.set('globalPaused', paused ? '1' : '0');
    emit('OracleGlobalPaused', { paused: Boolean(paused), by: caller });
    return true;
  },

  getConfig() {
    return JSON.stringify({
      admin: storage.get('admin'),
      core: storage.get('core'),
      auraSwap: storage.get('auraSwap'),
      globalPaused: storage.get('globalPaused') === '1',
    });
  },
});
