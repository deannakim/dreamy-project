// EpisodesSheet — MOD_EPISODES: 시리즈 요약 + 회차 3열 그리드
// 잠금 판정은 계약 함수 isEpisodeUnlocked 하나만 쓰고, 해금은 MOD_UNLOCK 시트로 넘긴다.
import { Check, Lock, Play } from 'lucide-react';
import type { Episode, Series, SeriesId } from '@/contracts/schema';
import { isEpisodeUnlocked } from '@/contracts/rules';
import { catalog, t } from '@/core/data/catalogLoader';
import { BottomSheet } from '@/core/ui/BottomSheet';
import { useDreamyStore } from '@/store/useDreamyStore';

interface EpisodeCellProps {
  series: Series;
  episode: Episode;
  index: number;
  isPlayingNow: boolean;
  unlocked: boolean;
  onPlay: (seriesId: SeriesId, index: number) => void;
  onRequestUnlock: (seriesId: SeriesId, episodeId: string) => void;
}

function EpisodeCell({
  series,
  episode,
  index,
  isPlayingNow,
  unlocked,
  onPlay,
  onRequestUnlock,
}: EpisodeCellProps) {
  const handleClick = () => {
    if (unlocked) {
      onPlay(series.id, index);
      return;
    }
    onRequestUnlock(series.id, episode.id);
  };

  const stateClass = isPlayingNow
    ? 'border-rose-400/80 bg-rose-500/15 text-white'
    : unlocked
      ? 'border-white/15 bg-white/[0.07] text-white'
      : 'border-white/8 bg-white/[0.03] text-white/55';

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`EP ${episode.episodeNumber}`}
      aria-current={isPlayingNow ? 'true' : undefined}
      className={[
        'flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-xl border',
        'px-1.5 transition-transform duration-150 active:scale-[0.96]',
        'outline-none focus-visible:border-white/40',
        stateClass,
      ].join(' ')}
    >
      <span className="flex items-center gap-1 text-[15px] leading-none font-bold tabular-nums">
        {isPlayingNow ? <Play className="h-3.5 w-3.5 fill-current" strokeWidth={2.2} /> : null}
        {episode.episodeNumber}
      </span>

      {isPlayingNow ? (
        <span className="text-[10px] leading-none font-semibold text-rose-300">
          {t('episodes.playing_badge')}
        </span>
      ) : episode.isFree ? (
        <span className="flex items-center gap-0.5 text-[10px] leading-none font-semibold text-emerald-300">
          <Check className="h-2.5 w-2.5" strokeWidth={3} />
          {t('episodes.free_badge')}
        </span>
      ) : unlocked ? (
        <span className="flex items-center gap-0.5 text-[10px] leading-none font-semibold text-white/70">
          <Check className="h-2.5 w-2.5" strokeWidth={3} />
          {t('episodes.unlocked_badge')}
        </span>
      ) : (
        <span className="flex items-center gap-0.5 text-[10px] leading-none font-medium text-amber-300/90">
          <Lock className="h-2.5 w-2.5" strokeWidth={2.6} />
          {t('episodes.locked_cost', { coins: episode.unlockCostCoins })}
        </span>
      )}
    </button>
  );
}

export function EpisodesSheet() {
  const activeModal = useDreamyStore((s) => s.activeModal);
  const currentScreen = useDreamyStore((s) => s.currentScreen);
  const activeFeedIndex = useDreamyStore((s) => s.activeFeedIndex);
  const modalContextSeriesId = useDreamyStore((s) => s.modalContextSeriesId);
  const player = useDreamyStore((s) => s.player);
  const unlockedEpisodeIds = useDreamyStore((s) => s.unlockedEpisodeIds);
  const closeModal = useDreamyStore((s) => s.closeModal);
  const openModal = useDreamyStore((s) => s.openModal);
  const openSeriesPlayer = useDreamyStore((s) => s.openSeriesPlayer);

  const isOpen = activeModal === 'MOD_EPISODES';

  const seriesId: SeriesId =
    modalContextSeriesId ?? player.seriesId ?? catalog.feedSeriesOrder[activeFeedIndex];
  const series: Series | undefined = seriesId ? catalog.seriesById[seriesId] : undefined;

  const handleRequestUnlock = (targetSeriesId: SeriesId, episodeId: string) => {
    openModal('MOD_UNLOCK', { seriesId: targetSeriesId, episodeId });
  };

  return (
    <BottomSheet
      isOpen={isOpen && Boolean(series)}
      title={t('episodes.sheet_title')}
      onClose={closeModal}
    >
      {series ? (
        <>
          {/* 시리즈 요약 */}
          <div className="flex gap-3">
            <div
              className="relative h-[104px] w-[74px] shrink-0 overflow-hidden rounded-xl"
              style={{ backgroundImage: series.posterGradient }}
            >
              {series.posterUrl ? (
                <img
                  src={series.posterUrl}
                  alt={series.title}
                  className="absolute inset-0 h-full w-full object-cover object-top"
                />
              ) : null}
              <div
                className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/10"
                aria-hidden="true"
              />
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <h3 className="line-clamp-2 text-[15px] leading-snug font-bold text-white">
                {series.title}
              </h3>

              <div className="flex flex-wrap items-center gap-1">
                {series.genreIds.map((genreId) => {
                  const genre = catalog.genres[genreId];
                  if (!genre) return null;
                  return (
                    <span
                      key={genreId}
                      className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white/70"
                    >
                      {t(genre.labelKey)}
                    </span>
                  );
                })}
                <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white/70 tabular-nums">
                  {t('discover.episodes_count', { total: series.episodeIds.length })}
                </span>
              </div>

              <p className="line-clamp-3 text-[11.5px] leading-relaxed text-white/45">
                {series.synopsis}
              </p>
            </div>
          </div>

          {/* 회차 그리드 */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {series.episodeIds.map((episodeId, index) => {
              const episode = catalog.episodesById[episodeId];
              if (!episode) return null;

              const isPlayingNow =
                currentScreen === 'SCR_PLAYER' && player.episodeId === episode.id;
              const unlocked = isEpisodeUnlocked(episode, unlockedEpisodeIds);

              return (
                <EpisodeCell
                  key={episode.id}
                  series={series}
                  episode={episode}
                  index={index}
                  isPlayingNow={isPlayingNow}
                  unlocked={unlocked}
                  onPlay={openSeriesPlayer}
                  onRequestUnlock={handleRequestUnlock}
                />
              );
            })}
          </div>
        </>
      ) : null}
    </BottomSheet>
  );
}
