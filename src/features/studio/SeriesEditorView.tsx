// SeriesEditorView — 크리에이터 3분 업로더: 기본 정보(제목·줄거리·장르·9:16 포스터·무료 회차) + 회차 목록 + 검증 에러 + 저장/심사 요청
// 규칙은 계약(studioRules.validateSeriesSubmission)과 스토어(saveDraft/submitForReview)만 신뢰하고, UI 문구는 uiStrings의 studio.* 키에서만 가져온다.
import type { ChangeEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Film, ImagePlus, Plus, Save, Send, Trash2 } from 'lucide-react';
import type { GenreId, SubtitleCue } from '@/contracts/schema';
import type { StudioEpisodeDraft, StudioSeriesSubmission } from '@/contracts/studioSchema';
import { findStudioMember } from '@/contracts/studioRules';
import { catalog, t } from '@/core/data/catalogLoader';
import type { SaveDraftPayload } from '@/store/useStudioStore';
import { useStudioStore } from '@/store/useStudioStore';

interface EditorForm {
  title: string;
  synopsis: string;
  genreIds: GenreId[];
  posterUrl: string;
  freeEpisodeCount: number;
  episodes: StudioEpisodeDraft[];
}

const FREE_COUNT_OPTIONS: number[] = [1, 2, 3, 4, 5, 6];
const DEFAULT_FREE_COUNT = 3;
const DEFAULT_EPISODE_DURATION = 18;
const DEFAULT_PAID_COST = 20;
const MIN_PAID_COST = 10;
const NEW_FORM_KEY = '__new__';
// 300KB 이상 포스터는 localStorage(5MB) 보호를 위해 캔버스로 540px 이하 축소 후 저장한다.
const POSTER_INLINE_LIMIT_BYTES = 300 * 1024;
const POSTER_MAX_EDGE = 540;
const POSTER_JPEG_QUALITY = 0.82;

const CARD_CLASS = 'rounded-2xl border border-white/8 bg-white/[0.04] p-3';
const LABEL_CLASS = 'mb-1 flex items-center gap-1 text-[11px] font-semibold text-white/55';
const INPUT_CLASS =
  'w-full rounded-xl border border-white/10 bg-[#15151d] px-3 py-2 text-[12px] font-medium text-white outline-none transition-colors placeholder:text-white/25 focus:border-rose-400/50';
const FILE_BUTTON_CLASS =
  'flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.06] px-3 py-2 text-[11px] font-semibold text-white/80 transition-colors active:bg-white/15';

function subtitleText(subtitles: SubtitleCue[]): string {
  return subtitles.length > 0 ? subtitles[0].text : '';
}

function createEpisode(episodeNumber: number, freeEpisodeCount: number): StudioEpisodeDraft {
  const isFree = episodeNumber <= freeEpisodeCount;
  return {
    episodeNumber,
    title: '',
    durationSec: DEFAULT_EPISODE_DURATION,
    videoUrl: '',
    posterUrl: '',
    isFree,
    unlockCostCoins: isFree ? 0 : DEFAULT_PAID_COST,
    subtitles: [],
  };
}

function createEmptyForm(): EditorForm {
  return {
    title: '',
    synopsis: '',
    genreIds: ['romance'],
    posterUrl: '',
    freeEpisodeCount: DEFAULT_FREE_COUNT,
    episodes: [createEpisode(1, DEFAULT_FREE_COUNT)],
  };
}

function formFromDraft(draft: StudioSeriesSubmission): EditorForm {
  const freeEpisodeCount = Math.min(6, Math.max(1, draft.freeEpisodeCount));
  const episodes =
    draft.episodes.length > 0
      ? draft.episodes.map((ep, idx) => ({
          ...ep,
          episodeNumber: idx + 1,
          subtitles: ep.subtitles.map((cue) => ({ ...cue })),
        }))
      : [createEpisode(1, freeEpisodeCount)];
  return {
    title: draft.title,
    synopsis: draft.synopsis,
    genreIds: draft.genreIds.length > 0 ? [...draft.genreIds] : ['romance'],
    posterUrl: draft.posterUrl,
    freeEpisodeCount,
    episodes,
  };
}

