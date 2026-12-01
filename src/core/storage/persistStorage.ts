// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// 공통 템플릿 모듈: 버전 기반 localStorage 안전 로드/세이브/초기화

import type { PersistedUserState } from '@/contracts/schema';
import { createInitialPersistedState, parsePersistedState } from '@/contracts/rules';
import { STORAGE_KEY } from '@/contracts/stateMachine';

export function loadPersistedState(): PersistedUserState {
  if (typeof window === 'undefined') {
    return createInitialPersistedState();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = parsePersistedState(raw);
    if (raw !== null) {
      const serialized = JSON.stringify(parsed);
      if (serialized !== raw) {
        window.localStorage.setItem(STORAGE_KEY, serialized);
      }
    }
    return parsed;
  } catch {
    return createInitialPersistedState();
  }
}

export function savePersistedState(state: PersistedUserState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 스토리지 용량 초과 등 환경 오류 시 앱 크래시 방지
  }
}

export function clearPersistedState(): PersistedUserState {
  const initial = createInitialPersistedState();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    } catch {
      // ignore
    }
  }
  return initial;
}
