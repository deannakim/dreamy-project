// VideoSurface — 단일 활성 비디오 불변식을 따르는 재생 표면
// 실제 <video> 재생 + 로드 실패 시 폴백 타이머 재생 + 시네마 자막 오버레이
import { useCallback, useEffect, useRef, useState } from 'react';
import { Film, Play } from 'lucide-react';
import type { Episode, Series } from '@/contracts/schema';
import { getActiveSubtitleText } from '@/contracts/rules';
import { t } from '@/core/data/catalogLoader';
import { useDreamyStore } from '@/store/useDreamyStore';

/** 폴백 타이머 재생 주기 (ms) */
const FALLBACK_TICK_MS = 250;

export interface VideoSurfaceProps {
  episode: Episode;
  series: Series;
  isActive: boolean;
  initialTimeSec?: number;
  loop?: boolean;
  onTimeUpdate?: (currentTimeSec: number) => void;
  onEnded?: () => void;
  onTapSurface?: () => void;
  showPausedIndicator?: boolean;
  seekToSec?: number | null;
  /** 하단 자막 래퍼의 bottom 오프셋 (화면별 하단 제목/CTA와 겹치지 않게) */
  subtitleBottomClass?: string;
}

export function VideoSurface({
  episode,
  series,
  isActive,
  initialTimeSec = 0,
  loop = false,
  onTimeUpdate,
  onEnded,
  onTapSurface,
  showPausedIndicator = false,
  seekToSec = null,
  subtitleBottomClass = 'bottom-28',
}: VideoSurfaceProps) {
  const isMuted = useDreamyStore((s) => s.preferences.isMuted);
  const playbackRate = useDreamyStore((s) => s.preferences.playbackRate);
  const setMuted = useDreamyStore((s) => s.setMuted);
  const setFallbackTimerMode = useDreamyStore((s) => s.setFallbackTimerMode);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const timeRef = useRef<number>(Math.max(0, initialTimeSec));
  const initialTimeRef = useRef<number>(Math.max(0, initialTimeSec));
  const appliedInitialEpisodeRef = useRef<string | null>(null);
  const lastSeekRequestRef = useRef<number | null>(null);

  const [localTimeSec, setLocalTimeSec] = useState<number>(Math.max(0, initialTimeSec));
  const [fallbackMode, setFallbackMode] = useState<boolean>(episode.videoUrl.trim().length === 0);

  // initialTimeSec 최신값 보관 (episode 전환 시점에 정확히 읽기 위함)
  useEffect(() => {
    initialTimeRef.current = Math.max(0, Number.isFinite(initialTimeSec) ? initialTimeSec : 0);
  }, [initialTimeSec]);

  // 회차가 바뀌면 재생 시각/폴백 상태/초기 seek 적용 기록을 리셋한다.
  useEffect(() => {
    const startSec = Math.max(0, initialTimeRef.current);
    timeRef.current = startSec;
    setLocalTimeSec(startSec);
    setFallbackMode(episode.videoUrl.trim().length === 0);
    appliedInitialEpisodeRef.current = null;
    lastSeekRequestRef.current = null;
  }, [episode.id, episode.videoUrl]);

  // 비디오 메타데이터가 준비되면 초기 seek 위치로 이동한다 (회차당 1회).
  const applyInitialTime = useCallback(() => {
    if (appliedInitialEpisodeRef.current === episode.id) return;
    appliedInitialEpisodeRef.current = episode.id;
    const video = videoRef.current;
    const startSec = Math.max(0, initialTimeRef.current);
    timeRef.current = startSec;
    setLocalTimeSec(startSec);
    if (!video) return;
    try {
      video.currentTime = startSec;
    } catch {
      /* 메타데이터 미준비 시 무시 */
    }
  }, [episode.id]);

  // 음소거/배속은 항상 스토어 값과 동기화한다.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = isMuted;
  }, [isMuted, episode.id, fallbackMode]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = playbackRate;
  }, [playbackRate, episode.id, fallbackMode]);

  // play() — 자동재생 차단(NotAllowedError)이면 음소거로 전환해 재시도한다.
  const requestPlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const result = video.play();
    if (!result || typeof result.catch !== 'function') return;
    result.catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        setMuted(true);
        const retryTarget = videoRef.current;
        if (!retryTarget) return;
        retryTarget.muted = true;
        const retry = retryTarget.play();
        if (retry && typeof retry.catch === 'function') {
          retry.catch(() => {
            /* 재시도도 실패하면 조용히 둔다 (포스터/폴백이 그대로 보임) */
          });
        }
      }
    });
  }, [setMuted]);

  // 단일 활성 비디오 불변식: isActive 일 때만 재생, 아니면 즉시 정지.
  useEffect(() => {
    if (fallbackMode) return;
    const video = videoRef.current;
    if (!video) return;
    if (isActive) {
      requestPlay();
    } else {
      video.pause();
    }
  }, [isActive, fallbackMode, episode.id, requestPlay]);

  // 로드 실패(onError) 또는 빈 videoUrl → 폴백 타이머 재생 모드
  const enterFallbackMode = useCallback(() => {
    const video = videoRef.current;
    if (video) video.pause();
    setFallbackMode(true);
  }, []);

  // 폴백 모드에서는 스토어에도 알린다.
  // (피드의 비활성 미리보기까지 전역 플래그를 건드리지 않도록 활성 표면에서만 호출)
  useEffect(() => {
    if (!fallbackMode || !isActive) return;
    setFallbackTimerMode(true);
  }, [fallbackMode, isActive, setFallbackTimerMode]);

  // 실제 <video> 재생 시각 → 로컬 상태 + onTimeUpdate
  const syncTimeFromVideo = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const sec = video.currentTime;
    timeRef.current = sec;
    setLocalTimeSec(sec);
    onTimeUpdate?.(sec);
  }, [onTimeUpdate]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || fallbackMode) return;

    const handleTimeUpdate = () => {
      syncTimeFromVideo();
    };
    const handleSeeked = () => {
      syncTimeFromVideo();
    };
    const handleCanPlay = () => {
      if (isActive) requestPlay();
    };

    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('seeked', handleSeeked);
    video.addEventListener('canplay', handleCanPlay);
    return () => {
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('seeked', handleSeeked);
      video.removeEventListener('canplay', handleCanPlay);
    };
  }, [fallbackMode, isActive, requestPlay, syncTimeFromVideo]);

  // 재생 종료 처리 (loop면 0초로, 아니면 onEnded)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleEnded = () => {
      if (loop) {
        try {
          video.currentTime = 0;
        } catch {
          /* 무시 */
        }
        timeRef.current = 0;
        setLocalTimeSec(0);
        onTimeUpdate?.(0);
        if (isActive) requestPlay();
        return;
      }
      const endSec = episode.durationSec;
      timeRef.current = endSec;
      setLocalTimeSec(endSec);
      onTimeUpdate?.(endSec);
      onEnded?.();
    };

    video.addEventListener('ended', handleEnded);
    return () => {
      video.removeEventListener('ended', handleEnded);
    };
  }, [loop, episode.durationSec, isActive, onEnded, onTimeUpdate, requestPlay]);

  // 외부 스크러버 seek 요청
  useEffect(() => {
    if (seekToSec === null || !Number.isFinite(seekToSec)) return;
    if (lastSeekRequestRef.current === seekToSec) return;
    lastSeekRequestRef.current = seekToSec;

    const target = Math.max(0, Math.min(seekToSec, episode.durationSec));
    const video = videoRef.current;
    if (video && !fallbackMode) {
      try {
        video.currentTime = target;
      } catch {
        /* 무시 */
      }
    }
    timeRef.current = target;
    setLocalTimeSec(target);
  }, [seekToSec, episode.durationSec, fallbackMode]);

  // 폴백 타이머 재생: isActive 일 때만 250ms 간격으로 진행
  useEffect(() => {
    if (!fallbackMode || !isActive) return;
    const stepSec = 0.25 * playbackRate;
    const durationSec = Math.max(0, episode.durationSec);

    const timerId = window.setInterval(() => {
      const nextSec = timeRef.current + stepSec;
      if (nextSec >= durationSec) {
        if (loop) {
          timeRef.current = 0;
          setLocalTimeSec(0);
          onTimeUpdate?.(0);
        } else {
          timeRef.current = durationSec;
          setLocalTimeSec(durationSec);
          onTimeUpdate?.(durationSec);
          onEnded?.();
        }
        return;
      }
      timeRef.current = nextSec;
      setLocalTimeSec(nextSec);
      onTimeUpdate?.(nextSec);
    }, FALLBACK_TICK_MS);

    return () => {
      window.clearInterval(timerId);
    };
  }, [fallbackMode, isActive, playbackRate, episode.durationSec, loop, onTimeUpdate, onEnded]);

  const subtitleText = getActiveSubtitleText(episode, localTimeSec);

  // 폴백 시네마 씬 모드의 배경 포스터 (회차 포스터 우선, 없으면 시리즈 포스터)
  const posterSrc = episode.posterUrl || series.posterUrl;

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-black"
      onClick={onTapSurface}
      data-episode-surface={episode.id}
    >
      <video
        ref={videoRef}
        data-episode-id={episode.id}
        src={episode.videoUrl.length > 0 ? episode.videoUrl : undefined}
        poster={episode.posterUrl || undefined}
        playsInline
        preload="metadata"
        muted={isMuted}
        onLoadedMetadata={applyInitialTime}
        onError={enterFallbackMode}
        className={[
          'h-full w-full object-cover transition-opacity duration-200',
          fallbackMode ? 'opacity-0' : 'opacity-100',
        ].join(' ')}
      />

      {/* 시네마 스크림 */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/70 to-transparent" />

      {/* 폴백 시네마 씬 모드 — 포스터 Ken Burns 재생 */}
      {fallbackMode && (
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ backgroundImage: series.posterGradient }}
          data-fallback-mode="true"
        >
          {posterSrc ? (
            <img
              src={posterSrc}
              alt={series.title}
              className={`h-full w-full object-cover object-top animate-dreamy-kenburns ${isActive ? '' : 'kenburns-paused'}`}
            />
          ) : null}

          {/* 은은한 상·하단 시네마 스크림 (중앙 인물 얼굴부는 맑게 유지) */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/45 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/60 via-black/15 to-transparent" />

          {/* 얼굴을 가리지 않는 소형 폴백 필 — 헤더 아래 좌상단 */}
          <span className="absolute top-14 left-4 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/35 px-2 py-0.5 text-[9px] font-medium tracking-tight text-white/70 backdrop-blur-xs">
            <Film className="h-2.5 w-2.5" strokeWidth={2} />
            {t('player.fallback_badge')}
          </span>
        </div>
      )}

      {/* 하단 시네마 자막 */}
      {subtitleText && (
        <div
          className={`pointer-events-none absolute inset-x-0 z-10 flex justify-center pl-4 pr-16 pb-5 ${subtitleBottomClass}`}
        >
          <p className="max-w-full rounded-xl bg-black/65 px-3.5 py-2 text-center text-[13px] leading-snug text-white backdrop-blur-xs">
            {subtitleText}
          </p>
        </div>
      )}

      {/* 중앙 일시정지 배지 */}
      {showPausedIndicator && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-black/45 text-white shadow-[0_8px_28px_rgba(0,0,0,0.5)] backdrop-blur-xs">
            <Play className="ml-0.5 h-7 w-7 fill-current" strokeWidth={1.5} />
          </span>
        </div>
      )}
    </div>
  );
}
