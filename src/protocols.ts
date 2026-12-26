export const protocols = [
  {
    id: 'aerodrome', name: 'Aerodrome', letter: 'A', color: '#548EFF',
    contracts: [
      ['Classic Router', '0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43', 'https://github.com/aerodrome-finance/contracts#deployments'],
      ['Slipstream Router', '0xBE6D8f0d05cC4be24d5167a3eF062215bE6D18a5', 'https://github.com/aerodrome-finance/slipstream#initial-deployment'],
      ['Slipstream Gauge Caps Router', '0xcbBb8035cAc7D4B3Ca7aBb74cF7BdF900215Ce0D', 'https://github.com/aerodrome-finance/slipstream#gauge-caps-deployment'],
      ['Slipstream Gauges V3 Router', '0x698Cb2b6dd822994581fEa6eA4Fc755d1363A92F', 'https://github.com/aerodrome-finance/slipstream#gauges-v3-deployment'],
    ],
  },
  {
    id: 'uniswap', name: 'Uniswap', letter: 'U', color: '#ED75B0',
    contracts: [
      ['SwapRouter02', '0x2626664c2603336E57B271c5C0b26F421741e481', 'https://developers.uniswap.org/docs/protocols/v3/deployments/v3-base-deployments'],
      ['Universal Router v2.0', '0x6fF5693b99212Da76ad316178A184AB56D299b43', 'https://github.com/Uniswap/universal-router/blob/main/deploy-addresses/base.json'],
      ['Universal Router v2.1.1', '0xFdf682F51FE81Aa4898F0AE2163d8A55c127fbC7', 'https://github.com/Uniswap/universal-router/blob/main/deploy-addresses/base.json'],
      ['Universal Router v2.1.2', '0xd6145b2D3F379919E8CdEda7B97e37c4b2Ca9c40', 'https://github.com/Uniswap/universal-router/blob/main/deploy-addresses/base.json'],
      ['Universal Router v2.3.1', '0x0000000000f3C8B616435Bd4CF6fd1486AFD02C8', 'https://github.com/Uniswap/universal-router/blob/main/deploy-addresses/base.json'],
    ],
  },
  {
    id: 'pancakeswap', name: 'PancakeSwap', letter: 'P', color: '#38D5B0',
    contracts: [
      ['V3 Swap Router', '0x1b81D678ffb9C0263b24A97847620C99d213eB14', 'https://developer.pancakeswap.finance/contracts/v3/addresses'],
      ['V3 Universal Router', '0xFE6508f0015C778Bdcc1fB5465bA5ebE224C9912', 'https://github.com/pancakeswap/pancake-developer/blob/master/docs/pages/contracts/universal-router/addresses.md#pancakeswap-v3-universal-router-addresses'],
      ['Infinity Universal Router', '0xd9C500DfF816a1Da21A48A732d3498Bf09dc9AEB', 'https://github.com/pancakeswap/pancake-developer/blob/master/docs/pages/contracts/universal-router/addresses.md#pancakeswap-infinity-universal-router-addresses'],
    ],
  },
] as const;

export type ProtocolId = typeof protocols[number]['id'];
