// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// Dreamy Studio 4계층 역설계 2단계: 지정 크리에이터·관리자 심사 스키마

import type { GenreId, SeriesId, SubtitleCue } from './schema';

export type StudioRole = 'admin' | 'creator' | 'viewer';
export type SubmissionStatus = 'draft' | 'pending_review' | 'published' | 'rejected';
export type StudioTab = 'creator' | 'editor' | 'admin';

export interface StudioMember {
  email: string;
  displayName: string;
  role: 'admin' | 'creator';
  autoPublish: boolean;
  addedAt: number;
}

export interface StudioEpisodeDraft {
  episodeNumber: number;
  title: string;
  durationSec: number;
  videoUrl: string;
  posterUrl: string;
  isFree: boolean;
  unlockCostCoins: number;
  subtitles: SubtitleCue[];
}

export interface StudioSeriesSubmission {
  id: SeriesId;
  creatorEmail: string;
  title: string;
  synopsis: string;
  genreIds: GenreId[];
  posterUrl: string;
  posterGradient: string;
  freeEpisodeCount: number;
  status: SubmissionStatus;
  reviewNote: string;
  episodes: StudioEpisodeDraft[];
  createdAt: number;
  updatedAt: number;
  submittedAt: number | null;
  reviewedAt: number | null;
}

export interface StudioPersistedState {
  schemaVersion: 1;
  activeActorEmail: string;
  members: StudioMember[];
  submissionsById: Record<SeriesId, StudioSeriesSubmission>;
}

export interface StudioValidationResult {
  valid: boolean;
  errors: string[];
}
