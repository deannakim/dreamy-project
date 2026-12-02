// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// Dreamy Studio 상태 스토어: 지정 크리에이터 화이트리스트 · 초안 작성 · 관리자 승인/반려 → 앱 카탈로그 즉시 반영

import { create } from 'zustand';
import type { GenreId, SeriesId } from '@/contracts/schema';
import type {
  StudioEpisodeDraft,
  StudioMember,
  StudioPersistedState,
  StudioSeriesSubmission,
  StudioTab,
} from '@/contracts/studioSchema';
import {
  STUDIO_STORAGE_KEY,
  canTransitionSubmission,
  convertSubmissionToCatalogEntries,
  findStudioMember,
  isValidEmail,
  normalizeEmail,
  parseStudioState,
  resolveStudioRole,
  validateSeriesSubmission,
} from '@/contracts/studioRules';
import { registerPublishedSeries, unregisterPublishedSeries } from '@/core/data/catalogLoader';
import { useDreamyStore } from '@/store/useDreamyStore';

export interface SaveDraftPayload {
  id?: SeriesId;
  title: string;
  synopsis: string;
  genreIds: GenreId[];
  posterUrl: string;
  freeEpisodeCount: number;
  episodes: StudioEpisodeDraft[];
}

export interface StudioActions {
  setActiveStudioTab: (tab: StudioTab) => void;
  setActiveActorEmail: (email: string) => void;
  startNewDraft: () => void;
  openDraftEditor: (seriesId: SeriesId) => void;
  addCreatorMember: (email: string, displayName: string) => boolean;
  removeCreatorMember: (email: string) => boolean;
  toggleCreatorAutoPublish: (email: string) => void;
  saveDraft: (payload: SaveDraftPayload) => { ok: boolean; seriesId?: SeriesId; errors: string[] };
  submitForReview: (payload: SaveDraftPayload) => { ok: boolean; seriesId?: SeriesId; errors: string[] };
  approveSubmission: (seriesId: SeriesId, note?: string) => boolean;
  rejectSubmission: (seriesId: SeriesId, note?: string) => boolean;
  unpublishSubmission: (seriesId: SeriesId) => boolean;
}

export interface StudioRuntimeState {
  activeStudioTab: StudioTab;
  editingSeriesId: SeriesId | null;
  catalogRevision: number;
}

export type StudioStore = StudioPersistedState & StudioRuntimeState & StudioActions;

function loadStudio(): StudioPersistedState {
  if (typeof window === 'undefined') return parseStudioState(null);
  try {
    return parseStudioState(window.localStorage.getItem(STUDIO_STORAGE_KEY));
  } catch {
    return parseStudioState(null);
  }
}

function persistStudio(state: StudioPersistedState): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: StudioPersistedState = {
      schemaVersion: 1,
      activeActorEmail: state.activeActorEmail,
      members: state.members,
      submissionsById: state.submissionsById,
    };
    window.localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

const initial = loadStudio();