// 무료 회차 수가 바뀌면 회차 번호·무료 여부·코인을 한 번에 다시 맞춘다.
function rebalanceEpisodes(
  episodes: StudioEpisodeDraft[],
  freeEpisodeCount: number,
): StudioEpisodeDraft[] {
  return episodes.map((ep, idx) => {
    const isFree = idx + 1 <= freeEpisodeCount;
    return {
      ...ep,
      episodeNumber: idx + 1,
      isFree,
      unlockCostCoins: isFree
        ? 0
        : Math.max(MIN_PAID_COST, Math.floor(ep.unlockCostCoins || DEFAULT_PAID_COST)),
    };
  });
}

function buildPayload(form: EditorForm, editingSeriesId: string | null): SaveDraftPayload {
  return {
    id: editingSeriesId ?? undefined,
    title: form.title,
    synopsis: form.synopsis,
    genreIds: form.genreIds,
    posterUrl: form.posterUrl.trim(),
    freeEpisodeCount: form.freeEpisodeCount,
    episodes: rebalanceEpisodes(form.episodes, form.freeEpisodeCount).map((ep) => {
      const durationSec = Number.isFinite(ep.durationSec) ? ep.durationSec : 0;
      return {
        ...ep,
        title: ep.title.trim(),
        videoUrl: ep.videoUrl.trim(),
        durationSec,
        subtitles: ep.subtitles.map((cue) => ({ ...cue, startSec: 0, endSec: durationSec })),
      };
    }),
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('read_failed'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image_load_failed'));
    image.src = src;
  });
}

// 작은 파일은 원본 DataURL을 그대로, 큰 파일은 540px 이하 캔버스로 축소해 저장 안전한 문자열로 만든다.
async function toStorageSafePoster(file: File): Promise<string> {
  const rawDataUrl = await readFileAsDataUrl(file);
  if (!rawDataUrl) return '';
  if (file.size <= POSTER_INLINE_LIMIT_BYTES) return rawDataUrl;

  const image = await loadImageElement(rawDataUrl);
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const longestEdge = Math.max(width, height);
  if (longestEdge <= 0) return rawDataUrl;

  const scale = Math.min(1, POSTER_MAX_EDGE / longestEdge);
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext('2d');
  if (!context) return rawDataUrl;
  context.drawImage(image, 0, 0, targetWidth, targetHeight);
  return canvas.toDataURL('image/jpeg', POSTER_JPEG_QUALITY);
}

