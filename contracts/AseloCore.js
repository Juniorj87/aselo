// ASELO Core — ASE credit market + per-token markets, kinked rates, reserves,
// liquidation and role-separated emergency controls in ONE contract.
// Views NEVER call E() (node rejects cross-contract calls in view context):
// they read the oracle snapshot cached by the last transaction. Tx methods read
// the live oracle via E() and require a valid price.
// Deploy gas = 1000 * compacted bytes (see @asentum/sdk wallet.deploy) and the
// node caps gas at 30,000,000, so the compacted source must stay < 30_000 bytes.
// It currently sits around 29.7 KB: almost no headroom — trim before adding code
// (internal helpers are already shortened to short identifiers for this reason).

const WAD = 1000000000000000000n;
const BPS = 10000n;
const MS_Y = 31536000000n;
const MAX_M = 16;
const Z = '0x0000000000000000000000000000000000000000';

function lc(a){return String(a).toLowerCase()}
function isAddr(a){return /^0x[0-9a-f]{40}$/.test(a)}
function ceilDiv(a,b){return a===0n?0n:(a+b-1n)/b}

// ---- storage helpers ----
function ldMkt(){const raw=storage.get('market');assert(raw,'pool not initialised');return JSON.parse(raw)}
function svMkt(m){storage.set('market',JSON.stringify(m))}
function ldTm(t){const raw=storage.get('tokMkt:'+lc(t));return raw?JSON.parse(raw):null}
function svTm(tm){storage.set('tokMkt:'+lc(tm.token),JSON.stringify(tm))}
function newTm(t,sc,bc){return {token:lc(t),supplyCap:String(sc||'0'),borrowCap:String(bc||'0'),liq:'0',tSS:'0',tSB:'0',sIdx:WAD.toString(),bIdx:WAD.toString(),tRes:'0',tSafety:'0',tBad:'0',tLoss:'0',tInsolvent:'0',pM:false,pB:false,rate:defRate(),lastTs:chain.blockTimestamp.toString()}}
function reqAdmin(){assert(lc(msg.sender)===storage.get('admin'),'only admin')}
function uSup(addr){return BigInt(storage.get('sup:'+lc(addr))||'0')}
function sSup(addr,val){storage.set('sup:'+lc(addr),val.toString())}
function uDebt(addr){return BigInt(storage.get('debt:'+lc(addr))||'0')}
function sDebt(addr,val){storage.set('debt:'+lc(addr),val.toString())}
function uTSup(addr,tok){return BigInt(storage.get('tsup:'+lc(addr)+':'+lc(tok))||'0')}
function sTSup(addr,tok,val){storage.set('tsup:'+lc(addr)+':'+lc(tok),val.toString())}
function uTDebt(addr,tok){return BigInt(storage.get('tdebt:'+lc(addr)+':'+lc(tok))||'0')}
function sTDebt(addr,tok,val){storage.set('tdebt:'+lc(addr)+':'+lc(tok),val.toString())}
function colList(){const raw=storage.get('collateralList');return raw?JSON.parse(raw):[]}
function cCfg(tok){const raw=storage.get('colCfg:'+lc(tok));return raw?JSON.parse(raw):null}
function withR(tm){tm.rate=tm.rate||defRate();return tm}
const MAX_BORROW_UTILIZATION=(90n*WAD)/100n;
// Liquidation closes a position only far enough to restore this Health Factor.
// Near-threshold borrowers keep most of their collateral; deeply underwater ones
// can be closed down to the last unit of debt.
const TARGET_HF=(110n*WAD)/100n;
function utilGuard(liquidity,borrows,amount){const next=borrows+amount,den=liquidity+borrows;assert(den>0n&&next*WAD<=den*MAX_BORROW_UTILIZATION,'risk circuit breaker: utilization above 90%')}

// ---- rate model ----
function defRate(){return {baseRate:((2n*WAD)/100n).toString(),optimalUtilization:((80n*WAD)/100n).toString(),slope1:((8n*WAD)/100n).toString(),slope2:((50n*WAD)/100n).toString(),maxBorrowRate:WAD.toString(),reserveFactorBps:'1000'}}
function calcR(a1,t1,cfg){const availableLiquidity=BigInt(a1),totalBorrows=BigInt(t1);
  const total=availableLiquidity+totalBorrows;
  if(total===0n||totalBorrows===0n){return {util:0n,borrowApr:BigInt(cfg.baseRate),supplyApr:0n,reserveFactorBps:BigInt(cfg.reserveFactorBps)}}
  const util=(totalBorrows*WAD)/total;
  const opt=BigInt(cfg.optimalUtilization),base=BigInt(cfg.baseRate),s1=BigInt(cfg.slope1),s2=BigInt(cfg.slope2),maxR=BigInt(cfg.maxBorrowRate);
  let borrowApr;if(util<=opt){borrowApr=base+(util*s1)/opt}else{borrowApr=base+s1+((util-opt)*s2)/(WAD-opt)}
  if(borrowApr>maxR)borrowApr=maxR;
  const suppApr=(borrowApr*util*(BPS-BigInt(cfg.reserveFactorBps)))/(WAD*BPS);return {util,borrowApr,supplyApr:suppApr,reserveFactorBps:BigInt(cfg.reserveFactorBps)}
}

