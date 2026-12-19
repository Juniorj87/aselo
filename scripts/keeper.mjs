#!/usr/bin/env node
// ASELO price keeper.
//
// Asentum has no on-chain scheduler (no cron contract, no automatic execution):
// a contract cannot wake itself. Price freshness therefore comes from three
// places, in this order:
//   1. any user transaction that reads collateral (borrow, deposit, withdraw,
//      liquidate) — the core asks the oracle for a fresh TWAP snapshot itself;
//   2. the "Refresh price" buttons in the app;
//   3. this keeper, which only keeps the *views* fresh when nobody is using
//      the protocol. It is optional: interest, borrow limits and liquidation
//      stay correct without it.
//
// Usage:
//   ASENTUM_SECRET_KEY=... ASENTUM_PUBLIC_KEY=... node scripts/keeper.mjs
//   ... node scripts/keeper.mjs --once
//   KEEPER_INTERVAL_MIN=5 node scripts/keeper.mjs
//
// It signs real (testnet) transactions. Never run it with a mainnet key
// without an explicit decision from the owner.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AsentumClient, AsentumContract, AsentumWallet, DEFAULT_RPC, TESTNET_CHAIN_ID } from '@asentum/sdk';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const logsDir = resolve(root, 'logs');
const lockPath = resolve(root, '.keeper.lock');
const manifestPath = resolve(root, 'deployments', 'testnet.json');

const args = process.argv.slice(2);
const once = args.includes('--once');
const liquidateMode = args.includes('--liquidate');
const guardMode = args.includes('--guard');
const intervalMin = Number(process.env.KEEPER_INTERVAL_MIN || 8);
const WAD = 10n ** 18n;
const borrowersPath = resolve(root, 'borrowers.txt');

function log(line) {
  const text = `[${new Date().toISOString()}] ${line}`;
  console.log(text);
  try {
    mkdirSync(logsDir, { recursive: true });
    appendFileSync(resolve(logsDir, 'keeper.log'), text + '\n');
  } catch {
    // logging must never stop the keeper
  }
}

function acquireLock() {
  if (existsSync(lockPath)) {
    const pid = Number(readFileSync(lockPath, 'utf8').trim());
    try {
      process.kill(pid, 0);
      throw new Error(`keeper already running (pid ${pid})`);
    } catch (err) {
      if (err.code !== 'ESRCH') throw err;
    }
  }
  writeFileSync(lockPath, String(process.pid));
  const release = () => {
    try {
      unlinkSync(lockPath);
    } catch {
      // ignore
    }
  };
  process.on('exit', release);
  process.on('SIGINT', () => process.exit(0));
  process.on('SIGTERM', () => process.exit(0));
}

// The five Auras markets the protocol registers (same list as the deploy script).
const DEFAULT_ASSETS = [
  { symbol: 'AURA', address: '0xc24044dccea3ba8b362e1c85fa16ddc658022269' },
  { symbol: 'NOVA', address: '0xbea7c12cba13eddd8e8ad77ff8f62fcf27736d20' },
  { symbol: 'PULSE', address: '0x50cb8d861050ad0052959e0f942c5347842346f1' },
  { symbol: 'ZEPH', address: '0xde4480220ba5793bff42fd9162954fa3fdb1acd3' },
  { symbol: 'ORB', address: '0xe91421ecfe12f18814dc8c0635267fb2dc86ac6f' },
];

