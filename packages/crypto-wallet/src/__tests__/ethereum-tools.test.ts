import { beforeEach, describe, expect, it, vi } from 'vitest';

const viemMock = vi.hoisted(() => ({
  client: {
    getBalance: vi.fn(),
    getTransaction: vi.fn(),
    getTransactionReceipt: vi.fn(),
    getTransactionCount: vi.fn(),
    getChainId: vi.fn(),
    getBlockNumber: vi.fn(),
    getGasPrice: vi.fn(),
    estimateGas: vi.fn(),
    call: vi.fn(),
  },
  http: vi.fn((url: string) => ({ url })),
  createPublicClient: vi.fn(),
}));

vi.mock('viem', async (importOriginal) => {
  const actual = await importOriginal<typeof import('viem')>();
  viemMock.createPublicClient.mockImplementation(() => viemMock.client);
  return { ...actual, createPublicClient: viemMock.createPublicClient, http: viemMock.http };
});

import {
  generateBlockchainQueryTools,
  generateCommonEthereumTools,
  generateEthereumTools,
  generateWalletTools,
} from '../langchain-tools';
import { getWalletAwareTools } from '../server-tools';

const ADDRESS = '0x1111111111111111111111111111111111111111';
const HASH = `0x${'ab'.repeat(32)}`;

function toolMap(tools: ReturnType<typeof generateEthereumTools>) {
  return new Map(tools.map((tool) => [tool.name, tool]));
}

async function invoke(tools: Map<string, { invoke: (input: any) => Promise<any> }>, name: string, input: object = {}) {
  const tool = tools.get(name);
  if (!tool) throw new Error(`no tool ${name}`);
  return tool.invoke(input);
}

beforeEach(() => {
  for (const fn of Object.values(viemMock.client)) fn.mockReset();
  viemMock.http.mockClear();
  viemMock.createPublicClient.mockClear();
  for (const key of ['ETHEREUM_RPC_URL', 'POLYGON_RPC_URL', 'OPTIMISM_RPC_URL', 'ARBITRUM_RPC_URL']) {
    vi.stubEnv(key, undefined);
  }
});