// ---- lazy interest projection ----
function projM(m){
  const now=chain.blockTimestamp,last=BigInt(m.lastTs);
  const p=Object.assign({},m,{intAcc:'0',resAdd:'0'});
  if(now<=last)return p;
  const dt=now-last;const sS=BigInt(p.tSS),sB=BigInt(p.tSB),bIdx=BigInt(p.bIdx),sIdx=BigInt(p.sIdx);
  const totB=(sB*bIdx)/WAD;p.lastTs=now.toString();if(totB===0n)return p;
  const rc=p.rate||defRate();const r=calcR(p.liq,totB,rc);
  const borF=(r.borrowApr*dt)/MS_Y;const newBIdx=bIdx+(bIdx*borF)/WAD;const intAcc=(totB*borF)/WAD;const resAdd=(intAcc*r.reserveFactorBps)/BPS;
  let newSIdx=sIdx;const totS=(sS*sIdx)/WAD;const supplierInt=intAcc-resAdd;if(totS>0n&&supplierInt>0n)newSIdx=sIdx+(sIdx*supplierInt)/totS;
  p.bIdx=newBIdx.toString();p.sIdx=newSIdx.toString();const safetyAdd=resAdd/2n;p.tRes=(BigInt(p.tRes)+resAdd-safetyAdd).toString();p.tSafety=(BigInt(p.tSafety||'0')+safetyAdd).toString();p.intAcc=intAcc.toString();p.resAdd=resAdd.toString();return p
}
function accrue(m,save){const p=projM(m);(save||svMkt)(p);if(BigInt(p.intAcc)>0n){emit('InterestAccrued',{bIdx:p.bIdx,sIdx:p.sIdx,intAcc:p.intAcc,resAdd:p.resAdd,timestamp:p.lastTs})}return p}
function accrT(tm){return accrue(withR(tm),svTm)}

function absorb(m,a){let x=BigInt(a),r=BigInt(m.tRes||'0'),u=r<x?r:x;m.tRes=(r-u).toString();x-=u;let sf=BigInt(m.tSafety||'0'),su=sf<x?sf:x;m.tSafety=(sf-su).toString();x-=su;let s=BigInt(m.tSS||'0'),c=s*BigInt(m.sIdx||WAD.toString())/WAD,l=c<x?c:x;if(l&&s){m.sIdx=((c-l)*WAD/s).toString();m.tLoss=(BigInt(m.tLoss||'0')+l).toString();x-=l}if(x){m.tInsolvent=(BigInt(m.tInsolvent||'0')+x).toString();m.token?(m.pM=m.pB=true):(m.mP=m.bP=true)}}

// ---- oracle price cache ----
function syncPx(m,token){const pd=JSON.parse(E(m.oracle).getPriceData(token));const rec={price:String(pd.price||'0'),spotPrice:String(pd.spotPrice||'0'),twapPrice:String(pd.twapPrice||'0'),updatedAt:String(pd.updatedAt||chain.blockTimestamp),maxStalenessMs:String(pd.maxStalenessMs||'0'),valid:Boolean(pd.isValid),reason:String(pd.reason||'unknown')};storage.set('px:'+lc(token),JSON.stringify(rec));return rec}
function pxRec(token){const raw=storage.get('px:'+lc(token));return raw?JSON.parse(raw):null}
function pxCached(token){const r=pxRec(token);if(!r)return null;const ma=BigInt(r.maxStalenessMs||'0');if(ma>0n&&chain.blockTimestamp-BigInt(r.updatedAt)>ma){return {price:'0',spotPrice:r.spotPrice,twapPrice:r.twapPrice,updatedAt:r.updatedAt,maxStalenessMs:r.maxStalenessMs,valid:false,reason:'stale_price'}};return r}
function pxPub(asset){const r=pxCached(asset);if(!r)return null;return {price:r.price,isValid:Boolean(r.valid),reason:r.reason,spotPrice:r.spotPrice,twapPrice:r.twapPrice,updatedAt:r.updatedAt}}

