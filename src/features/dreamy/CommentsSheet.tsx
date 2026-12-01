// CommentsSheet — MOD_COMMENTS: 회차 댓글 목록 + 작성 폼
// 목록은 계약 함수 getEpisodeComments 하나로만 조립하고, 저장 성공 여부는 addComment 반환값으로 판단한다.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import type { CommentItem, Episode } from '@/contracts/schema';
import { MAX_COMMENT_LENGTH } from '@/contracts/stateMachine';
import { getEpisodeComments } from '@/contracts/rules';
import { catalog, t } from '@/core/data/catalogLoader';
import { BottomSheet } from '@/core/ui/BottomSheet';
import { useDreamyStore } from '@/store/useDreamyStore';

function getInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 1) : '?';
}

interface CommentRowProps {
  comment: CommentItem;
}

function CommentRow({ comment }: CommentRowProps) {
  return (
    <li className="flex items-start gap-2.5 py-2.5">
      <span
        aria-hidden="true"
        className={[
          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
          'text-[11px] font-bold',
          comment.isUserAuthored
            ? 'bg-rose-500/25 text-rose-200'
            : 'bg-white/10 text-white/65',
        ].join(' ')}
      >
        {getInitial(comment.authorName)}
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] font-semibold leading-none text-white/55">
          {comment.authorName}
        </p>
        <p className="mt-1.5 text-[12.5px] leading-relaxed break-words text-white/90">
          {comment.body}
        </p>
      </div>
    </li>
  );
}

export function CommentsSheet() {
  const [body, setBody] = useState('');

  const activeModal = useDreamyStore((s) => s.activeModal);
  const activeFeedIndex = useDreamyStore((s) => s.activeFeedIndex);
  const modalContextEpisodeId = useDreamyStore((s) => s.modalContextEpisodeId);
  const player = useDreamyStore((s) => s.player);
  const userCommentsByEpisodeId = useDreamyStore((s) => s.userCommentsByEpisodeId);
  const closeModal = useDreamyStore((s) => s.closeModal);
  const addComment = useDreamyStore((s) => s.addComment);

  const isOpen = activeModal === 'MOD_COMMENTS';

  const feedSeriesId = catalog.feedSeriesOrder[activeFeedIndex];
  const episodeId =
    modalContextEpisodeId ??
    player.episodeId ??
    (feedSeriesId ? catalog.seriesById[feedSeriesId]?.episodeIds[0] : null) ??
    null;
  const episode: Episode | undefined = episodeId ? catalog.episodesById[episodeId] : undefined;

  const comments: CommentItem[] = episode
    ? getEpisodeComments(episode, catalog, userCommentsByEpisodeId)
    : [];

  const canSubmit = body.trim().length > 0;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!episode || !canSubmit) return;
    const isAdded = addComment(episode.id, body);
    if (isAdded) {
      setBody('');
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen && Boolean(episode)}
      title={t('comments.sheet_title', { count: comments.length })}
      onClose={closeModal}
      maxHeightClass="max-h-[86%]"
    >
      {episode ? (
        <>
          {/* 댓글 목록 */}
          {comments.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
              <MessageCircle className="h-6 w-6 text-white/25" strokeWidth={1.8} />
              <p className="text-[12px] font-medium text-white/40">{t('comments.empty')}</p>
            </div>
          ) : (
            <ul className="divide-y divide-white/6">
              {comments.map((comment) => (
                <CommentRow key={comment.id} comment={comment} />
              ))}
            </ul>
          )}

          {/* 작성 폼 */}
          <form onSubmit={handleSubmit} className="sticky bottom-0 -mx-5 mt-2 bg-[#14141c] px-5 pt-3 pb-1">
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 focus-within:border-white/30">
              <input
                value={body}
                onChange={(event) => {
                  setBody(event.target.value);
                }}
                maxLength={MAX_COMMENT_LENGTH}
                placeholder={t('comments.placeholder')}
                aria-label={t('comments.placeholder')}
                className="min-w-0 flex-1 bg-transparent text-[12.5px] text-white placeholder:text-white/35 outline-none"
              />
              <span className="shrink-0 text-[10px] font-medium tabular-nums text-white/35">
                {`${body.length}/${MAX_COMMENT_LENGTH}`}
              </span>
            </div>

            <button
              type="submit"
              disabled={!canSubmit}
              className={[
                'mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5',
                'text-[12.5px] font-bold transition-transform duration-150 active:scale-[0.98]',
                'outline-none focus-visible:ring-2 focus-visible:ring-rose-300/60',
                canSubmit
                  ? 'bg-rose-500 text-white'
                  : 'cursor-not-allowed bg-white/8 text-white/35',
              ].join(' ')}
            >
              <Send className="h-3.5 w-3.5" strokeWidth={2.4} />
              {t('comments.submit')}
            </button>
          </form>
        </>
      ) : null}
    </BottomSheet>
  );
}
