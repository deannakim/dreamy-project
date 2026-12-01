// DiscoverView — SCR_DISCOVER: 탐색 허브 (검색 · 정렬 · 장르 필터 · 포스터 그리드)
// 결과 목록은 항상 계약 함수 filterDiscoverSeries(catalog, discover)로만 만든다.
import { useMemo } from 'react';
import { Bookmark, Flame, Play, RotateCcw, Search, X } from 'lucide-react';
import type { DiscoverSort, GenreId, Series } from '@/contracts/schema';
import { filterDiscoverSeries } from '@/contracts/rules';
import { catalog, t } from '@/core/data/catalogLoader';
import { useDreamyStore } from '@/store/useDreamyStore';

const SORT_OPTIONS: DiscoverSort[] = ['all', 'trending'];

const SORT_LABEL_KEYS: Record<DiscoverSort, 'discover.sort.all' | 'discover.sort.trending'> = {
  all: 'discover.sort.all',
  trending: 'discover.sort.trending',
};

interface PosterCardProps {
  series: Series;
  isBookmarked: boolean;
  onOpen: (seriesId: string) => void;
}

function PosterCard({ series, isBookmarked, onOpen }: PosterCardProps) {
  const mainGenreId = series.genreIds[0];
  const mainGenre = mainGenreId ? catalog.genres[mainGenreId] : undefined;

  return (
    <button
      type="button"
      onClick={() => onOpen(series.id)}
      className="group flex flex-col text-left transition-transform duration-200 active:scale-[0.97]"
    >
      <div className="relative aspect-[3/4] overflow-hidden rounded-2xl">
        <div
          className="absolute inset-0"
          style={{ backgroundImage: series.posterGradient }}
          aria-hidden="true"
        />
        {/* 세로 포스터 원본 (없으면 그라데이션이 배경으로 남는다) */}
        {series.posterUrl ? (
          <img
            src={series.posterUrl}
            alt={series.title}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : null}
        {/* 하단 시네마 스크림 — 하단 메타 가독성 확보 */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent"
          aria-hidden="true"
        />
        {/* 좌상단 배지 */}
        {series.badgeKey ? (
          <span className="absolute top-2 left-2 rounded-md bg-rose-500/95 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase shadow-sm">
            {t(series.badgeKey)}
          </span>
        ) : null}
        {/* 우상단 찜 상태 */}
        {isBookmarked ? (
          <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/45 text-amber-400 backdrop-blur-sm">
            <Bookmark className="h-3.5 w-3.5 fill-current" />
          </span>
        ) : null}
        {/* 하단 메타 */}
        <div className="absolute right-0 bottom-0 left-0 flex items-center justify-between gap-1 px-2.5 pb-2.5">
          <span className="truncate text-[11px] font-medium text-white/85">
            {series.viewCountLabel}
          </span>
          <span className="shrink-0 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-white/90">
            {t('discover.episodes_count', { total: series.totalEpisodes })}
          </span>
        </div>
      </div>
      <h3 className="mt-2 line-clamp-2 text-[13px] leading-snug font-semibold text-white">
        {series.title}
      </h3>
      {mainGenre ? (
        <span className="mt-1 text-[11px] font-medium text-white/45">{t(mainGenre.labelKey)}</span>
      ) : null}
    </button>
  );
}

export function DiscoverView() {
  const discover = useDreamyStore((s) => s.discover);
  const bookmarkedSeriesIds = useDreamyStore((s) => s.bookmarkedSeriesIds);
  const setDiscoverSort = useDreamyStore((s) => s.setDiscoverSort);
  const setDiscoverGenre = useDreamyStore((s) => s.setDiscoverGenre);
  const setDiscoverSearchQuery = useDreamyStore((s) => s.setDiscoverSearchQuery);
  const resetDiscoverFilters = useDreamyStore((s) => s.resetDiscoverFilters);
  const openSeriesPlayer = useDreamyStore((s) => s.openSeriesPlayer);

  const results = useMemo(() => filterDiscoverSeries(catalog, discover), [discover]);
  const genreList = useMemo(() => Object.values(catalog.genres), []);
  const hasQuery = discover.searchQuery.length > 0;

  // 검색어·장르 필터가 걸리지 않은 기본 탐색 상태에서만 최상단 1편을 스포트라이트로 노출한다.
  const isDefaultExplore = discover.searchQuery.trim() === '' && discover.selectedGenre === 'ALL';
  const featuredSeries = isDefaultExplore && results.length > 0 ? results[0] : null;

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-6">
      <header className="sticky top-0 z-10 border-b border-white/5 bg-[#09090d]/95 px-4 pt-4 pb-3 backdrop-blur-md">
        <h1 className="text-lg font-bold text-white">{t('discover.title')}</h1>

        {/* 검색 */}
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 focus-within:border-rose-500/60">
          <Search className="h-4 w-4 shrink-0 text-white/40" />
          <input
            value={discover.searchQuery}
            onChange={(e) => setDiscoverSearchQuery(e.target.value)}
            placeholder={t('discover.search_placeholder')}
            className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder-white/35 outline-none"
          />
          {hasQuery ? (
            <button
              type="button"
              onClick={() => setDiscoverSearchQuery('')}
              aria-label={t('action.close')}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-white/70 active:bg-white/25"
            >
              <X className="h-3 w-3" />
            </button>
          ) : null}
        </div>

        {/* 정렬 세그먼트 */}
        <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-white/[0.06] p-1">
          {SORT_OPTIONS.map((sortOption) => {
            const isActive = discover.sort === sortOption;
            return (
              <button
                key={sortOption}
                type="button"
                onClick={() => setDiscoverSort(sortOption)}
                className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  isActive ? 'bg-white text-[#09090d]' : 'text-white/60'
                }`}
              >
                {sortOption === 'trending' ? <Flame className="h-3.5 w-3.5" /> : null}
                <span>{t(SORT_LABEL_KEYS[sortOption])}</span>
              </button>
            );
          })}
        </div>

        {/* 장르 칩 가로 스크롤 */}
        <div className="no-scrollbar -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4">
          <button
            type="button"
            onClick={() => setDiscoverGenre('ALL')}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              discover.selectedGenre === 'ALL' ? 'bg-rose-500 text-white' : 'bg-white/8 text-white/70'
            }`}
          >
            {t('genre.all')}
          </button>
          {genreList.map((genre) => {
            const isActive = discover.selectedGenre === (`${genre.id}` as GenreId | 'ALL');
            return (
              <button
                key={genre.id}
                type="button"
                onClick={() => setDiscoverGenre(genre.id)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  isActive ? 'bg-rose-500 text-white' : 'bg-white/8 text-white/70'
                }`}
              >
                {t(genre.labelKey)}
              </button>
            );
          })}
        </div>
      </header>

      {results.length === 0 ? (
        <div className="flex h-[calc(100%-9.5rem)] min-h-[320px] flex-col items-center justify-center px-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/5 text-white/30">
            <Search className="h-6 w-6" />
          </div>
          <p className="mt-4 text-sm font-semibold text-white/85">{t('discover.empty_title')}</p>
          <p className="mt-1.5 text-xs leading-relaxed text-white/45">{t('discover.empty_desc')}</p>
          <button
            type="button"
            onClick={() => resetDiscoverFilters()}
            className="mt-5 flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white active:bg-white/20"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('discover.reset_filters')}</span>
          </button>
        </div>
      ) : (
        <>
          {/* 추천 히어로 스포트라이트 — 기본 탐색 상태에서만 1개 노출 */}
          {featuredSeries ? (
            <div className="relative mx-4 mt-4 h-44 overflow-hidden rounded-2xl border border-white/10 shadow-xl">
              <div
                className="absolute inset-0"
                style={{ backgroundImage: featuredSeries.posterGradient }}
                aria-hidden="true"
              />
              {/* 포스터 원본 — 세로 포스터 속 얼굴이 가로형 히어로 우측 중앙에 오도록 프레이밍 */}
              {featuredSeries.posterUrl ? (
                <img
                  src={featuredSeries.posterUrl}
                  alt={featuredSeries.title}
                  className="absolute inset-0 h-full w-full object-cover object-[50%_28%]"
                />
              ) : null}
              {/* 좌→우 다크 시네마 스크림 — 좌측 텍스트 가독성 확보 */}
              <div
                className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/60 to-black/15"
                aria-hidden="true"
              />
              <div className="relative z-10 flex h-full max-w-[78%] flex-col justify-between p-4">
                <span className="inline-flex w-fit items-center gap-1 rounded-full bg-rose-500/90 px-2 py-0.5 text-[10px] font-bold text-white">
                  {t('discover.featured_label')}
                </span>
                <div>
                  <h2 className="line-clamp-2 text-[15px] leading-snug font-extrabold text-white">
                    {featuredSeries.title}
                  </h2>
                  <p className="mt-1 line-clamp-1 text-[11px] text-white/75">
                    {featuredSeries.synopsis}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openSeriesPlayer(featuredSeries.id)}
                  className="flex w-fit items-center gap-1.5 rounded-full bg-rose-500 px-3.5 py-1.5 text-[11px] font-bold text-white shadow-lg shadow-rose-500/25 transition-transform active:scale-[0.96]"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>{t('discover.featured_cta')}</span>
                </button>
              </div>
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-3 px-4 pt-4">
            {results.map((series) => (
              <PosterCard
                key={series.id}
                series={series}
                isBookmarked={bookmarkedSeriesIds.includes(series.id)}
                onOpen={openSeriesPlayer}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
