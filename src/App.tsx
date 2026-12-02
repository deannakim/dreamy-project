// App — Dreamy 최종 조립: MobileShell 안에서 currentScreen 1개 화면만 조건부 렌더링
// (비활성 화면의 <video>가 DOM에 남지 않도록 단일 활성 비디오 불변식을 라우팅 레벨에서 지킨다)
import { MobileShell } from '@/core/shell/MobileShell';
import { AuthAccountSheet } from '@/features/dreamy/AuthAccountSheet';
import { CoinShopSheet } from '@/features/dreamy/CoinShopSheet';
import { CommentsSheet } from '@/features/dreamy/CommentsSheet';
import { DiscoverView } from '@/features/dreamy/DiscoverView';
import { EpisodesSheet } from '@/features/dreamy/EpisodesSheet';
import { FeedView } from '@/features/dreamy/FeedView';
import { LibraryView } from '@/features/dreamy/LibraryView';
import { SeriesPlayerView } from '@/features/dreamy/SeriesPlayerView';
import { UnlockSheet } from '@/features/dreamy/UnlockSheet';
import { useDreamyStore } from '@/store/useDreamyStore';

export function App() {
  const currentScreen = useDreamyStore((s) => s.currentScreen);

  return (
    <MobileShell
      overlays={
        <>
          <EpisodesSheet />
          <UnlockSheet />
          <CommentsSheet />
          <CoinShopSheet />
          <AuthAccountSheet />
        </>
      }
    >
      {currentScreen === 'SCR_FEED' ? <FeedView /> : null}
      {currentScreen === 'SCR_DISCOVER' ? <DiscoverView /> : null}
      {currentScreen === 'SCR_LIBRARY' ? <LibraryView /> : null}
      {currentScreen === 'SCR_PLAYER' ? <SeriesPlayerView /> : null}
    </MobileShell>
  );
}
