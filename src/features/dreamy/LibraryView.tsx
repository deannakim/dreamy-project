// LibraryView — SCR_LIBRARY: 내 서재 (계정/로그인 · 코인 지갑 · 일일 출석 · 이어보기 · 찜한 드라마 · 데이터 초기화 · 법적 고지)
// 이어보기 목록은 계약 함수 getSortedWatchHistory, 진행률은 computeSeriesProgressPercent로만 만든다.
import { useMemo } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Clapperboard,
  Clock,
  Coins,
  Gift,
  Play,
  Plus,
  RotateCcw,
  User,
} from 'lucide-react';
import type { Series, WatchHistoryEntry } from '@/contracts/schema';
import { DAILY_BONUS_COINS } from '@/contracts/stateMachine';
import {
  computeSeriesProgressPercent,
  getSortedWatchHistory,
  getTodayDateString,
} from '@/contracts/rules';
import { catalog, t } from '@/core/data/catalogLoader';
import { useDreamyStore } from '@/store/useDreamyStore';

interface ContinueCardProps {
  series: Series;
  entry: WatchHistoryEntry;
  onOpen: (seriesId: string) => void;
}

function ContinueCard({ series, entry, onOpen }: ContinueCardProps) {
  const percent = computeSeriesProgressPercent(series, entry);

  return (
    <article className="overflow-hidden rounded-2xl border border-white/8 bg-white/[0.04]">
      <div className="flex items-stretch gap-3 p-2.5">
        {/* 포스터 썸네일 */}
        <div className="relative w-[62px] shrink-0 overflow-hidden rounded-xl">
          <div
            className="absolute inset-0"
            style={{ backgroundImage: series.posterGradient }}
            aria-hidden="true"
          />
          {series.posterUrl ? (
            <img
              src={series.posterUrl}
              alt={series.title}
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover object-top"
            />
          ) : null}
          <div
            className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent"
            aria-hidden="true"
          />
          <div className="relative flex aspect-[3/4] items-end justify-center pb-1.5">
            <span className="rounded bg-black/45 px-1 py-0.5 text-[9px] font-bold text-white/85 backdrop-blur-sm">
              EP {entry.lastEpisodeNumber}
            </span>
          </div>
        </div>

        {/* 정보 */}
        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
          <div className="min-w-0">
            <h3 className="line-clamp-2 text-[13px] leading-snug font-semibold text-white">
              {series.title}
            </h3>
            <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-white/45">
              <Clock className="h-3 w-3 shrink-0" />
              <span>{t('library.progress_label', { percent })}</span>
            </div>
          </div>

          {/* 진행률 바 */}
          <div className="mt-2">
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/12">
              <div
                className="h-full rounded-full bg-rose-500 transition-[width] duration-300"
                style={{ width: `${percent}%` }}
                aria-hidden="true"
              />
            </div>
            <button
              type="button"
              onClick={() => onOpen(series.id)}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/10 py-1.5 text-[11px] font-semibold text-white transition-colors active:bg-white/20"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>{t('library.continue_cta', { num: entry.lastEpisodeNumber })}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

interface BookmarkCardProps {
  series: Series;
  onOpen: (seriesId: string) => void;
  onToggleBookmark: (seriesId: string) => void;
}

function BookmarkCard({ series, onOpen, onToggleBookmark }: BookmarkCardProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(series.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen(series.id);
        }
      }}
      className="group relative cursor-pointer text-left transition-transform duration-200 outline-none active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-rose-500/70 rounded-2xl"
    >
      <div className="relative aspect-[3/4] overflow-hidden rounded-2xl">
        <div
          className="absolute inset-0"
          style={{ backgroundImage: series.posterGradient }}
          aria-hidden="true"
        />
        {series.posterUrl ? (
          <img
            src={series.posterUrl}
            alt={series.title}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover object-top"
          />
        ) : null}
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent"
          aria-hidden="true"
        />

        {/* 우상단 찜 해제 */}
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onToggleBookmark(series.id);
          }}
          aria-label={t('action.bookmark')}
          className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-amber-400 backdrop-blur-sm transition-colors active:bg-black/70"
        >
          <Bookmark className="h-3.5 w-3.5 fill-current" />
        </button>

        <div className="absolute right-0 bottom-0 left-0 px-2.5 pb-2.5">
          <span className="text-[10px] font-medium text-white/70">
            {t('discover.episodes_count', { total: series.totalEpisodes })}
          </span>
        </div>
      </div>
      <h3 className="mt-2 line-clamp-2 text-[13px] leading-snug font-semibold text-white">
        {series.title}
      </h3>
    </div>
  );
}

