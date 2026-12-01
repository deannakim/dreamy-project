// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// Dreamy 4계층 역설계 2단계: 핵심 비즈니스 규칙 (순수 함수)

import type {
  CatalogData,
  CommentItem,
  DiscoverRuntimeState,
  Episode,
  EpisodeId,
  PersistedUserState,
  DreamyState,
  PlaybackRate,
  SceneShot,
  Series,
  SeriesId,
  WatchHistoryEntry,
} from './schema';
import {
  COMPLETION_THRESHOLD_RATIO,
  INITIAL_COINS,
  MAX_COMMENT_LENGTH,
  PLAYBACK_RATES,
  RESUME_END_RESET_MARGIN_SEC,
  SCHEMA_VERSION,
} from './stateMachine';

export function getTodayDateString(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createInitialPersistedState(): PersistedUserState {
  return {
    schemaVersion: SCHEMA_VERSION,
    wallet: {
      coins: INITIAL_COINS,
      dailyBonusClaimedDate: null,
    },
    unlockedEpisodeIds: [],
    likedEpisodeIds: [],
    bookmarkedSeriesIds: [],
    watchHistoryBySeriesId: {},
    userCommentsByEpisodeId: {},
    preferences: {
      isMuted: true,
      playbackRate: 1,
      autoPlayNext: true,
    },
  };
}

export function parsePersistedState(raw: string | null): PersistedUserState {
  if (!raw) {
    return createInitialPersistedState();
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      (parsed as { schemaVersion?: unknown }).schemaVersion !== SCHEMA_VERSION
    ) {
      return createInitialPersistedState();
    }
    const candidate = parsed as Partial<PersistedUserState>;
    const base = createInitialPersistedState();
    const coins =
      typeof candidate.wallet?.coins === 'number' && Number.isFinite(candidate.wallet.coins) && candidate.wallet.coins >= 0
        ? Math.floor(candidate.wallet.coins)
        : base.wallet.coins;
    const dailyBonusClaimedDate =
      typeof candidate.wallet?.dailyBonusClaimedDate === 'string'
        ? candidate.wallet.dailyBonusClaimedDate
        : null;
    const playbackRate: PlaybackRate = PLAYBACK_RATES.includes(
      candidate.preferences?.playbackRate as PlaybackRate,
    )
      ? (candidate.preferences!.playbackRate as PlaybackRate)
      : 1;

    return {
      schemaVersion: SCHEMA_VERSION,
      wallet: { coins, dailyBonusClaimedDate },
      unlockedEpisodeIds: Array.isArray(candidate.unlockedEpisodeIds)
        ? candidate.unlockedEpisodeIds.filter((v): v is string => typeof v === 'string')
        : [],
      likedEpisodeIds: Array.isArray(candidate.likedEpisodeIds)
        ? candidate.likedEpisodeIds.filter((v): v is string => typeof v === 'string')
        : [],
      bookmarkedSeriesIds: Array.isArray(candidate.bookmarkedSeriesIds)
        ? candidate.bookmarkedSeriesIds.filter((v): v is string => typeof v === 'string')
        : [],
      watchHistoryBySeriesId:
        candidate.watchHistoryBySeriesId && typeof candidate.watchHistoryBySeriesId === 'object'
          ? candidate.watchHistoryBySeriesId
          : {},
      userCommentsByEpisodeId:
        candidate.userCommentsByEpisodeId && typeof candidate.userCommentsByEpisodeId === 'object'
          ? candidate.userCommentsByEpisodeId
          : {},
      preferences: {
        isMuted:
          typeof candidate.preferences?.isMuted === 'boolean'
            ? candidate.preferences.isMuted
            : base.preferences.isMuted,
        playbackRate,
        autoPlayNext:
          typeof candidate.preferences?.autoPlayNext === 'boolean'
            ? candidate.preferences.autoPlayNext
            : base.preferences.autoPlayNext,
      },
    };
  } catch {
    return createInitialPersistedState();
  }
}

