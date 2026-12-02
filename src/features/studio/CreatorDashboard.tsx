// CreatorDashboard — 내 작품 목록: 관리자=전체 · 지정 크리에이터=본인 작품만(이메일 정규화 비교) · 최신 수정순
// 상태 배지 문구는 studio.status.<status> 키에서만 가져온다.
import type { LucideIcon } from 'lucide-react';
import { CheckCircle2, Clock, Edit3, FileEdit, Play, Plus, XCircle } from 'lucide-react';
import { normalizeEmail, resolveStudioRole } from '@/contracts/studioRules';
import type { StudioSeriesSubmission, SubmissionStatus } from '@/contracts/studioSchema';
import { t } from '@/core/data/catalogLoader';
import { useStudioStore } from '@/store/useStudioStore';

interface CreatorDashboardProps {
  onWatchLive: (seriesId: string) => void;
}

const STATUS_BADGE: Record<SubmissionStatus, { className: string; Icon: LucideIcon }> = {
  draft: { className: 'border-white/12 bg-white/[0.07] text-white/60', Icon: FileEdit },
  pending_review: { className: 'border-amber-400/25 bg-amber-500/15 text-amber-300', Icon: Clock },
  published: { className: 'border-emerald-400/25 bg-emerald-500/15 text-emerald-300', Icon: CheckCircle2 },
  rejected: { className: 'border-rose-400/25 bg-rose-500/15 text-rose-300', Icon: XCircle },
};

function SeriesCard({
  submission,
  onEdit,
  onWatchLive,
}: {
  submission: StudioSeriesSubmission;
  onEdit: (seriesId: string) => void;
  onWatchLive: (seriesId: string) => void;
}) {
  const badge = STATUS_BADGE[submission.status];
  const BadgeIcon = badge.Icon;
  const isPublished = submission.status === 'published';

  return (
    <article className="overflow-hidden rounded-2xl border border-white/8 bg-white/[0.04]">
      <div className="flex items-stretch gap-3 p-2.5">
        {/* 포스터 썸네일 */}
        <div className="relative w-[64px] shrink-0 overflow-hidden rounded-xl bg-[#15151d]">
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
          <div className="relative aspect-[3/4]" aria-hidden="true" />
        </div>

        {/* 정보 */}
        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
          <div className="min-w-0">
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

            <p className="mt-1 text-[11px] font-medium text-white/45">
              {t('discover.episodes_count', { total: submission.episodes.length })}
            </p>

            {submission.status === 'rejected' && submission.reviewNote ? (
              <p className="mt-1.5 rounded-lg border border-rose-400/20 bg-rose-500/10 px-2 py-1 text-[10px] leading-relaxed text-rose-200">
                {t('studio.dashboard.review_note', { note: submission.reviewNote })}
              </p>
            ) : null}
          </div>

          <div className="mt-2">
            {isPublished ? (
              <button
                type="button"
                onClick={() => onWatchLive(submission.id)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-rose-600 py-1.5 text-[11px] font-semibold text-white transition-colors active:bg-rose-700"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>{t('studio.dashboard.watch_live')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onEdit(submission.id)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/10 py-1.5 text-[11px] font-semibold text-white transition-colors active:bg-white/20"
              >
                <Edit3 className="h-3 w-3" />
                <span>{t('studio.dashboard.edit_cta')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export function CreatorDashboard({ onWatchLive }: CreatorDashboardProps) {
  const activeActorEmail = useStudioStore((s) => s.activeActorEmail);
  const members = useStudioStore((s) => s.members);
  const submissionsById = useStudioStore((s) => s.submissionsById);
  const startNewDraft = useStudioStore((s) => s.startNewDraft);
  const openDraftEditor = useStudioStore((s) => s.openDraftEditor);

  const role = resolveStudioRole(activeActorEmail, members);
  const actorEmail = normalizeEmail(activeActorEmail);

  const works = Object.values(submissionsById)
    .filter((sub) =>
      role === 'admin' ? true : normalizeEmail(sub.creatorEmail) === actorEmail,
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div className="flex flex-col gap-3">
      {/* 상단 CTA */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-bold text-white/85">{t('studio.tab.creator')}</h2>
        <button
          type="button"
          onClick={startNewDraft}
          className="flex shrink-0 items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white transition-colors active:bg-rose-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t('studio.dashboard.new_cta')}</span>
        </button>
      </div>

      {works.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-5 py-10 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04]">
            <FileEdit className="h-5 w-5 text-white/35" />
          </span>
          <p className="mt-3 text-[11.5px] leading-relaxed text-white/45">
            {t('studio.dashboard.empty')}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {works.map((sub) => (
            <SeriesCard
              key={sub.id}
              submission={sub}
              onEdit={openDraftEditor}
              onWatchLive={onWatchLive}
            />
          ))}
        </div>
      )}
    </div>
  );
}
