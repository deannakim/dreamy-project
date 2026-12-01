// BottomSheet — 프레임 내부 하단 시트 (백드롭 / Escape / 닫기 버튼)
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { t } from '@/core/data/catalogLoader';

export interface BottomSheetProps {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxHeightClass?: string;
}

export function BottomSheet({
  isOpen,
  title,
  onClose,
  children,
  maxHeightClass = 'max-h-[80%]',
}: BottomSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div className="pointer-events-auto absolute inset-0 z-40 flex flex-col justify-end">
      {/* 백드롭 */}
      <div
        role="presentation"
        onClick={onClose}
        className="absolute inset-0 bg-black/65 backdrop-blur-xs"
      />

      {/* 시트 본체 */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={[
          'relative flex w-full flex-col',
          maxHeightClass,
          'rounded-t-3xl bg-[#14141c] border-t border-white/10 text-white',
          'shadow-[0_-24px_60px_rgba(0,0,0,0.55)]',
        ].join(' ')}
      >
        {/* 드래그 핸들 */}
        <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-white/20" />

        {/* 헤더 */}
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-4 pb-2">
          <h2 className="pt-0.5 text-sm font-semibold leading-snug text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('action.close')}
            className="-mr-1.5 -mt-1 shrink-0 rounded-full p-1.5 text-white/60 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white outline-none"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {/* 스크롤 본문 */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 pb-6 no-scrollbar">
          {children}
        </div>
      </div>
    </div>
  );
}
