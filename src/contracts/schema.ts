// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// Dreamy 4계층 역설계 2단계: 단일 데이터 스키마

export type ScreenId = 'SCR_FEED' | 'SCR_DISCOVER' | 'SCR_LIBRARY' | 'SCR_PLAYER';
export type TabScreenId = 'SCR_FEED' | 'SCR_DISCOVER' | 'SCR_LIBRARY';
export type ModalId = 'NONE' | 'MOD_EPISODES' | 'MOD_UNLOCK' | 'MOD_COMMENTS' | 'MOD_SHOP' | 'MOD_AUTH';
export type GenreId = 'romance' | 'revenge' | 'thriller' | 'family';
export type DiscoverSort = 'all' | 'trending';
export type PlaybackStatus = 'IDLE' | 'PLAYING' | 'PAUSED' | 'LOCKED' | 'ENDED_SERIES';
export type PlaybackRate = 1 | 1.25 | 1.5 | 2;
export type SceneShot = 'wide' | 'closeup' | 'dramatic';

export type SeriesId = string;
export type EpisodeId = string;
export type CommentId = string;
export type TextKey = string;

export interface SubtitleCue {
  startSec: number;
  endSec: number;
  text: string;
  sceneShot?: SceneShot;
}

export interface Episode {
  id: EpisodeId;
  seriesId: SeriesId;
  episodeNumber: number;
  title: string;
  durationSec: number;
  videoUrl: string;
  posterUrl: string;
  subtitles: SubtitleCue[];
  baseLikeCount: number;
  isFree: boolean;
  unlockCostCoins: number;
  seedCommentIds: CommentId[];
}

export interface Series {
  id: SeriesId;
  title: string;
  synopsis: string;
  genreIds: GenreId[];
  posterUrl: string;
  posterGradient: string;
  badgeKey: TextKey | null;
  isTrending: boolean;
  totalEpisodes: number;
  freeEpisodeCount: number;
  viewCountLabel: string;
  episodeIds: EpisodeId[];
}

export interface CommentItem {
  id: CommentId;
  episodeId: EpisodeId;
  authorName: string;
  body: string;
  createdAt: number;
  isUserAuthored: boolean;
}

export interface GenreMeta {
  id: GenreId;
  labelKey: TextKey;
}

export interface CatalogData {
  genres: Record<GenreId, GenreMeta>;
  seriesById: Record<SeriesId, Series>;
  episodesById: Record<EpisodeId, Episode>;
  seedCommentsById: Record<CommentId, CommentItem>;
  feedSeriesOrder: SeriesId[];
  uiStrings: Record<TextKey, string>;
}

export interface WatchHistoryEntry {
  seriesId: SeriesId;
  lastEpisodeId: EpisodeId;
  lastEpisodeNumber: number;
  progressSec: number;
  completedEpisodeIds: EpisodeId[];
  updatedAt: number;
}

export interface UserPreferences {
  isMuted: boolean;
  playbackRate: PlaybackRate;
  autoPlayNext: boolean;
}

export interface WalletState {
  coins: number;
  dailyBonusClaimedDate: string | null;
}

export interface PersistedUserState {
  schemaVersion: 1;
  wallet: WalletState;
  unlockedEpisodeIds: EpisodeId[];
  likedEpisodeIds: EpisodeId[];
  bookmarkedSeriesIds: SeriesId[];
  watchHistoryBySeriesId: Record<SeriesId, WatchHistoryEntry>;
  userCommentsByEpisodeId: Record<EpisodeId, CommentItem[]>;
  preferences: UserPreferences;
}

export interface PlayerRuntimeState {
  seriesId: SeriesId | null;
  episodeId: EpisodeId | null;
  episodeIndex: number;
  currentTimeSec: number;
  playbackStatus: PlaybackStatus;
  pendingUnlockEpisodeId: EpisodeId | null;
  isFallbackTimerMode: boolean;
}

export interface DiscoverRuntimeState {
  sort: DiscoverSort;
  selectedGenre: GenreId | 'ALL';
  searchQuery: string;
}

export interface ToastMessage {
  id: number;
  textKey: TextKey;
  params?: Record<string, string | number>;
}

export interface SessionRuntimeState {
  activeTab: TabScreenId;
  currentScreen: ScreenId;
  returnScreen: TabScreenId;
  activeModal: ModalId;
  modalContextSeriesId: SeriesId | null;
  modalContextEpisodeId: EpisodeId | null;
  activeFeedIndex: number;
  player: PlayerRuntimeState;
  discover: DiscoverRuntimeState;
  rewardAdCountdownSec: number | null;
  toast: ToastMessage | null;
}

export interface DreamyState extends PersistedUserState, SessionRuntimeState {}
