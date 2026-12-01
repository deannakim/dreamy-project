// SeriesPlayerView — SCR_PLAYER: 9:16 세로 스냅 정주행 플레이어
// 전체 회차를 세로 스냅 슬라이드로 렌더링하고, 잠긴 회차는 해금 카드로 대체한다.
// 단일 활성 비디오 불변식: 활성 회차는 getActiveVideoId 로만 계산한다.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ListVideo, Lock, Repeat, RotateCcw, Sparkles } from 'lucide-react';
import type { Episode, EpisodeId, Series } from '@/contracts/schema';
import {
  formatTimeSec,
  getActiveVideoId,
  getSequentialUnlockPlan,
  isEpisodeUnlocked,
} from '@/contracts/rules';
import { catalog, t } from '@/core/data/catalogLoader';
import { useDreamyStore } from '@/store/useDreamyStore';
import { RightActionRail } from '@/features/dreamy/RightActionRail';
import { VideoSurface } from '@/features/dreamy/VideoSurface';

/** 슬라이드가 "지금 보고 있는 화면"으로 인정되는 노출 비율 */
const VISIBILITY_THRESHOLD = 0.65;
/** 프로그래매틱 스크롤 중 IntersectionObserver 결과를 무시하는 시간 (ms) */
const PROGRAMMATIC_GUARD_MS = 200;

interface LockedEpisodeCoverProps {
  series: Series;
  episode: Episode;
  unlockedEpisodeIds: readonly EpisodeId[];
  onUnlock: () => void;
}