describe('generateEthereumTools', () => {
  const names = [
    'ethGetBalance',
    'ethGetTransactionByHash',
    'ethGetTransactionReceipt',
    'ethChainId',
    'ethBlockNumber',
    'ethGasPrice',
    'ethEstimateGas',
    'ethCall',
  ];

  it('exposes the full tool set with descriptions', () => {
    const tools = generateEthereumTools();
    expect(tools.map((t) => t.name)).toEqual(names);
    for (const tool of tools) expect(tool.description.length).toBeGreaterThan(10);
  });

  it('subset helpers expose the same tools', () => {
    for (const make of [generateCommonEthereumTools, generateWalletTools, generateBlockchainQueryTools]) {
      expect(make().map((t) => t.name)).toEqual(names);
    }
  });

  it('uses the public Ethereum RPC unless ETHEREUM_RPC_URL overrides it', () => {
    generateEthereumTools();
    expect(viemMock.http).toHaveBeenLastCalledWith('https://ethereum.publicnode.com');

    vi.stubEnv('ETHEREUM_RPC_URL', 'https://rpc.example.com');
    generateEthereumTools();
    expect(viemMock.http).toHaveBeenLastCalledWith('https://rpc.example.com');
  });

  describe('ethGetBalance', () => {
    it('reports ETH and wei', async () => {
      viemMock.client.getBalance.mockResolvedValue(1_500_000_000_000_000_000n);
      const out = await invoke(toolMap(generateEthereumTools()), 'ethGetBalance', { address: ADDRESS });
      expect(out).toBe('Balance: 1.5 ETH (1500000000000000000 wei)');
      expect(viemMock.client.getBalance).toHaveBeenCalledWith({ address: ADDRESS });
    });

    it('returns the error message instead of throwing', async () => {
      viemMock.client.getBalance.mockRejectedValue(new Error('rpc down'));
      const out = await invoke(toolMap(generateEthereumTools()), 'ethGetBalance', { address: ADDRESS });
      expect(out).toBe('Error getting balance: rpc down');
    });

    it('rejects input without an address at the schema level', async () => {
      await expect(invoke(toolMap(generateEthereumTools()), 'ethGetBalance', {})).rejects.toThrow();
      expect(viemMock.client.getBalance).not.toHaveBeenCalled();
    });
  });

  describe('ethGetTransactionByHash', () => {
    it('marks a mined transaction as confirmed', async () => {
      viemMock.client.getTransaction.mockResolvedValue({
        from: ADDRESS,
        to: '0x2222222222222222222222222222222222222222',
        value: 10n ** 18n,
        gas: 21000n,
        gasPrice: 2n * 10n ** 9n,
        blockNumber: 123n,
        blockHash: '0xblock',
      });
      const out = JSON.parse(await invoke(toolMap(generateEthereumTools()), 'ethGetTransactionByHash', { hash: HASH }));
      expect(out).toMatchObject({
        value: '1 ETH',
        gas: '21000',
        gasPrice: '0.000000002 ETH',
        blockNumber: '123',
        blockHash: '0xblock',
        status: 'confirmed',
      });
    });

    it('marks a transaction without a block as pending and handles a missing gas price', async () => {
      viemMock.client.getTransaction.mockResolvedValue({ from: ADDRESS, to: null, value: 0n, blockNumber: null });
      const out = JSON.parse(await invoke(toolMap(generateEthereumTools()), 'ethGetTransactionByHash', { hash: HASH }));
      expect(out.status).toBe('pending');
      expect(out.gasPrice).toBe('N/A');
      expect(out.to).toBeNull();
    });

    it('returns an error string when the lookup fails', async () => {
      viemMock.client.getTransaction.mockRejectedValue(new Error('not found'));
      const out = await invoke(toolMap(generateEthereumTools()), 'ethGetTransactionByHash', { hash: HASH });
      expect(out).toBe('Error getting transaction: not found');
    });
  });

  describe('ethGetTransactionReceipt', () => {
    const receipt = {
      status: 'success',
      blockNumber: 7n,
      gasUsed: 21000n,
      effectiveGasPrice: 10n ** 9n,
      from: ADDRESS,
      to: null,
      contractAddress: '0x3333333333333333333333333333333333333333',
    };

    it('reports success with gas details', async () => {
      viemMock.client.getTransactionReceipt.mockResolvedValue(receipt);
      const out = JSON.parse(await invoke(toolMap(generateEthereumTools()), 'ethGetTransactionReceipt', { hash: HASH }));
      expect(out).toMatchObject({
        status: 'Success',
        blockNumber: '7',
        gasUsed: '21000',
        effectiveGasPrice: '0.000000001 ETH',
        contractAddress: receipt.contractAddress,
      });
    });

    it('reports Failed for any non-success status', async () => {
      viemMock.client.getTransactionReceipt.mockResolvedValue({ ...receipt, status: 'reverted' });
      const out = JSON.parse(await invoke(toolMap(generateEthereumTools()), 'ethGetTransactionReceipt', { hash: HASH }));
      expect(out.status).toBe('Failed');
    });

    it('returns an error string on failure', async () => {
      viemMock.client.getTransactionReceipt.mockRejectedValue(new Error('pending'));
      expect(await invoke(toolMap(generateEthereumTools()), 'ethGetTransactionReceipt', { hash: HASH })).toBe(
        'Error getting receipt: pending',
      );
    });
  });

  describe('ethChainId', () => {
    it.each([
      [1, 'Chain ID: 1 (Ethereum Mainnet)'],
      [137, 'Chain ID: 137 (Polygon)'],
      [10, 'Chain ID: 10 (Optimism)'],
      [42161, 'Chain ID: 42161 (Arbitrum One)'],
      [5, 'Chain ID: 5 (Chain 5)'],
    ])('names chain %i', async (chainId, expected) => {
      viemMock.client.getChainId.mockResolvedValue(chainId);
      expect(await invoke(toolMap(generateEthereumTools()), 'ethChainId')).toBe(expected);
    });

    it('returns an error string on failure', async () => {
      viemMock.client.getChainId.mockRejectedValue(new Error('timeout'));
      expect(await invoke(toolMap(generateEthereumTools()), 'ethChainId')).toBe('Error getting chain ID: timeout');
    });
  });

  describe('ethBlockNumber / ethGasPrice', () => {
    it('reports the block number', async () => {
      viemMock.client.getBlockNumber.mockResolvedValue(19_000_000n);
      expect(await invoke(toolMap(generateEthereumTools()), 'ethBlockNumber')).toBe('Latest block number: 19000000');
    });

    it('reports block-number errors', async () => {
      viemMock.client.getBlockNumber.mockRejectedValue(new Error('x'));
      expect(await invoke(toolMap(generateEthereumTools()), 'ethBlockNumber')).toBe('Error getting block number: x');
    });

    it('converts gas price to Gwei with two decimals', async () => {
      viemMock.client.getGasPrice.mockResolvedValue(12_345_000_000n);
      expect(await invoke(toolMap(generateEthereumTools()), 'ethGasPrice')).toBe(
        'Current gas price: 12.35 Gwei (12345000000 wei)',
      );
    });

    it('reports gas-price errors', async () => {
      viemMock.client.getGasPrice.mockRejectedValue(new Error('y'));
      expect(await invoke(toolMap(generateEthereumTools()), 'ethGasPrice')).toBe('Error getting gas price: y');
    });
  });

  describe('ethEstimateGas', () => {
    it('passes value (as wei) and data through when provided', async () => {
      viemMock.client.estimateGas.mockResolvedValue(21000n);
      const out = await invoke(toolMap(generateEthereumTools()), 'ethEstimateGas', {
        from: ADDRESS,
        to: '0x2222222222222222222222222222222222222222',
        value: '0.1',
        data: '0xdeadbeef',
      });
      expect(out).toBe('Estimated gas: 21000 units');
      expect(viemMock.client.estimateGas).toHaveBeenCalledWith({
        account: ADDRESS,
        to: '0x2222222222222222222222222222222222222222',
        value: 10n ** 17n,
        data: '0xdeadbeef',
      });
    });

    it('omits value and data when not provided', async () => {
      viemMock.client.estimateGas.mockResolvedValue(1n);
      await invoke(toolMap(generateEthereumTools()), 'ethEstimateGas', { from: ADDRESS, to: ADDRESS });
      expect(viemMock.client.estimateGas).toHaveBeenCalledWith({ account: ADDRESS, to: ADDRESS });
    });

    it('returns an error string for an unparseable amount', async () => {
      const out = await invoke(toolMap(generateEthereumTools()), 'ethEstimateGas', {
        from: ADDRESS,
        to: ADDRESS,
        value: 'not-a-number',
      });
      expect(out).toMatch(/^Error estimating gas: /);
      expect(viemMock.client.estimateGas).not.toHaveBeenCalled();
    });

    it('returns an error string when estimation reverts', async () => {
      viemMock.client.estimateGas.mockRejectedValue(new Error('execution reverted'));
      expect(await invoke(toolMap(generateEthereumTools()), 'ethEstimateGas', { from: ADDRESS, to: ADDRESS })).toBe(
        'Error estimating gas: execution reverted',
      );
    });
  });

  describe('ethCall', () => {
    it('returns call data and forwards the optional sender', async () => {
      viemMock.client.call.mockResolvedValue({ data: '0x01' });
      const out = await invoke(toolMap(generateEthereumTools()), 'ethCall', { to: ADDRESS, data: '0x1234', from: HASH });
      expect(out).toBe('Call result: 0x01');
      expect(viemMock.client.call).toHaveBeenCalledWith({ to: ADDRESS, data: '0x1234', account: HASH });
    });

    it('says so when the call returns nothing', async () => {
      viemMock.client.call.mockResolvedValue({});
      expect(await invoke(toolMap(generateEthereumTools()), 'ethCall', { to: ADDRESS, data: '0x' })).toBe(
        'Call result: No data returned',
      );
      expect(viemMock.client.call).toHaveBeenCalledWith({ to: ADDRESS, data: '0x' });
    });

    it('returns an error string when the call fails', async () => {
      viemMock.client.call.mockRejectedValue(new Error('bad opcode'));
      expect(await invoke(toolMap(generateEthereumTools()), 'ethCall', { to: ADDRESS, data: '0x' })).toBe(
        'Error calling contract: bad opcode',
      );
    });
  });
});

