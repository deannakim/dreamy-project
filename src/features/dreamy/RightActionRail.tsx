// RightActionRail — 세로 숏폼 드라마 우측 세로 액션 버튼 5종
import { Bookmark, Heart, ListVideo, MessageCircle, Volume2, VolumeX } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Episode, Series } from '@/contracts/schema';
import { formatCount, getEpisodeComments, getEpisodeLikeCount } from '@/contracts/rules';
import { catalog, t } from '@/core/data/catalogLoader';
import { useDreamyStore } from '@/store/useDreamyStore';

export interface RightActionRailProps {
  series: Series;
  episode: Episode;
  className?: string;
}

interface RailActionProps {
  icon: LucideIcon;
  ariaLabel: string;
  label?: string;
  isActive?: boolean;
  activeClassName?: string;
  ariaPressed?: boolean;
  onClick: () => void;
}

function RailAction({
  icon: Icon,
  ariaLabel,
  label,
  isActive = false,
  activeClassName = '',
  ariaPressed,
  onClick,
}: RailActionProps) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={ariaPressed}
      onClick={(event) => {
        // 상위 표면의 일시정지/재생 토글로 전파되지 않도록 차단
        event.stopPropagation();
        onClick();
      }}
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
      className="flex flex-col items-center gap-1 outline-none focus-visible:opacity-75"
    >
      <Icon
        className={[
          'h-7 w-7 transition-transform duration-150 active:scale-90',
          'drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]',
          isActive ? activeClassName : 'text-white',
        ].join(' ')}
        strokeWidth={1.9}
      />
      {label && (
        <span className="text-[11px] font-semibold leading-none text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
          {label}
        </span>
      )}
    </button>
  );
}

export function RightActionRail({ series, episode, className }: RightActionRailProps) {
  const likedEpisodeIds = useDreamyStore((s) => s.likedEpisodeIds);
  const bookmarkedSeriesIds = useDreamyStore((s) => s.bookmarkedSeriesIds);
  const userCommentsByEpisodeId = useDreamyStore((s) => s.userCommentsByEpisodeId);
  const isMuted = useDreamyStore((s) => s.preferences.isMuted);
  const toggleLikeEpisode = useDreamyStore((s) => s.toggleLikeEpisode);
  const toggleBookmarkSeries = useDreamyStore((s) => s.toggleBookmarkSeries);
  const toggleMute = useDreamyStore((s) => s.toggleMute);
  const openModal = useDreamyStore((s) => s.openModal);

  const isLiked = likedEpisodeIds.includes(episode.id);
  const isBookmarked = bookmarkedSeriesIds.includes(series.id);
  const likeCount = getEpisodeLikeCount(episode, likedEpisodeIds);
  const commentCount = getEpisodeComments(episode, catalog, userCommentsByEpisodeId).length;

  return (
    <div
      className={['flex flex-col items-center gap-4', className ?? ''].join(' ').trim()}
      onClick={(event) => {
        event.stopPropagation();
      }}
    >
      {/* 1. 좋아요 */}
      <RailAction
        icon={Heart}
        ariaLabel={t('action.like')}
        ariaPressed={isLiked}
        label={formatCount(likeCount)}
        isActive={isLiked}
        activeClassName="text-rose-500 fill-rose-500"
        onClick={() => toggleLikeEpisode(episode.id)}
      />

      {/* 2. 댓글 */}
      <RailAction
        icon={MessageCircle}
        ariaLabel={t('action.comment')}
        label={formatCount(commentCount)}
        onClick={() => openModal('MOD_COMMENTS', { seriesId: series.id, episodeId: episode.id })}
      />

      {/* 3. 찜 */}
      <RailAction
        icon={Bookmark}
        ariaLabel={t('action.bookmark')}
        ariaPressed={isBookmarked}
        label={t('action.bookmark')}
        isActive={isBookmarked}
        activeClassName="text-amber-400 fill-amber-400"
        onClick={() => toggleBookmarkSeries(series.id)}
      />

      {/* 4. 회차 */}
      <RailAction
        icon={ListVideo}
        ariaLabel={t('action.episodes')}
        label={t('action.episodes')}
        onClick={() => openModal('MOD_EPISODES', { seriesId: series.id, episodeId: episode.id })}
      />

      {/* 5. 음소거 토글 */}
      <RailAction
        icon={isMuted ? VolumeX : Volume2}
        ariaLabel={t(isMuted ? 'action.mute' : 'action.unmute')}
        ariaPressed={isMuted}
        onClick={() => toggleMute()}
      />
    </div>
  );
}