// ---- evaluate account ----
function pxLiq(r,d){assert(r&&r.reason==='deviation_exceeded','feed');const s=BigInt(r.spotPrice||'0'),t=BigInt(r.twapPrice||'0');assert(s>0n&&t>0n,'price');return d?(s>t?s:t):(s<t?s:t)}
// Native ASE risk weights. ASE is the unit of account, so its value is 1 ASE
// and it needs no oracle feed.
function aseRisk(){const raw=storage.get('aseRisk');return raw?JSON.parse(raw):{ltvBps:'5000',liqThresholdBps:'6500',liqBonusBps:'500'}}
// Collateral IS supply: the borrower's own supplied balance in a token market
// backs its borrow limit. There is no separate collateral deposit step.
// noAse=true leaves native ASE supply out of the limit: borrowing ASE against
// ASE supply would be self-collateralised and could never be liquidated.
function evalAcct(m,user,live,forLiquidation,noAse){
  const tokens=colList();let totCol=0n,maxBor=0n,liqPow=0n,oracleOk=true,pxAsOf=0n,hasDebt=false;
  if(!noAse){const aseSup=(uSup(user)*BigInt(m.sIdx))/WAD;if(aseSup>0n){const ar=aseRisk();totCol+=aseSup;maxBor+=(aseSup*BigInt(ar.ltvBps))/BPS;liqPow+=(aseSup*BigInt(ar.liqThresholdBps))/BPS}}
  for(let i=0;i<tokens.length;i++){
    const t=tokens[i];const cfg=cCfg(t);if(!cfg||!cfg.enabled)continue;
    const tm0=ldTm(t);if(!tm0)continue;
    const tmc=live?accrT(tm0):projM(withR(tm0));
    const amt=(uTSup(user,t)*BigInt(tmc.sIdx))/WAD;if(amt===0n)continue;
    const rec=live?syncPx(m,t):pxCached(t);
    const price=rec&&rec.valid?BigInt(rec.price):forLiquidation&&rec&&rec.reason==='deviation_exceeded'?pxLiq(rec,false):0n;
    if(price===0n){if(live)assert(false,'oracle invalid: '+(rec?rec.reason:'missing_price'));oracleOk=false;continue}
    if(BigInt(rec.updatedAt)>pxAsOf)pxAsOf=BigInt(rec.updatedAt);
    const valAse=(amt*price)/WAD;totCol+=valAse;maxBor+=(valAse*BigInt(cfg.ltvBps))/BPS;liqPow+=(valAse*BigInt(cfg.liqThresholdBps))/BPS
  }
  const ds=uDebt(user);if(ds>0n)hasDebt=true;
  let totDebt=ceilDiv(ds*BigInt(m.bIdx),WAD);
  for(let i=0;i<tokens.length;i++){
    const dt=tokens[i],dSh=uTDebt(user,dt);if(dSh===0n)continue;hasDebt=true;
    const tm0=ldTm(dt);if(!tm0)continue;
    const tm=live?accrT(tm0):projM(withR(tm0));
    const dcfg=cCfg(dt);if(!dcfg||!dcfg.enabled)continue;
    const drec=live?syncPx(m,dt):pxCached(dt);
    const dPrice=drec&&drec.valid?BigInt(drec.price):forLiquidation&&drec&&drec.reason==='deviation_exceeded'?pxLiq(drec,true):0n;
    if(dPrice===0n){if(live)assert(false,'oracle invalid: '+(drec?drec.reason:'missing_price'));oracleOk=false;continue}
    if(BigInt(drec.updatedAt)>pxAsOf)pxAsOf=BigInt(drec.updatedAt);
    const dAmt=ceilDiv(dSh*BigInt(tm.bIdx),WAD);totDebt+=ceilDiv(dAmt*dPrice,WAD)
  }
  let hf=100n*WAD;if(hasDebt)hf=oracleOk&&totDebt>0n?(liqPow*WAD)/totDebt:0n;
  return {totCol,maxBor,liqPow,debtAse:totDebt,healthFactor:hf,oracleOk,pxAsOf,hasDebt}
}

// ---- storeCfg ----
function storeCfg(token,ltvBps,liqThresholdBps,liqBonusBps,capWei,enabled){
  const t=lc(token);assert(isAddr(t),'invalid token');const ltv=BigInt(ltvBps),lt=BigInt(liqThresholdBps),bon=BigInt(liqBonusBps);
  assert(ltv>0n&&ltv<=lt&&lt<=9500n,'invalid LTV/LT');assert(bon<=2000n,'bonus > 20%');assert((lt*(BPS+bon))/BPS<=10500n,'unsafe LT+bonus');
  const list=colList();if(!list.includes(t)){assert(list.length<MAX_M,'too many markets');list.push(t);storage.set('collateralList',JSON.stringify(list))}
  storage.set('colCfg:'+t,JSON.stringify({token:t,ltvBps:ltv.toString(),liqThresholdBps:lt.toString(),liqBonusBps:bon.toString(),cap:BigInt(capWei).toString(),enabled:Boolean(enabled)}))
}

// --- admin actions ---

