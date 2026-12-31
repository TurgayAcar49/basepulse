import type { EIP1193Provider } from 'viem';

type Provider = EIP1193Provider & {
  isMetaMask?: boolean;
  isRabby?: boolean;
  isOKExWallet?: boolean;
  isCoinbaseWallet?: boolean;
  providers?: Provider[];
};

export type DiscoveredWallet = { id: string; name: string; provider: Provider };

const eventName = 'eip6963:announceProvider';
const preferredNames: Record<string, string> = {
  'io.metamask': 'MetaMask',
  'io.rabby': 'Rabby',
  'com.okex.wallet': 'OKX Wallet',
  'com.coinbase.wallet': 'Coinbase Wallet',
};

export function discoverWallets(target: Window, onWallets: (wallets: DiscoveredWallet[]) => void) {
  const saved = new Map<Provider, DiscoveredWallet>();
  const ids = new Map<string, Provider>();

  function save(wallet: DiscoveredWallet) {
    const existing = ids.get(wallet.id);
    if (existing && existing !== wallet.provider) return;
    ids.set(wallet.id, wallet.provider);
    saved.set(wallet.provider, wallet);
    onWallets([...saved.values()]);
  }

  function announce(event: Event) {
    const detail = (event as CustomEvent).detail;
    const { info, provider } = detail ?? {};
    if (typeof provider?.request !== 'function' || typeof info?.uuid !== 'string' ||
      typeof info?.name !== 'string' || typeof info.rdns !== 'string' || !info.name.trim()) return;
    save({ id: info.uuid, name: preferredNames[info.rdns] ?? info.name.trim().slice(0, 48), provider });
  }

  target.addEventListener(eventName, announce);
  target.dispatchEvent(new Event('eip6963:requestProvider'));
  const legacy = target as Window & { ethereum?: Provider; okxwallet?: Provider; coinbaseWalletExtension?: Provider };
  const injected = legacy.ethereum?.providers?.length ? legacy.ethereum.providers : [legacy.ethereum];
  for (const [i, provider] of [...injected, legacy.okxwallet, legacy.coinbaseWalletExtension].entries()) {
    if (typeof provider?.request !== 'function' || saved.has(provider)) continue;
    const name = provider === legacy.okxwallet || provider.isOKExWallet ? 'OKX Wallet'
      : provider === legacy.coinbaseWalletExtension || provider.isCoinbaseWallet ? 'Coinbase Wallet'
      : provider.isRabby ? 'Rabby' : provider.isMetaMask ? 'MetaMask' : undefined;
    if (name && ![...saved.values()].some(wallet => wallet.name === name)) save({ id: `injected-${i}`, name, provider });
  }
  return () => target.removeEventListener(eventName, announce);
}