/** 잠긴 회차 커버: 포스터 그라디언트 + 어두운 블러 카드 + 해금 CTA */
function LockedEpisodeCover({
  series,
  episode,
  unlockedEpisodeIds,
  onUnlock,
}: LockedEpisodeCoverProps) {
  // 순차 해금 규칙: 대상 회차까지의 미해금 회차를 함께 계산한다.
  const plan = getSequentialUnlockPlan(episode.id, unlockedEpisodeIds, catalog);
  const requiredEpisodes = plan?.requiredEpisodes ?? [];
  const isBundle = plan?.isBundle === true && requiredEpisodes.length > 1;
  const firstRequired = requiredEpisodes[0];
  const lastRequired = requiredEpisodes[requiredEpisodes.length - 1];

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ backgroundImage: series.posterGradient }}
      data-locked-episode-id={episode.id}
    >
      {/* 배경 위 어두운 블러 레이어 */}
      <div className="absolute inset-0 bg-black/55 backdrop-blur-xl" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(ellipse at center, rgba(0,0,0,0.05) 30%, rgba(0,0,0,0.7) 100%)',
        }}
      />

      <div className="relative flex h-full w-full items-center justify-center px-6">
        <div className="w-full max-w-[280px] rounded-2xl border border-white/12 bg-black/55 px-5 py-6 text-center shadow-[0_14px_44px_rgba(0,0,0,0.6)] backdrop-blur-md">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white shadow-[0_4px_16px_rgba(0,0,0,0.45)]">
            <Lock className="h-5 w-5" strokeWidth={2.1} />
          </span>

          <p className="mt-3 text-[15px] font-bold leading-snug tracking-tight text-white">
            {t('player.locked_title', { num: episode.episodeNumber })}
          </p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-white/70">
            {isBundle && firstRequired && lastRequired
              ? t('player.locked_bundle_desc', {
                  from: firstRequired.episodeNumber,
                  to: lastRequired.episodeNumber,
                  count: requiredEpisodes.length,
                  coins: plan?.totalCostCoins ?? episode.unlockCostCoins,
                })
              : t('player.locked_desc', { coins: episode.unlockCostCoins })}
          </p>

          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onUnlock();
            }}
            onPointerDown={(event) => {
              event.stopPropagation();
            }}
            className="mt-4 w-full rounded-xl bg-rose-500 px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg shadow-rose-500/25 transition-transform duration-150 hover:bg-rose-600 active:scale-[0.98]"
          >
            {t('player.unlock_cta')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SeriesPlayerView() {
  const activeModal = useDreamyStore((s) => s.activeModal);
  const currentScreen = useDreamyStore((s) => s.currentScreen);
  const activeFeedIndex = useDreamyStore((s) => s.activeFeedIndex);
  const player = useDreamyStore((s) => s.player);
  const unlockedEpisodeIds = useDreamyStore((s) => s.unlockedEpisodeIds);
  const preferences = useDreamyStore((s) => s.preferences);

  const closePlayer = useDreamyStore((s) => s.closePlayer);
  const togglePlayPause = useDreamyStore((s) => s.togglePlayPause);
  const goToEpisodeIndex = useDreamyStore((s) => s.goToEpisodeIndex);
  const handleEpisodeEnded = useDreamyStore((s) => s.handleEpisodeEnded);
  const updatePlaybackProgress = useDreamyStore((s) => s.updatePlaybackProgress);
  const openModal = useDreamyStore((s) => s.openModal);
  const cyclePlaybackRate = useDreamyStore((s) => s.cyclePlaybackRate);
  const toggleAutoPlayNext = useDreamyStore((s) => s.toggleAutoPlayNext);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Array<HTMLElement | null>>([]);
  const isProgrammaticScrollRef = useRef(false);
  const releaseGuardTimerRef = useRef<number | null>(null);
  const [seekRequest, setSeekRequest] = useState<number | null>(null);

  const series: Series | undefined = player.seriesId
    ? catalog.seriesById[player.seriesId]
    : undefined;

  const currentEpisodeId = series
    ? series.episodeIds[player.episodeIndex] ?? player.episodeId ?? series.episodeIds[0]
    : undefined;
  const currentEpisode: Episode | undefined = currentEpisodeId
    ? catalog.episodesById[currentEpisodeId]
    : undefined;

  // 단일 활성 비디오 불변식: 규칙 함수로만 활성 회차를 계산한다.
  const activeVideoId = useMemo(
    () => getActiveVideoId({ activeModal, currentScreen, activeFeedIndex, player }, catalog),
    [activeModal, currentScreen, activeFeedIndex, player],
  );

  /** 현재 스크롤 위치를 회차 인덱스에 맞춘다 (가드 플래그로 IO 오판을 막는다) */
  const syncScrollToIndex = useCallback(
    (index: number, allowRetry: boolean) => {
      const root = scrollRef.current;
      if (!root) return;
      const height = root.clientHeight;
      if (height <= 0) {
        // 레이아웃이 아직 잡히지 않은 경우 한 프레임 뒤 재시도
        if (allowRetry) {
          window.requestAnimationFrame(() => {
            syncScrollToIndex(index, false);
          });
        }
        return;
      }
      const target = index * height;
      if (Math.abs(root.scrollTop - target) < 1) return;

      isProgrammaticScrollRef.current = true;
      root.scrollTop = target;

      if (releaseGuardTimerRef.current !== null) {
        window.clearTimeout(releaseGuardTimerRef.current);
      }
      releaseGuardTimerRef.current = window.setTimeout(() => {
        releaseGuardTimerRef.current = null;
        isProgrammaticScrollRef.current = false;
      }, PROGRAMMATIC_GUARD_MS);
    },
    [],
  );

  // 마운트 시 + player.episodeIndex 변경 시 스크롤 위치 동기화
  useEffect(() => {
    syncScrollToIndex(player.episodeIndex, true);
  }, [player.episodeIndex, series?.id, syncScrollToIndex]);

  // 회차가 바뀌면 이전 회차의 seek 요청을 버린다.
  useEffect(() => {
    setSeekRequest(null);
  }, [player.episodeId]);

  useEffect(
    () => () => {
      if (releaseGuardTimerRef.current !== null) {
        window.clearTimeout(releaseGuardTimerRef.current);
        releaseGuardTimerRef.current = null;
      }
    },
    [],
  );

  // 사용자가 직접 스와이프한 슬라이드를 감지해 스토어 인덱스를 갱신한다.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !series) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (isProgrammaticScrollRef.current) return;

        let bestIndex = -1;
        let bestRatio = 0;

        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.intersectionRatio < VISIBILITY_THRESHOLD) continue;
          const rawIndex = (entry.target as HTMLElement).dataset.slideIndex;
          if (rawIndex === undefined) continue;
          const index = Number(rawIndex);
          if (!Number.isFinite(index)) continue;
          if (entry.intersectionRatio > bestRatio) {
            bestRatio = entry.intersectionRatio;
            bestIndex = index;
          }
        }

        if (bestIndex < 0) return;
        if (bestIndex === useDreamyStore.getState().player.episodeIndex) return;
        goToEpisodeIndex(bestIndex);
      },
      { root, threshold: VISIBILITY_THRESHOLD },
    );

    for (const node of slideRefs.current) {
      if (node) observer.observe(node);
    }

    return () => {
      observer.disconnect();
    };
  }, [series, goToEpisodeIndex]);

  const handleTimeUpdate = useCallback(
    (sec: number) => {
      updatePlaybackProgress(sec);
    },
    [updatePlaybackProgress],
  );

  const handleScrubChange = useCallback(
    (value: number) => {
      setSeekRequest(value);
      updatePlaybackProgress(value, true);
    },
    [updatePlaybackProgress],
  );

  if (!series || !currentEpisode) {
    return null;
  }

  const currentEpisodeUnlocked = isEpisodeUnlocked(currentEpisode, unlockedEpisodeIds);

  // 다음 화 자동 전환 3초 카운트다운 — 마지막 3초에만 필을 노출한다.
  const nextEpisodeIndex = player.episodeIndex + 1;
  const hasNextEpisode = nextEpisodeIndex < series.episodeIds.length;
  const remainingSec = Math.ceil(currentEpisode.durationSec - player.currentTimeSec);
  const autoNextCountdownSec =
    currentEpisodeUnlocked &&
    preferences.autoPlayNext &&
    player.playbackStatus === 'PLAYING' &&
    hasNextEpisode &&
    remainingSec >= 1 &&
    remainingSec <= 3
      ? remainingSec
      : null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-black" data-screen="SCR_PLAYER">
      {/* 세로 스냅 회차 컨테이너 */}
      <div
        ref={scrollRef}
        className="h-full w-full overflow-y-auto overscroll-contain snap-y snap-mandatory no-scrollbar"
        data-player-scroll="true"
      >
        {series.episodeIds.map((episodeId, index) => {
          const episode = catalog.episodesById[episodeId];
          if (!episode) return null;

          const isCurrentSlide = index === player.episodeIndex;
          const unlocked = isEpisodeUnlocked(episode, unlockedEpisodeIds);

          return (
            <section
              key={episode.id}
              ref={(node) => {
                slideRefs.current[index] = node;
              }}
              data-slide-index={index}
              data-episode-id={episode.id}
              className="h-full w-full snap-start snap-always relative shrink-0"
            >
              {unlocked ? (
                <VideoSurface
                  episode={episode}
                  series={series}
                  isActive={activeVideoId === episode.id}
                  initialTimeSec={isCurrentSlide ? player.currentTimeSec : 0}
                  loop={false}
                  onTimeUpdate={isCurrentSlide ? handleTimeUpdate : undefined}
                  onEnded={isCurrentSlide ? handleEpisodeEnded : undefined}
                  onTapSurface={togglePlayPause}
                  showPausedIndicator={isCurrentSlide && player.playbackStatus === 'PAUSED'}
                  seekToSec={isCurrentSlide ? seekRequest : null}
                  subtitleBottomClass="bottom-28"
                />
              ) : (
                <LockedEpisodeCover
                  series={series}
                  episode={episode}
                  unlockedEpisodeIds={unlockedEpisodeIds}
                  onUnlock={() => {
                    openModal('MOD_UNLOCK', { seriesId: series.id, episodeId: episode.id });
                  }}
                />
              )}

              <RightActionRail
                series={series}
                episode={episode}
                className="absolute right-3 bottom-32 z-20"
              />

              {/* 마지막 화 완료 오버레이 */}
              {isCurrentSlide && player.playbackStatus === 'ENDED_SERIES' && (
                <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-6">
                  <div className="pointer-events-auto w-full max-w-[280px] rounded-2xl border border-white/12 bg-black/65 px-5 py-6 text-center shadow-[0_14px_44px_rgba(0,0,0,0.6)] backdrop-blur-md">
                    <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/10 text-rose-300">
                      <Sparkles className="h-5 w-5" strokeWidth={2.1} />
                    </span>
                    <p className="mt-3 text-[15px] font-bold leading-snug tracking-tight text-white">
                      {t('player.ended_title')}
                    </p>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        goToEpisodeIndex(0);
                      }}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                      }}
                      className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg shadow-rose-500/25 transition-transform duration-150 hover:bg-rose-600 active:scale-[0.98]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.2} />
                      {t('player.replay_first')}
                    </button>
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* 상단 오버레이 헤더 */}
      <header className="absolute top-0 inset-x-0 z-20 px-3 pt-3 pb-6 bg-gradient-to-b from-black/75 to-transparent flex items-center gap-2">
        <button
          type="button"
          aria-label={t('action.back')}
          onClick={() => {
            closePlayer();
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition-transform duration-150 active:scale-90"
        >
          <ChevronLeft className="h-6 w-6 drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]" strokeWidth={2.2} />
        </button>

        <div className="min-w-0 flex-1 text-center">
          <h1 className="truncate text-[14px] font-bold leading-tight tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]">
            {series.title}
          </h1>
          <p className="mt-0.5 truncate text-[11px] font-semibold text-white/70">
            {t('player.episode_label', {
              num: currentEpisode.episodeNumber,
              total: series.totalEpisodes,
            })}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-pressed={preferences.autoPlayNext}
            aria-label={t(preferences.autoPlayNext ? 'player.auto_next_on' : 'player.auto_next_off')}
            onClick={(event) => {
              event.stopPropagation();
              toggleAutoPlayNext();
            }}
            onPointerDown={(event) => {
              event.stopPropagation();
            }}
            className={[
              'inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-semibold backdrop-blur-xs transition-transform duration-150 active:scale-95',
              preferences.autoPlayNext
                ? 'border-rose-400/50 bg-rose-500/20 text-rose-100'
                : 'border-white/20 bg-black/35 text-white/65',
            ].join(' ')}
          >
            <Repeat className="h-3 w-3" strokeWidth={2.2} />
            {t(preferences.autoPlayNext ? 'player.auto_next_on' : 'player.auto_next_off')}
          </button>

          <button
            type="button"
            aria-label={t('player.rate_label', { rate: preferences.playbackRate })}
            onClick={(event) => {
              event.stopPropagation();
              cyclePlaybackRate();
            }}
            className="rounded-full border border-white/20 bg-black/35 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white backdrop-blur-xs transition-transform duration-150 active:scale-95"
          >
            {t('player.rate_label', { rate: preferences.playbackRate })}
          </button>
        </div>
      </header>

      {/* 다음 화 자동 전환 카운트다운 필 — 클릭 시 즉시 다음 화로 이동 */}
      {autoNextCountdownSec !== null && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            goToEpisodeIndex(nextEpisodeIndex);
          }}
          onPointerDown={(event) => {
            event.stopPropagation();
          }}
          className="absolute bottom-[6.25rem] left-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/45 px-3 py-1.5 text-[11px] font-semibold text-white shadow-[0_6px_20px_rgba(0,0,0,0.45)] backdrop-blur-md transition-transform duration-150 active:scale-95"
        >
          <span className="relative flex h-1.5 w-1.5 items-center justify-center">
            <span className="absolute h-1.5 w-1.5 animate-ping rounded-full bg-rose-400" />
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
          </span>
          {t('player.auto_next_countdown', { sec: autoNextCountdownSec })}
        </button>
      )}

      {/* 하단 진행률 스크러버 & 회차 바 */}
      <div className="absolute inset-x-0 bottom-0 z-20 px-4 pb-5 pt-6 bg-gradient-to-t from-black/85 via-black/45 to-transparent">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-white/60">
              {t('player.episode_label', {
                num: currentEpisode.episodeNumber,
                total: series.totalEpisodes,
              })}
            </p>
            <h2 className="mt-0.5 truncate text-[15px] font-bold leading-snug tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]">
              {currentEpisode.title}
            </h2>
          </div>

          <button
            type="button"
            aria-label={t('action.episodes')}
            onClick={(event) => {
              event.stopPropagation();
              openModal('MOD_EPISODES', {
                seriesId: series.id,
                episodeId: currentEpisode.id,
              });
            }}
            onPointerDown={(event) => {
              event.stopPropagation();
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-black/40 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-xs transition-transform duration-150 active:scale-95"
          >
            <ListVideo className="h-3.5 w-3.5" strokeWidth={2.1} />
            {t('action.episodes')}
          </button>
        </div>

        {currentEpisodeUnlocked && (
          <div
            className="mt-3 flex items-center gap-2"
            onClick={(event) => {
              event.stopPropagation();
            }}
            onPointerDown={(event) => {
              event.stopPropagation();
            }}
          >
            <span className="w-9 shrink-0 text-[10px] font-semibold tabular-nums text-white/70">
              {formatTimeSec(player.currentTimeSec)}
            </span>
            <input
              type="range"
              min={0}
              max={currentEpisode.durationSec}
              step={0.5}
              value={Math.min(player.currentTimeSec, currentEpisode.durationSec)}
              aria-label={currentEpisode.title}
              onChange={(event) => {
                event.stopPropagation();
                handleScrubChange(Number(event.target.value));
              }}
              onClick={(event) => {
                event.stopPropagation();
              }}
              onPointerDown={(event) => {
                event.stopPropagation();
              }}
              className="h-1 w-full min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-white/25 accent-rose-500"
            />
            <span className="w-9 shrink-0 text-right text-[10px] font-semibold tabular-nums text-white/70">
              {formatTimeSec(currentEpisode.durationSec)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
