/// <reference types="vite/client" />
// AuthAccountSheet — MOD_AUTH: 로그인 / 계정 관리 / 회원 탈퇴
// 인증 상태 전이는 스토어 액션에만 맡기고, 화면은 상태 표시와 2단계 탈퇴 확인만 담당한다.
//
// 위 reference 지시자는 이 파일의 UI와 무관한 빌드 보정용이다. tsconfig에 vite-env.d.ts가 없어
// ImportMeta.env 타입이 비고, 잠금 파일 src/services/backend.ts가 TS2339로 실패한다. 잠금 파일을
// 수정하지 않기 위해 새 파일을 만들지 않고 여기서 ambient 타입만 보강했다. Orca가
// src/vite-env.d.ts(/// <reference types="vite/client" />)를 추가하면 이 줄은 삭제해도 된다.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Cloud, LogOut, Mail, ShieldCheck, Smartphone, Trash2, User } from 'lucide-react';
import { t } from '@/core/data/catalogLoader';
import { BottomSheet } from '@/core/ui/BottomSheet';
import { useDreamyStore } from '@/store/useDreamyStore';

export function AuthAccountSheet() {
  const [email, setEmail] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const activeModal = useDreamyStore((s) => s.activeModal);
  const authUser = useDreamyStore((s) => s.authUser);
  const isAuthLoading = useDreamyStore((s) => s.isAuthLoading);
  const isCloudConnected = useDreamyStore((s) => s.isCloudConnected);
  const closeModal = useDreamyStore((s) => s.closeModal);
  const signInWithProvider = useDreamyStore((s) => s.signInWithProvider);
  const signInWithEmail = useDreamyStore((s) => s.signInWithEmail);
  const signOut = useDreamyStore((s) => s.signOut);
  const deleteAccount = useDreamyStore((s) => s.deleteAccount);

  const isOpen = activeModal === 'MOD_AUTH';

  // 시트가 닫히거나 로그인 상태가 바뀌면 탈퇴 확인 단계를 초기화한다.
  useEffect(() => {
    if (!isOpen) {
      setConfirmDelete(false);
      setEmail('');
    }
  }, [isOpen]);

  const handleEmailSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = email.trim();
    if (trimmed.length === 0) return;
    const ok = await signInWithEmail(trimmed);
    if (ok) {
      setEmail('');
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      title={t('auth.sheet_title')}
      onClose={closeModal}
      maxHeightClass="max-h-[85%]"
    >
      {/* 동기화 모드 배지 */}
      <div
        role="status"
        className={[
          'flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 w-fit',
          isCloudConnected
            ? 'border-emerald-300/25 bg-emerald-300/10 text-emerald-200'
            : 'border-white/12 bg-white/[0.05] text-white/55',
        ].join(' ')}
      >
        {isCloudConnected ? (
          <Cloud className="h-3.5 w-3.5" strokeWidth={2.3} />
        ) : (
          <Smartphone className="h-3.5 w-3.5" strokeWidth={2.3} />
        )}
        <span className="text-[11px] font-semibold leading-none">
          {isCloudConnected ? t('auth.cloud_connected') : t('auth.local_mode')}
        </span>
      </div>

      {!authUser ? (
        <>
          <p className="mt-3.5 text-[12px] leading-relaxed text-white/55">{t('auth.guest_desc')}</p>

          {/* Apple 로그인 */}
          <button
            type="button"
            onClick={() => {
              void signInWithProvider('apple');
            }}
            disabled={isAuthLoading}
            className={[
              'mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-3',
              'text-[13.5px] font-bold text-black transition-transform duration-150 outline-none',
              'focus-visible:ring-2 focus-visible:ring-white/70',
              isAuthLoading ? 'cursor-not-allowed opacity-50' : 'active:scale-[0.985] hover:bg-white/90',
            ].join(' ')}
          >
            {t('auth.apple_login')}
          </button>

          {/* Google 로그인 */}
          <button
            type="button"
            onClick={() => {
              void signInWithProvider('google');
            }}
            disabled={isAuthLoading}
            className={[
              'mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border px-4 py-3',
              'text-[13.5px] font-bold transition-transform duration-150 outline-none',
              'focus-visible:ring-2 focus-visible:ring-white/40',
              isAuthLoading
                ? 'cursor-not-allowed border-white/10 bg-white/[0.03] text-white/35'
                : 'border-white/25 bg-[#1b1b24] text-white active:scale-[0.985] hover:border-white/40',
            ].join(' ')}
          >
            {t('auth.google_login')}
          </button>

          {/* 이메일 로그인 */}
          <form onSubmit={handleEmailSubmit} className="mt-2 flex items-center gap-2">
            <div className="relative flex-1">
              <Mail
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/35"
                strokeWidth={2.2}
              />
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                }}
                placeholder={t('auth.email_placeholder')}
                autoComplete="email"
                className={[
                  'w-full rounded-xl border border-white/12 bg-white/[0.05] py-2.5 pl-8 pr-2.5',
                  'text-[12.5px] text-white placeholder:text-white/30',
                  'outline-none focus:border-rose-300/45 focus:bg-white/[0.07]',
                ].join(' ')}
              />
            </div>
            <button
              type="submit"
              disabled={isAuthLoading || email.trim().length === 0}
              className={[
                'shrink-0 rounded-xl px-3 py-2.5 text-[12px] font-bold transition-transform duration-150',
                'outline-none focus-visible:ring-2 focus-visible:ring-rose-300/50',
                isAuthLoading || email.trim().length === 0
                  ? 'cursor-not-allowed bg-white/8 text-white/35'
                  : 'bg-rose-500 text-white active:scale-[0.985]',
              ].join(' ')}
            >
              {t('auth.email_submit')}
            </button>
          </form>
        </>
      ) : (
        <>
          {/* 프로필 카드 */}
          <div className="mt-3.5 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-3">
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-500/20 text-rose-200"
            >
              <User className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-bold leading-tight text-white">
                {authUser.displayName}
              </p>
              {authUser.email ? (
                <p className="mt-0.5 truncate text-[11.5px] leading-tight text-white/45">
                  {authUser.email}
                </p>
              ) : null}
            </div>
            <span className="shrink-0 rounded-full bg-white/10 px-2 py-1 text-[9.5px] font-extrabold uppercase leading-none tracking-wide text-white/65">
              {authUser.provider}
            </span>
          </div>

          {/* 로그아웃 */}
          <button
            type="button"
            onClick={() => {
              void signOut();
            }}
            disabled={isAuthLoading}
            className={[
              'mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5',
              'text-[12.5px] font-semibold transition-transform duration-150 outline-none',
              'focus-visible:ring-2 focus-visible:ring-white/30',
              isAuthLoading
                ? 'cursor-not-allowed border-white/10 bg-white/[0.03] text-white/35'
                : 'border-white/15 bg-white/[0.05] text-white/80 active:scale-[0.985]',
            ].join(' ')}
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={2.4} />
            {t('auth.sign_out')}
          </button>

          {/* 계정 삭제 (스토어 필수 2단계) */}
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(true);
              }}
              disabled={isAuthLoading}
              className={[
                'mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5',
                'text-[12px] font-semibold transition-transform duration-150 outline-none',
                'focus-visible:ring-2 focus-visible:ring-rose-300/40',
                isAuthLoading
                  ? 'cursor-not-allowed bg-transparent text-white/25'
                  : 'bg-transparent text-rose-300/80 active:scale-[0.985] hover:text-rose-200',
              ].join(' ')}
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={2.3} />
              {t('auth.delete_account')}
            </button>
          ) : (
            <div
              role="alertdialog"
              aria-label={t('auth.delete_account')}
              className="mt-3 rounded-2xl border border-rose-400/40 bg-rose-500/10 px-3.5 py-3"
            >
              <div className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" strokeWidth={2.3} />
                <p className="text-[11.5px] leading-relaxed text-rose-100/90">
                  {t('auth.delete_confirm_prompt')}
                </p>
              </div>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(false);
                  }}
                  disabled={isAuthLoading}
                  className={[
                    'flex-1 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2.5',
                    'text-[12px] font-bold text-white/80 transition-transform duration-150',
                    'outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.985]',
                  ].join(' ')}
                >
                  {t('auth.cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void deleteAccount();
                  }}
                  disabled={isAuthLoading}
                  className={[
                    'flex-1 rounded-xl px-3 py-2.5 text-[12px] font-bold text-white',
                    'transition-transform duration-150 outline-none',
                    'focus-visible:ring-2 focus-visible:ring-rose-200/60',
                    isAuthLoading
                      ? 'cursor-not-allowed bg-rose-500/40'
                      : 'bg-rose-600 active:scale-[0.985] hover:bg-rose-500',
                  ].join(' ')}
                >
                  {t('auth.delete_confirm_cta')}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* 법적 고지 링크 */}
      <div className="mt-5 flex items-center justify-center gap-2.5 border-t border-white/8 pt-4">
        <a
          href="./privacy.html"
          target="_blank"
          rel="noreferrer"
          className="text-[11px] font-medium text-white/45 underline-offset-2 hover:text-white/75 hover:underline"
        >
          {t('legal.privacy')}
        </a>
        <span aria-hidden="true" className="h-3 w-px bg-white/15" />
        <a
          href="./terms.html"
          target="_blank"
          rel="noreferrer"
          className="text-[11px] font-medium text-white/45 underline-offset-2 hover:text-white/75 hover:underline"
        >
          {t('legal.terms')}
        </a>
      </div>
    </BottomSheet>
  );
}
