import { describe, expect, it } from 'vitest';
import * as api from '../index';

describe('crypto-wallet entry point', () => {
  it('re-exports the documented public API', () => {
    for (const name of [
      'summarizeWallets',
      'chainName',
      'shortenAddress',
      'explorerAddressUrl',
      'getWalletAwareTools',
      'generateEthereumTools',
      'generateCommonEthereumTools',
      'generateWalletTools',
      'generateBlockchainQueryTools',
      'EthereumMCPClient',
      'getEthereumMCPClient',
      'resetEthereumMCPClient',
      'toolConfigs',
      'toolConfigMap',
      'validateSend',
      'parseChainId',
    ]) {
      expect(api, name).toHaveProperty(name);
    }
  });
});

describe('client entry points', () => {
  it('privy exports the provider and embedded wallet components', async () => {
    const privy = await import('../privy');
    expect(typeof privy.PrivyWalletProvider).toBe('function');
    expect(typeof privy.EmbeddedWallet).toBe('function');
  });

  it('components exports WalletInfo', async () => {
    const components = await import('../components');
    expect(typeof components.WalletInfo).toBe('function');
  });
});
