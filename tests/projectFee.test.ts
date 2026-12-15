import { afterEach, describe, expect, test, vi } from 'vitest';
import { AsentumClient as ReadClient } from '@asentum/sdk';
import type { AsentumClient as WalletClient } from '@asentum/connect';
import { ProtocolWriter } from '../src/lib/protocol';
import { DEFAULT_PROJECT_FEE_RECIPIENT, RPC_URL } from '../src/lib/protocolConfig';

const USER_ADDRESS = 'ase14ytxrxcuagx3nhrlth6cx5eul8np4kg7kr3fd2';
const ADMIN_HEX = '0x95b6e142bc69875516dd2939ad5405c3fa73ac3f';

function makeMockWallet(receiptGasUsed = '100000', sender = USER_ADDRESS) {
  const transfer = vi.fn(async () => '0xfeehash');
  const call = vi.fn(async () => '0xmainhash');
  const waitReceipt = vi.fn(async (hash: string) => ({
    txHash: hash,
    blockNumber: '100',
    success: true,
    gasUsed: receiptGasUsed,
    sender,
  }));
  return {
    client: { call, transfer, waitReceipt } as unknown as WalletClient,
    call,
    transfer,
    waitReceipt,
  };
}

describe('ProtocolWriter project fee', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('transfers exact network fee (gasUsed * gasPrice) to project recipient after main tx', async () => {
    // Example: 200,000 gas * 1_000_000_000 wei = 0.0002 ASE (200_000_000_000_000 wei)
    vi.spyOn(ReadClient.prototype, 'getTransaction').mockResolvedValue({
      hash: '0xmainhash',
      blockHash: '0xblock',
      blockNumber: '0x64',
      transactionIndex: '0x0',
      from: USER_ADDRESS,
      to: ADMIN_HEX,
      nonce: '0x1',
      value: '0x0',
      gas: '0x1e8480',
      gasPrice: '1000000000',
      input: '0x',
    });
    vi.spyOn(ReadClient.prototype, 'getChainInfo').mockResolvedValue(null as never);

    const mock = makeMockWallet('200000');
    const writer = new ProtocolWriter(RPC_URL, USER_ADDRESS, mock.client);

    const hash = await writer.supply(10n ** 18n);
    expect(hash).toBe('0xmainhash');
    expect(mock.transfer).toHaveBeenCalledTimes(1);
    expect(mock.transfer).toHaveBeenCalledWith(DEFAULT_PROJECT_FEE_RECIPIENT, 200_000_000_000_000n);
    expect(mock.waitReceipt).toHaveBeenCalledWith('0xfeehash');
  });

  test('falls back to baseFeePerGas when tx.gasPrice is 0 or absent', async () => {
    vi.spyOn(ReadClient.prototype, 'getTransaction').mockResolvedValue({
      hash: '0xmainhash',
      blockHash: '0xblock',
      blockNumber: '0x64',
      transactionIndex: '0x0',
      from: USER_ADDRESS,
      to: ADMIN_HEX,
      nonce: '0x1',
      value: '0x0',
      gas: '0x1e8480',
      gasPrice: '0x0',
      input: '0x',
    });
    vi.spyOn(ReadClient.prototype, 'getChainInfo').mockResolvedValue({
      chainId: '1423',
      height: 100,
      mempoolSize: 0,
      latestHeader: {
        parentHash: '0x0',
        stateRoot: '0x0',
        transactionsRoot: '0x0',
        receiptsRoot: '0x0',
        number: '100',
        timestamp: '0',
        gasLimit: '30000000',
        gasUsed: '0',
        baseFeePerGas: '500',
        proposer: USER_ADDRESS,
      },
    });

    const mock = makeMockWallet('75000');
    const writer = new ProtocolWriter(RPC_URL, USER_ADDRESS, mock.client);

    await writer.borrow(10n ** 18n);
    expect(mock.transfer).toHaveBeenCalledTimes(1);
    expect(mock.transfer).toHaveBeenCalledWith(DEFAULT_PROJECT_FEE_RECIPIENT, 75_000n * 500n);
  });

  test('skips project fee when sender is the project fee recipient', async () => {
    const getTxSpy = vi.spyOn(ReadClient.prototype, 'getTransaction');
    const mock = makeMockWallet('100000', DEFAULT_PROJECT_FEE_RECIPIENT);
    const writer = new ProtocolWriter(RPC_URL, DEFAULT_PROJECT_FEE_RECIPIENT, mock.client);

    await writer.supply(10n ** 18n);
    expect(mock.transfer).not.toHaveBeenCalled();
    expect(getTxSpy).not.toHaveBeenCalled();
  });

  test('skips project fee for approveCollateral and refreshPrice', async () => {
    const getTxSpy = vi.spyOn(ReadClient.prototype, 'getTransaction');
    const mock = makeMockWallet('100000');
    const writer = new ProtocolWriter(RPC_URL, USER_ADDRESS, mock.client);

    await writer.approveCollateral(ADMIN_HEX, 10n ** 18n);
    await writer.refreshPrice(ADMIN_HEX);

    expect(mock.transfer).not.toHaveBeenCalled();
    expect(getTxSpy).not.toHaveBeenCalled();
  });
});
