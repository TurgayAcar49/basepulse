# BasePulse — Beyond Transactions

Measure what brings users back, not just what brings them in.

BasePulse compares repeat wallet activity on selected Base Mainnet DEX routers. The dashboard includes a 7-, 14-, or 30-day activity view, cohort retention, a sortable protocol comparison, an experimental retention ranking, and links to the underlying contracts and example transactions. It opens in English and can switch to Turkish. BasePulse is an independent project.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

The latest verified aggregate snapshot is committed as `public/snapshot.json`. Vite copies it into `dist`; the browser reads it from the same origin. The dashboard and the production build require no RPC credentials or backend.

## Refresh the on-chain snapshot

```sh
npm run collect
```

The collector reads finalized Base Mainnet blocks and transaction receipts through the [Tenderly public Base RPC](https://docs.tenderly.co/node-rpc/overview#public-endpoint-limits). It paces batches, retries transient HTTP failures and throttling, validates block and receipt identities, and atomically replaces the snapshot only after all 75 days are collected. Allow several minutes. An optional authorized `BASE_RPC_URL` can be set in the collector's shell or a local `.env`; see `.env.example`. Keep authenticated endpoints out of the frontend and version control.

The snapshot publishes aggregate counts and a few public sample transaction hashes for verification. It records coverage, finalized head, dates, and collection time. Rebuild and deploy after refresh.

## Deploy on Netlify

Run `npm run build` before deploying. With an authenticated Netlify CLI on a team authorized to host this project, use the prebuilt `dist` folder. Substitute the actual team slug and choose an available site name:

```sh
npx netlify-cli deploy --site-name basepulse-analytics --team YOUR_TEAM_SLUG --dir=dist --no-build --prod
```

For a Git-connected deploy, import the `basepulse` repository into Netlify. The committed `netlify.toml` configures the build, publish directory, and static response headers. Check the returned production URL and confirm the snapshot date in the header. [Netlify deploy command reference](https://github.com/netlify/cli/blob/main/docs/commands/deploy.md).

## Scope and limitations

### Verified Analytics pilot

Open [Verified Analytics](https://basepulse-analytics.netlify.app/#verified) to download the frozen report, calculate its SHA-256 digest and query its EAS timestamp on Base Sepolia. Verification works with a downloaded copy and an optional detached publisher proof. The report is checked byte-for-byte; JSON formatting changes produce a different hash. Its timestamp and publisher identity are shown separately from the analytics themselves.

The first release ships the [report](public/verified/initial-report.json) and [publisher proof with the transaction reference](public/verified/release.json). Select **Verify report** to check both from the public page without connecting a wallet. [Base Sepolia timestamp transaction](https://sepolia.basescan.org/tx/0xc5202e73bf20003e0a74cb6f8ef2201fba1526632ec8da15174708a907180490).

The designated publisher is `0x68351DBAa918eb713b8CBbe99FF720b6Ca7f21bf`. In a desktop browser with an EIP-6963 wallet extension, open **Publish pilot proof**, select that account, and switch to Base Sepolia. **Review timestamp** estimates gas before **Confirm in wallet** requests a zero-value EAS call with Builder Code `bc_yr4tdrip`. **Sign publisher proof** requests a separate EIP-712 signature that can be downloaded and shared with the report. Verification checks for finality before showing a finalized timestamp. Enter the transaction hash to check Builder Code attribution on a direct EAS transaction.

The pilot targets injected browser-wallet flows, including MetaMask, Rabby, OKX Wallet and Coinbase Wallet. The receipt check covers direct EAS transactions. Mobile connectors and batched smart-account UserOperation attribution are outside the pilot. Wallet control and fees remain with the user. The analytics snapshot still describes Base Mainnet activity, while the pilot writes only to Base Sepolia. [Base Builder Codes](https://docs.base.org/specifications/builder-codes/for-app-developers) · [EAS timestamping](https://docs.attest.org/docs/developer-tools/eas-sdk)

### Analytics coverage

- Covers selected Aerodrome, Uniswap, and PancakeSwap routers. The dashboard lists every tracked address with links to the official deployment references.
- Measures only sampled, successful top-level router calls. Important activity can occur through aggregators, pools, other contracts, and unsampled blocks. Counts and rates describe observations in the sample.
- Cohort dates reflect first observation in this dataset. Address activity can represent automated callers, intermediaries, and accounts shared by several people. Incentive dates have not been classified.
- A minimum of 30 addresses is required for each published retention rate. Ineligible results appear as N/A. Small percentages can vary with just a few additional observations.
- Snapshots update when the collector runs and the site is rebuilt. There is no automatic collection schedule.

See [Methodology](METHODOLOGY.md) for exact formulas, sampling rules, and source selection. The project is licensed under [MIT](LICENSE). Distributed fonts and libraries retain their [third-party notices](public/third-party-notices.txt).
