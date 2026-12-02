// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// Dreamy 4계층 역설계 2단계: 단일 Zustand 상태 스토어 및 전이 액션

import { create } from 'zustand';
import type { AuthUser, CoinPack } from '@/contracts/monetization';
import type {
  CommentItem,
  DiscoverSort,
  EpisodeId,
  GenreId,
  ModalId,
  PersistedUserState,
  DreamyState,
  SeriesId,
  TabScreenId,
  TextKey,
  WatchHistoryEntry,
} from '@/contracts/schema';
import {
  deleteAccountBackend,
  isCloudBackendConfigured,
  signInWithEmailOtp,
  signInWithOAuthProvider,
  signOutBackend,
} from '@/services/backend';
import { purchaseCoinPackIap, restorePurchasesIap } from '@/services/iapService';
import {
  ALLOWED_MODALS_BY_SCREEN,
  DAILY_BONUS_COINS,
  REWARD_AD_COINS,
  REWARD_AD_DURATION_SEC,
} from '@/contracts/stateMachine';
import {
  getNextPlaybackRate,
  getSequentialUnlockPlan,
  getTodayDateString,
  isEpisodeCompletedByProgress,
  isEpisodeUnlocked,
  resolveResumePosition,
  validateCommentBody,
} from '@/contracts/rules';
import { catalog, t } from '@/core/data/catalogLoader';
import {
  clearPersistedState,
  loadPersistedState,
  savePersistedState,
} from '@/core/storage/persistStorage';

