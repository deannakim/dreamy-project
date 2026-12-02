// UnlockSheet — MOD_UNLOCK: 코인 해금 확인 + 무료 광고 보상 충전 + 코인 충전소 바로가기
// 해금 판정/차감은 스토어 액션(unlockEpisodeWithCoins)에만 맡기고, 화면은 비교·안내만 담당한다.
import { Coins, Lock, Plus, Sparkles } from 'lucide-react';
import type { Episode, Series } from '@/contracts/schema';
import { getSequentialUnlockPlan } from '@/contracts/rules';
import { REWARD_AD_COINS } from '@/contracts/stateMachine';
import { catalog, t } from '@/core/data/catalogLoader';
import { BottomSheet } from '@/core/ui/BottomSheet';
import { useDreamyStore } from '@/store/useDreamyStore';

interface CoinRowProps {
  label: string;
  value: string;
  isBalance?: boolean;
  isShort?: boolean;
}

function CoinRow({ label, value, isBalance = false, isShort = false }: CoinRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-[12px] font-medium text-white/50">{label}</span>
      <span
        className={[
          'flex items-center gap-1 text-[13px] font-bold tabular-nums',
          isShort ? 'text-rose-300' : isBalance ? 'text-amber-300' : 'text-white',
        ].join(' ')}
      >
        <Coins className="h-3.5 w-3.5" strokeWidth={2.4} />
        {value}
      </span>
    </div>
  );
}