export function LibraryView() {
  const wallet = useDreamyStore((s) => s.wallet);
  const authUser = useDreamyStore((s) => s.authUser);
  const openModal = useDreamyStore((s) => s.openModal);
  const watchHistoryBySeriesId = useDreamyStore((s) => s.watchHistoryBySeriesId);
  const bookmarkedSeriesIds = useDreamyStore((s) => s.bookmarkedSeriesIds);
  const claimDailyBonus = useDreamyStore((s) => s.claimDailyBonus);
  const openSeriesPlayer = useDreamyStore((s) => s.openSeriesPlayer);
  const toggleBookmarkSeries = useDreamyStore((s) => s.toggleBookmarkSeries);
  const resetAllData = useDreamyStore((s) => s.resetAllData);

  const isClaimedToday = wallet.dailyBonusClaimedDate === getTodayDateString();

  const continueEntries = useMemo(
    () =>
      getSortedWatchHistory(watchHistoryBySeriesId)
        .map((entry) => ({ entry, series: catalog.seriesById[entry.seriesId] }))
        .filter((item): item is { entry: WatchHistoryEntry; series: Series } => Boolean(item.series)),
    [watchHistoryBySeriesId],
  );

  const bookmarkedSeries = useMemo(
    () =>
      bookmarkedSeriesIds
        .map((id) => catalog.seriesById[id])
        .filter((series): series is Series => Boolean(series)),
    [bookmarkedSeriesIds],
  );

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-8">
      <header className="px-4 pt-4 pb-1 flex items-center justify-between">
        <h1 className="text-lg font-bold text-white">{t('library.title')}</h1>

        {/* 크리에이터 스튜디오 진입 (관리자 승인 콘솔 ↔ 시청자 앱) */}
        <button
          type="button"
          onClick={() => {
            window.location.hash = '#/studio';
          }}
          className="flex shrink-0 items-center gap-1 rounded-full border border-rose-400/30 bg-rose-500/15 px-2.5 py-1 text-[10.5px] font-bold text-rose-100 transition-colors active:bg-rose-500/25"
        >
          <Clapperboard className="h-3 w-3" />
          <span>{t('studio.open_button')}</span>
        </button>
      </header>

      {/* 1) 계정 / 로그인 (게스트면 로그인 유도, 로그인 상태면 계정 관리) */}
      <section className="px-4 pt-3">
        <div className="flex items-center gap-2.5 rounded-2xl border border-white/8 bg-white/[0.04] px-3 py-2.5">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/8 text-white/70"
            aria-hidden="true"
          >
            <User className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] leading-snug font-bold text-white">
              {authUser ? authUser.displayName : t('auth.guest_label')}
            </p>
            <p className="mt-0.5 line-clamp-1 text-[10.5px] leading-snug font-medium text-white/45">
              {authUser?.email ?? t('auth.guest_desc')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => openModal('MOD_AUTH')}
            className="shrink-0 rounded-full border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 text-[11px] font-bold text-rose-100 transition-colors active:bg-rose-500/25"
          >
            {authUser ? t('auth.manage_cta') : t('auth.login_cta')}
          </button>
        </div>
      </section>

      {/* 2) 코인 지갑 & 일일 출석 */}
      <section className="px-4 pt-3">
        <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#1b1230] via-[#12101c] to-[#0c0c12] p-4">
          <div
            className="pointer-events-none absolute -top-8 -right-6 h-24 w-24 rounded-full bg-rose-500/20 blur-2xl"
            aria-hidden="true"
          />
          <div className="relative flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-white/55">
              <Coins className="h-3.5 w-3.5" />
              <span>{t('library.wallet_title')}</span>
            </div>
            <button
              type="button"
              onClick={() => openModal('MOD_SHOP')}
              className="flex shrink-0 items-center gap-1 rounded-full border border-amber-300/35 bg-amber-300/15 px-2.5 py-1 text-[10.5px] font-bold text-amber-100 transition-colors active:bg-amber-300/25"
            >
              <Plus className="h-3 w-3" strokeWidth={2.8} />
              {t('shop.open_button')}
            </button>
          </div>
          <p className="relative mt-1 text-[26px] leading-tight font-extrabold tracking-tight text-white">
            {t('library.coins_unit', { coins: wallet.coins })}
          </p>

          <button
            type="button"
            onClick={() => claimDailyBonus()}
            disabled={isClaimedToday}
            className={[
              'relative mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors',
              isClaimedToday
                ? 'cursor-not-allowed bg-white/8 text-white/40'
                : 'bg-rose-500 text-white active:bg-rose-600',
            ].join(' ')}
          >
            {isClaimedToday ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Gift className="h-3.5 w-3.5" />
            )}
            <span>
              {isClaimedToday
                ? t('library.daily_bonus_claimed')
                : t('library.daily_bonus_claim', { coins: DAILY_BONUS_COINS })}
            </span>
          </button>
        </div>
      </section>

      {/* 3) 이어보기 */}
      <section className="px-4 pt-6">
        <h2 className="mb-2.5 text-[13px] font-bold tracking-tight text-white">
          {t('library.continue_watching')}
        </h2>

        {continueEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/12 bg-white/[0.03] px-6 py-7 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/6 text-white/30">
              <Clock className="h-5 w-5" />
            </span>
            <p className="mt-3 text-xs leading-relaxed font-medium text-white/50">
              {t('library.continue_empty')}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {continueEntries.map(({ entry, series }) => (
              <ContinueCard
                key={series.id}
                series={series}
                entry={entry}
                onOpen={openSeriesPlayer}
              />
            ))}
          </div>
        )}
      </section>

      {/* 4) 찜한 드라마 */}
      <section className="px-4 pt-6">
        <h2 className="mb-2.5 text-[13px] font-bold tracking-tight text-white">
          {t('library.bookmarks_title')}
        </h2>

        {bookmarkedSeries.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/12 bg-white/[0.03] px-6 py-7 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/6 text-white/30">
              <Bookmark className="h-5 w-5" />
            </span>
            <p className="mt-3 text-xs leading-relaxed font-medium text-white/50">
              {t('library.bookmarks_empty')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {bookmarkedSeries.map((series) => (
              <BookmarkCard
                key={series.id}
                series={series}
                onOpen={openSeriesPlayer}
                onToggleBookmark={toggleBookmarkSeries}
              />
            ))}
          </div>
        )}
      </section>

      {/* 5) 데이터 초기화 */}
      <section className="px-4 pt-8">
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-3.5">
          <p className="text-[11px] leading-relaxed font-medium text-white/45">
            {t('library.reset_confirm')}
          </p>
          <button
            type="button"
            onClick={() => resetAllData()}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-transparent py-2 text-[11px] font-bold text-white/70 transition-colors active:bg-white/10"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('library.reset_data')}</span>
          </button>
        </div>
      </section>

      {/* 6) 법적 고지 */}
      <footer className="flex items-center justify-center gap-2.5 px-4 pt-6 pb-1 text-[10.5px] font-medium text-white/35">
        <a
          href="./privacy.html"
          target="_blank"
          rel="noreferrer"
          className="transition-colors active:text-white/60"
        >
          {t('legal.privacy')}
        </a>
        <span className="text-white/20" aria-hidden="true">
          ·
        </span>
        <a
          href="./terms.html"
          target="_blank"
          rel="noreferrer"
          className="transition-colors active:text-white/60"
        >
          {t('legal.terms')}
        </a>
      </footer>
    </div>
  );
}
