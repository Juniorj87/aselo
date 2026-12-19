// ASELO Soft-Landing Guard — fee-rebating liquidation wrapper.
// Deployed separately from AseloCore so Core stays under the 30,000-byte deploy cap.
// Keepers call protect(...) when a borrower's Health Factor drops below 1.0:
// AseloGuard executes AseloCore.liquidate(...), pays the keeper principal + micro-fee
// (default 0.2% instead of 5%), and rebates the remaining ~4.8% bonus to the borrower.

const BPS = 10000n;
const LIQ_BONUS_BPS = 500n;
const MAX_FEE_BPS = 250n;

function lc(a) {
  return String(a).toLowerCase();
}

function isAddr(a) {
  return typeof a === 'string' && /^0x[0-9a-f]{40}$/.test(a);
}

function loadCfg() {
  const raw = storage.get('cfg');
  assert(raw, 'guard not initialised');
  return JSON.parse(raw);
}

function loadUserGuard(user, defFee) {
  const raw = storage.get('guard:' + lc(user));
  if (!raw) return { enabled: true, feeBps: defFee };
  return JSON.parse(raw);
}

({
  init(admin, core, defaultFeeBps) {
    assert(!storage.get('cfg'), 'already initialised');
    const adm = lc(admin);
    const coreAddr = lc(core);
    assert(isAddr(adm) && isAddr(coreAddr), 'invalid address');
    const fee = BigInt(defaultFeeBps === undefined ? '20' : defaultFeeBps);
    assert(fee <= MAX_FEE_BPS, 'fee too high');

    storage.set('cfg', JSON.stringify({ admin: adm, core: coreAddr, defaultFeeBps: fee.toString() }));
    emit('GuardInitialised', { admin: adm, core: coreAddr, defaultFeeBps: fee.toString() });
    return true;
  },

  setGuard(enabled, feeBps) {
    const cfg = loadCfg();
    const caller = lc(msg.sender);
    const fee = BigInt(feeBps === undefined ? cfg.defaultFeeBps : feeBps);
    assert(fee <= MAX_FEE_BPS, 'fee exceeds 2.5% cap');
    storage.set('guard:' + caller, JSON.stringify({ enabled: Boolean(enabled), feeBps: fee.toString() }));
    emit('GuardUpdated', { user: caller, enabled: Boolean(enabled), feeBps: fee.toString() });
    return true;
  },

  getGuardConfig(user) {
    const cfg = loadCfg();
    const ug = loadUserGuard(user, cfg.defaultFeeBps);
    return JSON.stringify({
      core: cfg.core,
      defaultFeeBps: cfg.defaultFeeBps,
      enabled: ug.enabled,
      feeBps: ug.feeBps,
    });
  },

  // Executes Core.liquidate and rebates (500 - feeBps) bps of the 5% bonus to the borrower.
  protect(borrower, collateralToken, debtToken, repayAmountWei) {
    const cfg = loadCfg();
    const target = lc(borrower);
    const col = collateralToken ? lc(collateralToken) : '';
    const debt = debtToken ? lc(debtToken) : '';
    const keeper = lc(msg.sender);
    assert(isAddr(target) && target !== keeper, 'invalid borrower');

    const ug = loadUserGuard(target, cfg.defaultFeeBps);
    assert(ug.enabled, 'guard disabled by borrower');
    const feeBps = BigInt(ug.feeBps);

    const isAseCol = !col;
    const isAseDebt = !debt;
    const beforeCol = isAseCol
      ? BigInt(chain.getBalance(msg.contractAddress))
      : BigInt(E(col).balanceOf(msg.contractAddress));

    if (isAseDebt) {
      const sent = BigInt(msg.value || 0);
      assert(sent > 0n, 'repay value required');
      E(cfg.core).liquidate(target, col, '', sent.toString(), { value: sent.toString() });
    } else {
      const amt = BigInt(repayAmountWei || '0');
      assert(amt > 0n, 'repay amount required');
      E(debt).transferFrom(keeper, msg.contractAddress, amt.toString());
      E(debt).approve(cfg.core, amt.toString());
      E(cfg.core).liquidate(target, col, debt, amt.toString());
    }

    const afterCol = isAseCol
      ? BigInt(chain.getBalance(msg.contractAddress))
      : BigInt(E(col).balanceOf(msg.contractAddress));
    const seized = afterCol > beforeCol ? afterCol - beforeCol : 0n;
    assert(seized > 0n, 'no collateral seized');

    const rebateBps = LIQ_BONUS_BPS > feeBps ? LIQ_BONUS_BPS - feeBps : 0n;
    const rebate = (seized * rebateBps) / (BPS + LIQ_BONUS_BPS);
    const keeperPayout = seized - rebate;

    if (isAseCol) {
      if (keeperPayout > 0n) transfer(keeper, keeperPayout.toString());
      if (rebate > 0n) transfer(target, rebate.toString());
    } else {
      if (keeperPayout > 0n) E(col).transfer(keeper, keeperPayout.toString());
      if (rebate > 0n) E(col).transfer(target, rebate.toString());
    }

    emit('SoftLandingProtected', {
      borrower: target,
      keeper,
      collateralToken: col,
      debtToken: debt,
      seized: seized.toString(),
      rebate: rebate.toString(),
      keeperPayout: keeperPayout.toString(),
    });
    return JSON.stringify({ seized: seized.toString(), rebate: rebate.toString(), keeperPayout: keeperPayout.toString() });
  },
});