export function UnlockSheet() {
  const activeModal = useDreamyStore((s) => s.activeModal);
  const modalContextEpisodeId = useDreamyStore((s) => s.modalContextEpisodeId);
  const player = useDreamyStore((s) => s.player);
  const wallet = useDreamyStore((s) => s.wallet);
  const unlockedEpisodeIds = useDreamyStore((s) => s.unlockedEpisodeIds);
  const rewardAdCountdownSec = useDreamyStore((s) => s.rewardAdCountdownSec);
  const closeModal = useDreamyStore((s) => s.closeModal);
  const openModal = useDreamyStore((s) => s.openModal);
  const unlockEpisodeWithCoins = useDreamyStore((s) => s.unlockEpisodeWithCoins);
  const startRewardAd = useDreamyStore((s) => s.startRewardAd);

  const isOpen = activeModal === 'MOD_UNLOCK';

  const episodeId = player.pendingUnlockEpisodeId ?? modalContextEpisodeId;
  const episode: Episode | undefined = episodeId ? catalog.episodesById[episodeId] : undefined;
  const series: Series | undefined = episode ? catalog.seriesById[episode.seriesId] : undefined;

  // 순차 해금 규칙: 대상 회차까지의 미해금 회차를 함께 계산한다.
  const plan = episodeId ? getSequentialUnlockPlan(episodeId, unlockedEpisodeIds, catalog) : null;
  const requiredCoins = plan ? plan.totalCostCoins : (episode?.unlockCostCoins ?? 0);
  const hasEnoughCoins = episode ? wallet.coins >= requiredCoins : false;

  const requiredEpisodes = plan?.requiredEpisodes ?? [];
  const isBundle = plan?.isBundle === true && requiredEpisodes.length > 1;
  const firstReq = requiredEpisodes[0];
  const lastReq = requiredEpisodes[requiredEpisodes.length - 1];
  const isAdRunning = rewardAdCountdownSec !== null;

  return (
    <BottomSheet
      isOpen={isOpen && Boolean(episode && series)}
      title={t('unlock.sheet_title')}
      onClose={closeModal}
    >
      {episode && series ? (
        <>
          {/* 대상 회차 */}
          <div className="flex items-start gap-3">
            <div
              className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl"
              style={{ backgroundImage: series.posterGradient }}
              aria-hidden="true"
            >
              {series.posterUrl ? (
                <img
                  src={series.posterUrl}
                  alt={series.title}
                  className="absolute inset-0 h-full w-full object-cover object-top"
                />
              ) : null}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/45 to-black/25" />
              <Lock
                className="absolute inset-0 m-auto h-4 w-4 text-white/85"
                strokeWidth={2.2}
              />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium tracking-wide text-rose-300/90">
                {t('unlock.target_label', {
                  series: series.title,
                  num: episode.episodeNumber,
                })}
              </p>
              <h3 className="mt-1 line-clamp-2 text-[14px] leading-snug font-bold text-white">
                {episode.title}
              </h3>
            </div>
          </div>

          {/* 순차 해금 안내 */}
          {isBundle && firstReq && lastReq ? (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2.5 text-rose-100/90"
            >
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
              <p className="text-[11.5px] leading-relaxed">
                {t('unlock.sequential_notice', {
                  num: episode.episodeNumber,
                  from: firstReq.episodeNumber,
                  to: lastReq.episodeNumber,
                  count: requiredEpisodes.length,
                })}
              </p>
            </div>
          ) : null}

          {/* 코인 비교 카드 */}
          <div className="mt-4 divide-y divide-white/8 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-1.5">
            <CoinRow
              label={t('unlock.cost_label')}
              value={t('library.coins_unit', { coins: requiredCoins })}
              isShort={!hasEnoughCoins}
            />
            <CoinRow
              label={t('unlock.balance_label')}
              value={t('library.coins_unit', { coins: wallet.coins })}
              isBalance
            />
          </div>

          {/* 코인 부족 안내 */}
          {!hasEnoughCoins ? (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2.5"
            >
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" strokeWidth={2.2} />
              <p className="text-[11.5px] leading-relaxed text-amber-100/85">
                {t('unlock.insufficient')}
              </p>
            </div>
          ) : null}

          {/* 메인 해금 버튼 */}
          <button
            type="button"
            onClick={() => {
              unlockEpisodeWithCoins(episode.id);
            }}
            disabled={!hasEnoughCoins}
            className={[
              'mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-3',
              'text-[13.5px] font-bold transition-transform duration-150 active:scale-[0.98]',
              'outline-none focus-visible:ring-2 focus-visible:ring-rose-300/60',
              hasEnoughCoins
                ? 'bg-rose-500 text-white shadow-[0_10px_24px_rgba(244,63,94,0.28)]'
                : 'cursor-not-allowed bg-white/8 text-white/35',
            ].join(' ')}
          >
            <Lock className="h-3.5 w-3.5" strokeWidth={2.6} />
            {isBundle && firstReq && lastReq
              ? t('unlock.confirm_bundle_button', {
                  from: firstReq.episodeNumber,
                  to: lastReq.episodeNumber,
                  coins: requiredCoins,
                })
              : t('unlock.confirm_button', { coins: requiredCoins })}
          </button>

          {/* 보조: 가장 앞선 미해금 회차만 단건 해금 */}
          {isBundle && firstReq ? (
            <button
              type="button"
              onClick={() => {
                unlockEpisodeWithCoins(firstReq.id);
              }}
              disabled={wallet.coins < firstReq.unlockCostCoins}
              className={[
                'mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5',
                'text-[12.5px] font-semibold transition-transform duration-150 active:scale-[0.98]',
                'outline-none focus-visible:ring-2 focus-visible:ring-rose-300/50',
                wallet.coins >= firstReq.unlockCostCoins
                  ? 'border-white/18 bg-white/[0.06] text-white/85'
                  : 'cursor-not-allowed border-white/10 bg-white/[0.03] text-white/35',
              ].join(' ')}
            >
              {t('unlock.unlock_next_single', {
                num: firstReq.episodeNumber,
                coins: firstReq.unlockCostCoins,
              })}
            </button>
          ) : null}

          {/* 무료 광고 보상 버튼 */}
          <button
            type="button"
            onClick={() => {
              startRewardAd();
            }}
            disabled={isAdRunning}
            className={[
              'mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border px-4 py-3',
              'text-[13px] font-semibold transition-transform duration-150 active:scale-[0.98]',
              'outline-none focus-visible:ring-2 focus-visible:ring-amber-300/50',
              isAdRunning
                ? 'cursor-not-allowed border-white/10 bg-white/[0.03] text-white/40'
                : 'border-amber-300/30 bg-amber-300/10 text-amber-200',
            ].join(' ')}
          >
            <Sparkles
              className={['h-3.5 w-3.5', isAdRunning ? 'animate-pulse' : ''].join(' ')}
              strokeWidth={2.4}
            />
            {isAdRunning
              ? t('unlock.reward_ad_counting', { sec: rewardAdCountdownSec ?? 0 })
              : t('unlock.reward_ad_button', { coins: REWARD_AD_COINS })}
          </button>

          {/* 보조: 코인 충전소 바로 열기 */}
          <button
            type="button"
            onClick={() => {
              openModal('MOD_SHOP');
            }}
            className={[
              'mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5',
              'text-[12.5px] font-semibold transition-transform duration-150 active:scale-[0.98]',
              'outline-none focus-visible:ring-2 focus-visible:ring-rose-300/50',
              'border-white/16 bg-white/[0.05] text-white/80',
            ].join(' ')}
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
            {t('shop.open_button')}
          </button>
        </>
      ) : null}
    </BottomSheet>
  );
}
