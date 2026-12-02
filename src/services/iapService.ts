// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// 인앱결제(IAP) 어댑터: 네이티브(Capacitor + RevenueCat) 실결제 / 웹(샌드박스 테스트) 자동 분기

import { Capacitor } from '@capacitor/core';
import type { CoinPack, PurchaseResult } from '@/contracts/monetization';

interface RevenueCatBridge {
  purchaseProduct?: (opts: { productIdentifier: string }) => Promise<{ customerInfo?: unknown }>;
  restorePurchases?: () => Promise<{ customerInfo?: unknown }>;
}

function getNativePurchasesPlugin(): RevenueCatBridge | null {
  if (!Capacitor.isNativePlatform()) return null;
  const cap = (window as unknown as { Capacitor?: { Plugins?: { Purchases?: RevenueCatBridge } } })
    .Capacitor;
  return cap?.Plugins?.Purchases ?? null;
}

export function isNativeIapAvailable(): boolean {
  return Boolean(getNativePurchasesPlugin()?.purchaseProduct);
}

export async function purchaseCoinPackIap(pack: CoinPack): Promise<PurchaseResult> {
  const totalGrant = pack.coins + pack.bonusCoins;
  const plugin = getNativePurchasesPlugin();

  if (plugin?.purchaseProduct) {
    try {
      await plugin.purchaseProduct({ productIdentifier: pack.storeProductId });
      return { ok: true, grantedCoins: totalGrant, mode: 'native_iap' };
    } catch (err) {
      return {
        ok: false,
        grantedCoins: 0,
        mode: 'native_iap',
        errorMessage: err instanceof Error ? err.message : 'PURCHASE_CANCELLED',
      };
    }
  }

  // 웹 미리보기 / 심사 전 테스트 모드: 샌드박스 결제 시뮬레이션
  return { ok: true, grantedCoins: totalGrant, mode: 'web_sandbox' };
}

export async function restorePurchasesIap(): Promise<{ ok: boolean; mode: 'native_iap' | 'web_sandbox' }> {
  const plugin = getNativePurchasesPlugin();
  if (plugin?.restorePurchases) {
    try {
      await plugin.restorePurchases();
      return { ok: true, mode: 'native_iap' };
    } catch {
      return { ok: false, mode: 'native_iap' };
    }
  }
  return { ok: true, mode: 'web_sandbox' };
}
