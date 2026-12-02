// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// Dreamy Studio 4계층 역설계 2단계: 권한 판정·상태 전이·검증 순수 규칙

import type { Episode, Series } from './schema';
import type {
  StudioMember,
  StudioPersistedState,
  StudioRole,
  StudioSeriesSubmission,
  StudioValidationResult,
  SubmissionStatus,
} from './studioSchema';

export const STUDIO_STORAGE_KEY = 'dreamy_studio_v1';
export const DEFAULT_ADMIN_EMAIL = 'owner@dreamy.studio';
export const DEFAULT_CREATOR_EMAIL = 'creator1@dreamy.studio';

export const ALLOWED_SUBMISSION_TRANSITIONS: Record<SubmissionStatus, readonly SubmissionStatus[]> = {
  draft: ['pending_review', 'published'],
  pending_review: ['published', 'rejected', 'draft'],
  rejected: ['draft', 'pending_review', 'published'],
  published: ['draft'],
};

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function resolveStudioRole(
  email: string,
  members: readonly StudioMember[],
): StudioRole {
  const normalized = normalizeEmail(email);
  const found = members.find((m) => normalizeEmail(m.email) === normalized);
  if (!found) return 'viewer';
  return found.role;
}

export function findStudioMember(
  email: string,
  members: readonly StudioMember[],
): StudioMember | undefined {
  const normalized = normalizeEmail(email);
  return members.find((m) => normalizeEmail(m.email) === normalized);
}

export function canTransitionSubmission(
  from: SubmissionStatus,
  to: SubmissionStatus,
): boolean {
  return ALLOWED_SUBMISSION_TRANSITIONS[from].includes(to);
}

export function validateSeriesSubmission(
  sub: Pick<StudioSeriesSubmission, 'title' | 'synopsis' | 'genreIds' | 'episodes'>,
): StudioValidationResult {
  const errors: string[] = [];
  if (sub.title.trim().length < 2) {
    errors.push('studio.err.title_required');
  }
  if (sub.synopsis.trim().length < 8) {
    errors.push('studio.err.synopsis_required');
  }
  if (!sub.genreIds || sub.genreIds.length === 0) {
    errors.push('studio.err.genre_required');
  }
  if (!sub.episodes || sub.episodes.length === 0) {
    errors.push('studio.err.episodes_required');
  } else {
    sub.episodes.forEach((ep) => {
      if (ep.title.trim().length === 0) {
        errors.push('studio.err.episode_title_required');
      }
      if (!Number.isFinite(ep.durationSec) || ep.durationSec < 5) {
        errors.push('studio.err.episode_duration_invalid');
      }
    });
  }
  return { valid: errors.length === 0, errors: Array.from(new Set(errors)) };
}

export function convertSubmissionToCatalogEntries(sub: StudioSeriesSubmission): {
  series: Series;
  episodes: Episode[];
} {
  const sortedEps = [...sub.episodes].sort((a, b) => a.episodeNumber - b.episodeNumber);
  const episodes: Episode[] = sortedEps.map((ep, idx) => {
    const epNum = idx + 1;
    const epId = `${sub.id}_ep_${String(epNum).padStart(2, '0')}`;
    const isFree = ep.isFree || epNum <= sub.freeEpisodeCount;
    return {
      id: epId,
      seriesId: sub.id,
      episodeNumber: epNum,
      title: ep.title.trim() || `EP ${epNum}`,
      durationSec: Math.max(5, Math.floor(ep.durationSec || 18)),
      videoUrl: ep.videoUrl.trim(),
      posterUrl: ep.posterUrl.trim() || sub.posterUrl.trim(),
      subtitles:
        ep.subtitles.length > 0
          ? ep.subtitles
          : [{ startSec: 0, endSec: Math.max(5, Math.floor(ep.durationSec || 18)), text: ep.title.trim() }],
      baseLikeCount: 0,
      isFree,
      unlockCostCoins: isFree ? 0 : Math.max(10, Math.floor(ep.unlockCostCoins || 20)),
      seedCommentIds: [],
    };
  });

  const series: Series = {
    id: sub.id,
    title: sub.title.trim(),
    synopsis: sub.synopsis.trim(),
    genreIds: sub.genreIds,
    posterUrl: sub.posterUrl.trim(),
    posterGradient:
      sub.posterGradient || 'linear-gradient(160deg, #3b0a2a 0%, #6d28d9 48%, #09090d 100%)',
    badgeKey: 'badge.new',
    isTrending: true,
    totalEpisodes: episodes.length,
    freeEpisodeCount: sub.freeEpisodeCount,
    viewCountLabel: 'NEW',
    episodeIds: episodes.map((e) => e.id),
  };

  return { series, episodes };
}

export function createInitialStudioState(): StudioPersistedState {
  const now = Date.now();
  return {
    schemaVersion: 1,
    activeActorEmail: DEFAULT_ADMIN_EMAIL,
    members: [
      {
        email: DEFAULT_ADMIN_EMAIL,
        displayName: '드리미 대표 (관리자)',
        role: 'admin',
        autoPublish: true,
        addedAt: now,
      },
      {
        email: DEFAULT_CREATOR_EMAIL,
        displayName: '지정 크리에이터 #1',
        role: 'creator',
        autoPublish: false,
        addedAt: now,
      },
    ],
    submissionsById: {},
  };
}

export function parseStudioState(raw: string | null): StudioPersistedState {
  if (!raw) return createInitialStudioState();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      (parsed as { schemaVersion?: unknown }).schemaVersion !== 1
    ) {
      return createInitialStudioState();
    }
    const candidate = parsed as Partial<StudioPersistedState>;
    const base = createInitialStudioState();
    const members = Array.isArray(candidate.members) && candidate.members.length > 0
      ? candidate.members
      : base.members;
    const activeActorEmail =
      typeof candidate.activeActorEmail === 'string' && candidate.activeActorEmail.trim().length > 0
        ? normalizeEmail(candidate.activeActorEmail)
        : base.activeActorEmail;
    return {
      schemaVersion: 1,
      activeActorEmail,
      members,
      submissionsById:
        candidate.submissionsById && typeof candidate.submissionsById === 'object'
          ? candidate.submissionsById
          : {},
    };
  } catch {
    return createInitialStudioState();
  }
}