export interface DreamyActions {
  switchTab: (tab: TabScreenId) => void;
  setActiveFeedIndex: (index: number) => void;
  openSeriesPlayer: (seriesId: SeriesId, explicitEpisodeIndex?: number) => void;
  closePlayer: () => void;
  togglePlayPause: () => void;
  goToEpisodeIndex: (nextIndex: number) => void;
  handleEpisodeEnded: () => void;
  updatePlaybackProgress: (currentTimeSec: number, forcePersist?: boolean) => void;
  openModal: (
    modal: Exclude<ModalId, 'NONE'>,
    context?: { seriesId?: SeriesId; episodeId?: EpisodeId },
  ) => void;
  closeModal: () => void;
  unlockEpisodeWithCoins: (episodeId: EpisodeId) => boolean;
  startRewardAd: () => void;
  claimDailyBonus: () => boolean;
  toggleLikeEpisode: (episodeId: EpisodeId) => void;
  likeEpisodeIfNotLiked: (episodeId: EpisodeId) => void;
  toggleBookmarkSeries: (seriesId: SeriesId) => void;
  addComment: (episodeId: EpisodeId, rawBody: string) => boolean;
  toggleMute: () => void;
  setMuted: (muted: boolean) => void;
  cyclePlaybackRate: () => void;
  toggleAutoPlayNext: () => void;
  setDiscoverSort: (sort: DiscoverSort) => void;
  setDiscoverGenre: (genre: GenreId | 'ALL') => void;
  setDiscoverSearchQuery: (query: string) => void;
  resetDiscoverFilters: () => void;
  setFallbackTimerMode: (enabled: boolean) => void;
  showToast: (textKey: TextKey, params?: Record<string, string | number>) => void;
  dismissToast: () => void;
  resetAllData: () => void;
  purchaseCoinPack: (pack: CoinPack) => Promise<boolean>;
  restorePurchases: () => Promise<void>;
  signInWithProvider: (provider: 'apple' | 'google') => Promise<boolean>;
  signInWithEmail: (email: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<boolean>;
}

export interface TurnkeyRuntimeState {
  authUser: AuthUser | null;
  isAuthLoading: boolean;
  isPurchasing: boolean;
  isCloudConnected: boolean;
}

export type DreamyStore = DreamyState & TurnkeyRuntimeState & DreamyActions;

function extractPersisted(state: DreamyState): PersistedUserState {
  return {
    schemaVersion: state.schemaVersion,
    wallet: state.wallet,
    unlockedEpisodeIds: state.unlockedEpisodeIds,
    likedEpisodeIds: state.likedEpisodeIds,
    bookmarkedSeriesIds: state.bookmarkedSeriesIds,
    watchHistoryBySeriesId: state.watchHistoryBySeriesId,
    userCommentsByEpisodeId: state.userCommentsByEpisodeId,
    preferences: state.preferences,
  };
}

let toastSeq = 0;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let rewardAdInterval: ReturnType<typeof setInterval> | null = null;
let lastPersistedProgressSec = -1;

const initialPersisted = loadPersistedState();

function buildUpdatedHistory(
  state: DreamyState,
  seriesId: SeriesId,
  episodeId: EpisodeId,
  progressSec: number,
): Record<SeriesId, WatchHistoryEntry> {
  const episode = catalog.episodesById[episodeId];
  if (!episode) return state.watchHistoryBySeriesId;

  const prev = state.watchHistoryBySeriesId[seriesId];
  const completedSet = new Set(prev?.completedEpisodeIds ?? []);
  if (isEpisodeCompletedByProgress(progressSec, episode.durationSec)) {
    completedSet.add(episodeId);
  }

  return {
    ...state.watchHistoryBySeriesId,
    [seriesId]: {
      seriesId,
      lastEpisodeId: episodeId,
      lastEpisodeNumber: episode.episodeNumber,
      progressSec: Math.max(0, Math.min(progressSec, episode.durationSec)),
      completedEpisodeIds: Array.from(completedSet),
      updatedAt: Date.now(),
    },
  };
}

export const useDreamyStore = create<DreamyStore>((set, get) => ({
  ...initialPersisted,
  activeTab: 'SCR_FEED',
  currentScreen: 'SCR_FEED',
  returnScreen: 'SCR_FEED',
  activeModal: 'NONE',
  modalContextSeriesId: null,
  modalContextEpisodeId: null,
  activeFeedIndex: 0,
  player: {
    seriesId: null,
    episodeId: null,
    episodeIndex: 0,
    currentTimeSec: 0,
    playbackStatus: 'IDLE',
    pendingUnlockEpisodeId: null,
    isFallbackTimerMode: false,
  },
  discover: {
    sort: 'all',
    selectedGenre: 'ALL',
    searchQuery: '',
  },
  rewardAdCountdownSec: null,
  toast: null,
  authUser: null,
  isAuthLoading: false,
  isPurchasing: false,
  isCloudConnected: isCloudBackendConfigured(),

  showToast: (textKey, params) => {
    toastSeq += 1;
    const id = toastSeq;
    set({ toast: { id, textKey, params } });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, 2400);
  },

  dismissToast: () => {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    set({ toast: null });
  },

  switchTab: (tab) => {
    const state = get();
    if (state.currentScreen === 'SCR_PLAYER' && state.player.seriesId && state.player.episodeId) {
      const watchHistoryBySeriesId = buildUpdatedHistory(
        state,
        state.player.seriesId,
        state.player.episodeId,
        state.player.currentTimeSec,
      );
      set({ watchHistoryBySeriesId });
      savePersistedState(extractPersisted(get()));
    }
    set({
      activeTab: tab,
      currentScreen: tab,
      activeModal: 'NONE',
      modalContextSeriesId: null,
      modalContextEpisodeId: null,
      player: {
        ...get().player,
        playbackStatus: 'IDLE',
        pendingUnlockEpisodeId: null,
      },
    });
  },

  setActiveFeedIndex: (index) => {
    const maxIdx = Math.max(0, catalog.feedSeriesOrder.length - 1);
    const clamped = Math.max(0, Math.min(index, maxIdx));
    set({ activeFeedIndex: clamped });
  },

  openSeriesPlayer: (seriesId, explicitEpisodeIndex) => {
    const series = catalog.seriesById[seriesId];
    if (!series || series.episodeIds.length === 0) return;

    const state = get();
    const returnScreen: TabScreenId =
      state.currentScreen === 'SCR_PLAYER' ? state.returnScreen : state.currentScreen;

    let episodeIndex: number;
    let episodeId: EpisodeId;
    let startTimeSec = 0;

    if (typeof explicitEpisodeIndex === 'number') {
      episodeIndex = Math.max(0, Math.min(explicitEpisodeIndex, series.episodeIds.length - 1));
      episodeId = series.episodeIds[episodeIndex];
    } else {
      const resume = resolveResumePosition(
        series,
        state.watchHistoryBySeriesId[seriesId],
        state.unlockedEpisodeIds,
        catalog,
      );
      episodeIndex = resume.episodeIndex;
      episodeId = resume.episodeId;
      startTimeSec = resume.startTimeSec;
    }

    const episode = catalog.episodesById[episodeId];
    const unlocked = isEpisodeUnlocked(episode, state.unlockedEpisodeIds);
    lastPersistedProgressSec = startTimeSec;

    if (unlocked) {
      const watchHistoryBySeriesId = buildUpdatedHistory(state, seriesId, episodeId, startTimeSec);
      set({
        returnScreen,
        currentScreen: 'SCR_PLAYER',
        activeModal: 'NONE',
        modalContextSeriesId: null,
        modalContextEpisodeId: null,
        watchHistoryBySeriesId,
        player: {
          seriesId,
          episodeId,
          episodeIndex,
          currentTimeSec: startTimeSec,
          playbackStatus: 'PLAYING',
          pendingUnlockEpisodeId: null,
          isFallbackTimerMode: false,
        },
      });
      savePersistedState(extractPersisted(get()));
    } else {
      set({
        returnScreen,
        currentScreen: 'SCR_PLAYER',
        activeModal: 'MOD_UNLOCK',
        modalContextSeriesId: seriesId,
        modalContextEpisodeId: episodeId,
        player: {
          seriesId,
          episodeId,
          episodeIndex,
          currentTimeSec: 0,
          playbackStatus: 'LOCKED',
          pendingUnlockEpisodeId: episodeId,
          isFallbackTimerMode: false,
        },
      });
    }
  },

  closePlayer: () => {
    const state = get();
    if (state.player.seriesId && state.player.episodeId && state.player.playbackStatus !== 'LOCKED') {
      const watchHistoryBySeriesId = buildUpdatedHistory(
        state,
        state.player.seriesId,
        state.player.episodeId,
        state.player.currentTimeSec,
      );
      set({ watchHistoryBySeriesId });
      savePersistedState(extractPersisted(get()));
    }
    set({
      currentScreen: state.returnScreen,
      activeTab: state.returnScreen,
      activeModal: 'NONE',
      modalContextSeriesId: null,
      modalContextEpisodeId: null,
      player: {
        ...get().player,
        playbackStatus: 'IDLE',
        pendingUnlockEpisodeId: null,
      },
    });
  },

  togglePlayPause: () => {
    const state = get();
    if (state.currentScreen !== 'SCR_PLAYER' || state.activeModal !== 'NONE') return;
    const { playbackStatus, seriesId, episodeId, currentTimeSec } = state.player;
    const ep = episodeId ? catalog.episodesById[episodeId] : null;
    if (!ep || !isEpisodeUnlocked(ep, state.unlockedEpisodeIds)) return;

    if (playbackStatus === 'PLAYING') {
      const watchHistoryBySeriesId =
        seriesId && episodeId
          ? buildUpdatedHistory(state, seriesId, episodeId, currentTimeSec)
          : state.watchHistoryBySeriesId;
      set({
        watchHistoryBySeriesId,
        player: { ...state.player, playbackStatus: 'PAUSED' },
      });
      savePersistedState(extractPersisted(get()));
    } else if (playbackStatus === 'PAUSED' || playbackStatus === 'ENDED_SERIES') {
      set({
        player: {
          ...state.player,
          currentTimeSec: playbackStatus === 'ENDED_SERIES' ? 0 : currentTimeSec,
          playbackStatus: 'PLAYING',
        },
      });
    }
  },

  goToEpisodeIndex: (nextIndex) => {
    const state = get();
    const seriesId = state.player.seriesId;
    if (!seriesId) return;
    const series = catalog.seriesById[seriesId];
    if (!series) return;

    if (nextIndex < 0 || nextIndex >= series.episodeIds.length) return;

    // 현재 재생 회차 진행률 저장
    if (state.player.episodeId && state.player.playbackStatus !== 'LOCKED') {
      const watchHistoryBySeriesId = buildUpdatedHistory(
        state,
        seriesId,
        state.player.episodeId,
        state.player.currentTimeSec,
      );
      set({ watchHistoryBySeriesId });
      savePersistedState(extractPersisted(get()));
    }

    const nextEpisodeId = series.episodeIds[nextIndex];
    const nextEpisode = catalog.episodesById[nextEpisodeId];
    const unlocked = isEpisodeUnlocked(nextEpisode, get().unlockedEpisodeIds);
    lastPersistedProgressSec = 0;

    if (unlocked) {
      const watchHistoryBySeriesId = buildUpdatedHistory(get(), seriesId, nextEpisodeId, 0);
      set({
        activeModal: 'NONE',
        modalContextSeriesId: null,
        modalContextEpisodeId: null,
        watchHistoryBySeriesId,
        player: {
          seriesId,
          episodeId: nextEpisodeId,
          episodeIndex: nextIndex,
          currentTimeSec: 0,
          playbackStatus: 'PLAYING',
          pendingUnlockEpisodeId: null,
          isFallbackTimerMode: false,
        },
      });
      savePersistedState(extractPersisted(get()));
    } else {
      set({
        activeModal: 'MOD_UNLOCK',
        modalContextSeriesId: seriesId,
        modalContextEpisodeId: nextEpisodeId,
        player: {
          seriesId,
          episodeId: nextEpisodeId,
          episodeIndex: nextIndex,
          currentTimeSec: 0,
          playbackStatus: 'LOCKED',
          pendingUnlockEpisodeId: nextEpisodeId,
          isFallbackTimerMode: false,
        },
      });
    }
  },

  handleEpisodeEnded: () => {
    const state = get();
    const { seriesId, episodeId, episodeIndex } = state.player;
    if (!seriesId || !episodeId) return;
    const series = catalog.seriesById[seriesId];
    const episode = catalog.episodesById[episodeId];
    if (!series || !episode) return;

    const watchHistoryBySeriesId = buildUpdatedHistory(
      state,
      seriesId,
      episodeId,
      episode.durationSec,
    );
    set({ watchHistoryBySeriesId });
    savePersistedState(extractPersisted(get()));

    if (episodeIndex + 1 < series.episodeIds.length) {
      if (state.preferences.autoPlayNext) {
        get().goToEpisodeIndex(episodeIndex + 1);
      } else {
        set({ player: { ...get().player, playbackStatus: 'PAUSED' } });
      }
    } else {
      set({
        player: {
          ...get().player,
          currentTimeSec: episode.durationSec,
          playbackStatus: 'ENDED_SERIES',
        },
      });
      get().showToast('toast.series_completed');
    }
  },

  updatePlaybackProgress: (currentTimeSec, forcePersist = false) => {
    const state = get();
    const { seriesId, episodeId, playbackStatus } = state.player;
    if (!seriesId || !episodeId || playbackStatus === 'LOCKED') return;
    const ep = catalog.episodesById[episodeId];
    if (!ep) return;

    const clamped = Math.max(0, Math.min(currentTimeSec, ep.durationSec));
    const crossedCompletion =
      isEpisodeCompletedByProgress(clamped, ep.durationSec) &&
      !(state.watchHistoryBySeriesId[seriesId]?.completedEpisodeIds.includes(episodeId) ?? false);
    const shouldPersist =
      forcePersist || crossedCompletion || Math.abs(clamped - lastPersistedProgressSec) >= 2;

    if (shouldPersist) {
      lastPersistedProgressSec = clamped;
      const watchHistoryBySeriesId = buildUpdatedHistory(state, seriesId, episodeId, clamped);
      set({
        watchHistoryBySeriesId,
        player: { ...state.player, currentTimeSec: clamped },
      });
      savePersistedState(extractPersisted(get()));
    } else {
      set({ player: { ...state.player, currentTimeSec: clamped } });
    }
  },

  openModal: (modal, context) => {
    const state = get();
    const allowed = ALLOWED_MODALS_BY_SCREEN[state.currentScreen];
    if (!allowed.includes(modal)) return;

    const fallbackSeriesId =
      state.currentScreen === 'SCR_PLAYER'
        ? state.player.seriesId
        : catalog.feedSeriesOrder[state.activeFeedIndex] ?? null;
    const resolvedSeriesId = context?.seriesId ?? fallbackSeriesId;
    const fallbackEpisodeId =
      state.currentScreen === 'SCR_PLAYER'
        ? state.player.episodeId
        : resolvedSeriesId
          ? catalog.seriesById[resolvedSeriesId]?.episodeIds[0] ?? null
          : null;
    const resolvedEpisodeId = context?.episodeId ?? fallbackEpisodeId;

    set({
      activeModal: modal,
      modalContextSeriesId: resolvedSeriesId,
      modalContextEpisodeId: resolvedEpisodeId,
      player:
        modal === 'MOD_UNLOCK' && resolvedEpisodeId
          ? { ...state.player, pendingUnlockEpisodeId: resolvedEpisodeId }
          : state.player,
    });
  },

  closeModal: () => {
    const state = get();
    set({
      activeModal: 'NONE',
      modalContextSeriesId: null,
      modalContextEpisodeId: null,
      player: {
        ...state.player,
        pendingUnlockEpisodeId:
          state.player.playbackStatus === 'LOCKED' ? state.player.episodeId : null,
      },
    });
  },

  unlockEpisodeWithCoins: (episodeId) => {
    const state = get();
    const plan = getSequentialUnlockPlan(episodeId, state.unlockedEpisodeIds, catalog);
    if (!plan) return false;
    const { targetEpisode, requiredEpisodes, totalCostCoins, isBundle } = plan;
    const series = catalog.seriesById[targetEpisode.seriesId];
    if (!series) return false;

    const targetIndex = series.episodeIds.indexOf(episodeId);
    if (targetIndex < 0) return false;

    // 이미 해금된 회차는 중복 차감 없이 즉시 재생
    if (requiredEpisodes.length === 0) {
      get().openSeriesPlayer(series.id, targetIndex);
      return true;
    }

    if (state.wallet.coins < totalCostCoins) {
      return false;
    }

    const nextCoins = state.wallet.coins - totalCostCoins;
    const unlockedSet = new Set(state.unlockedEpisodeIds);
    for (const ep of requiredEpisodes) {
      unlockedSet.add(ep.id);
    }
    set({
      wallet: { ...state.wallet, coins: nextCoins },
      unlockedEpisodeIds: Array.from(unlockedSet),
    });
    savePersistedState(extractPersisted(get()));

    get().openSeriesPlayer(series.id, targetIndex);
    if (isBundle) {
      const from = requiredEpisodes[0].episodeNumber;
      const to = requiredEpisodes[requiredEpisodes.length - 1].episodeNumber;
      get().showToast('toast.unlocked_bundle', { from, to, count: requiredEpisodes.length });
    } else {
      get().showToast('toast.unlocked', { num: targetEpisode.episodeNumber });
    }
    return true;
  },

  startRewardAd: () => {
    if (get().rewardAdCountdownSec !== null) return;
    set({ rewardAdCountdownSec: REWARD_AD_DURATION_SEC });
    if (rewardAdInterval) clearInterval(rewardAdInterval);

    rewardAdInterval = setInterval(() => {
      const cur = get().rewardAdCountdownSec;
      if (cur === null) {
        if (rewardAdInterval) {
          clearInterval(rewardAdInterval);
          rewardAdInterval = null;
        }
        return;
      }
      if (cur <= 1) {
        if (rewardAdInterval) {
          clearInterval(rewardAdInterval);
          rewardAdInterval = null;
        }
        set((s) => ({
          rewardAdCountdownSec: null,
          wallet: { ...s.wallet, coins: s.wallet.coins + REWARD_AD_COINS },
        }));
        savePersistedState(extractPersisted(get()));
        get().showToast('toast.coins_earned', { coins: REWARD_AD_COINS });
      } else {
        set({ rewardAdCountdownSec: cur - 1 });
      }
    }, 1000);
  },

  claimDailyBonus: () => {
    const state = get();
    const today = getTodayDateString();
    if (state.wallet.dailyBonusClaimedDate === today) {
      return false;
    }
    set({
      wallet: {
        coins: state.wallet.coins + DAILY_BONUS_COINS,
        dailyBonusClaimedDate: today,
      },
    });
    savePersistedState(extractPersisted(get()));
    get().showToast('toast.daily_claimed', { coins: DAILY_BONUS_COINS });
    return true;
  },

  toggleLikeEpisode: (episodeId) => {
    if (!catalog.episodesById[episodeId]) return;
    set((s) => {
      const exists = s.likedEpisodeIds.includes(episodeId);
      const likedEpisodeIds = exists
        ? s.likedEpisodeIds.filter((id) => id !== episodeId)
        : [...s.likedEpisodeIds, episodeId];
      return { likedEpisodeIds };
    });
    savePersistedState(extractPersisted(get()));
  },

  likeEpisodeIfNotLiked: (episodeId) => {
    if (!catalog.episodesById[episodeId]) return;
    if (get().likedEpisodeIds.includes(episodeId)) return;
    set((s) => ({ likedEpisodeIds: [...s.likedEpisodeIds, episodeId] }));
    savePersistedState(extractPersisted(get()));
  },

  toggleBookmarkSeries: (seriesId) => {
    if (!catalog.seriesById[seriesId]) return;
    const wasBookmarked = get().bookmarkedSeriesIds.includes(seriesId);
    set((s) => {
      const bookmarkedSeriesIds = wasBookmarked
        ? s.bookmarkedSeriesIds.filter((id) => id !== seriesId)
        : [seriesId, ...s.bookmarkedSeriesIds];
      return { bookmarkedSeriesIds };
    });
    savePersistedState(extractPersisted(get()));
    get().showToast(wasBookmarked ? 'toast.unbookmarked' : 'toast.bookmarked');
  },

  addComment: (episodeId, rawBody) => {
    if (!catalog.episodesById[episodeId]) return false;
    const validBody = validateCommentBody(rawBody);
    if (!validBody) return false;

    const newComment: CommentItem = {
      id: `user_cmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      episodeId,
      authorName: t('comments.me_author'),
      body: validBody,
      createdAt: Date.now(),
      isUserAuthored: true,
    };

    set((s) => ({
      userCommentsByEpisodeId: {
        ...s.userCommentsByEpisodeId,
        [episodeId]: [newComment, ...(s.userCommentsByEpisodeId[episodeId] ?? [])],
      },
    }));
    savePersistedState(extractPersisted(get()));
    get().showToast('toast.comment_added');
    return true;
  },

  toggleMute: () => {
    set((s) => ({
      preferences: { ...s.preferences, isMuted: !s.preferences.isMuted },
    }));
    savePersistedState(extractPersisted(get()));
  },

  setMuted: (muted) => {
    if (get().preferences.isMuted === muted) return;
    set((s) => ({
      preferences: { ...s.preferences, isMuted: muted },
    }));
    savePersistedState(extractPersisted(get()));
  },

  cyclePlaybackRate: () => {
    set((s) => ({
      preferences: {
        ...s.preferences,
        playbackRate: getNextPlaybackRate(s.preferences.playbackRate),
      },
    }));
    savePersistedState(extractPersisted(get()));
  },

  toggleAutoPlayNext: () => {
    set((s) => ({
      preferences: {
        ...s.preferences,
        autoPlayNext: !s.preferences.autoPlayNext,
      },
    }));
    savePersistedState(extractPersisted(get()));
  },

  setDiscoverSort: (sort) => {
    set((s) => ({ discover: { ...s.discover, sort } }));
  },

  setDiscoverGenre: (selectedGenre) => {
    set((s) => ({ discover: { ...s.discover, selectedGenre } }));
  },

  setDiscoverSearchQuery: (searchQuery) => {
    set((s) => ({ discover: { ...s.discover, searchQuery } }));
  },

  resetDiscoverFilters: () => {
    set({
      discover: {
        sort: 'all',
        selectedGenre: 'ALL',
        searchQuery: '',
      },
    });
  },

  setFallbackTimerMode: (enabled) => {
    if (get().player.isFallbackTimerMode === enabled) return;
    set((s) => ({
      player: { ...s.player, isFallbackTimerMode: enabled },
    }));
  },

  resetAllData: () => {
    if (rewardAdInterval) {
      clearInterval(rewardAdInterval);
      rewardAdInterval = null;
    }
    const fresh = clearPersistedState();
    lastPersistedProgressSec = -1;
    set({
      ...fresh,
      activeTab: 'SCR_FEED',
      currentScreen: 'SCR_FEED',
      returnScreen: 'SCR_FEED',
      activeModal: 'NONE',
      modalContextSeriesId: null,
      modalContextEpisodeId: null,
      activeFeedIndex: 0,
      rewardAdCountdownSec: null,
      player: {
        seriesId: null,
        episodeId: null,
        episodeIndex: 0,
        currentTimeSec: 0,
        playbackStatus: 'IDLE',
        pendingUnlockEpisodeId: null,
        isFallbackTimerMode: false,
      },
      discover: {
        sort: 'all',
        selectedGenre: 'ALL',
        searchQuery: '',
      },
    });
    get().showToast('toast.data_reset');
  },

  purchaseCoinPack: async (pack) => {
    if (get().isPurchasing) return false;
    set({ isPurchasing: true });
    try {
      const result = await purchaseCoinPackIap(pack);
      if (!result.ok) {
        return false;
      }
      set((s) => ({
        wallet: { ...s.wallet, coins: s.wallet.coins + result.grantedCoins },
      }));
      savePersistedState(extractPersisted(get()));
      get().showToast(
        result.mode === 'native_iap' ? 'toast.coins_purchased' : 'toast.coins_purchased_sandbox',
        { coins: result.grantedCoins },
      );
      return true;
    } finally {
      set({ isPurchasing: false });
    }
  },

  restorePurchases: async () => {
    if (get().isPurchasing) return;
    set({ isPurchasing: true });
    try {
      await restorePurchasesIap();
      get().showToast('toast.purchases_restored');
    } finally {
      set({ isPurchasing: false });
    }
  },

  signInWithProvider: async (provider) => {
    if (get().isAuthLoading) return false;
    set({ isAuthLoading: true });
    try {
      const res = await signInWithOAuthProvider(provider);
      if (!res.ok) return false;
      if (res.user) {
        set({ authUser: res.user, activeModal: 'NONE' });
        get().showToast('toast.signed_in', { name: res.user.displayName });
      }
      return true;
    } finally {
      set({ isAuthLoading: false });
    }
  },

  signInWithEmail: async (email) => {
    if (get().isAuthLoading) return false;
    set({ isAuthLoading: true });
    try {
      const res = await signInWithEmailOtp(email);
      if (!res.ok) return false;
      if (res.user) {
        set({ authUser: res.user, activeModal: 'NONE' });
        get().showToast('toast.signed_in', { name: res.user.displayName });
      } else {
        set({ activeModal: 'NONE' });
        get().showToast('toast.magic_link_sent');
      }
      return true;
    } finally {
      set({ isAuthLoading: false });
    }
  },

  signOut: async () => {
    await signOutBackend();
    set({ authUser: null, activeModal: 'NONE' });
    get().showToast('toast.signed_out');
  },

  deleteAccount: async () => {
    if (get().isAuthLoading) return false;
    set({ isAuthLoading: true });
    try {
      const res = await deleteAccountBackend();
      if (!res.ok) return false;
      const fresh = clearPersistedState();
      lastPersistedProgressSec = -1;
      set({
        ...fresh,
        authUser: null,
        activeTab: 'SCR_FEED',
        currentScreen: 'SCR_FEED',
        returnScreen: 'SCR_FEED',
        activeModal: 'NONE',
        modalContextSeriesId: null,
        modalContextEpisodeId: null,
        activeFeedIndex: 0,
      });
      get().showToast('toast.account_deleted');
      return true;
    } finally {
      set({ isAuthLoading: false });
    }
  },
}));
