// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// Dreamy 4계층 역설계 2단계: 화면·모달 상태 전이표 상수

import type { ModalId, PlaybackRate, ScreenId, TabScreenId, TextKey } from './schema';

export interface TabDefinition {
  id: TabScreenId;
  labelKey: TextKey;
  iconName: 'play' | 'compass' | 'bookmark';
}

export const TAB_DEFINITIONS: readonly TabDefinition[] = [
  { id: 'SCR_FEED', labelKey: 'tab.feed', iconName: 'play' },
  { id: 'SCR_DISCOVER', labelKey: 'tab.discover', iconName: 'compass' },
  { id: 'SCR_LIBRARY', labelKey: 'tab.library', iconName: 'bookmark' },
] as const;

export const ALLOWED_SCREEN_TRANSITIONS: Record<ScreenId, readonly ScreenId[]> = {
  SCR_FEED: ['SCR_DISCOVER', 'SCR_LIBRARY', 'SCR_PLAYER'],
  SCR_DISCOVER: ['SCR_FEED', 'SCR_LIBRARY', 'SCR_PLAYER'],
  SCR_LIBRARY: ['SCR_FEED', 'SCR_DISCOVER', 'SCR_PLAYER'],
  SCR_PLAYER: ['SCR_FEED', 'SCR_DISCOVER', 'SCR_LIBRARY'],
};

export const ALLOWED_MODALS_BY_SCREEN: Record<ScreenId, readonly ModalId[]> = {
  SCR_FEED: ['NONE', 'MOD_EPISODES', 'MOD_COMMENTS', 'MOD_UNLOCK', 'MOD_SHOP', 'MOD_AUTH'],
  SCR_DISCOVER: ['NONE', 'MOD_SHOP', 'MOD_AUTH'],
  SCR_LIBRARY: ['NONE', 'MOD_SHOP', 'MOD_AUTH'],
  SCR_PLAYER: ['NONE', 'MOD_EPISODES', 'MOD_UNLOCK', 'MOD_COMMENTS', 'MOD_SHOP', 'MOD_AUTH'],
};

export const PLAYBACK_RATES: readonly PlaybackRate[] = [1, 1.25, 1.5, 2] as const;

export const INITIAL_COINS = 60;
export const DAILY_BONUS_COINS = 40;
export const REWARD_AD_COINS = 20;
export const REWARD_AD_DURATION_SEC = 3;
export const MAX_COMMENT_LENGTH = 200;
export const COMPLETION_THRESHOLD_RATIO = 0.9;
export const RESUME_END_RESET_MARGIN_SEC = 3;
export const STORAGE_KEY = 'dreamy_project_v1';
export const SCHEMA_VERSION = 1 as const;