describe('getWalletAwareTools', () => {
  const wallet = { address: ADDRESS, chainId: 1 };
  const tools = () => toolMap(getWalletAwareTools(wallet));

  it('mentions the connected wallet address in the personal tool descriptions', () => {
    const map = tools();
    expect(map.get('getMyWalletBalance')?.description).toContain(ADDRESS);
    expect(map.get('getMyTransactionCount')?.description).toContain(ADDRESS);
    expect([...map.keys()]).toEqual([
      'getMyWalletBalance',
      'getMyTransactionCount',
      'getMyChainInfo',
      'getCurrentGasPrice',
      'getAddressBalance',
      'getTransaction',
      'getTransactionReceipt',
      'getMyWalletSummary',
    ]);
  });

  it.each([
    [1, undefined, 'https://ethereum.publicnode.com'],
    [137, undefined, 'https://polygon-rpc.com'],
    [10, undefined, 'https://mainnet.optimism.io'],
    [42161, undefined, 'https://arb1.arbitrum.io/rpc'],
    [999999, undefined, 'https://ethereum.publicnode.com'],
    [137, ['POLYGON_RPC_URL', 'https://polygon.example'], 'https://polygon.example'],
  ])('picks the RPC for chain %i', (chainId, override, expected) => {
    if (override) vi.stubEnv(override[0], override[1]);
    getWalletAwareTools({ address: ADDRESS, chainId });
    expect(viemMock.http).toHaveBeenLastCalledWith(expected);
  });

  it('getMyWalletBalance returns structured balance data for the wallet', async () => {
    viemMock.client.getBalance.mockResolvedValue(2_500_000_000_000_000_000n);
    const out = JSON.parse(await invoke(tools(), 'getMyWalletBalance'));
    expect(out).toEqual({ address: ADDRESS, balance: '2.5', balanceFormatted: '2.5000 ETH', chainId: 1 });
    expect(viemMock.client.getBalance).toHaveBeenCalledWith({ address: ADDRESS });
  });

  it('getMyWalletBalance returns an error string on failure', async () => {
    viemMock.client.getBalance.mockRejectedValue(new Error('nope'));
    expect(await invoke(tools(), 'getMyWalletBalance')).toBe('Error getting balance: nope');
  });

  it('getMyTransactionCount reports the nonce or the error', async () => {
    viemMock.client.getTransactionCount.mockResolvedValueOnce(42);
    expect(await invoke(tools(), 'getMyTransactionCount')).toBe('Your wallet has sent 42 transactions');
    viemMock.client.getTransactionCount.mockRejectedValueOnce(new Error('bad'));
    expect(await invoke(tools(), 'getMyTransactionCount')).toBe('Error getting transaction count: bad');
  });

  it('getMyChainInfo names known chains, falls back for unknown ones, and reports errors', async () => {
    viemMock.client.getBlockNumber.mockResolvedValue(99n);
    viemMock.client.getChainId.mockResolvedValueOnce(137);
    expect(JSON.parse(await invoke(tools(), 'getMyChainInfo'))).toEqual({
      chainId: 137,
      chainName: 'Polygon',
      latestBlock: '99',
      connectedWallet: ADDRESS,
    });
    viemMock.client.getChainId.mockResolvedValueOnce(31337);
    expect(JSON.parse(await invoke(tools(), 'getMyChainInfo')).chainName).toBe('Chain 31337');
    viemMock.client.getChainId.mockRejectedValueOnce(new Error('offline'));
    expect(await invoke(tools(), 'getMyChainInfo')).toBe('Error getting chain info: offline');
  });

  it('getCurrentGasPrice reports Gwei or the error', async () => {
    viemMock.client.getGasPrice.mockResolvedValueOnce(30_000_000_000n);
    expect(await invoke(tools(), 'getCurrentGasPrice')).toBe('Current gas price: 30.00 Gwei');
    viemMock.client.getGasPrice.mockRejectedValueOnce(new Error('e'));
    expect(await invoke(tools(), 'getCurrentGasPrice')).toBe('Error getting gas price: e');
  });

  it('getAddressBalance checks an arbitrary address', async () => {
    const other = '0x2222222222222222222222222222222222222222';
    viemMock.client.getBalance.mockResolvedValueOnce(10n ** 17n);
    expect(await invoke(tools(), 'getAddressBalance', { address: other })).toBe(`Balance of ${other}: 0.1 ETH`);
    expect(viemMock.client.getBalance).toHaveBeenCalledWith({ address: other });
    viemMock.client.getBalance.mockRejectedValueOnce(new Error('invalid address'));
    expect(await invoke(tools(), 'getAddressBalance', { address: 'zzz' })).toBe('Error getting balance: invalid address');
  });

  it('getTransaction reports status by block inclusion and errors', async () => {
    viemMock.client.getTransaction.mockResolvedValueOnce({ from: ADDRESS, to: ADDRESS, value: 10n ** 18n, blockNumber: 5n });
    expect(JSON.parse(await invoke(tools(), 'getTransaction', { hash: HASH }))).toMatchObject({
      value: '1 ETH',
      blockNumber: '5',
      status: 'confirmed',
    });
    viemMock.client.getTransaction.mockResolvedValueOnce({ from: ADDRESS, to: ADDRESS, value: 0n, blockNumber: null });
    expect(JSON.parse(await invoke(tools(), 'getTransaction', { hash: HASH })).status).toBe('pending');
    viemMock.client.getTransaction.mockRejectedValueOnce(new Error('missing'));
    expect(await invoke(tools(), 'getTransaction', { hash: HASH })).toBe('Error getting transaction: missing');
  });

  it('getTransactionReceipt reports success, failure and errors', async () => {
    const base = { blockNumber: 3n, gasUsed: 100n, from: ADDRESS, to: ADDRESS };
    viemMock.client.getTransactionReceipt.mockResolvedValueOnce({ ...base, status: 'success' });
    expect(JSON.parse(await invoke(tools(), 'getTransactionReceipt', { hash: HASH }))).toMatchObject({
      status: 'Success',
      gasUsed: '100',
    });
    viemMock.client.getTransactionReceipt.mockResolvedValueOnce({ ...base, status: 'reverted' });
    expect(JSON.parse(await invoke(tools(), 'getTransactionReceipt', { hash: HASH })).status).toBe('Failed');
    viemMock.client.getTransactionReceipt.mockRejectedValueOnce(new Error('none'));
    expect(await invoke(tools(), 'getTransactionReceipt', { hash: HASH })).toBe('Error getting receipt: none');
  });

  it('getMyWalletSummary combines balance, nonce and network data', async () => {
    viemMock.client.getBalance.mockResolvedValue(10n ** 18n);
    viemMock.client.getTransactionCount.mockResolvedValue(3);
    viemMock.client.getChainId.mockResolvedValue(10);
    viemMock.client.getBlockNumber.mockResolvedValue(1000n);
    viemMock.client.getGasPrice.mockResolvedValue(5_000_000_000n);
    expect(JSON.parse(await invoke(tools(), 'getMyWalletSummary'))).toEqual({
      wallet: { address: ADDRESS, balance: '1 ETH', transactionCount: 3 },
      network: { chainId: 10, chainName: 'Optimism', latestBlock: '1000', gasPrice: '5.00 Gwei' },
    });
  });

  it('getMyWalletSummary falls back to a generic chain name and surfaces any failing sub-call', async () => {
    viemMock.client.getBalance.mockResolvedValue(0n);
    viemMock.client.getTransactionCount.mockResolvedValue(0);
    viemMock.client.getChainId.mockResolvedValue(77);
    viemMock.client.getBlockNumber.mockResolvedValue(1n);
    viemMock.client.getGasPrice.mockResolvedValue(0n);
    expect(JSON.parse(await invoke(tools(), 'getMyWalletSummary')).network.chainName).toBe('Chain 77');

    viemMock.client.getGasPrice.mockRejectedValue(new Error('gas down'));
    expect(await invoke(tools(), 'getMyWalletSummary')).toBe('Error getting wallet summary: gas down');
  });
});
