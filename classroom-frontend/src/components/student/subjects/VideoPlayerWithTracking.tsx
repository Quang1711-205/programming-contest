import React, { useEffect, useRef, useState, useCallback } from 'react';
import { subjectService, type LessonProgress } from '../../../services/subjectService';
import { Play, CheckCircle2, Lock, Clock, Video, Sparkles, Award } from 'lucide-react';

interface VideoPlayerWithTrackingProps {
  lessonId: string;
  videoUrl: string;
  title: string;
  initialProgress?: LessonProgress | null;
  onProgressChange?: (progress: LessonProgress) => void;
}

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

export const VideoPlayerWithTracking: React.FC<VideoPlayerWithTrackingProps> = ({
  lessonId,
  videoUrl,
  title,
  initialProgress,
  onProgressChange,
}) => {
  const [progress, setProgress] = useState<LessonProgress | null>(initialProgress || null);
  const [currentTime, setCurrentTime] = useState<number>(initialProgress?.lastPositionSeconds || 0);
  const [duration, setDuration] = useState<number>(initialProgress?.durationSeconds || 0);
  const [maxPosition, setMaxPosition] = useState<number>(initialProgress?.maxPositionSeconds || 0);
  const [watchedSeconds, setWatchedSeconds] = useState<number>(initialProgress?.watchedSeconds || 0);

  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const hasTriggeredModalRef = useRef(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const ytPlayerRef = useRef<any>(null);

  const lastSyncTimeRef = useRef<number>(Date.now());
  const lastHeartbeatTimeRef = useRef<number>(0);

  const getYouTubeId = (url: string): string | null => {
    if (!url) return null;
    if (url.includes('youtube.com/watch?v=')) {
      return url.split('watch?v=')[1]?.split('&')[0] || null;
    }
    if (url.includes('youtu.be/')) {
      return url.split('youtu.be/')[1]?.split('?')[0] || null;
    }
    if (url.includes('youtube.com/embed/')) {
      return url.split('embed/')[1]?.split('?')[0] || null;
    }
    return null;
  };

  const youtubeId = getYouTubeId(videoUrl);
  const isYouTube = Boolean(youtubeId);

  useEffect(() => {
    if (initialProgress) {
      setProgress(initialProgress);
      setCurrentTime(initialProgress.lastPositionSeconds || 0);
      setDuration(initialProgress.durationSeconds || 0);
      setMaxPosition(initialProgress.maxPositionSeconds || 0);
      setWatchedSeconds(initialProgress.watchedSeconds || 0);
      if (initialProgress.isCompleted || (initialProgress.durationSeconds > 0 && initialProgress.maxPositionSeconds / initialProgress.durationSeconds >= 0.8)) {
        hasTriggeredModalRef.current = true;
      }
    }
  }, [initialProgress]);

  useEffect(() => {
    let isMounted = true;
    const fetchProgress = async () => {
      try {
        const res = await subjectService.getLessonProgress(lessonId);
        if (isMounted && res) {
          setProgress(res);
          setCurrentTime(res.lastPositionSeconds || 0);
          setDuration(res.durationSeconds || 0);
          setMaxPosition(res.maxPositionSeconds || 0);
          setWatchedSeconds(res.watchedSeconds || 0);
          if (res.isCompleted || (res.durationSeconds > 0 && res.maxPositionSeconds / res.durationSeconds >= 0.8)) {
            hasTriggeredModalRef.current = true;
          }
          onProgressChange?.(res);
        }
      } catch (err) {
        console.error('Failed to load initial lesson progress:', err);
      }
    };

    fetchProgress();
    return () => {
      isMounted = false;
    };
  }, [lessonId]);

  const sendHeartbeat = useCallback(
    async (cur: number, dur: number, maxPos: number, addWatched: number) => {
      if (!lessonId) return;
      const now = Date.now();
      if (now - lastHeartbeatTimeRef.current < 5000) return;
      lastHeartbeatTimeRef.current = now;

      try {
        const updated = await subjectService.updateLessonProgress(lessonId, {
          lastPositionSeconds: Math.floor(cur),
          durationSeconds: Math.floor(dur),
          maxPositionSeconds: Math.floor(maxPos),
          watchedSeconds: Math.floor(addWatched),
        });
        setProgress(updated);
        onProgressChange?.(updated);
      } catch (err) {
        console.error('Failed to update video progress heartbeat:', err);
      }
    },
    [lessonId, onProgressChange],
  );

  const updateProgressMetrics = useCallback(
    (curPos: number, durPos: number) => {
      const now = Date.now();
      const elapsed = (now - lastSyncTimeRef.current) / 1000;
      lastSyncTimeRef.current = now;

      setCurrentTime(curPos);
      if (durPos > 0) setDuration(durPos);

      setMaxPosition((prevMax) => {
        const newMax = Math.max(prevMax, curPos);

        const effectiveDur = durPos > 0 ? durPos : (duration > 0 ? duration : 1);
        const percent = (newMax / effectiveDur) * 100;

        if (percent >= 80 && !hasTriggeredModalRef.current) {
          hasTriggeredModalRef.current = true;
          setShowCompletionModal(true);
        }

        setWatchedSeconds((prevWatched) => {
          const newWatched = prevWatched + (elapsed > 0 && elapsed < 5 ? elapsed : 0);
          sendHeartbeat(curPos, durPos, newMax, newWatched);
          return newWatched;
        });
        return newMax;
      });
    },
    [duration, sendHeartbeat],
  );

  useEffect(() => {
    if (!isYouTube) return;

    const handleWindowMessage = (event: MessageEvent) => {
      try {
        let data = event.data;
        if (typeof data === 'string') {
          try {
            data = JSON.parse(data);
          } catch (e) {
            return;
          }
        }
        if (data && data.event === 'infoDelivery' && data.info) {
          const info = data.info;
          if (typeof info.currentTime === 'number') {
            const cur = info.currentTime;
            const dur = typeof info.duration === 'number' && info.duration > 0 ? info.duration : duration;
            updateProgressMetrics(cur, dur);
          }
        }
      } catch (err) {
      }
    };

    window.addEventListener('message', handleWindowMessage);
    return () => {
      window.removeEventListener('message', handleWindowMessage);
    };
  }, [isYouTube, duration, updateProgressMetrics]);

  useEffect(() => {
    if (!isYouTube || !youtubeId) return;

    const initYouTubePlayer = () => {
      if (!iframeRef.current || !window.YT || !window.YT.Player) return;

      ytPlayerRef.current = new window.YT.Player(iframeRef.current, {
        events: {
          onReady: (event: any) => {
            const dur = event.target.getDuration();
            if (dur) setDuration(dur);
          },
          onStateChange: (event: any) => {
            if (event.data === 1 && ytPlayerRef.current && ytPlayerRef.current.getCurrentTime) {
              const cur = ytPlayerRef.current.getCurrentTime();
              const dur = ytPlayerRef.current.getDuration();
              updateProgressMetrics(cur, dur);
            }
          },
        },
      });
    };

    if (!window.YT) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag?.parentNode?.insertBefore(tag, firstScriptTag);

      window.onYouTubeIframeAPIReady = () => {
        initYouTubePlayer();
      };
    } else if (window.YT && window.YT.Player) {
      initYouTubePlayer();
    }
  }, [isYouTube, youtubeId, updateProgressMetrics]);

  const handleHTML5TimeUpdate = () => {
    if (!videoRef.current) return;
    const cur = videoRef.current.currentTime;
    const dur = videoRef.current.duration || duration;
    updateProgressMetrics(cur, dur);
  };

  const handleHTML5Play = () => {
    lastSyncTimeRef.current = Date.now();
  };

  const handleHTML5Pause = () => {
    if (!videoRef.current) return;
    const cur = videoRef.current.currentTime;
    const dur = videoRef.current.duration || duration;
    updateProgressMetrics(cur, dur);
  };

  const formatTime = (seconds: number) => {
    if (!seconds || isNaN(seconds)) return '00:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);

    if (h > 0) {
      return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const effectiveDuration = duration > 0 ? duration : 1;
  const percentCompleted = Math.min(100, Math.round((maxPosition / effectiveDuration) * 100));
  const isCompleted = Boolean(progress?.isCompleted || percentCompleted >= 80);

  return (
    <div className="space-y-3" ref={containerRef}>
      <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black shadow-md border border-stone-200 relative group">
        {isYouTube ? (
          <iframe
            ref={iframeRef}
            src={`https://www.youtube.com/embed/${youtubeId}?enablejsapi=1&origin=${window.location.origin}`}
            title={title}
            className="w-full h-full border-none"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            controls
            onPlay={handleHTML5Play}
            onPause={handleHTML5Pause}
            onTimeUpdate={handleHTML5TimeUpdate}
            onEnded={handleHTML5Pause}
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-stone-400">
            <Video className="w-12 h-12 mb-2 stroke-[1.5]" />
            <p className="text-xs">Không có video bài giảng</p>
          </div>
        )}
      </div>

      <div className="p-4 bg-stone-50 border border-stone-200/90 rounded-2xl space-y-2.5 shadow-2xs">
        <div className="flex items-center justify-between text-xs font-bold">
          <div className="flex items-center gap-2">
            {isCompleted ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 animate-fadeIn">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Đã xem xong ({percentCompleted}%) — Bài tập đã mở khóa</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                <span>Đang học ({percentCompleted}% - Cần xem ≥ 80% để mở bài tập)</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 font-mono text-[11px] text-stone-600">
            <span className="inline-flex items-center gap-1" title="Thời gian đang xem / Tổng thời lượng">
              <Clock className="w-3 h-3 text-stone-400" />
              <span>{formatTime(currentTime)} / {formatTime(duration)}</span>
            </span>
          </div>
        </div>

        <div className="w-full h-2.5 bg-stone-200 rounded-full overflow-hidden relative shadow-inner">
          <div
            className={`h-full transition-all duration-300 rounded-full ${
              isCompleted
                ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                : 'bg-gradient-to-r from-amber-400 to-orange-500'
            }`}
            style={{ width: `${Math.max(2, percentCompleted)}%` }}
          />
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-rose-500/80 z-10"
            style={{ left: '80%' }}
            title="Mốc 80% thời lượng video để mở khóa bài tập"
          />
        </div>

        <div className="flex items-center justify-between text-[10px] text-stone-400 font-medium pt-0.5">
          <span>00:00</span>
          <span className="text-rose-600 font-bold flex items-center gap-1">
            <span>Mốc 80% mở khóa bài tập</span>
          </span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {showCompletionModal && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white border border-stone-200 rounded-3xl p-7 max-w-md w-full text-center space-y-5 shadow-2xl relative">
            <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-md border border-emerald-200">
              <Award className="w-9 h-9 text-emerald-600" />
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-xs font-black">
                <Sparkles className="w-3.5 h-3.5 text-amber-600 fill-amber-500" />
                <span>HOÀN THÀNH MỐC HỌC TẬP</span>
              </div>
              <h3 className="text-xl font-black text-stone-900 tracking-tight">
                Chúc Mừng Bạn Đã Hoàn Thành Video Bài Giảng! 🎉
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed font-medium">
                Bạn đã theo dõi đủ <strong>80% thời lượng video bài giảng</strong>. Hệ thống đã tự động <strong className="text-emerald-600">MỞ KHÓA danh sách Bài Tập Thực Hành</strong>!
              </p>
            </div>

            <button
              onClick={() => setShowCompletionModal(false)}
              className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:opacity-95 text-white font-extrabold text-xs rounded-2xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>Đã hiểu, Tiến hành Làm Bài Tập Ngay!</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
