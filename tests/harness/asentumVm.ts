import vm from 'node:vm';

export class MemoryStorage {
  private data = new Map<string, string>();

  get(k: string): string | undefined {
    return this.data.get(String(k));
  }
  set(k: string, v: string): void {
    this.data.set(String(k), String(v));
  }
  delete(k: string): boolean {
    return this.data.delete(String(k));
  }
  has(k: string): boolean {
    return this.data.has(String(k));
  }
  keys(prefix = ''): string[] {
    return [...this.data.keys()].filter((k) => k.startsWith(prefix)).sort();
  }
  snapshot(): Map<string, string> {
    return new Map(this.data);
  }
  restore(snap: Map<string, string>): void {
    this.data = new Map(snap);
  }
}

export interface EmittedEvent {
  contract: string;
  name: string;
  data: unknown;
}

export class AsentumChainHarness {
  public blockNumber = 1n;
  public blockTimestamp = 1_796_974_000_000n;
  public chainId = 1423n;

  private contracts = new Map<string, { source: string; storage: MemoryStorage }>();
  private balances = new Map<string, bigint>();
  private callStack = new Set<string>();
  private nextContractIdx = 1;
  private viewMode = false;

  setBalance(addr: string, wei: bigint): void {
    this.balances.set(addr.toLowerCase(), wei);
  }

  getBalance(addr: string): bigint {
    return this.balances.get(addr.toLowerCase()) ?? 0n;
  }

  advanceTime(ms: bigint): void {
    this.blockTimestamp += ms;
    this.blockNumber += ms / 2000n || 1n;
  }

  deploy(source: string, deployer: string, address?: string): string {
    const addr = (
      address ?? `0x${this.nextContractIdx.toString(16).padStart(40, 'c')}`
    ).toLowerCase();
    this.nextContractIdx++;
    this.contracts.set(addr, { source, storage: new MemoryStorage() });
    if (!this.balances.has(addr)) this.balances.set(addr, 0n);
    // Validate script evaluates to an object
    this.evalContract(addr, deployer.toLowerCase(), 0n);
    return addr;
  }

  /**
   * Mirrors POST /view: a read-only call where the node does not allow E().
   * Used by tests to prove that view methods never rely on cross-contract calls.
   */
  view(contractAddr: string, method: string, args: unknown[] = []): { returnValue: unknown } {
    const previous = this.viewMode;
    this.viewMode = true;
    try {
      const returnValue = this.dispatch(
        contractAddr.toLowerCase(),
        `0x${'0'.repeat(40)}`,
        method,
        args,
        0n,
        [],
      );
      return { returnValue };
    } finally {
      this.viewMode = previous;
    }
  }

  call(
    contractAddr: string,
    sender: string,
    method: string,
    args: unknown[] = [],
    valueWei = 0n,
  ): { returnValue: unknown; events: EmittedEvent[] } {
    const target = contractAddr.toLowerCase();
    const caller = sender.toLowerCase();

    // Snapshot all contract storages & balances for atomic revert
    const storageSnaps = new Map<string, Map<string, string>>();
    for (const [a, c] of this.contracts.entries()) {
      storageSnaps.set(a, c.storage.snapshot());
    }
    const balSnap = new Map(this.balances);
    const events: EmittedEvent[] = [];

    try {
      const ret = this.dispatch(target, caller, method, args, valueWei, events);
      return { returnValue: ret, events };
    } catch (err) {
      for (const [a, snap] of storageSnaps.entries()) {
        this.contracts.get(a)!.storage.restore(snap);
      }
      this.balances = balSnap;
      throw err;
    }
  }

  private evalContract(
    contractAddr: string,
    sender: string,
    valueWei: bigint,
    events: EmittedEvent[] = [],
  ): Record<string, (...args: unknown[]) => unknown> {
    const entry = this.contracts.get(contractAddr);
    if (!entry) throw new Error(`No contract at ${contractAddr}`);

    const self = this;
    const sandbox = {
      BigInt,
      JSON,
      String,
      Number,
      Boolean,
      Array,
      Object,
      Math,
      Error,
      storage: entry.storage,
      emit: (name: string, data: unknown) => {
        events.push({ contract: contractAddr, name, data });
      },
      msg: {
        sender,
        value: valueWei,
        contractAddress: contractAddr,
      },
      chain: {
        blockNumber: this.blockNumber,
        blockTimestamp: this.blockTimestamp,
        chainId: this.chainId,
      },
      assert: (cond: unknown, message?: string) => {
        if (!cond) throw new Error(message || 'assertion failed');
      },
      transfer: (to: string, amount: string | bigint) => {
        const amt = BigInt(amount);
        const fromBal = self.getBalance(contractAddr);
        if (fromBal < amt) throw new Error('insufficient contract ASE balance');
        self.setBalance(contractAddr, fromBal - amt);
        self.setBalance(to.toLowerCase(), self.getBalance(to) + amt);
      },
      E: (targetAddr: string, opts?: { value?: string | bigint }) => {
        if (self.viewMode) {
          return new Proxy(
            {},
            {
              get() {
                return () => {
                  throw new Error('cross-contract calls not available in this context');
                };
              },
            },
          );
        }
        const tgt = String(targetAddr).toLowerCase();
        const val = opts?.value ? BigInt(opts.value) : 0n;
        return new Proxy(
          {},
          {
            get(_t, prop: string) {
              return (...callArgs: unknown[]) =>
                self.dispatch(tgt, contractAddr, prop, callArgs, val, events);
            },
          },
        );
      },
    };

    const script = new vm.Script(entry.source, { filename: `${contractAddr}.js` });
    const ctx = vm.createContext(sandbox);
    const exported = script.runInContext(ctx);
    if (!exported || typeof exported !== 'object') {
      throw new Error('contract did not export an object interface');
    }
    return exported as Record<string, (...args: unknown[]) => unknown>;
  }

