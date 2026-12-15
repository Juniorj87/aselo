// Vercel Function: refresh stale ASELO oracle prices.
//
// Anyone may call refreshPrice on the core contract; this endpoint does it with
// the keeper key from the Vercel environment:
//   ASENTUM_SECRET_KEY, ASENTUM_PUBLIC_KEY  (funded testnet key)
//   ASELO_POOL, ASELO_ORACLE                (optional, VITE_ASELO_* also works)
//   KEEPER_SECRET or CRON_SECRET            (optional, protects the endpoint)
//
// Call it with GET /api/keeper (Vercel cron sends Authorization: Bearer CRON_SECRET).
// Vercel Hobby cron runs once per day, so for 2-hour price validity use an
// external scheduler (e.g. cron-job.org every 30 min) or Vercel Pro cron.

import { AsentumClient, AsentumContract, AsentumWallet, DEFAULT_RPC, TESTNET_CHAIN_ID } from '@asentum/sdk';

const ASSETS = [
  { symbol: 'AURA', address: '0xc24044dccea3ba8b362e1c85fa16ddc658022269' },
  { symbol: 'NOVA', address: '0xbea7c12cba13eddd8e8ad77ff8f62fcf27736d20' },
  { symbol: 'PULSE', address: '0x50cb8d861050ad0052959e0f942c5347842346f1' },
  { symbol: 'ZEPH', address: '0xde4480220ba5793bff42fd9162954fa3fdb1acd3' },
  { symbol: 'ORB', address: '0xe91421ecfe12f18814dc8c0635267fb2dc86ac6f' },
];

function isAuthorized(req) {
  const secret = process.env.KEEPER_SECRET || process.env.CRON_SECRET;
  if (!secret) return true;
  const auth = req.headers?.authorization || '';
  const key = req.query?.key || req.headers?.['x-keeper-secret'];
  return auth === `Bearer ${secret}` || key === secret;
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' });
    return;
  }
  if (!isAuthorized(req)) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }

  const secretKey = process.env.ASENTUM_SECRET_KEY;
  const publicKey = process.env.ASENTUM_PUBLIC_KEY;
  const pool = process.env.ASELO_POOL || process.env.VITE_ASELO_POOL;
  const oracle = process.env.ASELO_ORACLE || process.env.VITE_ASELO_ORACLE;
  if (!secretKey || !publicKey) {
    res.status(500).json({ error: 'ASENTUM_SECRET_KEY and ASENTUM_PUBLIC_KEY are not set' });
    return;
  }
  if (!pool || !oracle) {
    res.status(500).json({ error: 'ASELO_POOL and ASELO_ORACLE are not set' });
    return;
  }

  const results = [];
  try {
    const client = new AsentumClient(process.env.ASENTUM_RPC || DEFAULT_RPC, {
      expectedChainId: TESTNET_CHAIN_ID,
    });
    const wallet = AsentumWallet.fromSecretKey(client, secretKey, publicKey, { keyless: 'auto' });
    const core = new AsentumContract(client, pool).connect(wallet);

    for (const asset of ASSETS) {
      try {
        const raw = await client.view(oracle, 'getPriceData', [asset.address]);
        const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const age = data.updatedAt ? Date.now() - Number(data.updatedAt) : Infinity;
        const staleAfter = Number(data.maxStalenessMs || '7200000') / 2;
        if (data.isValid && age <= staleAfter) {
          results.push({ symbol: asset.symbol, status: 'fresh' });
          continue;
        }
        const sent = await core.send('refreshPrice', [asset.address]);
        const receipt = await sent.wait();
        const status = receipt.success ? 'refreshed' : `failed: ${receipt.error || 'reverted'}`;
        results.push({ symbol: asset.symbol, status, hash: sent.hash });
      } catch (err) {
        results.push({ symbol: asset.symbol, status: 'error', error: err instanceof Error ? err.message : String(err) });
      }
    }
    res.status(200).json({ ok: true, results });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err), results });
  }
}
