// MobileShell — 모바일 프레임 셸 (본문 + 하단 탭 바 + 오버레이 레이어)
import type { ReactNode } from 'react';
import { Bookmark, Compass, Play } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { TAB_DEFINITIONS } from '@/contracts/stateMachine';
import type { TabDefinition } from '@/contracts/stateMachine';
import { t } from '@/core/data/catalogLoader';
import { useDreamyStore } from '@/store/useDreamyStore';
import { ToastBanner } from '@/core/ui/ToastBanner';

const TAB_ICONS: Record<TabDefinition['iconName'], LucideIcon> = {
  play: Play,
  compass: Compass,
  bookmark: Bookmark,
};

export interface MobileShellProps {
  children: ReactNode;
  overlays?: ReactNode;
}

export function MobileShell({ children, overlays }: MobileShellProps) {
  const activeTab = useDreamyStore((s) => s.activeTab);
  const currentScreen = useDreamyStore((s) => s.currentScreen);
  const switchTab = useDreamyStore((s) => s.switchTab);

  const isPlayerScreen = currentScreen === 'SCR_PLAYER';

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#050507] text-white sm:p-6">
      <div className="w-full max-w-[390px] h-[100dvh] sm:h-[min(844px,96dvh)] bg-[#09090d] sm:rounded-[34px] sm:border sm:border-white/12 sm:shadow-2xl overflow-hidden relative flex flex-col">
        {/* 본문 영역 */}
        <div className="flex-1 min-h-0 relative overflow-hidden">{children}</div>

        {/* 하단 탭 바 — 플레이어 화면에서는 숨김 */}
        {!isPlayerScreen && (
          <nav className="shrink-0 relative z-20 flex items-stretch border-t border-white/10 bg-[#0b0b10] pb-[env(safe-area-inset-bottom)]">
            {TAB_DEFINITIONS.map((tab) => {
              const Icon = TAB_ICONS[tab.iconName];
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={[
                    'relative flex flex-1 flex-col items-center justify-center gap-1 pt-2.5 pb-2 text-[10px] font-medium tracking-tight',
                    'transition-colors duration-150 outline-none focus-visible:bg-white/5',
                    isActive ? 'text-rose-500' : 'text-white/55 hover:text-white/85',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'absolute top-0 left-1/2 h-[2px] w-7 -translate-x-1/2 rounded-full transition-opacity duration-150',
                      isActive ? 'bg-rose-500 opacity-100' : 'opacity-0',
                    ].join(' ')}
                  />
                  <Icon
                    className={[
                      'h-[19px] w-[19px] transition-transform duration-150',
                      isActive ? 'scale-105 drop-shadow-[0_0_10px_rgba(244,63,94,0.45)]' : '',
                    ].join(' ')}
                    strokeWidth={isActive ? 2.2 : 1.8}
                  />
                  <span className={isActive ? 'font-semibold' : 'font-medium'}>{t(tab.labelKey)}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* 오버레이 레이어 — 프레임 내부에 갇힘 */}
        <div className="pointer-events-none absolute inset-0 z-30">{overlays}</div>

        {/* 토스트 */}
        <ToastBanner />
      </div>
    </div>
  );
}
