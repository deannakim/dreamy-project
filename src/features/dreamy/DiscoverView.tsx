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
        {/* 하단 시네마 스크림 */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent"
          aria-hidden="true"
        />
        {/* 중앙 재생 장식 */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white/80 backdrop-blur-sm transition-transform duration-200 group-active:scale-90">
            <Play className="h-5 w-5 translate-x-[1px] fill-current" />
          </span>
        </div>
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
      )}
    </div>
  );
}