export function SeriesEditorView() {
  const editingSeriesId = useStudioStore((s) => s.editingSeriesId);
  const submissionsById = useStudioStore((s) => s.submissionsById);
  const activeActorEmail = useStudioStore((s) => s.activeActorEmail);
  const members = useStudioStore((s) => s.members);
  const saveDraft = useStudioStore((s) => s.saveDraft);
  const submitForReview = useStudioStore((s) => s.submitForReview);

  const editingDraft = editingSeriesId ? submissionsById[editingSeriesId] : undefined;

  const [form, setForm] = useState<EditorForm>(() =>
    editingDraft ? formFromDraft(editingDraft) : createEmptyForm(),
  );
  const [errors, setErrors] = useState<string[]>([]);

  const syncedKeyRef = useRef<string>(editingSeriesId ?? NEW_FORM_KEY);
  const objectUrlsRef = useRef<string[]>([]);

  // editingSeriesId(편집 대상)가 바뀔 때만 폼을 다시 채운다 — 타이핑 중 스토어 갱신으로 입력이 날아가지 않게.
  useEffect(() => {
    const nextKey = editingSeriesId ?? NEW_FORM_KEY;
    if (syncedKeyRef.current === nextKey) return;
    syncedKeyRef.current = nextKey;
    setForm(editingDraft ? formFromDraft(editingDraft) : createEmptyForm());
    setErrors([]);
  }, [editingSeriesId, editingDraft]);

  // 로컬 MP4 미리보기용 blob URL 정리
  useEffect(
    () => () => {
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrlsRef.current = [];
    },
    [],
  );

  const member = findStudioMember(activeActorEmail, members);
  const autoPublish = member?.autoPublish === true;

  const headerTitle = editingSeriesId
    ? t('studio.editor.edit_title')
    : t('studio.editor.new_title');
  const submitLabel = autoPublish
    ? t('studio.editor.auto_publish_submit')
    : t('studio.editor.submit_review');
  const errorList = Array.from(new Set(errors));

  const patchForm = (patch: Partial<EditorForm>) => {
    setForm((prev) => ({ ...prev, ...patch }));
  };

  const updateEpisode = (index: number, patch: Partial<StudioEpisodeDraft>) => {
    setForm((prev) => ({
      ...prev,
      episodes: prev.episodes.map((ep, idx) => (idx === index ? { ...ep, ...patch } : ep)),
    }));
  };

  const setFreeEpisodeCount = (count: number) => {
    setForm((prev) => ({
      ...prev,
      freeEpisodeCount: count,
      episodes: rebalanceEpisodes(prev.episodes, count),
    }));
  };

  const toggleGenre = (genreId: GenreId) => {
    setForm((prev) => ({
      ...prev,
      genreIds: prev.genreIds.includes(genreId)
        ? prev.genreIds.filter((id) => id !== genreId)
        : [...prev.genreIds, genreId],
    }));
  };

  const addEpisode = () => {
    setForm((prev) => {
      const nextNumber = prev.episodes.length + 1;
      const nextEpisodes = [...prev.episodes, createEpisode(nextNumber, prev.freeEpisodeCount)];
      return { ...prev, episodes: rebalanceEpisodes(nextEpisodes, prev.freeEpisodeCount) };
    });
  };

  const removeEpisode = (index: number) => {
    setForm((prev) => {
      if (prev.episodes.length <= 1) return prev;
      const nextEpisodes = prev.episodes.filter((_, idx) => idx !== index);
      return { ...prev, episodes: rebalanceEpisodes(nextEpisodes, prev.freeEpisodeCount) };
    });
  };

  const handleTitleChange = (index: number, value: string) => {
    updateEpisode(index, { title: value });
  };

  const handleSubtitleChange = (index: number, value: string, durationSec: number) => {
    updateEpisode(index, {
      subtitles:
        value.trim().length > 0 ? [{ startSec: 0, endSec: durationSec, text: value }] : [],
    });
  };

  const handleDurationChange = (index: number, raw: string) => {
    const parsed = raw.trim() === '' ? 0 : Number(raw);
    const durationSec = Number.isFinite(parsed) ? parsed : 0;
    setForm((prev) => ({
      ...prev,
      episodes: prev.episodes.map((ep, idx) =>
        idx === index
          ? {
              ...ep,
              durationSec,
              subtitles: ep.subtitles.map((cue) => ({ ...cue, endSec: durationSec })),
            }
          : ep,
      ),
    }));
  };

  const handlePosterFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await toStorageSafePoster(file);
      if (dataUrl) patchForm({ posterUrl: dataUrl });
    } catch {
      // 파일을 읽지 못하면 기존 포스터를 유지한다.
    }
  };

  const handleEpisodeVideoFile = (index: number, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    objectUrlsRef.current = [...objectUrlsRef.current, objectUrl];
    updateEpisode(index, { videoUrl: objectUrl });
  };

  const runAction = (action: 'save' | 'submit') => {
    const payload = buildPayload(form, editingSeriesId);
    const result = action === 'save' ? saveDraft(payload) : submitForReview(payload);
    setErrors(result.errors);
  };

  return (
    <div className="flex flex-col pb-1">
      {/* 헤더 */}
      <div className="mb-3 flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-rose-400/25 bg-rose-500/15">
          <Film className="h-4 w-4 text-rose-300" />
        </span>
        <h2 className="min-w-0 truncate text-[15px] leading-tight font-bold text-white">
          {headerTitle}
        </h2>
      </div>

      {/* 검증 에러 배너 */}
      {errorList.length > 0 ? (
        <div className="mb-3 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-3 py-2.5">
          <ul className="space-y-1">
            {errorList.map((errKey) => (
              <li
                key={errKey}
                className="flex items-start gap-1.5 text-[11px] leading-relaxed font-semibold text-rose-200"
              >
                <AlertCircle className="mt-px h-3 w-3 shrink-0" />
                <span>{t(errKey)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* 1) 기본 정보 */}
      <section className={CARD_CLASS}>
        <div className="mb-2">
          <label className={LABEL_CLASS} htmlFor="studio-series-title">
            <span>{t('studio.editor.series_title_label')}</span>
          </label>
          <input
            id="studio-series-title"
            type="text"
            value={form.title}
            onChange={(e) => patchForm({ title: e.target.value })}
            placeholder={t('studio.editor.series_title_placeholder')}
            className={INPUT_CLASS}
          />
        </div>

        <div className="mb-2">
          <label className={LABEL_CLASS} htmlFor="studio-series-synopsis">
            <span>{t('studio.editor.synopsis_label')}</span>
          </label>
          <textarea
            id="studio-series-synopsis"
            value={form.synopsis}
            onChange={(e) => patchForm({ synopsis: e.target.value })}
            placeholder={t('studio.editor.synopsis_placeholder')}
            rows={3}
            className={INPUT_CLASS + ' resize-none leading-relaxed'}
          />
        </div>

        {/* 장르 다중 선택 */}
        <div className="mb-2">
          <span className={LABEL_CLASS}>{t('studio.editor.genre_label')}</span>
          <div className="flex flex-wrap gap-1.5">
            {Object.values(catalog.genres).map((genre) => {
              const active = form.genreIds.includes(genre.id);
              return (
                <button
                  key={genre.id}
                  type="button"
                  onClick={() => toggleGenre(genre.id)}
                  aria-pressed={active}
                  className={
                    'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ' +
                    (active
                      ? 'border-rose-400/40 bg-rose-500 text-white'
                      : 'border-white/12 bg-white/[0.05] text-white/55 active:bg-white/15')
                  }
                >
                  {t(genre.labelKey)}
                </button>
              );
            })}
          </div>
        </div>

        {/* 9:16 포스터 */}
        <div className="mb-2 flex items-start gap-2.5">
          <div className="min-w-0 flex-1">
            <span className={LABEL_CLASS}>{t('studio.editor.poster_label')}</span>
            <input
              type="text"
              value={form.posterUrl.startsWith('data:') ? '' : form.posterUrl}
              onChange={(e) => patchForm({ posterUrl: e.target.value })}
              placeholder={t('studio.editor.poster_placeholder')}
              className={INPUT_CLASS + ' mb-1.5'}
            />
            <label className={FILE_BUTTON_CLASS}>
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{t('studio.editor.poster_upload')}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePosterFile}
              />
            </label>
          </div>

          <div className="w-[74px] shrink-0">
            <div className="relative aspect-[9/16] overflow-hidden rounded-xl border border-white/10 bg-[#15151d]">
              {form.posterUrl ? (
                <img
                  src={form.posterUrl}
                  alt={form.title}
                  className="absolute inset-0 h-full w-full object-cover object-top"
                />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center">
                  <ImagePlus className="h-5 w-5 text-white/25" />
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 무료 회차 수 */}
        <div>
          <span className={LABEL_CLASS}>{t('studio.editor.free_count_label')}</span>
          <div className="flex items-center gap-1.5">
            {FREE_COUNT_OPTIONS.map((count) => {
              const active = form.freeEpisodeCount === count;
              return (
                <button
                  key={count}
                  type="button"
                  onClick={() => setFreeEpisodeCount(count)}
                  aria-pressed={active}
                  className={
                    'h-8 w-8 rounded-xl border text-[12px] font-bold transition-colors ' +
                    (active
                      ? 'border-rose-400/50 bg-rose-500 text-white'
                      : 'border-white/10 bg-white/[0.05] text-white/55 active:bg-white/15')
                  }
                >
                  {count}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2) 회차 목록 */}
      <section className="mt-3">
        <h3 className="mb-2 px-0.5 text-[12px] font-bold text-white/85">
          {t('studio.editor.episodes_title', { count: form.episodes.length })}
        </h3>

        <div className="space-y-2">
          {form.episodes.map((ep, idx) => {
            const isPaid = idx + 1 > form.freeEpisodeCount;
            const hasLocalVideo = ep.videoUrl.startsWith('blob:') || ep.videoUrl.startsWith('data:');
            const canRemove = form.episodes.length > 1;
            return (
              <article key={idx} className="rounded-2xl border border-white/8 bg-[#101018] p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="rounded-full border border-white/12 bg-white/[0.07] px-2 py-0.5 text-[10px] font-bold text-white/70">
                    {`EP ${idx + 1}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeEpisode(idx)}
                    disabled={!canRemove}
                    className={
                      'flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ' +
                      (canRemove
                        ? 'border-white/12 bg-white/[0.06] text-white/60 active:bg-rose-500/25 active:text-rose-200'
                        : 'cursor-not-allowed border-white/8 bg-white/[0.03] text-white/20')
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <input
                  type="text"
                  value={ep.title}
                  onChange={(e) => handleTitleChange(idx, e.target.value)}
                  placeholder={t('studio.editor.ep_title_placeholder')}
                  className={INPUT_CLASS + ' mb-1.5'}
                />

                <div className="mb-1.5 flex items-start gap-1.5">
                  <input
                    type="text"
                    value={ep.videoUrl.startsWith('blob:') ? '' : ep.videoUrl}
                    onChange={(e) => updateEpisode(idx, { videoUrl: e.target.value })}
                    placeholder={t('studio.editor.ep_video_placeholder')}
                    className={INPUT_CLASS}
                  />
                  <label className={FILE_BUTTON_CLASS + ' shrink-0 whitespace-nowrap'}>
                    <Film className="h-3.5 w-3.5" />
                    <span>{t('studio.editor.ep_video_upload')}</span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm"
                      className="hidden"
                      onChange={(e) => handleEpisodeVideoFile(idx, e)}
                    />
                  </label>
                </div>

                {hasLocalVideo ? (
                  <video
                    src={ep.videoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="mb-1.5 max-h-[180px] w-full rounded-xl border border-white/10 bg-black object-contain"
                  />
                ) : null}

                <input
                  type="text"
                  value={subtitleText(ep.subtitles)}
                  onChange={(e) => handleSubtitleChange(idx, e.target.value, ep.durationSec)}
                  placeholder={t('studio.editor.ep_subtitle_placeholder')}
                  className={INPUT_CLASS + ' mb-1.5'}
                />

                <div className={isPaid ? 'grid grid-cols-2 gap-1.5' : 'grid grid-cols-1'}>
                  <div>
                    <span className={LABEL_CLASS}>{t('studio.editor.ep_duration_label')}</span>
                    <input
                      type="number"
                      min={5}
                      step={1}
                      value={ep.durationSec}
                      onChange={(e) => handleDurationChange(idx, e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  {isPaid ? (
                    <div>
                      <span className={LABEL_CLASS}>{t('studio.editor.ep_cost_label')}</span>
                      <input
                        type="number"
                        min={MIN_PAID_COST}
                        step={5}
                        value={ep.unlockCostCoins}
                        onChange={(e) => {
                          const parsed = Number(e.target.value);
                          updateEpisode(idx, {
                            unlockCostCoins: Number.isFinite(parsed)
                              ? Math.max(MIN_PAID_COST, Math.floor(parsed))
                              : DEFAULT_PAID_COST,
                          });
                        }}
                        className={INPUT_CLASS}
                      />
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>

        <button
          type="button"
          onClick={addEpisode}
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 bg-white/[0.03] py-2.5 text-[12px] font-semibold text-white/70 transition-colors active:bg-white/10"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t('studio.editor.add_episode')}</span>
        </button>
      </section>

      {/* 4) 하단 액션 바 */}
      <div className="sticky bottom-0 -mx-4 mt-4 border-t border-white/10 bg-[#0c0c12]/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => runAction('save')}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.06] py-2.5 text-[12px] font-semibold text-white/85 transition-colors active:bg-white/15"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{t('studio.editor.save_draft')}</span>
          </button>
          <button
            type="button"
            onClick={() => runAction('submit')}
            className="flex flex-[1.5] items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2.5 text-[12px] font-bold text-white shadow-lg shadow-rose-950/40 transition-colors active:bg-rose-700"
          >
            <Send className="h-3.5 w-3.5" />
            <span className="truncate">{submitLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