function readEnvFile() {
  const file = resolve(root, '.env.local');
  const out = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match) out[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

/** Pool and oracle: env wins, then .env.local, then the deploy manifest. */
function resolveAddresses() {
  const env = readEnvFile();
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
  const contracts = manifest?.contracts ?? {};
  return {
    pool:
      process.env.ASELO_POOL ||
      env.VITE_ASELO_POOL ||
      contracts.core?.address ||
      contracts.pool?.address ||
      '',
    oracle:
      process.env.ASELO_ORACLE ||
      env.VITE_ASELO_ORACLE ||
      contracts.oracle?.address ||
      '',
    guard:
      process.env.ASELO_GUARD ||
      env.VITE_ASELO_GUARD ||
      contracts.guard?.address ||
      '',
  };
}

async function main() {
  const secretKey = process.env.ASENTUM_SECRET_KEY;
  const publicKey = process.env.ASENTUM_PUBLIC_KEY;
  if (!secretKey || !publicKey) {
    console.error('Set ASENTUM_SECRET_KEY and ASENTUM_PUBLIC_KEY (a funded testnet key).');
    process.exit(2);
  }
  acquireLock();

  const { pool, oracle, guard } = resolveAddresses();
  if (!pool || !oracle) throw new Error('no pool/oracle address: set ASELO_POOL and ASELO_ORACLE');
  if (guardMode && !guard) throw new Error('no guard address: set ASELO_GUARD or VITE_ASELO_GUARD');
  const assets = DEFAULT_ASSETS;

  const rpc = process.env.ASENTUM_RPC || DEFAULT_RPC;
  const client = new AsentumClient(rpc, { expectedChainId: TESTNET_CHAIN_ID });
  const wallet = AsentumWallet.fromSecretKey(client, secretKey, publicKey, { keyless: 'auto' });
  const core = new AsentumContract(client, pool).connect(wallet);
  const guardContract = guard ? new AsentumContract(client, guard).connect(wallet) : null;
  log(`keeper start · pool ${pool} · oracle ${oracle}${guard ? ` · guard ${guard}` : ''} · ${assets.length} assets · every ${intervalMin} min`);

  let stopping = false;
  process.on('SIGINT', () => {
    stopping = true;
  });

  // Optional: liquidate positions listed in borrowers.txt (one ase1/0x per line).
  // There is no on-chain borrower index and the node refuses wide log scans, so
  // the list has to come from the operator.
  const liquidatePass = async () => {
    if (!existsSync(borrowersPath)) {
      log(`liquidate: no ${borrowersPath}; write one address per line`);
      return;
    }
    const lines = readFileSync(borrowersPath, 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'));
    for (const borrower of lines) {
      try {
        const raw = await client.view(pool, 'getUserPosition', [borrower.toLowerCase()]);
        const position = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const debt = BigInt(position.borrowed || '0');
        const hf = BigInt(position.healthFactor || '0');
        if (debt === 0n || hf >= WAD) continue;
        const collateralToken = Object.entries(position.collaterals || {}).find(([, amount]) =>
          BigInt(amount) > 0n,
        )?.[0];
        if (!collateralToken) continue;
        const balance = await client.getBalance(wallet.address);
        const spend = BigInt(balance.balance);
        const amount = spend < debt ? spend : debt;
        if (amount <= 0n) {
          log(`liquidate ${borrower}: wallet has no ASE to repay with`);
          continue;
        }
        const sent = guardMode && guardContract
          ? await guardContract.send('protect', [borrower, collateralToken, '', amount.toString()], {
              valueWei: amount,
            })
          : await core.send('liquidate', [borrower, collateralToken, '', amount.toString()], {
              valueWei: amount,
            });
        const receipt = await sent.wait();
        log(
          `${guardMode ? 'guard-protect' : 'liquidate'} ${borrower}: ${receipt.success ? 'ok' : 'failed'} ${sent.hash}` +
            (receipt.success ? '' : ` — ${receipt.error || 'reverted'}`),
        );
      } catch (err) {
        log(`${guardMode ? 'guard-protect' : 'liquidate'} ${borrower}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  };

  if (liquidateMode || guardMode) {
    await liquidatePass();
    return;
  }

  const pass = async () => {
    for (const asset of assets) {
      try {
        const price = await client.view(oracle, 'getPriceData', [asset.address]);
        const data = typeof price === 'string' ? JSON.parse(price) : price;
        const age = data.updatedAt ? Date.now() - Number(data.updatedAt) : Infinity;
        const staleAfter = Number(data.maxStalenessMs || '7200000') / 2;
        const needsRefresh = !data.isValid || age > staleAfter;
        if (!needsRefresh) continue;
        const sent = await core.send('refreshPrice', [asset.address]);
        const hash = sent.hash;
        const receipt = await sent.wait();
        if (!receipt.success) throw new Error(receipt.error || 'transaction reverted');
        const after = await client.view(oracle, 'getPriceData', [asset.address]);
        const next = typeof after === 'string' ? JSON.parse(after) : after;
        log(`${asset.symbol}: refreshed ${hash} → ${next.isValid ? 'valid' : next.reason}`);
      } catch (err) {
        log(`${asset.symbol}: refresh failed — ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  };

  do {
    await pass();
    if (once || stopping) break;
    await new Promise((resolvePromise) => setTimeout(resolvePromise, intervalMin * 60_000));
  } while (!stopping);

  log('keeper stop');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
