// VideoSurface — 단일 활성 비디오 불변식을 따르는 재생 표면
// 실제 <video> 재생 + 로드 실패 시 폴백 타이머 재생 + 시네마 자막 오버레이
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { Film, Heart, Play, Volume2 } from 'lucide-react';
import Hls from 'hls.js';
import type { Episode, Series } from '@/contracts/schema';
import { getActiveSceneShot, getActiveSubtitleText } from '@/contracts/rules';
import { cinematicAudio } from '@/core/audio/cinematicAudio';
import { t } from '@/core/data/catalogLoader';
import { useDreamyStore } from '@/store/useDreamyStore';

/** 폴백 타이머 재생 주기 (ms) */
const FALLBACK_TICK_MS = 250;
/** 더블탭 판정 시간 창 (ms) — 이 시간 안의 두 번째 탭은 단일 탭 동작을 취소한다 */
const DOUBLE_TAP_WINDOW_MS = 230;
/** 하트 버스트 표시 시간 (ms) — CSS 애니메이션 길이와 동일 */
const HEART_BURST_MS = 750;
/** HLS 네이티브 재생 지원 판정용 MIME 타입 (Safari/iOS) */
const HLS_NATIVE_MIME_TYPE = 'application/vnd.apple.mpegurl';

interface HeartBurst {
  id: number;
  x: number;
  y: number;
}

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
  const likeEpisodeIfNotLiked = useDreamyStore((s) => s.likeEpisodeIfNotLiked);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const timeRef = useRef<number>(Math.max(0, initialTimeSec));
  const initialTimeRef = useRef<number>(Math.max(0, initialTimeSec));
  const appliedInitialEpisodeRef = useRef<string | null>(null);
  const lastSeekRequestRef = useRef<number | null>(null);
  /** 마지막 단일 탭 시각 (더블탭 판정용) */
  const lastTapAtRef = useRef<number>(0);
  /** 더블탭 대기 중인 단일 탭 타이머 */
  const singleTapTimerRef = useRef<number | null>(null);
  /** 하트 버스트 제거 타이머 모음 (언마운트 시 일괄 정리) */
  const heartBurstTimersRef = useRef<number[]>([]);
  const heartBurstSeqRef = useRef<number>(0);
  /** 이 표면이 실제로 앰비언트 OST를 켰는지 (남의 OST를 끄지 않기 위한 가드) */
  const ambientOwnerRef = useRef<string | null>(null);

  const [localTimeSec, setLocalTimeSec] = useState<number>(Math.max(0, initialTimeSec));
  const [fallbackMode, setFallbackMode] = useState<boolean>(episode.videoUrl.trim().length === 0);
  const [heartBursts, setHeartBursts] = useState<HeartBurst[]>([]);

  /** 재생 소스 URL (앞뒤 공백 제거) */
  const videoUrl = episode.videoUrl.trim();
  /** HLS(.m3u8) 스트림 여부 — 네이티브 재생 또는 hls.js 연결 대상 */
  const isHlsSource = videoUrl.toLowerCase().includes('.m3u8');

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

  // HLS(.m3u8) 스트림 연결 — Safari/iOS는 네이티브 재생, 그 외는 hls.js
  // 치명적 오류(fatal)에서는 hls를 파괴하고 폴백 시네마 씬 모드로 넘긴다.
  useEffect(() => {
    if (!isHlsSource) return undefined;
    const video = videoRef.current;
    if (!video) return undefined;

    // Safari/iOS: 브라우저가 HLS를 직접 재생한다.
    if (video.canPlayType(HLS_NATIVE_MIME_TYPE)) {
      video.src = videoUrl;
      return () => {
        video.removeAttribute('src');
        video.load();
      };
    }

    // hls.js(MSE)도 쓸 수 없으면 즉시 폴백 시네마 씬으로 넘긴다.
    if (!Hls.isSupported()) {
      enterFallbackMode();
      return undefined;
    }

    const hls = new Hls();
    /** 이미 파괴했는지 (fatal → 클린업 순서에서 이중 destroy 방지) */
    let isDisposed = false;
    const disposeHls = () => {
      if (isDisposed) return;
      isDisposed = true;
      hls.destroy();
    };

    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (!data.fatal) return;
      disposeHls();
      enterFallbackMode();
    });
    hls.loadSource(videoUrl);
    hls.attachMedia(video);

    return () => {
      disposeHls();
    };
  }, [episode.id, isHlsSource, videoUrl, enterFallbackMode]);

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

  // ── 장르별 시네마틱 OST 앰비언트 ──
  // 활성 표면 + 소리가 켜진 폴백 시네마 씬에서만 재생하고, 그 외에는 즉시 정지한다.
  const primaryGenreId = series.genreIds[0] ?? 'romance';

  useEffect(() => {
    if (!(isActive && !isMuted && fallbackMode)) return undefined;
    cinematicAudio.startAmbient(episode.id, primaryGenreId);
    ambientOwnerRef.current = episode.id;
    return () => {
      if (ambientOwnerRef.current === episode.id) {
        ambientOwnerRef.current = null;
        cinematicAudio.stopAmbient();
      }
    };
  }, [isActive, isMuted, fallbackMode, episode.id, primaryGenreId]);

  // ── 더블탭 하트 버스트 ──
  const clearSingleTapTimer = useCallback(() => {
    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
  }, []);

  const spawnHeartBurst = useCallback((x: number, y: number) => {
    heartBurstSeqRef.current += 1;
    const burstId = heartBurstSeqRef.current;
    setHeartBursts((prev) => [...prev, { id: burstId, x, y }]);

    const timerId = window.setTimeout(() => {
      heartBurstTimersRef.current = heartBurstTimersRef.current.filter((item) => item !== timerId);
      setHeartBursts((prev) => prev.filter((burst) => burst.id !== burstId));
    }, HEART_BURST_MS);
    heartBurstTimersRef.current.push(timerId);
  }, []);

  const handleSurfaceClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const rect = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const now = Date.now();
      const isDoubleTap = now - lastTapAtRef.current <= DOUBLE_TAP_WINDOW_MS;

      if (isDoubleTap) {
        // 더블탭: 대기 중인 단일 탭(일시정지)을 취소하고 좋아요 연출만 실행한다.
        lastTapAtRef.current = 0;
        clearSingleTapTimer();
        likeEpisodeIfNotLiked(episode.id);
        cinematicAudio.playHeartPopSfx(isMuted);
        spawnHeartBurst(x, y);
        return;
      }

      lastTapAtRef.current = now;
      clearSingleTapTimer();
      singleTapTimerRef.current = window.setTimeout(() => {
        singleTapTimerRef.current = null;
        onTapSurface?.();
      }, DOUBLE_TAP_WINDOW_MS);
    },
    [clearSingleTapTimer, episode.id, isMuted, likeEpisodeIfNotLiked, onTapSurface, spawnHeartBurst],
  );

  // 언마운트 시 대기 중인 타이머를 모두 정리한다.
  useEffect(
    () => () => {
      clearSingleTapTimer();
      for (const timerId of heartBurstTimersRef.current) {
        window.clearTimeout(timerId);
      }
      heartBurstTimersRef.current = [];
    },
    [clearSingleTapTimer],
  );

  const subtitleText = getActiveSubtitleText(episode, localTimeSec);

  // 3-Beat 시네마틱 카메라 컷: 자막 큐가 알려주는 샷 크기에 따라 프레이밍을 바꾼다.
  const sceneShot = getActiveSceneShot(episode, localTimeSec);
  const sceneShotClass =
    sceneShot === 'dramatic'
      ? 'scale-[1.15] -translate-y-[3.5%]'
      : sceneShot === 'closeup'
        ? 'scale-[1.09] -translate-y-[2%]'
        : 'scale-100 translate-y-0';

  // 폴백 시네마 씬 모드의 배경 포스터 (회차 포스터 우선, 없으면 시리즈 포스터)
  const posterSrc = episode.posterUrl || series.posterUrl;

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-black"
      onClick={handleSurfaceClick}
      data-episode-surface={episode.id}
    >
      <video
        ref={videoRef}
        data-episode-id={episode.id}
        src={episode.videoUrl.length > 0 && !isHlsSource ? episode.videoUrl : undefined}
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
          className={`absolute inset-0 overflow-hidden transition-transform duration-1000 ease-out ${sceneShotClass}`}
          style={{ backgroundImage: series.posterGradient }}
          data-fallback-mode="true"
          data-scene-shot={sceneShot}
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
        </div>
      )}

      {/* 얼굴을 가리지 않는 소형 폴백 필 — 카메라 줌 래퍼 바깥에 두어 줌인돼도 위치 고정 */}
      {fallbackMode && (
        <div className="pointer-events-none absolute top-14 left-4 z-10 flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/35 px-2 py-0.5 text-[9px] font-medium tracking-tight text-white/70 backdrop-blur-xs">
            <Film className="h-2.5 w-2.5" strokeWidth={2} />
            {t('player.fallback_badge')}
          </span>

          {/* 재생 중 + 소리 켜짐에서만: 장르 OST가 살아있음을 알리는 초소형 배지 */}
          {isActive && !isMuted && (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/35 bg-rose-500/25 px-1.5 py-0.5 text-[9px] font-semibold tracking-tight text-rose-100 backdrop-blur-xs">
              <Volume2 className="h-2.5 w-2.5" strokeWidth={2.2} />
              {t('player.sound_ost_active')}
            </span>
          )}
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

      {/* 더블탭 하트 버스트 (탭 좌표 기준, 750ms 후 자동 제거) */}
      {heartBursts.map((burst) => (
        <Heart
          key={burst.id}
          className="pointer-events-none absolute z-30 h-20 w-20 text-rose-500 fill-rose-500 drop-shadow-[0_6px_24px_rgba(244,63,94,0.65)] animate-dreamy-heart-burst"
          style={{ left: burst.x, top: burst.y }}
          strokeWidth={0}
        />
      ))}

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
