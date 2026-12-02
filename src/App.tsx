// App — Dreamy 최종 조립: MobileShell(시청자 앱) ↔ StudioShell(#/studio 콘솔) 해시 라우팅
// (비활성 화면의 <video>가 DOM에 남지 않도록 단일 활성 비디오 불변식을 라우팅 레벨에서 지킨다)
// 스튜디오에서 승인한 작품은 catalogRevision 키로 Feed/Discover를 재마운트해 즉시 반영한다.
import { useEffect, useState } from 'react';
import { resolveStudioRole } from '@/contracts/studioRules';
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
import { AdminReviewPanel } from '@/features/studio/AdminReviewPanel';
import { CreatorDashboard } from '@/features/studio/CreatorDashboard';
import { SeriesEditorView } from '@/features/studio/SeriesEditorView';
import { StudioShell } from '@/features/studio/StudioShell';
import { useDreamyStore } from '@/store/useDreamyStore';
import { useStudioStore } from '@/store/useStudioStore';

function isStudioHash(): boolean {
  return window.location.hash.startsWith('#/studio');
}

export function App() {
  const currentScreen = useDreamyStore((s) => s.currentScreen);

  const [isStudioRoute, setIsStudioRoute] = useState(() => isStudioHash());

  const activeStudioTab = useStudioStore((s) => s.activeStudioTab);
  const activeActorEmail = useStudioStore((s) => s.activeActorEmail);
  const members = useStudioStore((s) => s.members);
  const catalogRevision = useStudioStore((s) => s.catalogRevision);

  const role = resolveStudioRole(activeActorEmail, members);

  useEffect(() => {
    const handleHashChange = () => {
      setIsStudioRoute(isStudioHash());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  const exitStudio = () => {
    window.location.hash = '';
  };

  const handleWatchLiveFromStudio = (seriesId: string) => {
    window.location.hash = '';
    useDreamyStore.getState().openSeriesPlayer(seriesId);
  };

  if (isStudioRoute) {
    return (
      <StudioShell onExitStudio={exitStudio}>
        {activeStudioTab === 'creator' ? (
          <CreatorDashboard onWatchLive={handleWatchLiveFromStudio} />
        ) : null}
        {activeStudioTab === 'editor' ? <SeriesEditorView /> : null}
        {activeStudioTab === 'admin' ? (
          role === 'admin' ? (
            <AdminReviewPanel onWatchLive={handleWatchLiveFromStudio} />
          ) : (
            <CreatorDashboard onWatchLive={handleWatchLiveFromStudio} />
          )
        ) : null}
      </StudioShell>
    );
  }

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
      {currentScreen === 'SCR_FEED' ? <FeedView key={`feed-${catalogRevision}`} /> : null}
      {currentScreen === 'SCR_DISCOVER' ? (
        <DiscoverView key={`discover-${catalogRevision}`} />
      ) : null}
      {currentScreen === 'SCR_LIBRARY' ? <LibraryView /> : null}
      {currentScreen === 'SCR_PLAYER' ? <SeriesPlayerView /> : null}
    </MobileShell>
  );
}