  private dispatch(
    target: string,
    sender: string,
    method: string,
    args: unknown[],
    valueWei: bigint,
    events: EmittedEvent[],
  ): unknown {
    if (this.callStack.has(target)) {
      throw new Error(`ReentrancyError: ${target} is already on the call stack`);
    }
    if (valueWei > 0n) {
      const senderBal = this.getBalance(sender);
      if (senderBal < valueWei) throw new Error('insufficient sender ASE balance');
      this.setBalance(sender, senderBal - valueWei);
      this.setBalance(target, this.getBalance(target) + valueWei);
    }

    this.callStack.add(target);
    try {
      const iface = this.evalContract(target, sender, valueWei, events);
      const fn = iface[method];
      if (typeof fn !== 'function') {
        throw new Error(`contract method not found: ${method}`);
      }
      return fn(...args);
    } finally {
      this.callStack.delete(target);
    }
  }
}

export const ARC20_SOURCE = `
function bal(a) { return BigInt(storage.get('b:' + a) || '0'); }
({
  init(name, symbol, decimals) {
    assert(!storage.has('init'), 'already init');
    storage.set('init', '1');
    storage.set('owner', msg.sender);
    storage.set('name', String(name));
    storage.set('symbol', String(symbol));
    storage.set('decimals', String(decimals));
    storage.set('totalSupply', '0');
  },
  mint(to, amt) {
    assert(msg.sender === storage.get('owner'), 'not owner');
    const a = BigInt(amt);
    const t = String(to).toLowerCase();
    storage.set('b:' + t, (bal(t) + a).toString());
    storage.set('totalSupply', (BigInt(storage.get('totalSupply')) + a).toString());
    return true;
  },
  balanceOf(a) { return bal(String(a).toLowerCase()).toString(); },
  decimals() { return storage.get('decimals'); },
  allowance(o, s) { return storage.get('al:' + String(o).toLowerCase() + ':' + String(s).toLowerCase()) || '0'; },
  approve(spender, amt) {
    storage.set('al:' + msg.sender + ':' + String(spender).toLowerCase(), BigInt(amt).toString());
    return true;
  },
  transfer(to, amt) {
    const a = BigInt(amt);
    const t = String(to).toLowerCase();
    assert(bal(msg.sender) >= a, 'insufficient balance');
    storage.set('b:' + msg.sender, (bal(msg.sender) - a).toString());
    storage.set('b:' + t, (bal(t) + a).toString());
    return true;
  },
  transferFrom(from, to, amt) {
    const f = String(from).toLowerCase();
    const t = String(to).toLowerCase();
    const a = BigInt(amt);
    const k = 'al:' + f + ':' + msg.sender;
    const al = BigInt(storage.get(k) || '0');
    assert(al >= a, 'insufficient allowance');
    assert(bal(f) >= a, 'insufficient balance');
    storage.set(k, (al - a).toString());
    storage.set('b:' + f, (bal(f) - a).toString());
    storage.set('b:' + t, (bal(t) + a).toString());
    return true;
  },
});
`;

export const MOCK_AURASWAP_SOURCE = `
const SCALE = 1000000000000000000n;
({
  setPool(id, r0, r1) {
    const now = chain.blockTimestamp;
    const prevRaw = storage.get('p:' + id);
    let p0c = 0n;
    let p1c = 0n;
    if (prevRaw) {
      const prev = JSON.parse(prevRaw);
      const dt = now - BigInt(prev.lastTs);
      const pr0 = BigInt(prev.reserve0);
      const pr1 = BigInt(prev.reserve1);
      p0c = BigInt(prev.price0Cumulative);
      p1c = BigInt(prev.price1Cumulative);
      if (dt > 0n && pr0 > 0n && pr1 > 0n) {
        p0c += ((pr1 * SCALE) / pr0) * dt;
        p1c += ((pr0 * SCALE) / pr1) * dt;
      }
    }
    storage.set('p:' + id, JSON.stringify({
      reserve0: BigInt(r0).toString(),
      reserve1: BigInt(r1).toString(),
      price0Cumulative: p0c.toString(),
      price1Cumulative: p1c.toString(),
      lastTs: now.toString(),
    }));
    return true;
  },
  consult(id) {
    const p = JSON.parse(storage.get('p:' + id));
    const now = chain.blockTimestamp;
    const dt = now - BigInt(p.lastTs);
    const r0 = BigInt(p.reserve0);
    const r1 = BigInt(p.reserve1);
    let p0c = BigInt(p.price0Cumulative);
    let p1c = BigInt(p.price1Cumulative);
    if (dt > 0n && r0 > 0n && r1 > 0n) {
      p0c += ((r1 * SCALE) / r0) * dt;
      p1c += ((r0 * SCALE) / r1) * dt;
    }
    return JSON.stringify({
      price0Cumulative: p0c.toString(),
      price1Cumulative: p1c.toString(),
      lastTs: now.toString(),
      reserve0: p.reserve0,
      reserve1: p.reserve1,
    });
  },
});
`;
