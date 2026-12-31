import { useEffect, useRef, useState } from 'react';
import type { Address, Hex } from 'viem';
import { useFormat } from '../format.ts';
import { estimateTimestampGas, sendTimestamp, SEPOLIA_RPC, signPublisherProof } from './eas.ts';
import { discoverWallets, type DiscoveredWallet } from './providers.ts';
import { EAS_ADDRESS, parsePublisher, PUBLISHER_ADDRESS, SEPOLIA_ID, type PublisherProof } from './report.ts';

type Connection = { wallet: DiscoveredWallet; account: Address; chain: number };
const chainId = '0x14a34';

export function PublishReport({ hash, onSent, onProof }: {
  hash: Hex; onSent: (tx: Hex) => void; onProof: (proof: PublisherProof) => void;
}) {
  const { t, count } = useFormat();
  const [wallets, setWallets] = useState<DiscoveredWallet[]>([]);
  const [connection, setConnection] = useState<Connection>();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [message, setMessage] = useState('');
  const [prepared, setPrepared] = useState<{ hash: Hex; connection: Connection; gas: bigint }>();

  useEffect(() => discoverWallets(window, setWallets), []);
  useEffect(() => {
    if (!connection) return;
    let current = true;
    const { wallet, account, chain } = connection;
    const clear = () => {
      if (current) { setConnection(undefined); setPrepared(undefined); }
    };
    wallet.provider.on?.('accountsChanged', clear);
    wallet.provider.on?.('chainChanged', clear);
    wallet.provider.on?.('disconnect', clear);
    Promise.all([
      wallet.provider.request({ method: 'eth_accounts' }),
      wallet.provider.request({ method: 'eth_chainId' }),
    ]).then(([[active], activeChain]) => {
      if (parsePublisher(active) !== account || Number(activeChain) !== chain) clear();
    }).catch(clear);
    return () => {
      current = false;
      wallet.provider.removeListener?.('accountsChanged', clear);
      wallet.provider.removeListener?.('chainChanged', clear);
      wallet.provider.removeListener?.('disconnect', clear);
    };
  }, [connection]);

  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    try { await action(); } catch (error) {
      const code = (error as { code?: number } | null)?.code;
      const reason = error instanceof Error ? error.message : '';
      if (code === 4001 || /user (rejected|denied)/i.test(reason)) {
        setMessage(t('Cancelled in the wallet.', 'Cüzdanda iptal edildi.'));
      } else if (reason === 'already-timestamped') {
        setMessage(t('This report already has a timestamp. Check it in the verifier.', 'Bu rapor zaten zaman damgalı. Doğrulama bölümünden kontrol edebilirsin.'));
      } else if (reason === 'wrong-chain' || reason === 'account-changed') {
        setMessage(t('The account or network changed. Reconnect before continuing.', 'Hesap veya ağ değişti. Devam etmeden önce yeniden bağlan.'));
      } else {
        setMessage(t('The request failed. Check the wallet, Base Sepolia RPC, and test ETH balance before trying again.',
          'İstek başarısız oldu. Tekrar denemeden önce cüzdanı, Base Sepolia RPC’yi ve test ETH bakiyesini kontrol et.'));
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function connect(wallet: DiscoveredWallet, requestAccounts: boolean) {
    const accounts = await wallet.provider.request({ method: requestAccounts ? 'eth_requestAccounts' : 'eth_accounts' });
    const account = parsePublisher(accounts[0]);
    if (!account) throw new Error('No wallet account');
    const chain = Number(await wallet.provider.request({ method: 'eth_chainId' }));
    setPrepared(undefined);
    setConnection({ wallet, account, chain });
  }

  async function switchNetwork(wallet: DiscoveredWallet) {
    try {
      await wallet.provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
    } catch (error) {
      if ((error as { code?: number } | null)?.code !== 4902) throw error;
      await wallet.provider.request({ method: 'wallet_addEthereumChain', params: [{
        chainId, chainName: 'Base Sepolia', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
        rpcUrls: [SEPOLIA_RPC], blockExplorerUrls: ['https://sepolia.basescan.org'],
      }] });
      await wallet.provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
    }
    await connect(wallet, false);
  }

  const review = prepared?.hash === hash && prepared.connection === connection ? prepared : undefined;
  return <div className="verified-publish">
    <p>{t('Use a browser extension to timestamp this report or sign a separate publisher proof. Each action requires wallet approval.',
      'Raporu zaman damgalamak veya ayrı bir yayıncı kanıtı imzalamak için tarayıcı uzantısı kullan. Her işlem cüzdan onayı gerektirir.')}</p>
    {!connection ? <div className="verified-actions">
      {wallets.map(wallet => <button key={wallet.id} type="button" disabled={busy}
        onClick={() => run(() => connect(wallet, true))}>{wallet.name}</button>)}
      {!wallets.length && <p>{t('No browser wallet detected. Open this page in a browser with MetaMask, Rabby, OKX Wallet, or Coinbase Wallet installed.',
        'Tarayıcı cüzdanı bulunamadı. Sayfayı MetaMask, Rabby, OKX Wallet veya Coinbase Wallet uzantısı yüklü bir tarayıcıda aç.')}</p>}
    </div> : <>
      <p>{connection.wallet.name} · <code>{connection.account}</code></p>
      <div className="verified-actions">
        {connection.account !== PUBLISHER_ADDRESS ?
          <p>{t('Select the configured BasePulse publisher account to publish this pilot.',
            'Bu pilotu yayınlamak için kayıtlı BasePulse yayıncı hesabını seç.')}</p> : connection.chain !== SEPOLIA_ID ?
          <button type="button" disabled={busy} onClick={() => run(() => switchNetwork(connection.wallet))}>{t('Switch to Base Sepolia', 'Base Sepolia’ya geç')}</button> :
          <>
            <button type="button" disabled={busy} onClick={() => run(async () => {
              const gas = await estimateTimestampGas(connection.account, hash);
              setPrepared({ hash, connection, gas });
            })}>{t('Review timestamp', 'Zaman damgasını incele')}</button>
            <button type="button" disabled={busy} onClick={() => run(async () => {
              onProof(await signPublisherProof(connection.wallet.provider, connection.account, hash));
              setMessage(t('Publisher proof signed. Download it from the verifier.', 'Yayıncı kanıtı imzalandı. Doğrulama bölümünden indirebilirsin.'));
            })}>{t('Sign publisher proof', 'Yayıncı kanıtını imzala')}</button>
          </>}
        <button type="button" disabled={busy} onClick={() => { setConnection(undefined); setPrepared(undefined); }}>
          {t('Change wallet', 'Cüzdanı değiştir')}
        </button>
      </div>
    </>}
    {review && <div className="verified-review">
      <p><strong>Base Sepolia</strong> · EAS <code>{EAS_ADDRESS}</code></p>
      <p>{t('Report hash', 'Rapor hash’i')} <code>{hash}</code></p>
      <p>{t(`0 ETH transferred · estimated ${count(Number(review.gas))} gas. The wallet shows the network fee in test ETH.`,
        `0 ETH transfer · tahmini ${count(Number(review.gas))} gas. Ağ ücreti cüzdanda test ETH olarak gösterilir.`)}</p>
      <button type="button" disabled={busy} onClick={() => run(async () => {
        const tx = await sendTimestamp(review.connection.wallet.provider, review.connection.account, hash);
        setPrepared(undefined);
        onSent(tx);
        setMessage(t('Transaction submitted. Recheck the timestamp after confirmation.', 'İşlem gönderildi. Onaydan sonra zaman damgasını tekrar kontrol et.'));
      })}>{t('Confirm in wallet', 'Cüzdanda onayla')}</button>
    </div>}
    {message && <p role="status">{message}</p>}
  </div>;
}