export function isEpisodeUnlocked(
  episode: Episode | undefined | null,
  unlockedEpisodeIds: readonly EpisodeId[],
): boolean {
  if (!episode) return false;
  return episode.isFree || unlockedEpisodeIds.includes(episode.id);
}

export interface SequentialUnlockPlan {
  targetEpisode: Episode;
  requiredEpisodes: Episode[];
  totalCostCoins: number;
  isBundle: boolean;
}

/**
 * 순차 해금 규칙 (Sequential Unlock Rule):
 * 특정 잠긴 회차 N을 보려면, 1화~N화 사이의 모든 미해금 회차를 함께 해금해야 한다.
 */
export function getSequentialUnlockPlan(
  episodeId: EpisodeId,
  unlockedEpisodeIds: readonly EpisodeId[],
  catalog: CatalogData,
): SequentialUnlockPlan | null {
  const targetEpisode = catalog.episodesById[episodeId];
  if (!targetEpisode) return null;
  const series = catalog.seriesById[targetEpisode.seriesId];
  if (!series) return null;

  const targetIndex = series.episodeIds.indexOf(episodeId);
  if (targetIndex < 0) return null;

  const requiredEpisodes: Episode[] = [];
  for (let i = 0; i <= targetIndex; i += 1) {
    const ep = catalog.episodesById[series.episodeIds[i]];
    if (ep && !isEpisodeUnlocked(ep, unlockedEpisodeIds)) {
      requiredEpisodes.push(ep);
    }
  }

  const totalCostCoins = requiredEpisodes.reduce((sum, ep) => sum + ep.unlockCostCoins, 0);
  return {
    targetEpisode,
    requiredEpisodes,
    totalCostCoins,
    isBundle: requiredEpisodes.length > 1,
  };
}

/**
 * 단일 활성 비디오 불변식 (Single Active Video Invariant):
 * 앱 전체 DOM에서 동시에 재생 가능한 EpisodeId는 항상 최대 1개다.
 */
export function getActiveVideoId(
  state: Pick<
    DreamyState,
    'activeModal' | 'currentScreen' | 'activeFeedIndex' | 'player'
  >,
  catalog: CatalogData,
): EpisodeId | null {
  if (state.activeModal !== 'NONE') {
    return null;
  }
  if (state.currentScreen === 'SCR_FEED') {
    const seriesId = catalog.feedSeriesOrder[state.activeFeedIndex];
    if (!seriesId) return null;
    const series = catalog.seriesById[seriesId];
    return series?.episodeIds[0] ?? null;
  }
  if (state.currentScreen === 'SCR_PLAYER' && state.player.playbackStatus === 'PLAYING') {
    return state.player.episodeId;
  }
  return null;
}

export function resolveResumePosition(
  series: Series,
  history: WatchHistoryEntry | undefined,
  unlockedEpisodeIds: readonly EpisodeId[],
  catalog: CatalogData,
): { episodeIndex: number; episodeId: EpisodeId; startTimeSec: number } {
  const firstEpisodeId = series.episodeIds[0];
  if (!history) {
    return { episodeIndex: 0, episodeId: firstEpisodeId, startTimeSec: 0 };
  }

  const lastIndex = series.episodeIds.indexOf(history.lastEpisodeId);
  if (lastIndex < 0) {
    return { episodeIndex: 0, episodeId: firstEpisodeId, startTimeSec: 0 };
  }

  const lastEpisode = catalog.episodesById[history.lastEpisodeId];
  const isCompleted = history.completedEpisodeIds.includes(history.lastEpisodeId);

  if (isCompleted && lastIndex + 1 < series.episodeIds.length) {
    const nextEpisodeId = series.episodeIds[lastIndex + 1];
    const nextEpisode = catalog.episodesById[nextEpisodeId];
    if (isEpisodeUnlocked(nextEpisode, unlockedEpisodeIds)) {
      return { episodeIndex: lastIndex + 1, episodeId: nextEpisodeId, startTimeSec: 0 };
    }
  }

  const nearEnd =
    lastEpisode && lastEpisode.durationSec - history.progressSec <= RESUME_END_RESET_MARGIN_SEC;

  return {
    episodeIndex: lastIndex,
    episodeId: history.lastEpisodeId,
    startTimeSec: nearEnd ? 0 : Math.max(0, history.progressSec),
  };
}

