// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// 수익화(인앱결제 코인 팩) 및 계정 인증 계약

import type { TextKey } from './schema';

export type AuthProvider = 'apple' | 'google' | 'email';

export interface AuthUser {
  id: string;
  email: string | null;
  displayName: string;
  provider: AuthProvider;
}

export interface CoinPack {
  id: string;
  storeProductId: string; // Apple App Store / Google Play 상품 ID
  coins: number;
  bonusCoins: number;
  priceKrwLabel: string;
  badgeKey: TextKey | null;
  isHighlighted?: boolean;
}

export const COIN_PACKS: readonly CoinPack[] = [
  {
    id: 'pack_60',
    storeProductId: 'com.dreamystudio.dreamy.coins.60',
    coins: 60,
    bonusCoins: 0,
    priceKrwLabel: '₩1,500',
    badgeKey: null,
  },
  {
    id: 'pack_200',
    storeProductId: 'com.dreamystudio.dreamy.coins.200',
    coins: 200,
    bonusCoins: 30,
    priceKrwLabel: '₩4,400',
    badgeKey: 'shop.badge_popular',
    isHighlighted: true,
  },
  {
    id: 'pack_500',
    storeProductId: 'com.dreamystudio.dreamy.coins.500',
    coins: 500,
    bonusCoins: 100,
    priceKrwLabel: '₩9,900',
    badgeKey: 'shop.badge_best',
  },
  {
    id: 'pack_1200',
    storeProductId: 'com.dreamystudio.dreamy.coins.1200',
    coins: 1200,
    bonusCoins: 350,
    priceKrwLabel: '₩22,000',
    badgeKey: null,
  },
] as const;

export interface PurchaseResult {
  ok: boolean;
  grantedCoins: number;
  mode: 'native_iap' | 'web_sandbox';
  errorMessage?: string;
}