export const useStudioStore = create<StudioStore>((set, get) => ({
  ...initial,
  activeStudioTab: 'creator',
  editingSeriesId: null,
  catalogRevision: 0,

  setActiveStudioTab: (tab) => {
    set({ activeStudioTab: tab });
  },

  setActiveActorEmail: (email) => {
    const normalized = normalizeEmail(email);
    const role = resolveStudioRole(normalized, get().members);
    set((s) => ({
      activeActorEmail: normalized,
      activeStudioTab: role === 'admin' ? s.activeStudioTab : role === 'creator' ? 'creator' : 'creator',
    }));
    persistStudio(get());
  },

  startNewDraft: () => {
    set({ editingSeriesId: null, activeStudioTab: 'editor' });
  },

  openDraftEditor: (seriesId) => {
    if (!get().submissionsById[seriesId]) return;
    set({ editingSeriesId: seriesId, activeStudioTab: 'editor' });
  },

  addCreatorMember: (rawEmail, rawDisplayName) => {
    const state = get();
    if (resolveStudioRole(state.activeActorEmail, state.members) !== 'admin') return false;
    if (!isValidEmail(rawEmail)) return false;

    const email = normalizeEmail(rawEmail);
    if (state.members.some((m) => normalizeEmail(m.email) === email)) return false;

    const newMember: StudioMember = {
      email,
      displayName: rawDisplayName.trim() || email.split('@')[0],
      role: 'creator',
      autoPublish: false,
      addedAt: Date.now(),
    };
    set({ members: [...state.members, newMember] });
    persistStudio(get());
    useDreamyStore.getState().showToast('studio.toast.creator_added');
    return true;
  },

  removeCreatorMember: (rawEmail) => {
    const state = get();
    if (resolveStudioRole(state.activeActorEmail, state.members) !== 'admin') return false;
    const email = normalizeEmail(rawEmail);
    const target = state.members.find((m) => normalizeEmail(m.email) === email);
    if (!target || target.role === 'admin') return false;

    set({ members: state.members.filter((m) => normalizeEmail(m.email) !== email) });
    persistStudio(get());
    useDreamyStore.getState().showToast('studio.toast.creator_removed');
    return true;
  },

  toggleCreatorAutoPublish: (rawEmail) => {
    const state = get();
    if (resolveStudioRole(state.activeActorEmail, state.members) !== 'admin') return;
    const email = normalizeEmail(rawEmail);
    set({
      members: state.members.map((m) =>
        normalizeEmail(m.email) === email ? { ...m, autoPublish: !m.autoPublish } : m,
      ),
    });
    persistStudio(get());
  },

  saveDraft: (payload) => {
    const state = get();
    const role = resolveStudioRole(state.activeActorEmail, state.members);
    if (role === 'viewer') return { ok: false, errors: ['FORBIDDEN'] };

    const now = Date.now();
    const existing = payload.id ? state.submissionsById[payload.id] : undefined;
    const id = existing?.id ?? `ser_studio_${now.toString(36)}`;
    const next: StudioSeriesSubmission = {
      id,
      creatorEmail: existing?.creatorEmail ?? state.activeActorEmail,
      title: payload.title,
      synopsis: payload.synopsis,
      genreIds: payload.genreIds.length > 0 ? payload.genreIds : ['romance'],
      posterUrl: payload.posterUrl,
      posterGradient:
        existing?.posterGradient ?? 'linear-gradient(160deg, #3b0a2a 0%, #6d28d9 48%, #09090d 100%)',
      freeEpisodeCount: Math.max(1, payload.freeEpisodeCount),
      status: existing?.status === 'published' ? 'published' : 'draft',
      reviewNote: existing?.reviewNote ?? '',
      episodes: payload.episodes,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      submittedAt: existing?.submittedAt ?? null,
      reviewedAt: existing?.reviewedAt ?? null,
    };

    set({
      submissionsById: { ...state.submissionsById, [id]: next },
      editingSeriesId: id,
    });
    persistStudio(get());
    useDreamyStore.getState().showToast('studio.toast.draft_saved');
    return { ok: true, seriesId: id, errors: [] };
  },

  submitForReview: (payload) => {
    const state = get();
    const member = findStudioMember(state.activeActorEmail, state.members);
    if (!member) return { ok: false, errors: ['FORBIDDEN'] };

    const validation = validateSeriesSubmission(payload);
    if (!validation.valid) {
      return { ok: false, errors: validation.errors };
    }

    const saved = get().saveDraft(payload);
    if (!saved.ok || !saved.seriesId) return saved;

    const current = get().submissionsById[saved.seriesId];
    const now = Date.now();
    const shouldAutoPublish = member.autoPublish === true;
    const nextStatus = shouldAutoPublish ? 'published' : 'pending_review';

    const updated: StudioSeriesSubmission = {
      ...current,
      status: nextStatus,
      reviewNote: '',
      submittedAt: now,
      reviewedAt: shouldAutoPublish ? now : null,
      updatedAt: now,
    };

    if (shouldAutoPublish) {
      const { series, episodes } = convertSubmissionToCatalogEntries(updated);
      registerPublishedSeries(series, episodes);
    }

    set((s) => ({
      submissionsById: { ...s.submissionsById, [updated.id]: updated },
      activeStudioTab: 'creator',
      editingSeriesId: null,
      catalogRevision: shouldAutoPublish ? s.catalogRevision + 1 : s.catalogRevision,
    }));
    persistStudio(get());
    useDreamyStore
      .getState()
      .showToast(shouldAutoPublish ? 'studio.toast.approved' : 'studio.toast.submitted');
    return { ok: true, seriesId: updated.id, errors: [] };
  },

  approveSubmission: (seriesId, note = '') => {
    const state = get();
    if (resolveStudioRole(state.activeActorEmail, state.members) !== 'admin') return false;
    const sub = state.submissionsById[seriesId];
    if (!sub || !canTransitionSubmission(sub.status, 'published')) return false;

    const now = Date.now();
    const approved: StudioSeriesSubmission = {
      ...sub,
      status: 'published',
      reviewNote: note.trim(),
      reviewedAt: now,
      updatedAt: now,
    };

    const { series, episodes } = convertSubmissionToCatalogEntries(approved);
    registerPublishedSeries(series, episodes);

    set((s) => ({
      submissionsById: { ...s.submissionsById, [seriesId]: approved },
      catalogRevision: s.catalogRevision + 1,
    }));
    persistStudio(get());
    useDreamyStore.getState().showToast('studio.toast.approved');
    return true;
  },

  rejectSubmission: (seriesId, note = '') => {
    const state = get();
    if (resolveStudioRole(state.activeActorEmail, state.members) !== 'admin') return false;
    const sub = state.submissionsById[seriesId];
    if (!sub || !canTransitionSubmission(sub.status, 'rejected')) return false;

    const now = Date.now();
    const rejected: StudioSeriesSubmission = {
      ...sub,
      status: 'rejected',
      reviewNote: note.trim(),
      reviewedAt: now,
      updatedAt: now,
    };
    set((s) => ({
      submissionsById: { ...s.submissionsById, [seriesId]: rejected },
    }));
    persistStudio(get());
    useDreamyStore.getState().showToast('studio.toast.rejected');
    return true;
  },

  unpublishSubmission: (seriesId) => {
    const state = get();
    if (resolveStudioRole(state.activeActorEmail, state.members) !== 'admin') return false;
    const sub = state.submissionsById[seriesId];
    if (!sub || sub.status !== 'published') return false;

    unregisterPublishedSeries(seriesId);
    const updated: StudioSeriesSubmission = {
      ...sub,
      status: 'draft',
      updatedAt: Date.now(),
    };
    set((s) => ({
      submissionsById: { ...s.submissionsById, [seriesId]: updated },
      catalogRevision: s.catalogRevision + 1,
    }));
    persistStudio(get());
    useDreamyStore.getState().showToast('studio.toast.unpublished');
    return true;
  },
}));
