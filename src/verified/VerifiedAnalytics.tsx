import { useEffect, useState } from 'react';
import { ArrowUpRight, Download } from 'lucide-react';
import type { Hex } from 'viem';
import { useFormat } from '../format.ts';
import { checkDirectReceipt, checkTimestamp, verifyPublisherSignature } from './eas.ts';
import { PublishReport } from './PublishReport.tsx';
import {
  hashReport, isDigest, MAX_PROOF_BYTES, MAX_REPORT_BYTES, parseProof, PUBLISHER_ADDRESS, REPORT_PATH,
  verifyPublisher, type PublisherProof,
} from './report.ts';
import './verified.css';

const reportUrl = `${import.meta.env.BASE_URL}${REPORT_PATH}`;
const releaseUrl = `${import.meta.env.BASE_URL}verified/release.json`;
type Anchor = Awaited<ReturnType<typeof checkTimestamp>>;
type Identity = Awaited<ReturnType<typeof verifyPublisher>>;
type Receipt = Awaited<ReturnType<typeof checkDirectReceipt>>;
type Check = { anchor: Anchor | 'unavailable'; identity: Identity | 'unavailable'; receipt?: Receipt | 'unavailable' };

export default function VerifiedAnalytics() {
  const { t, updatedLabel } = useFormat();
  const [pilotHash, setPilotHash] = useState<Hex>();
  const [report, setReport] = useState<{ name: string; hash: Hex }>();
  const [proof, setProof] = useState<PublisherProof>();
  const [tx, setTx] = useState('');
  const [result, setResult] = useState<Check>();
  const [fileError, setFileError] = useState<'pilot' | 'report' | 'proof'>();
  const [reading, setReading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const hash = report?.hash ?? pilotHash;
  const invalidTx = !!tx.trim() && !isDigest(tx.trim());
  const busy = checking || reading;

  useEffect(() => {
    const controller = new AbortController();
    fetch(reportUrl, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error('Report unavailable');
      return response.arrayBuffer();
    }).then(hashReport).then(value => {
      if (!controller.signal.aborted) setPilotHash(value);
    }).catch(() => {
      if (!controller.signal.aborted) setFileError('pilot');
    });
    fetch(releaseUrl, { signal: controller.signal, cache: 'no-cache' }).then(async response => {
      if (!response.ok) return;
      const release = await response.json() as { proof?: unknown; transactionHash?: unknown } | null;
      if (!release || controller.signal.aborted) return;
      const published = release.proof ? parseProof(JSON.stringify(release.proof)) : undefined;
      if (published) setProof(current => current ?? published);
      const publishedHash = release.transactionHash;
      if (isDigest(publishedHash)) setTx(current => current || publishedHash);
    }).catch(() => {
      // A detached proof can still be supplied manually.
    });
    return () => controller.abort();
  }, []);

  async function loadFile(file: File, type: 'report' | 'proof') {
    setReading(true);
    setFileError(undefined);
    setResult(undefined);
    try {
      if (type === 'report') {
        if (file.size > MAX_REPORT_BYTES) throw new Error('Report too large');
        setReport({ name: file.name, hash: await hashReport(await file.arrayBuffer()) });
      } else {
        if (file.size > MAX_PROOF_BYTES) throw new Error('Proof too large');
        setProof(parseProof(await file.text()));
      }
    } catch {
      if (type === 'report') setReport(undefined);
      else setProof(undefined);
      setFileError(type);
    } finally { setReading(false); }
  }

  function saveProof(value: PublisherProof) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2) + '\n'], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'basepulse-publisher-proof.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function verify() {
    if (!hash || invalidTx || busy) return;
    setChecking(true);
    setResult(undefined);
    const txHash = tx.trim();
    const [anchor, identity, receipt] = await Promise.allSettled([
      checkTimestamp(hash),
      verifyPublisher(hash, proof, PUBLISHER_ADDRESS, verifyPublisherSignature),
      isDigest(txHash) ? checkDirectReceipt(txHash, hash) : Promise.resolve(undefined),
    ]);
    setResult({
      anchor: anchor.status === 'fulfilled' ? anchor.value : 'unavailable',
      identity: identity.status === 'fulfilled' ? identity.value : 'unavailable',
      receipt: receipt.status === 'fulfilled' ? receipt.value : 'unavailable',
    });
    setChecking(false);
  }

  const identityText: Record<Identity | 'unavailable', string> = {
    'no-proof': t('Publisher proof required.', 'Yayıncı kanıtı gerekli.'),
    'report-mismatch': t('The publisher proof covers a different report hash.', 'Yayıncı kanıtı farklı bir rapor hash’ine ait.'),
    'publisher-mismatch': t('The signing address does not match the expected publisher.', 'İmzalayan adres beklenen yayıncıyla eşleşmiyor.'),
    'invalid-signature': t('Invalid publisher signature.', 'Yayıncı imzası geçersiz.'),
    valid: t('Signature verified against the configured BasePulse publisher.', 'İmza, kayıtlı BasePulse yayıncı adresiyle doğrulandı.'),
    unavailable: t('Signature verification unavailable. Retry.', 'İmza doğrulaması şu anda yapılamıyor. Tekrar dene.'),
  };
  const receiptText: Record<Receipt | 'unavailable', string> = {
    attributed: t('Direct EAS transaction contains bc_yr4tdrip.', 'Doğrudan EAS işlemi bc_yr4tdrip kodunu içeriyor.'),
    unattributed: t('Direct EAS transaction has no matching Builder Code.', 'Doğrudan EAS işleminde eşleşen Builder Code yok.'),
    reverted: t('The transaction reverted.', 'İşlem geri alındı.'),
    'other-call': t('The transaction is not a direct EAS timestamp for this report.', 'İşlem bu rapora ait doğrudan EAS zaman damgası değil.'),
    unavailable: t('Receipt unavailable or still pending. Retry.', 'İşlem makbuzu henüz bulunamadı. Tekrar dene.'),
  };

  return <div className="verified-content">
    <p>{t('Download the pilot report or select a copy to verify. SHA-256 covers the exact file bytes. Wallet access is needed only to timestamp or sign.',
      'Pilot raporu indir veya doğrulamak için bir kopyasını seç. SHA-256, dosyanın birebir baytlarını kapsar. Cüzdan yalnızca zaman damgası ve imza için gerekir.')}</p>
    <div className="verified-actions">
      <a href={reportUrl} download="basepulse-pilot-report.json"><Download size={15} /> {t('Download pilot report', 'Pilot raporu indir')}</a>
      {report && <button type="button" disabled={busy} onClick={() => { setReport(undefined); setResult(undefined); setFileError(undefined); }}>
        {t('Use pilot report', 'Pilot raporu kullan')}
      </button>}
    </div>
    <div className="verified-fields">
      <label>{t('Report JSON', 'Rapor JSON dosyası')}
        <input type="file" accept=".json,application/json" disabled={busy} onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void loadFile(file, 'report');
        }} />
      </label>
      <label>{t('Publisher proof JSON', 'Yayıncı kanıtı JSON dosyası')}
        <input type="file" accept=".json,application/json" disabled={busy} onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void loadFile(file, 'proof');
        }} />
      </label>
      <label>{t('Direct transaction hash (optional)', 'Doğrudan işlem hash’i (isteğe bağlı)')}
        <input type="text" value={tx} maxLength={66} spellCheck={false} placeholder="0x…" disabled={busy}
          aria-invalid={invalidTx} onChange={event => { setTx(event.target.value); setResult(undefined); }} />
      </label>
    </div>
    <p>{t('Configured BasePulse publisher', 'Kayıtlı BasePulse yayıncısı')} <code>{PUBLISHER_ADDRESS}</code></p>
    {hash && <p><strong>SHA-256</strong>{report ? ` · ${report.name}` : ''} <code>{hash}</code></p>}
    {proof && <p>{t('Proof signer', 'Kanıtı imzalayan adres')} <code>{proof.publisher}</code></p>}
    {fileError && <p role="alert">{t('The selected file or pilot report could not be loaded. Use the original JSON file.',
      'Seçilen dosya veya pilot rapor yüklenemedi. Özgün JSON dosyasını kullan.')}</p>}
    <div className="verified-actions">
      <button type="button" disabled={!hash || busy || invalidTx} onClick={verify}>
        {checking ? t('Checking Base Sepolia…', 'Base Sepolia kontrol ediliyor…') : t('Verify report', 'Raporu doğrula')}
      </button>
      {proof && <button type="button" onClick={() => saveProof(proof)}>{t('Download publisher proof', 'Yayıncı kanıtını indir')}</button>}
      {isDigest(tx.trim()) && <a href={`https://sepolia.basescan.org/tx/${tx.trim()}`} target="_blank" rel="noreferrer">BaseScan <ArrowUpRight size={14} /></a>}
    </div>
    {result && <dl className="verified-results" aria-live="polite">
      <div><dt>{t('Report integrity · Base Sepolia', 'Rapor bütünlüğü · Base Sepolia')}</dt>
        <dd>{result.anchor === 'unavailable' ? t('RPC unavailable. Retry.', 'RPC yanıt vermiyor. Tekrar dene.')
          : result.anchor.status === 'missing' ? t('No EAS timestamp for this exact file.', 'Bu dosyanın hash’i için EAS zaman damgası yok.')
            : result.anchor.status === 'pending' ? t('Timestamp recorded. Waiting for chain finality.', 'Zaman damgası kaydedildi. Zincir kesinliği bekleniyor.')
              : `${t('Finalized EAS timestamp', 'Kesinleşmiş EAS zaman damgası')} · ${updatedLabel(new Date(Number(result.anchor.timestamp) * 1000).toISOString())}`}</dd>
      </div>
      <div><dt>{t('Publisher identity', 'Yayıncı kimliği')}</dt><dd>{identityText[result.identity]}</dd></div>
      {result.receipt && <div><dt>ERC-8021</dt><dd>{receiptText[result.receipt]}</dd></div>}
    </dl>}
    <p>{t('A timestamp proves when the file hash was recorded. Analytics accuracy requires reproducing the report methodology.',
      'Zaman damgası dosya hash’inin ne zaman kaydedildiğini gösterir. Analiz doğruluğu için raporu aynı yöntemle yeniden üretmek gerekir.')}</p>
    {pilotHash && <button className="verified-secondary" type="button" aria-expanded={publishing} onClick={() => setPublishing(!publishing)}>
      {t('Publish pilot proof on Base Sepolia', 'Pilot kanıtını Base Sepolia’da yayınla')}
    </button>}
    {publishing && pilotHash && <PublishReport hash={pilotHash} onSent={value => {
      setReport(undefined); setTx(value); setResult(undefined);
    }} onProof={value => {
      setReport(undefined); setProof(value); setResult(undefined);
    }} />}
  </div>;
}
