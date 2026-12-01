// FeedView — SCR_FEED: 세로 스와이프 스냅 피드
// 시리즈별 1화 미리보기 + 좌하단 시리즈 훅 푸터 + 우측 액션 레일
import { useEffect, useMemo, useRef } from 'react';
import { ChevronRight, Play, Sparkles, VolumeX } from 'lucide-react';
import { getActiveVideoId } from '@/contracts/rules';
import { catalog, t } from '@/core/data/catalogLoader';
import { useDreamyStore } from '@/store/useDreamyStore';
import { RightActionRail } from '@/features/dreamy/RightActionRail';
import { VideoSurface } from '@/features/dreamy/VideoSurface';

/** 슬라이드가 "지금 보고 있는 화면"으로 인정되는 노출 비율 */
const VISIBILITY_THRESHOLD = 0.65;

export function FeedView() {
  const activeFeedIndex = useDreamyStore((s) => s.activeFeedIndex);
  const activeModal = useDreamyStore((s) => s.activeModal);
  const currentScreen = useDreamyStore((s) => s.currentScreen);
  const player = useDreamyStore((s) => s.player);
  const isMuted = useDreamyStore((s) => s.preferences.isMuted);
  const setActiveFeedIndex = useDreamyStore((s) => s.setActiveFeedIndex);
  const openSeriesPlayer = useDreamyStore((s) => s.openSeriesPlayer);
  const toggleMute = useDreamyStore((s) => s.toggleMute);

  // 단일 활성 비디오 불변식: 활성 회차는 규칙 함수로만 계산한다.
  const activeVideoId = useMemo(
    () => getActiveVideoId({ activeModal, currentScreen, activeFeedIndex, player }, catalog),
    [activeModal, currentScreen, activeFeedIndex, player],
  );

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Array<HTMLElement | null>>([]);
  const isRestorePendingRef = useRef(false);

  // 탭 왕복 후 복귀: 저장된 피드 위치로 초기 스크롤을 맞춘다.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const initialIndex = useDreamyStore.getState().activeFeedIndex;
    if (initialIndex <= 0) return;

    isRestorePendingRef.current = true;
    const frame = window.requestAnimationFrame(() => {
      const target = scrollRef.current;
      if (target) {
        target.scrollTop = initialIndex * target.clientHeight;
      }
      isRestorePendingRef.current = false;
    });

    return () => {
      window.cancelAnimationFrame(frame);
      isRestorePendingRef.current = false;
    };
  }, []);

  // 65% 이상 노출된 슬라이드를 활성 인덱스로 반영한다.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        // 초기 위치 복원 중에는 관측 결과를 반영하지 않는다 (일시적 0번 슬라이드 오판 방지)
        if (isRestorePendingRef.current) return;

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
        if (useDreamyStore.getState().activeFeedIndex === bestIndex) return;
        setActiveFeedIndex(bestIndex);
      },
      { root, threshold: VISIBILITY_THRESHOLD },
    );

    for (const node of slideRefs.current) {
      if (node) observer.observe(node);
    }

    return () => {
      observer.disconnect();
    };
  }, [setActiveFeedIndex]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      <div
        ref={scrollRef}
        className="h-full w-full overflow-y-auto overscroll-contain snap-y snap-mandatory no-scrollbar"
      >
        {catalog.feedSeriesOrder.map((seriesId, index) => {
          const series = catalog.seriesById[seriesId];
          if (!series) return null;
          const firstEpisode = catalog.episodesById[series.episodeIds[0]];
          if (!firstEpisode) return null;

          return (
            <section
              key={series.id}
              ref={(node) => {
                slideRefs.current[index] = node;
              }}
              data-slide-index={index}
              data-series-id={series.id}
              className="h-full w-full snap-start snap-always relative shrink-0"
            >
              <VideoSurface
                episode={firstEpisode}
                series={series}
                isActive={activeVideoId === firstEpisode.id}
                loop={true}
                subtitleBottomClass="bottom-44"
              />

              <RightActionRail
                series={series}
                episode={firstEpisode}
                className="absolute right-3 bottom-24 z-20"
              />

              <div className="absolute left-4 right-16 bottom-5 z-20 flex flex-col gap-2">
                {/* 배지 + 회차 칩 */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {series.badgeKey ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold tracking-tight text-white shadow-sm shadow-rose-500/30">
                      <Sparkles className="h-2.5 w-2.5" strokeWidth={2.4} />
                      {t(series.badgeKey)}
                    </span>
                  ) : null}
                  <span className="rounded-md border border-white/20 bg-black/40 px-1.5 py-0.5 text-[10px] font-semibold tracking-tight text-white/90 backdrop-blur-xs">
                    {t('feed.episode_tag', { num: firstEpisode.episodeNumber })}
                  </span>
                </div>

                {/* 시리즈 제목 */}
                <h2 className="line-clamp-2 text-[19px] font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
                  {series.title}
                </h2>

                {/* 장르 + 조회수 */}
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] font-medium text-white/85">
                  {series.genreIds.map((genreId) => {
                    const genre = catalog.genres[genreId];
                    if (!genre) return null;
                    return (
                      <span
                        key={genreId}
                        className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 backdrop-blur-xs"
                      >
                        {t(genre.labelKey)}
                      </span>
                    );
                  })}
                  <span className="drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
                    {series.viewCountLabel}
                  </span>
                </div>

                {/* 시놉시스 1줄 미리보기 */}
                <p className="line-clamp-1 text-[12px] leading-relaxed text-white/70">
                  {series.synopsis}
                </p>

                {/* 메인 CTA */}
                <button
                  type="button"
                  onClick={() => {
                    openSeriesPlayer(series.id);
                  }}
                  className="mt-1 w-full bg-rose-500 hover:bg-rose-600 text-white font-semibold rounded-xl px-4 py-2.5 shadow-lg shadow-rose-500/25 flex items-center justify-between transition-transform duration-150 active:scale-[0.98]"
                >
                  <span className="flex items-center gap-1.5 text-[13px]">
                    <Play className="h-3.5 w-3.5 fill-current" strokeWidth={2.2} />
                    {t('feed.watch_full_series', { total: series.totalEpisodes })}
                  </span>
                  <ChevronRight className="h-4 w-4" strokeWidth={2.4} />
                </button>
              </div>
            </section>
          );
        })}
      </div>

      {/* 상단 플로팅 브랜드 헤더 */}
      <header className="absolute top-0 inset-x-0 z-20 px-4 pt-3.5 flex items-center justify-between pointer-events-none">
        <div className="flex items-center gap-1.5">
          <Sparkles
            className="h-4 w-4 text-rose-400 drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]"
            strokeWidth={2.2}
          />
          <span className="text-[17px] font-extrabold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]">
            {t('app.name')}
          </span>
        </div>

        {isMuted ? (
          <button
            type="button"
            aria-label={t('feed.tap_unmute')}
            onClick={() => {
              toggleMute();
            }}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/35 px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm shadow-black/30 backdrop-blur-xs transition-transform duration-150 active:scale-95"
          >
            <VolumeX className="h-3.5 w-3.5" strokeWidth={2.1} />
            {t('feed.tap_unmute')}
          </button>
        ) : null}
      </header>
    </div>
  );
}