({
  init(admin,oracle,supplyCapWei,borrowCapWei){
    assert(!storage.get('init'),'already initialised');const adm=lc(admin),orc=lc(oracle);
    assert(isAddr(adm)&&isAddr(orc),'invalid address');assert(orc!==Z,'oracle required');
    const sc=BigInt(supplyCapWei),bc=BigInt(borrowCapWei);assert(sc>0n&&bc>0n&&bc<=sc,'invalid caps');
    storage.set('init','1');storage.set('admin',adm);storage.set('collateralList','[]');
    svMkt({oracle:orc,supplyCap:sc.toString(),borrowCap:bc.toString(),liq:'0',tSS:'0',tSB:'0',sIdx:WAD.toString(),bIdx:WAD.toString(),tRes:'0',tSafety:'0',tBad:'0',tLoss:'0',tInsolvent:'0',lastTs:chain.blockTimestamp.toString(),mP:false,bP:false,rate:defRate()});
    emit('CoreInitialised',{admin:adm,oracle:orc});return true;
  },

  initializeMarkets(marketsJson){
    reqAdmin();const markets=typeof marketsJson==='string'?JSON.parse(marketsJson):marketsJson;
    assert(Array.isArray(markets)&&markets.length>0&&markets.length<=MAX_M,'invalid markets');
    const m=ldMkt();
    for(let i=0;i<markets.length;i++){
      const mk=markets[i];assert(isAddr(lc(mk.token)),'invalid market token');
      storeCfg(mk.token,mk.ltvBps,mk.liqThresholdBps,mk.liqBonusBps,mk.capWei,true);
      E(m.oracle).registerAsset(lc(mk.token),String(mk.poolId),Number(mk.assetSide),String(mk.minWindowMs),String(mk.maxStalenessMs),String(mk.maxDeviationBps),String(mk.minAseReserveWei),String(mk.minAssetReserveWei));
      syncPx(m,mk.token);
      emit('MarketListed',{token:lc(mk.token),ltvBps:String(mk.ltvBps),liqThresholdBps:String(mk.liqThresholdBps)});
      if(!ldTm(mk.token)){const cap=BigInt(mk.capWei||'0');svTm(newTm(mk.token,cap,cap))}
    }
    emit('MarketsInitialized',{count:markets.length});return markets.length;
  },

  configureCollateral(token,ltvBps,liqThresholdBps,liqBonusBps,capWei,enabled){
    reqAdmin();storeCfg(token,ltvBps,liqThresholdBps,liqBonusBps,capWei,enabled);
    emit('CollateralConfigured',{token:lc(token),ltvBps:String(ltvBps),liqThresholdBps:String(liqThresholdBps),enabled:Boolean(enabled)});return true;
  },

  configureTokenMarket(token,supplyCapWei,borrowCapWei){
    reqAdmin();const t=lc(token);assert(cCfg(t),'unsupported collateral');const tm=ldTm(t);assert(tm,'unknown token market');
    if(supplyCapWei!==undefined)tm.supplyCap=String(BigInt(supplyCapWei));
    if(borrowCapWei!==undefined)tm.borrowCap=String(BigInt(borrowCapWei));
    svTm(tm);emit('TokenMarketConfigured',{token:t,supplyCap:tm.supplyCap,borrowCap:tm.borrowCap});return true;
  },

  setRateParams(baseRate,optimalUtilization,slope1,slope2,maxBorrowRate,reserveFactorBps){
    reqAdmin();const base=BigInt(baseRate),opt=BigInt(optimalUtilization),s1=BigInt(slope1),s2=BigInt(slope2),maxR=BigInt(maxBorrowRate),rf=BigInt(reserveFactorBps);
    assert(opt>0n&&opt<WAD,'invalid optimal util');assert(maxR>=base+s1,'maxBorrowRate too low');assert(rf<=5000n,'reserveFactor > 50%');
    const m=accrue(ldMkt());m.rate={baseRate:base.toString(),optimalUtilization:opt.toString(),slope1:s1.toString(),slope2:s2.toString(),maxBorrowRate:maxR.toString(),reserveFactorBps:rf.toString()};svMkt(m);
    emit('RateParamsUpdated',m.rate);return true;
  },

  setTokenRateParams(token,baseRate,optimalUtilization,slope1,slope2,maxBorrowRate,reserveFactorBps){
    reqAdmin();const t=lc(token),tm=ldTm(t);assert(tm,'unknown token market');const next=accrT(tm);
    const base=BigInt(baseRate),opt=BigInt(optimalUtilization),s1=BigInt(slope1),s2=BigInt(slope2),maxR=BigInt(maxBorrowRate),rf=BigInt(reserveFactorBps);
    assert(opt>0n&&opt<WAD&&maxR>=base+s1&&rf<=5000n,'invalid rate parameters');
    next.rate={baseRate:base.toString(),optimalUtilization:opt.toString(),slope1:s1.toString(),slope2:s2.toString(),maxBorrowRate:maxR.toString(),reserveFactorBps:rf.toString()};svTm(next);emit('TokenRateParamsUpdated',{token:t,rate:next.rate});return true;
  },

  setCaps(supplyCapWei,borrowCapWei){
    reqAdmin();const sc=BigInt(supplyCapWei),bc=BigInt(borrowCapWei);assert(sc>0n&&bc>0n&&bc<=sc,'invalid caps');
    const m=ldMkt();m.supplyCap=sc.toString();m.borrowCap=bc.toString();svMkt(m);
    emit('CapsUpdated',{supplyCap:m.supplyCap,borrowCap:m.borrowCap});return true;
  },

  setPause(borrowOnly,paused){
    reqAdmin();const m=ldMkt();if(borrowOnly)m.bP=Boolean(paused);else m.mP=Boolean(paused);svMkt(m);
    emit('PauseUpdated',{borrowOnly:Boolean(borrowOnly),paused:Boolean(paused),by:lc(msg.sender)});return true;
  },

  setAdmin(newAdmin){
    reqAdmin();const next=lc(newAdmin);assert(isAddr(next),'invalid admin');
    storage.set('admin',next);emit('AdminChanged',{admin:next});return true;
  },

  // --- native ASE supply / withdraw ---

  supply(){const amt=BigInt(msg.value||0);assert(amt>0n,'supply amount must be positive');
    const m=accrue(ldMkt());assert(!m.mP,'market paused');const sIdx=BigInt(m.sIdx);const curSupp=(BigInt(m.tSS)*sIdx)/WAD;assert(curSupp+amt<=BigInt(m.supplyCap),'supply cap exceeded');const shares=(amt*WAD)/sIdx;assert(shares>0n,'supply amount too small');
    const caller=lc(msg.sender);sSup(caller,uSup(caller)+shares);m.tSS=(BigInt(m.tSS)+shares).toString();m.liq=(BigInt(m.liq)+amt).toString();svMkt(m);
    emit('Supplied',{user:caller,amount:amt.toString(),shares:shares.toString()});return shares.toString();
  },

  withdraw(amountWei){const req=BigInt(amountWei);assert(req>0n,'withdraw amount must be positive');
    const m=accrue(ldMkt());const caller=lc(msg.sender);const sIdx=BigInt(m.sIdx);const userShares=uSup(caller);const userBal=(userShares*sIdx)/WAD;assert(req<=userBal,'insufficient supplied balance');assert(req<=BigInt(m.liq),'insufficient pool liquidity');
    let sBurn=ceilDiv(req*WAD,sIdx);if(sBurn>userShares)sBurn=userShares;sSup(caller,userShares-sBurn);m.tSS=(BigInt(m.tSS)-sBurn).toString();m.liq=(BigInt(m.liq)-req).toString();svMkt(m);
    const tokens=colList();let hasDebt=uDebt(caller)>0n;for(let i=0;i<tokens.length&&!hasDebt;i++)hasDebt=uTDebt(caller,tokens[i])>0n;
    if(hasDebt){const acct=evalAcct(m,caller,true);assert(acct.healthFactor>=WAD,'withdrawal breaches health factor');assert(acct.debtAse<=acct.maxBor,'withdrawal exceeds borrow LTV')}
    transfer(caller,req.toString());
    emit('Withdrawn',{user:caller,amount:req.toString(),sharesBurned:sBurn.toString()});return req.toString();
  },

  // --- native ASE borrow / repay ---

  borrow(amountWei){const amt=BigInt(amountWei);assert(amt>0n,'borrow amount must be positive');
    const m=accrue(ldMkt());assert(!m.mP&&!m.bP,'borrowing paused');assert(amt<=BigInt(m.liq),'insufficient pool liquidity');const totBor=(BigInt(m.tSB)*BigInt(m.bIdx))/WAD;assert(totBor+amt<=BigInt(m.borrowCap),'borrow cap exceeded');utilGuard(BigInt(m.liq),totBor,amt);
    const caller=lc(msg.sender);const shares=ceilDiv(amt*WAD,BigInt(m.bIdx));assert(shares>0n,'borrow amount too small');
    sDebt(caller,uDebt(caller)+shares);m.tSB=(BigInt(m.tSB)+shares).toString();m.liq=(BigInt(m.liq)-amt).toString();svMkt(m);
    // noAse: ASE supply must not back an ASE borrow, or the debt could never be liquidated.
    const acct=evalAcct(m,caller,true,false,true);assert(acct.debtAse<=acct.maxBor,'insufficient collateral LTV');assert(acct.healthFactor>=WAD,'insufficient collateral LTV');
    transfer(caller,amt.toString());emit('Borrowed',{user:caller,amount:amt.toString(),debtShares:shares.toString()});return shares.toString();
  },

  repay(){const sent=BigInt(msg.value||0);assert(sent>0n,'repay amount must be positive');
    const m=accrue(ldMkt());const caller=lc(msg.sender);const userShares=uDebt(caller);assert(userShares>0n,'no active debt');const userDebt=ceilDiv(userShares*BigInt(m.bIdx),WAD);
    const actualRepay=sent>=userDebt?userDebt:sent;let sBurn;if(actualRepay===userDebt)sBurn=userShares;else{sBurn=(actualRepay*WAD)/BigInt(m.bIdx);assert(sBurn>0n,'repay amount too small')}
    sDebt(caller,userShares-sBurn);m.tSB=(BigInt(m.tSB)-sBurn).toString();m.liq=(BigInt(m.liq)+actualRepay).toString();svMkt(m);
    const refund=sent-actualRepay;if(refund>0n)transfer(caller,refund.toString());
    emit('Repaid',{user:caller,repaid:actualRepay.toString(),sharesBurned:sBurn.toString(),remainingDebt:(userDebt-actualRepay).toString()});return actualRepay.toString();
  },

  // --- per-token supply / withdraw (supply is the collateral) ---

  supplyToken(token,amountWei){const amt=BigInt(amountWei);assert(amt>0n,'supply amount must be positive');
    const t=lc(token);const tm0=ldTm(t);assert(tm0,'unknown token market');const gm=ldMkt();assert(!gm.mP&&!tm0.pM,'market paused');const tm=accrT(tm0);const supplied=(BigInt(tm.tSS)*BigInt(tm.sIdx))/WAD;assert(supplied+amt<=BigInt(tm.supplyCap),'supply cap exceeded');
    const caller=lc(msg.sender);E(t).transferFrom(caller,msg.contractAddress,amt.toString());const shares=(amt*WAD)/BigInt(tm.sIdx);assert(shares>0n,'supply amount too small');
    sTSup(caller,t,uTSup(caller,t)+shares);tm.tSS=(BigInt(tm.tSS)+shares).toString();tm.liq=(BigInt(tm.liq)+amt).toString();svTm(tm);
    emit('Supplied',{user:caller,token:t,amount:amt.toString(),shares:shares.toString()});return shares.toString();
  },

  withdrawToken(token,amountWei){const amt=BigInt(amountWei);assert(amt>0n,'withdraw amount must be positive');
    const t=lc(token);const tm0=ldTm(t);assert(tm0,'unknown token market');const m=accrue(ldMkt());const tm=accrT(tm0);
    const caller=lc(msg.sender);const userShares=uTSup(caller,t);const userBal=(userShares*BigInt(tm.sIdx))/WAD;assert(amt<=userBal,'insufficient supplied balance');assert(amt<=BigInt(tm.liq),'insufficient pool liquidity');
    let sBurn=ceilDiv(amt*WAD,BigInt(tm.sIdx));if(sBurn>userShares)sBurn=userShares;sTSup(caller,t,userShares-sBurn);tm.tSS=(BigInt(tm.tSS)-sBurn).toString();tm.liq=(BigInt(tm.liq)-amt).toString();svTm(tm);
    // Supplied tokens back the borrow limit, so a withdrawal must not break it.
    const tokens=colList();let hasDebt=uDebt(caller)>0n;for(let i=0;i<tokens.length&&!hasDebt;i++)hasDebt=uTDebt(caller,tokens[i])>0n;
    if(hasDebt){const acct=evalAcct(m,caller,true);assert(acct.healthFactor>=WAD,'withdrawal breaches health factor');assert(acct.debtAse<=acct.maxBor,'withdrawal exceeds borrow LTV')}
    E(t).transfer(caller,amt.toString());emit('Withdrawn',{user:caller,token:t,amount:amt.toString(),sharesBurned:sBurn.toString()});return amt.toString();
  },

  // --- per-token borrow / repay ---

  borrowToken(token,amountWei){const amt=BigInt(amountWei);assert(amt>0n,'borrow amount must be positive');
    const t=lc(token);const tm0=ldTm(t);assert(tm0,'unknown token market');const m=accrue(ldMkt());assert(!m.mP&&!m.bP&&!tm0.pM&&!tm0.pB,'borrowing paused');const tm=accrT(tm0);assert(amt<=BigInt(tm.liq),'insufficient pool liquidity');
    const totBor=(BigInt(tm.tSB)*BigInt(tm.bIdx))/WAD;assert(totBor+amt<=BigInt(tm.borrowCap),'borrow cap exceeded');utilGuard(BigInt(tm.liq),totBor,amt);
    const caller=lc(msg.sender);const shares=ceilDiv(amt*WAD,BigInt(tm.bIdx));assert(shares>0n,'borrow amount too small');
    sTDebt(caller,t,uTDebt(caller,t)+shares);tm.tSB=(BigInt(tm.tSB)+shares).toString();tm.liq=(BigInt(tm.liq)-amt).toString();svTm(tm);
    const acct=evalAcct(m,caller,true);assert(acct.debtAse<=acct.maxBor,'insufficient collateral LTV');assert(acct.healthFactor>=WAD,'insufficient collateral LTV');
    E(t).transfer(caller,amt.toString());emit('Borrowed',{user:caller,token:t,amount:amt.toString(),debtShares:shares.toString()});return shares.toString();
  },

  repayToken(token,amountWei){const amt=BigInt(amountWei);assert(amt>0n,'repay amount must be positive');
    const t=lc(token);const tm0=ldTm(t);assert(tm0,'unknown token market');const tm=accrT(tm0);
    const caller=lc(msg.sender);const userShares=uTDebt(caller,t);assert(userShares>0n,'no active debt');const userDebt=ceilDiv(userShares*BigInt(tm.bIdx),WAD);
    const actualRepay=amt>=userDebt?userDebt:amt;let sBurn;if(actualRepay===userDebt)sBurn=userShares;else{sBurn=(actualRepay*WAD)/BigInt(tm.bIdx);assert(sBurn>0n,'repay amount too small')}
    E(t).transferFrom(caller,msg.contractAddress,actualRepay.toString());sTDebt(caller,t,userShares-sBurn);tm.tSB=(BigInt(tm.tSB)-sBurn).toString();tm.liq=(BigInt(tm.liq)+actualRepay).toString();svTm(tm);
    emit('Repaid',{user:caller,token:t,repaid:actualRepay.toString(),sharesBurned:sBurn.toString(),remainingDebt:(userDebt-actualRepay).toString()});return actualRepay.toString();
  },

  // --- liquidation ---

  liquidate(borrower,collateralToken,debtToken,amountWei){
    const target=lc(borrower),t=lc(collateralToken),liquidator=lc(msg.sender);assert(target!==liquidator,'cannot self-liquidate');
    const m=accrue(ldMkt());const acct=evalAcct(m,target,true,true);assert(acct.debtAse>0n,'borrower has no debt');assert(acct.healthFactor<WAD,'position is healthy');
    // Seizable collateral is the supplied balance itself, capped by what the
    // pool can actually hand out right now. Empty collateralToken = native ASE supply.
    const isAse=!t;const cfg=isAse?aseRisk():cCfg(t);assert(cfg,'unsupported collateral');
    let heldCol=0n,colPrice=0n;
    if(isAse){assert(debtToken,'cannot liquidate ASE supply against ASE debt');const aseSup=(uSup(target)*BigInt(m.sIdx))/WAD;heldCol=aseSup>BigInt(m.liq)?BigInt(m.liq):aseSup;colPrice=WAD}
    else{const tmC0=ldTm(t);assert(tmC0,'unknown token market');const tmC=accrT(tmC0);heldCol=(uTSup(target,t)*BigInt(tmC.sIdx))/WAD;if(heldCol>BigInt(tmC.liq))heldCol=BigInt(tmC.liq);
    const colRec=pxCached(t);colPrice=colRec&&colRec.valid?BigInt(colRec.price):pxLiq(colRec,false);assert(colPrice>0n,'zero collateral price')}
    assert(heldCol>0n,'no supplied balance of this token');
    const bonusFactor=BPS+BigInt(cfg.liqBonusBps);
    // Repay R such that (liqPower - R*k)/(debt - R) = TARGET_HF, where k is the
    // liquidation power removed per unit repaid: k = ltThreshold*(1+bonus).
    // k stays below 1 by storeCfg's unsafe-LT guard, so the
    // denominator is always positive and R is well defined.
    const k=(BigInt(cfg.liqThresholdBps)*bonusFactor)/BPS; // in bps
    const kWad=(k*WAD)/BPS;
    let maxRepayAse=(TARGET_HF*acct.debtAse-BigInt(acct.liqPow)*WAD)/(TARGET_HF-kWad);
    if(maxRepayAse>acct.debtAse)maxRepayAse=acct.debtAse;
    if(maxRepayAse<0n)maxRepayAse=0n;
    assert(maxRepayAse>0n,'repay amount too small');

    let actualRepayAse=0n,seizeCol=0n,repayTok=0n,dt='',tm=null,badDebtToken=0n;

    if(!debtToken){
      const sent=BigInt(msg.value||0);assert(sent>0n,'send ASE to repay debt');actualRepayAse=sent>maxRepayAse?maxRepayAse:sent;
      seizeCol=(actualRepayAse*bonusFactor*WAD)/(BPS*colPrice);if(seizeCol>heldCol){seizeCol=heldCol;actualRepayAse=(heldCol*colPrice*BPS)/(bonusFactor*WAD);if(actualRepayAse>maxRepayAse)actualRepayAse=maxRepayAse}
      assert(actualRepayAse>0n,'repay amount too small');const userShares=uDebt(target);let sBurn=actualRepayAse>=acct.debtAse?userShares:(actualRepayAse*WAD)/BigInt(m.bIdx);if(sBurn>userShares)sBurn=userShares;assert(sBurn>0n,'repay amount too small');sDebt(target,userShares-sBurn);m.tSB=(BigInt(m.tSB)-sBurn).toString();m.liq=(BigInt(m.liq)+actualRepayAse).toString();
    }else{
      dt=lc(debtToken);const tm0=ldTm(dt);assert(tm0,'unknown token market');tm=accrT(tm0);
      const dRec=syncPx(m,dt);const dPrice=dRec&&dRec.valid?BigInt(dRec.price):pxLiq(dRec,true);assert(dPrice>0n,'zero debt price');
      const userShares=uTDebt(target,dt);assert(userShares>0n,'no token debt for this asset');const userDebtTok=ceilDiv(userShares*BigInt(tm.bIdx),WAD);const want=BigInt(amountWei||0);assert(want>0n,'repay amount must be positive');const maxTok=(maxRepayAse*WAD)/dPrice;repayTok=want>maxTok?maxTok:want;if(repayTok>userDebtTok)repayTok=userDebtTok;
      actualRepayAse=(repayTok*dPrice)/WAD;seizeCol=(actualRepayAse*bonusFactor*WAD)/(BPS*colPrice);if(seizeCol>heldCol){seizeCol=heldCol;actualRepayAse=(heldCol*colPrice*BPS)/(bonusFactor*WAD);repayTok=(actualRepayAse*WAD)/dPrice;if(repayTok>userDebtTok)repayTok=userDebtTok;actualRepayAse=(repayTok*dPrice)/WAD}
      assert(repayTok>0n,'repay amount too small');let sBurn=repayTok>=userDebtTok?userShares:(repayTok*WAD)/BigInt(tm.bIdx);if(sBurn>userShares)sBurn=userShares;assert(sBurn>0n,'repay amount too small');E(dt).transferFrom(liquidator,msg.contractAddress,repayTok.toString());sTDebt(target,dt,userShares-sBurn);tm.tSB=(BigInt(tm.tSB)-sBurn).toString();tm.liq=(BigInt(tm.liq)+repayTok).toString();
    }

    if(tm)svTm(tm);
    if(isAse){const remSh=uSup(target);let shSeize=ceilDiv(seizeCol*WAD,BigInt(m.sIdx));if(shSeize>remSh)shSeize=remSh;
    sSup(target,remSh-shSeize);m.tSS=(BigInt(m.tSS)-shSeize).toString();m.liq=(BigInt(m.liq)-seizeCol).toString()}
    else{const tmx=accrT(ldTm(t));const remSh=uTSup(target,t);let shSeize=ceilDiv(seizeCol*WAD,BigInt(tmx.sIdx));if(shSeize>remSh)shSeize=remSh;
    sTSup(target,t,remSh-shSeize);tmx.tSS=(BigInt(tmx.tSS)-shSeize).toString();tmx.liq=(BigInt(tmx.liq)-seizeCol).toString();svTm(tmx);}

    // Bad debt recording
    const postAcct=evalAcct(m,target,false,true);let badDebtRecorded=0n;
    if(postAcct.totCol===0n&&postAcct.debtAse>0n){
      const remAseShares=uDebt(target);if(remAseShares>0n){badDebtRecorded=ceilDiv(remAseShares*BigInt(m.bIdx),WAD);sDebt(target,0n);m.tSB=(BigInt(m.tSB)-remAseShares).toString();m.tBad=(BigInt(m.tBad)+badDebtRecorded).toString();absorb(m,badDebtRecorded);emit('BadDebtRecorded',{borrower:target,amount:badDebtRecorded.toString()})}
      const tokens=colList();for(let i=0;i<tokens.length;i++){
        const tk=tokens[i],tkSh=uTDebt(target,tk);if(tkSh===0n)continue;const tkTm0=ldTm(tk);if(!tkTm0)continue;const tkTm=tk===dt&&tm?tm:projM(withR(tkTm0));const tkAmt=ceilDiv(tkSh*BigInt(tkTm.bIdx),WAD);tkTm.tBad=(BigInt(tkTm.tBad)+tkAmt).toString();tkTm.tSB=(BigInt(tkTm.tSB)-tkSh).toString();absorb(tkTm,tkAmt);svTm(tkTm);sTDebt(target,tk,0n);if(tk===dt)badDebtToken=tkAmt;emit('BadDebtRecorded',{borrower:target,token:tk,amount:tkAmt.toString()})
      }
    }

    svMkt(m);if(isAse)transfer(liquidator,seizeCol.toString());else E(t).transfer(liquidator,seizeCol.toString());if(!debtToken){const sent=BigInt(msg.value||0);const refund=sent-actualRepayAse;if(refund>0n)transfer(liquidator,refund.toString())}
    emit('Liquidated',{borrower:target,liquidator,debtToken:dt,repaid:(debtToken?repayTok:actualRepayAse).toString(),seized:seizeCol.toString(),badDebt:(debtToken?badDebtToken:badDebtRecorded).toString()});
    return JSON.stringify({repaid:(debtToken?repayTok:actualRepayAse).toString(),seized:seizeCol.toString(),badDebt:(debtToken?badDebtToken:badDebtRecorded).toString()});
  },

  withdrawReserves(to,amountWei){reqAdmin();const recipient=lc(to);assert(isAddr(recipient),'invalid recipient');const amt=BigInt(amountWei);const m=accrue(ldMkt());assert(amt>0n&&amt<=BigInt(m.tRes),'exceeds reserves');assert(amt<=BigInt(m.liq),'insufficient pool liquidity');m.tRes=(BigInt(m.tRes)-amt).toString();m.liq=(BigInt(m.liq)-amt).toString();svMkt(m);transfer(recipient,amt.toString());emit('ReservesWithdrawn',{to:recipient,amount:amt.toString()});return true;},


  refreshPrice(asset){const m=ldMkt();const t=lc(asset);assert(cCfg(t),'unsupported asset');E(m.oracle).updatePrice(t);const rec=syncPx(m,t);emit('PriceSynced',{asset:t,price:rec.price,valid:rec.valid,reason:rec.reason});return JSON.stringify(rec);},

  // --- Views (E()-free) ---

  getMarketState(){
    const m=projM(ldMkt());const bor=(BigInt(m.tSB)*BigInt(m.bIdx))/WAD;const sup=(BigInt(m.tSS)*BigInt(m.sIdx))/WAD;const r=calcR(BigInt(m.liq),bor,m.rate||defRate());return JSON.stringify({availableLiquidity:m.liq,totalSupplied:sup.toString(),totalBorrows:bor.toString(),totalReserves:m.tRes,safetyFund:m.tSafety||'0',totalBadDebt:m.tBad,socializedLoss:m.tLoss||'0',insolvent:m.tInsolvent||'0',supplyCap:m.supplyCap,borrowCap:m.borrowCap,supplyIndex:m.sIdx,borrowIndex:m.bIdx,utilization:r.util.toString(),borrowApr:r.borrowApr.toString(),supplyApr:r.supplyApr.toString(),reserveFactorBps:r.reserveFactorBps.toString(),marketPaused:Boolean(m.mP),borrowPaused:Boolean(m.bP),lastAccrualTs:m.lastTs});
  },

  getTokenMarketState(token){
    const tm0=ldTm(token);if(!tm0)return JSON.stringify(null);const tm=projM(withR(tm0));const bor=(BigInt(tm.tSB)*BigInt(tm.bIdx))/WAD;const sup=(BigInt(tm.tSS)*BigInt(tm.sIdx))/WAD;const r=calcR(BigInt(tm.liq),bor,tm.rate||defRate());return JSON.stringify({token:tm0.token,availableLiquidity:tm.liq,totalSupplied:sup.toString(),totalBorrows:bor.toString(),totalReserves:tm.tRes,safetyFund:tm.tSafety||'0',totalBadDebt:tm.tBad,socializedLoss:tm.tLoss||'0',insolvent:tm.tInsolvent||'0',marketPaused:Boolean(tm.pM),borrowPaused:Boolean(tm.pB),supplyCap:tm.supplyCap,borrowCap:tm.borrowCap,supplyIndex:tm.sIdx,borrowIndex:tm.bIdx,utilization:r.util.toString(),borrowApr:r.borrowApr.toString(),supplyApr:r.supplyApr.toString(),reserveFactorBps:r.reserveFactorBps.toString(),lastAccrualTs:tm.lastTs});
  },

  getUserPosition(user){
    const m=projM(ldMkt());const u=lc(user);const supplied=(uSup(u)*BigInt(m.sIdx))/WAD;const acct=evalAcct(m,u,false);const tokens=colList();const tokenSupplied={};const tokenBorrowed={};
    for(let i=0;i<tokens.length;i++){
      const tk=tokens[i];
      const ts=uTSup(u,tk),td=uTDebt(u,tk);if(ts>0n||td>0n){
        const tm0=ldTm(tk);if(tm0){const tm=projM(withR(tm0));if(ts>0n)tokenSupplied[tk]=((ts*BigInt(tm.sIdx))/WAD).toString();if(td>0n)tokenBorrowed[tk]=ceilDiv(td*BigInt(tm.bIdx),WAD).toString()}
      }
    }
    // ASE borrows exclude ASE supply from the limit, so the app needs that figure too.
    const maxBorNoAse=supplied>0n?evalAcct(m,u,false,false,true).maxBor.toString():acct.maxBor.toString();
    return JSON.stringify({supplied:supplied.toString(),borrowed:acct.debtAse.toString(),totalCollateralAse:acct.totCol.toString(),maxBorrowAse:acct.maxBor.toString(),maxBorrowAseNoAse:maxBorNoAse,liquidationPowerAse:acct.liqPow.toString(),healthFactor:acct.healthFactor.toString(),oracleOk:acct.oracleOk,pricesAsOf:acct.pxAsOf.toString(),tokenSupplied,tokenBorrowed});
  },

  getCollateralTokens(){
    const list=colList(),out=[];for(let i=0;i<list.length;i++){const cfg=cCfg(list[i]);if(cfg)out.push(cfg)}return JSON.stringify(out);
  },

  getCachedPrice(asset){return JSON.stringify(pxPub(asset));},

  getConfig(){
    const m=ldMkt();return JSON.stringify({admin:storage.get('admin'),oracle:m.oracle,supplyCap:m.supplyCap,borrowCap:m.borrowCap,rate:m.rate,marketPaused:Boolean(m.mP),borrowPaused:Boolean(m.bP)});
  },
});