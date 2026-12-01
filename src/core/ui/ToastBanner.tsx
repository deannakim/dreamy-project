// ToastBanner — 프레임 상단 중앙 토스트 (스토어 toast 상태 구독)
import { t } from '@/core/data/catalogLoader';
import { useDreamyStore } from '@/store/useDreamyStore';

export function ToastBanner() {
  const toast = useDreamyStore((s) => s.toast);
  const dismissToast = useDreamyStore((s) => s.dismissToast);

  if (!toast) {
    return null;
  }

  return (
    <div
      className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-50 max-w-[86%]"
      aria-live="polite"
    >
      <button
        type="button"
        onClick={dismissToast}
        className="pointer-events-auto block whitespace-nowrap bg-neutral-900/95 border border-white/15 text-xs font-medium text-white px-4 py-2.5 rounded-full shadow-xl backdrop-blur-sm"
      >
        {t(toast.textKey, toast.params)}
      </button>
    </div>
  );
}
