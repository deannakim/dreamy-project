// StudioShell — Dreamy Studio 콘솔 프레임: 역할 전환 테스트 바 · viewer 잠금 가드 · 역할별 탭 바
// 역할 판정은 계약 함수 resolveStudioRole(activeActorEmail, members) 하나만 신뢰한다.
import type { ReactNode } from 'react';
import { ArrowLeft, Clapperboard, Lock, Shield, Users } from 'lucide-react';
import { resolveStudioRole } from '@/contracts/studioRules';
import type { StudioRole, StudioTab } from '@/contracts/studioSchema';
import { t } from '@/core/data/catalogLoader';
import { ToastBanner } from '@/core/ui/ToastBanner';
import { useStudioStore } from '@/store/useStudioStore';

const GUEST_TEST_EMAIL = 'guest@viewer.local';

interface StudioShellProps {
  onExitStudio: () => void;
  children: ReactNode;
}

const ROLE_BADGE_CLASS: Record<StudioRole, string> = {
  admin: 'border-rose-400/30 bg-rose-500/15 text-rose-200',
  creator: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
  viewer: 'border-white/15 bg-white/[0.06] text-white/55',
};

const ROLE_LABEL_KEY: Record<StudioRole, string> = {
  admin: 'studio.role_admin',
  creator: 'studio.role_creator',
  viewer: 'studio.role_viewer',
};

export function StudioShell({ onExitStudio, children }: StudioShellProps) {
  const activeActorEmail = useStudioStore((s) => s.activeActorEmail);
  const members = useStudioStore((s) => s.members);
  const activeStudioTab = useStudioStore((s) => s.activeStudioTab);
  const setActiveStudioTab = useStudioStore((s) => s.setActiveStudioTab);
  const setActiveActorEmail = useStudioStore((s) => s.setActiveActorEmail);

  const role = resolveStudioRole(activeActorEmail, members);
  const actorInList = members.some((m) => m.email === activeActorEmail);
  const showActorEcho = !actorInList && activeActorEmail !== GUEST_TEST_EMAIL;

  const visibleTabs: StudioTab[] =
    role === 'admin'
      ? ['creator', 'editor', 'admin']
      : role === 'creator'
        ? ['creator', 'editor']
        : [];

  return (
    <div className="min-h-screen bg-[#050507] text-white flex justify-center sm:p-6">
      <div className="w-full max-w-[540px] min-h-[100dvh] sm:min-h-0 sm:h-[min(860px,95dvh)] bg-[#0c0c12] sm:rounded-3xl sm:border sm:border-white/10 overflow-hidden relative flex flex-col">
        {/* 상단 헤더 */}
        <header className="shrink-0 border-b border-white/8 px-4 pt-4 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06]">
                <Clapperboard className="h-4 w-4 text-rose-400" />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-[17px] leading-tight font-bold tracking-tight">
                  {t('studio.title')}
                </h1>
                <p className="mt-0.5 text-[11px] leading-snug text-white/40">{t('studio.subtitle')}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onExitStudio}
              className="flex shrink-0 items-center gap-1 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-white/80 transition-colors active:bg-white/15"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>{t('studio.back_to_app')}</span>
            </button>
          </div>

          {/* 역할 전환 테스트 바 */}
          <div className="mt-3 flex items-center gap-2 rounded-2xl border border-white/8 bg-white/[0.03] px-2.5 py-2">
            <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold text-white/40">
              <Users className="h-3 w-3" />
              <span>{t('studio.actor_switcher_label')}</span>
            </span>

            <select
              value={activeActorEmail}
              onChange={(e) => setActiveActorEmail(e.target.value)}
              aria-label={t('studio.actor_switcher_label')}
              className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#15151d] px-2 py-1 text-[11px] font-medium text-white/85 outline-none focus:border-rose-400/50"
            >
              {members.map((member) => (
                <option key={member.email} value={member.email}>
                  {member.displayName} · {member.email}
                </option>
              ))}
              <option value={GUEST_TEST_EMAIL}>{GUEST_TEST_EMAIL}</option>
              {showActorEcho ? <option value={activeActorEmail}>{activeActorEmail}</option> : null}
            </select>

            <span
              className={
                'flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-bold whitespace-nowrap ' +
                ROLE_BADGE_CLASS[role]
              }
            >
              <Shield className="h-3 w-3" />
              <span>{t(ROLE_LABEL_KEY[role])}</span>
            </span>
          </div>
        </header>

        {/* 본문 영역 — viewer는 children 대신 중앙 잠금 카드만 */}
        <div className="relative flex min-h-0 flex-1 flex-col">
          {role === 'viewer' ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <div className="w-full max-w-[340px] rounded-3xl border border-white/10 bg-white/[0.04] px-5 py-8 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05]">
                  <Lock className="h-6 w-6 text-white/45" />
                </span>
                <h2 className="mt-4 text-[14px] leading-snug font-bold text-white">
                  {t('studio.guest_blocked_title')}
                </h2>
                <p className="mt-2 text-[11px] leading-relaxed text-white/45">
                  {t('studio.guest_blocked_desc')}
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* 역할별 탭 바 */}
              <nav className="shrink-0 border-b border-white/8 px-3">
                <div className="flex items-center gap-1">
                  {visibleTabs.map((tab) => {
                    const active = activeStudioTab === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setActiveStudioTab(tab)}
                        aria-current={active ? 'page' : undefined}
                        className={
                          'relative flex-1 py-2.5 text-[12px] font-semibold transition-colors ' +
                          (active ? 'text-white' : 'text-white/40 hover:text-white/65')
                        }
                      >
                        <span>{t('studio.tab.' + tab)}</span>
                        <span
                          className={
                            'absolute inset-x-2 -bottom-px h-[2px] rounded-full transition-colors ' +
                            (active ? 'bg-rose-500' : 'bg-transparent')
                          }
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </nav>

              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4">{children}</div>
            </>
          )}

          <ToastBanner />
        </div>
      </div>
    </div>
  );
}
