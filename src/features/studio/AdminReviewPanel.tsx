// AdminReviewPanel — 관리자 승인 콘솔: 지정 크리에이터 화이트리스트 관리 · 심사 대기/게시 작품 심사
// 권한 판정은 계약 함수 resolveStudioRole(activeActorEmail, members) 하나만 신뢰한다.
// 문구는 uiStrings.json 의 studio.* 키에서만 가져온다(하드코딩 금지).
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  CheckCircle2,
  EyeOff,
  FileEdit,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { resolveStudioRole } from '@/contracts/studioRules';
import type { StudioSeriesSubmission, SubmissionStatus } from '@/contracts/studioSchema';
import { t } from '@/core/data/catalogLoader';
import { useStudioStore } from '@/store/useStudioStore';

interface AdminReviewPanelProps {
  onWatchLive: (seriesId: string) => void;
}

// 심사 대기 최상단 → 게시 → 반려 → 임시저장 (동일 상태 내 최신 수정순)
const REVIEW_ORDER: Record<SubmissionStatus, number> = {
  pending_review: 0,
  published: 1,
  rejected: 2,
  draft: 3,
};

const STATUS_BADGE: Record<SubmissionStatus, { className: string; Icon: LucideIcon }> = {
  draft: { className: 'border-white/12 bg-white/[0.07] text-white/60', Icon: FileEdit },
  pending_review: { className: 'border-amber-400/25 bg-amber-500/15 text-amber-300', Icon: Sparkles },
  published: { className: 'border-emerald-400/25 bg-emerald-500/15 text-emerald-300', Icon: CheckCircle2 },
  rejected: { className: 'border-rose-400/25 bg-rose-500/15 text-rose-300', Icon: XCircle },
};

function initialsOf(label: string): string {
  const trimmed = label.trim();
  if (trimmed.length === 0) return '·';
  return trimmed.slice(0, 1).toUpperCase();
}