export function isEpisodeCompletedByProgress(
  currentTimeSec: number,
  durationSec: number,
): boolean {
  if (durationSec <= 0) return false;
  return currentTimeSec >= durationSec * COMPLETION_THRESHOLD_RATIO;
}

export function computeSeriesProgressPercent(
  series: Series,
  history: WatchHistoryEntry | undefined,
): number {
  if (!history || series.totalEpisodes <= 0) return 0;
  const completedCount = history.completedEpisodeIds.length;
  return Math.min(100, Math.round((completedCount / series.totalEpisodes) * 100));
}

export function filterDiscoverSeries(
  catalog: CatalogData,
  discover: DiscoverRuntimeState,
): Series[] {
  const query = discover.searchQuery.trim().toLowerCase();
  return catalog.feedSeriesOrder
    .map((id) => catalog.seriesById[id])
    .filter((series): series is Series => Boolean(series))
    .filter((series) => (discover.sort === 'trending' ? series.isTrending : true))
    .filter((series) =>
      discover.selectedGenre === 'ALL'
        ? true
        : series.genreIds.includes(discover.selectedGenre),
    )
    .filter((series) => {
      if (!query) return true;
      return (
        series.title.toLowerCase().includes(query) ||
        series.synopsis.toLowerCase().includes(query)
      );
    });
}

export function getSortedWatchHistory(
  watchHistoryBySeriesId: Record<SeriesId, WatchHistoryEntry>,
): WatchHistoryEntry[] {
  return Object.values(watchHistoryBySeriesId).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getEpisodeLikeCount(
  episode: Episode,
  likedEpisodeIds: readonly EpisodeId[],
): number {
  return episode.baseLikeCount + (likedEpisodeIds.includes(episode.id) ? 1 : 0);
}

export function getEpisodeComments(
  episode: Episode,
  catalog: CatalogData,
  userCommentsByEpisodeId: Record<EpisodeId, CommentItem[]>,
): CommentItem[] {
  const userComments = userCommentsByEpisodeId[episode.id] ?? [];
  const seedComments = episode.seedCommentIds
    .map((id) => catalog.seedCommentsById[id])
    .filter((item): item is CommentItem => Boolean(item));
  return [...userComments, ...seedComments];
}

export function getActiveSubtitleText(episode: Episode, currentTimeSec: number): string | null {
  const cue = episode.subtitles.find(
    (item) => currentTimeSec >= item.startSec && currentTimeSec <= item.endSec,
  );
  return cue ? cue.text : null;
}

export function getActiveSceneShot(episode: Episode, currentTimeSec: number): SceneShot {
  const idx = episode.subtitles.findIndex(
    (item) => currentTimeSec >= item.startSec && currentTimeSec <= item.endSec,
  );
  if (idx >= 0) {
    const explicit = episode.subtitles[idx]?.sceneShot;
    if (explicit) return explicit;
    if (idx === 0) return 'wide';
    if (idx === 1) return 'closeup';
    return 'dramatic';
  }
  return 'wide';
}

export function getNextPlaybackRate(current: PlaybackRate): PlaybackRate {
  const idx = PLAYBACK_RATES.indexOf(current);
  return PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
}

export function validateCommentBody(rawBody: string): string | null {
  const trimmed = rawBody.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_COMMENT_LENGTH) {
    return null;
  }
  return trimmed;
}

export function formatTimeSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function formatCount(count: number): string {
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)}만`;
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}천`;
  }
  return String(count);
}
