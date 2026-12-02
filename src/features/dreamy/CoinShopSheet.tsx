// CoinShopSheet — MOD_SHOP: 코인 충전 팩 그리드 + 이전 구매 복원
// 결제·잔액 반영은 스토어 액션(purchaseCoinPack / restorePurchases)에만 맡기고, 화면은 가격·구성 안내만 담당한다.
import { Coins, RotateCcw, Smartphone, Sparkles } from 'lucide-react';
import { COIN_PACKS } from '@/contracts/monetization';
import type { CoinPack } from '@/contracts/monetization';
import { t } from '@/core/data/catalogLoader';
import { BottomSheet } from '@/core/ui/BottomSheet';
import { isNativeIapAvailable } from '@/services/iapService';
import { useDreamyStore } from '@/store/useDreamyStore';

interface CoinPackCardProps {
  pack: CoinPack;
  isPurchasing: boolean;
  onSelect: (pack: CoinPack) => void;
}

function CoinPackCard({ pack, isPurchasing, onSelect }: CoinPackCardProps) {
  const isHighlighted = pack.isHighlighted === true;

  return (
    <button
      type="button"
      onClick={() => {
        onSelect(pack);
      }}
      disabled={isPurchasing}
      className={[
        'relative flex flex-col items-stretch gap-2 rounded-2xl border px-3 pt-3.5 pb-2.5 text-left',
        'transition-transform duration-150 outline-none',
        'focus-visible:ring-2 focus-visible:ring-rose-300/50',
        isPurchasing
          ? 'cursor-not-allowed opacity-55'
          : 'active:scale-[0.985] hover:border-white/25',
        isHighlighted
          ? 'border-rose-400/70 bg-rose-500/12'
          : 'border-white/10 bg-white/[0.04]',
      ].join(' ')}
    >
      {pack.badgeKey ? (
        <span className="absolute right-2 top-2 rounded-full bg-amber-400/95 px-1.5 py-[2px] text-[9px] font-extrabold leading-none tracking-wide text-[#1a1206]">
          {t(pack.badgeKey)}
        </span>
      ) : null}

      {/* 기본 코인 수 */}
      <span className="flex items-center gap-1 pr-8 text-[18px] font-extrabold leading-none tracking-tight text-white tabular-nums">
        <Coins
          className={['h-3.5 w-3.5 shrink-0', isHighlighted ? 'text-rose-300' : 'text-amber-300'].join(' ')}
          strokeWidth={2.4}
        />
        {t('library.coins_unit', { coins: pack.coins })}
      </span>

      {/* 보너스 코인 */}
      {pack.bonusCoins > 0 ? (
        <span className="inline-flex w-fit items-center gap-0.5 rounded-md bg-amber-400/15 px-1.5 py-[3px] text-[10px] font-bold leading-none text-amber-200">
          <Sparkles className="h-2.5 w-2.5" strokeWidth={2.6} />
          {t('shop.bonus_label', { bonus: pack.bonusCoins })}
        </span>
      ) : (
        <span aria-hidden="true" className="h-[18px]" />
      )}

      {/* 가격 */}
      <span
        className={[
          'mt-0.5 flex w-full items-center justify-center rounded-lg px-2 py-1.5',
          'text-[12px] font-extrabold leading-none tabular-nums',
          isHighlighted
            ? 'bg-rose-500 text-white shadow-[0_8px_18px_rgba(244,63,94,0.26)]'
            : 'bg-white/12 text-white',
        ].join(' ')}
      >
        {pack.priceKrwLabel}
      </span>
    </button>
  );
}

export function CoinShopSheet() {
  const activeModal = useDreamyStore((s) => s.activeModal);
  const wallet = useDreamyStore((s) => s.wallet);
  const isPurchasing = useDreamyStore((s) => s.isPurchasing);
  const closeModal = useDreamyStore((s) => s.closeModal);
  const purchaseCoinPack = useDreamyStore((s) => s.purchaseCoinPack);
  const restorePurchases = useDreamyStore((s) => s.restorePurchases);

  const isOpen = activeModal === 'MOD_SHOP';
  const showSandboxNotice = !isNativeIapAvailable();

  return (
    <BottomSheet
      isOpen={isOpen}
      title={t('shop.sheet_title')}
      onClose={closeModal}
      maxHeightClass="max-h-[85%]"
    >
      {/* 보유 코인 요약 */}
      <div className="flex items-start gap-3 rounded-2xl border border-amber-300/25 bg-amber-300/10 px-3.5 py-3">
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-300/15"
        >
          <Coins className="h-4 w-4 text-amber-300" strokeWidth={2.4} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-extrabold leading-none text-amber-200 tabular-nums">
            {t('library.coins_unit', { coins: wallet.coins })}
          </p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-white/55">{t('shop.subtitle')}</p>
        </div>
      </div>

      {/* 웹 샌드박스 안내 */}
      {showSandboxNotice ? (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5"
        >
          <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/40" strokeWidth={2.2} />
          <p className="text-[11px] leading-relaxed text-white/45">{t('shop.sandbox_notice')}</p>
        </div>
      ) : null}

      {/* 코인 팩 그리드 */}
      <div className="grid grid-cols-2 gap-2.5 mt-4">
        {COIN_PACKS.map((pack) => (
          <CoinPackCard
            key={pack.id}
            pack={pack}
            isPurchasing={isPurchasing}
            onSelect={(selected) => {
              void purchaseCoinPack(selected);
            }}
          />
        ))}
      </div>

      {/* 이전 구매 복원 */}
      <button
        type="button"
        onClick={() => {
          void restorePurchases();
        }}
        disabled={isPurchasing}
        className={[
          'mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5',
          'text-[12px] font-semibold transition-transform duration-150 outline-none',
          'focus-visible:ring-2 focus-visible:ring-white/25',
          isPurchasing
            ? 'cursor-not-allowed border-white/10 bg-white/[0.03] text-white/35'
            : 'border-white/15 bg-white/[0.05] text-white/75 active:scale-[0.985] hover:text-white',
        ].join(' ')}
      >
        <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.4} />
        {t('shop.restore_purchases')}
      </button>
    </BottomSheet>
  );
}