function ReviewCard({
  submission,
  canAct,
  rejectNote,
  onChangeRejectNote,
  onApprove,
  onReject,
  onUnpublish,
  onWatchLive,
}: {
  submission: StudioSeriesSubmission;
  canAct: boolean;
  rejectNote: string;
  onChangeRejectNote: (seriesId: string, value: string) => void;
  onApprove: (seriesId: string) => void;
  onReject: (seriesId: string, note: string) => void;
  onUnpublish: (seriesId: string) => void;
  onWatchLive: (seriesId: string) => void;
}) {
  const badge = STATUS_BADGE[submission.status];
  const BadgeIcon = badge.Icon;
  const isPublished = submission.status === 'published';

  return (
    <article className="overflow-hidden rounded-2xl border border-white/8 bg-white/[0.04]">
      <div className="flex items-stretch gap-3 p-2.5">
        {/* 9:16 포스터 썸네일 */}
        <div className="relative w-[58px] shrink-0 overflow-hidden rounded-xl bg-[#15151d]">
          <div
            className="absolute inset-0"
            style={{ backgroundImage: submission.posterGradient }}
            aria-hidden="true"
          />
          {submission.posterUrl ? (
            <img
              src={submission.posterUrl}
              alt={submission.title}
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover object-top"
            />
          ) : null}
          <div className="relative aspect-[9/16]" aria-hidden="true" />
        </div>

        {/* 정보 */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 text-[13px] leading-snug font-semibold text-white">
              {submission.title || t('studio.dashboard.new_cta')}
            </h3>
            <span
              className={
                'flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-bold whitespace-nowrap ' +
                badge.className
              }
            >
              <BadgeIcon className="h-2.5 w-2.5" />
              <span>{t('studio.status.' + submission.status)}</span>
            </span>
          </div>

          <p className="mt-1 truncate text-[10.5px] font-medium text-white/40">
            {submission.creatorEmail}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-white/45">
            {t('discover.episodes_count', { total: submission.episodes.length })}
          </p>

          {submission.status === 'rejected' && submission.reviewNote ? (
            <p className="mt-1.5 rounded-lg border border-rose-400/20 bg-rose-500/10 px-2 py-1 text-[10px] leading-relaxed text-rose-200">
              {t('studio.dashboard.review_note', { note: submission.reviewNote })}
            </p>
          ) : null}
        </div>
      </div>

      {/* 심사 액션 */}
      {isPublished ? (
        <div className="flex items-center gap-2 border-t border-white/8 px-2.5 py-2">
          <button
            type="button"
            onClick={() => onWatchLive(submission.id)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/10 py-1.5 text-[11px] font-semibold text-white transition-colors active:bg-white/20"
          >
            <Play className="h-3 w-3 fill-current" />
            <span>{t('studio.dashboard.watch_live')}</span>
          </button>
          <button
            type="button"
            onClick={() => onUnpublish(submission.id)}
            disabled={!canAct}
            className="flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-transparent px-2.5 py-1.5 text-[11px] font-semibold text-white/70 transition-colors active:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <EyeOff className="h-3 w-3" />
            <span>{t('studio.admin.unpublish_cta')}</span>
          </button>
        </div>
      ) : (
        <div className="border-t border-white/8 px-2.5 py-2">
          <input
            type="text"
            value={rejectNote}
            onChange={(event) => onChangeRejectNote(submission.id, event.target.value)}
            placeholder={t('studio.admin.reject_placeholder')}
            aria-label={t('studio.admin.reject_placeholder')}
            className="w-full rounded-lg border border-white/10 bg-[#15151d] px-2 py-1.5 text-[11px] font-medium text-white/85 outline-none placeholder:text-white/30 focus:border-rose-400/50"
          />
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onApprove(submission.id)}
              disabled={!canAct}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-rose-500 py-1.5 text-[11px] font-bold text-white transition-opacity active:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{t('studio.admin.approve_cta')}</span>
            </button>
            <button
              type="button"
              onClick={() => onReject(submission.id, rejectNote)}
              disabled={!canAct}
              className="flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/12 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 transition-colors active:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>{t('studio.admin.reject_cta')}</span>
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export function AdminReviewPanel({ onWatchLive }: AdminReviewPanelProps) {
  const activeActorEmail = useStudioStore((s) => s.activeActorEmail);
  const members = useStudioStore((s) => s.members);
  const submissionsById = useStudioStore((s) => s.submissionsById);
  const addCreatorMember = useStudioStore((s) => s.addCreatorMember);
  const removeCreatorMember = useStudioStore((s) => s.removeCreatorMember);
  const toggleCreatorAutoPublish = useStudioStore((s) => s.toggleCreatorAutoPublish);
  const approveSubmission = useStudioStore((s) => s.approveSubmission);
  const rejectSubmission = useStudioStore((s) => s.rejectSubmission);
  const unpublishSubmission = useStudioStore((s) => s.unpublishSubmission);

  const role = resolveStudioRole(activeActorEmail, members);
  const canAct = role === 'admin';

  const [emailInput, setEmailInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});

  const reviewItems = useMemo(
    () =>
      Object.values(submissionsById).sort(
        (a, b) => REVIEW_ORDER[a.status] - REVIEW_ORDER[b.status] || b.updatedAt - a.updatedAt,
      ),
    [submissionsById],
  );

  const pendingCount = reviewItems.filter((item) => item.status === 'pending_review').length;
  const creatorCount = members.filter((member) => member.role === 'creator').length;

  const handleAddSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canAct) return;
    const added = addCreatorMember(emailInput, nameInput);
    if (added) {
      setEmailInput('');
      setNameInput('');
    }
  };

  const handleChangeRejectNote = (seriesId: string, value: string) => {
    setRejectNotes((prev) => ({ ...prev, [seriesId]: value }));
  };

  const handleApprove = (seriesId: string) => {
    const approved = approveSubmission(seriesId);
    if (approved) {
      setRejectNotes((prev) => {
        const next = { ...prev };
        delete next[seriesId];
        return next;
      });
    }
  };

  const handleReject = (seriesId: string, note: string) => {
    const rejected = rejectSubmission(seriesId, note);
    if (rejected) {
      setRejectNotes((prev) => ({ ...prev, [seriesId]: '' }));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 관리자 요약 */}
      <div className="flex items-center gap-2.5 rounded-2xl border border-rose-400/20 bg-gradient-to-br from-[#1b1020] via-[#12101c] to-[#0c0c12] px-3 py-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-rose-400/25 bg-rose-500/15">
          <ShieldCheck className="h-4 w-4 text-rose-300" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] leading-snug font-bold text-white">
            {t('studio.admin.review_queue_title', { count: pendingCount })}
          </p>
          <p className="mt-0.5 truncate text-[10.5px] font-medium text-white/40">
            {t('studio.admin.whitelist_title', { count: creatorCount })}
          </p>
        </div>
      </div>

      {/* 1) 지정 크리에이터 화이트리스트 */}
      <section>
        <h2 className="mb-2 flex items-center gap-1.5 text-[13px] font-bold tracking-tight text-white">
          <UserPlus className="h-3.5 w-3.5 text-rose-300" />
          <span>{t('studio.admin.whitelist_title', { count: members.length })}</span>
        </h2>

        <form
          onSubmit={handleAddSubmit}
          className="rounded-2xl border border-white/8 bg-white/[0.04] p-2.5"
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="email"
              value={emailInput}
              onChange={(event) => setEmailInput(event.target.value)}
              placeholder={t('studio.admin.email_placeholder')}
              aria-label={t('studio.admin.email_placeholder')}
              className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#15151d] px-2 py-1.5 text-[11px] font-medium text-white/85 outline-none placeholder:text-white/30 focus:border-rose-400/50"
            />
            <input
              type="text"
              value={nameInput}
              onChange={(event) => setNameInput(event.target.value)}
              placeholder={t('studio.admin.name_placeholder')}
              aria-label={t('studio.admin.name_placeholder')}
              className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#15151d] px-2 py-1.5 text-[11px] font-medium text-white/85 outline-none placeholder:text-white/30 focus:border-rose-400/50"
            />
            <button
              type="submit"
              disabled={!canAct || emailInput.trim().length === 0}
              className="flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-[11px] font-bold text-white transition-colors active:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{t('studio.admin.add_creator')}</span>
            </button>
          </div>
        </form>

        <div className="mt-2 flex flex-col gap-2">
          {members.map((member) => {
            const isCreator = member.role === 'creator';
            return (
              <div
                key={member.email}
                className="rounded-2xl border border-white/8 bg-white/[0.03] px-2.5 py-2"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/8 text-[10px] font-bold text-white/70"
                    aria-hidden="true"
                  >
                    {initialsOf(member.displayName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] leading-snug font-bold text-white">
                      {member.displayName}
                    </p>
                    <p className="truncate text-[10.5px] font-medium text-white/40">
                      {member.email}
                    </p>
                  </div>
                  <span
                    className={
                      'flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-bold whitespace-nowrap ' +
                      (member.role === 'admin'
                        ? 'border-rose-400/30 bg-rose-500/15 text-rose-200'
                        : 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200')
                    }
                  >
                    {member.role === 'admin' ? (
                      <ShieldCheck className="h-2.5 w-2.5" />
                    ) : (
                      <Sparkles className="h-2.5 w-2.5" />
                    )}
                    <span>
                      {member.role === 'admin' ? t('studio.role_admin') : t('studio.role_creator')}
                    </span>
                  </span>
                </div>

                {isCreator ? (
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleCreatorAutoPublish(member.email)}
                      aria-pressed={member.autoPublish}
                      aria-label={t('studio.admin.auto_publish_label')}
                      className={
                        'flex flex-1 items-center justify-between gap-2 rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition-colors ' +
                        (member.autoPublish
                          ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
                          : 'border-white/12 bg-white/[0.05] text-white/50')
                      }
                    >
                      <span className="truncate">{t('studio.admin.auto_publish_label')}</span>
                      <span
                        className={
                          'relative h-3.5 w-6 shrink-0 rounded-full transition-colors ' +
                          (member.autoPublish ? 'bg-emerald-400' : 'bg-white/20')
                        }
                        aria-hidden="true"
                      >
                        <span
                          className={
                            'absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white transition-all ' +
                            (member.autoPublish ? 'left-[13px]' : 'left-0.5')
                          }
                        />
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCreatorMember(member.email)}
                      disabled={!canAct}
                      className="flex shrink-0 items-center justify-center gap-1 rounded-lg border border-rose-400/30 bg-rose-500/12 px-2 py-1 text-[10.5px] font-bold text-rose-200 transition-colors active:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{t('studio.admin.remove_creator')}</span>
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2) 심사 대기 및 게시 작품 */}
      <section>
        <h2 className="mb-2 flex items-center gap-1.5 text-[13px] font-bold tracking-tight text-white">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
          <span>{t('studio.admin.review_queue_title', { count: reviewItems.length })}</span>
        </h2>

        {reviewItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/12 bg-white/[0.03] px-6 py-7 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/6 text-white/30">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <p className="mt-3 text-xs leading-relaxed font-medium text-white/50">
              {t('studio.admin.review_empty')}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {reviewItems.map((item) => (
              <ReviewCard
                key={item.id}
                submission={item}
                canAct={canAct}
                rejectNote={rejectNotes[item.id] ?? ''}
                onChangeRejectNote={handleChangeRejectNote}
                onApprove={handleApprove}
                onReject={handleReject}
                onUnpublish={unpublishSubmission}
                onWatchLive={onWatchLive}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
