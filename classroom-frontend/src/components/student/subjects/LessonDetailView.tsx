import React, { useState, useEffect } from 'react';
import type { Subject, SubjectTopic, Lesson, LessonProgress } from '../../../services/subjectService';
import { VideoPlayerWithTracking } from './VideoPlayerWithTracking';
import {
  ArrowLeft, FileText, Video, Download, Paperclip,
  Play, Code2, Eye, Lock, CheckCircle2, Zap, Award, Sparkles
} from 'lucide-react';
import { personalizationService, type ChallengeStatus, type AiQuizItem, type AiExerciseItem } from '../../../services/personalizationService';
import { ChallengeNotification } from './ChallengeNotification';
import { ChallengeTestModal } from './ChallengeTestModal';
import { AiInsertedContent } from './AiInsertedContent';
import { VisualDktSkillProfile } from './VisualDktSkillProfile';

interface LessonDetailViewProps {
  subject: Subject;
  topic: SubjectTopic;
  lesson: Lesson;
  allLessons: Lesson[];
  problems?: any[];
  onSelectLesson: (lesson: Lesson) => void;
  onSelectProblem: (problemId: string, problemType?: string) => void;
  onBackToTopics: () => void;
}

export const LessonDetailView: React.FC<LessonDetailViewProps> = ({
  subject,
  topic,
  lesson,
  allLessons,
  problems,
  onSelectLesson,
  onSelectProblem,
  onBackToTopics,
}) => {
  const [lessonProgress, setLessonProgress] = useState<LessonProgress | null>(null);

  const [challengeStatus, setChallengeStatus] = useState<ChallengeStatus | null>(null);
  const [showChallengeModal, setShowChallengeModal] = useState(false);
  const [aiQuizzes, setAiQuizzes] = useState<AiQuizItem[]>([]);
  const [aiExercises, setAiExercises] = useState<AiExerciseItem[]>([]);

  const fetchPersonalizationData = () => {
    if (!lesson?.id) return;
    personalizationService.getChallengeStatus(lesson.id).then(setChallengeStatus).catch(() => {});
    personalizationService.getStudentAiContent(lesson.id).then((res) => {
      setAiQuizzes(res.quizzes || []);
      setAiExercises(res.exercises || []);
    }).catch(() => {});
  };

  useEffect(() => {
    setAiQuizzes([]);
    setAiExercises([]);
    setChallengeStatus(null);
    fetchPersonalizationData();
  }, [lesson?.id]);

  const isSql = subject.code.toUpperCase().includes('SQL');
  const isWeb = subject.code.toUpperCase().includes('WEB') || subject.code.toUpperCase().includes('FE');

  const hasVideo = Boolean(lesson.videoUrl && lesson.videoUrl.trim().length > 0);

  const isCompletedViaChallenge = challengeStatus?.isPassed || (lessonProgress as any)?.completedVia === 'CHALLENGE';

  const isExercisesUnlocked =
    !hasVideo ||
    isCompletedViaChallenge ||
    Boolean(
      lessonProgress?.isCompleted ||
        (lessonProgress &&
          lessonProgress.durationSeconds > 0 &&
          lessonProgress.maxPositionSeconds / lessonProgress.durationSeconds >= 0.8)
    );

  const getAttachmentFiles = (): any[] => {
    if (lesson.attachmentFilesJson) {
      try {
        return JSON.parse(lesson.attachmentFilesJson);
      } catch (e) {
        return [];
      }
    }
    if (lesson.attachmentFileId && lesson.attachmentFileId.startsWith('[')) {
      try {
        return JSON.parse(lesson.attachmentFileId);
      } catch (e) {
        return [];
      }
    }
    return lesson.attachmentFile ? [lesson.attachmentFile] : [];
  };

  const attachmentFiles = getAttachmentFiles();

  return (
    <div className="w-full h-full overflow-y-auto font-sans">
      <div className="w-full max-w-7xl mx-auto py-5 px-[10px] sm:py-7 sm:px-[18px] space-y-6 animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs">
        <div className="flex items-center gap-4">
          <button
            onClick={onBackToTopics}
            className="p-2.5 bg-stone-100 hover:bg-amber-100 text-stone-600 hover:text-amber-900 rounded-2xl transition-all cursor-pointer border border-stone-200/60 shrink-0"
            title="Quay lại danh sách chương"
          >
            <ArrowLeft className="w-5 h-5 text-amber-600" />
          </button>

          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-stone-400">
              <span>Học phần</span>
              <span>/</span>
              <span onClick={onBackToTopics} className="hover:text-stone-800 cursor-pointer transition-colors">
                {subject.name}
              </span>
              <span>/</span>
              <span className="text-stone-900 font-extrabold">{topic.name}</span>
            </div>

            <div className="flex items-center gap-3">
              <h1 className="text-xl font-black text-stone-900 tracking-tight">
                {lesson.title}
              </h1>

              {isCompletedViaChallenge && (
                <span className="px-3 py-1 rounded-full text-xs font-mono font-black bg-gradient-to-r from-amber-500 to-orange-600 text-white border border-amber-300 shadow-2xs flex items-center gap-1 shrink-0">
                  <Award className="w-3.5 h-3.5 text-amber-200" />
                  <span>Hoàn thành qua Thử thách</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {challengeStatus && challengeStatus.hasTest && !challengeStatus.isPassed && challengeStatus.cooldownLeftSeconds === 0 && challengeStatus.attemptsUsed < challengeStatus.maxAttempts && (
          <button
            onClick={() => setShowChallengeModal(true)}
            className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-extrabold text-xs rounded-2xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 border border-amber-300/40"
          >
            <Zap className="w-4 h-4 text-amber-200" />
            <span>Thử thách rút ngắn</span>
          </button>
        )}
      </div>

      <ChallengeNotification
        status={challengeStatus}
        lessonId={lesson.id}
        lessonTitle={lesson.title}
        onOpenTest={() => setShowChallengeModal(true)}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-stone-150 pb-3">
              <div className="flex items-center gap-2">
                <Video className="w-5 h-5 text-rose-600" />
                <h3 className="text-sm font-extrabold text-stone-900">Video Giảng Dạy</h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-50 text-rose-700 border border-rose-200">
                E-LEARNING VIDEO
              </span>
            </div>

            {hasVideo ? (
              <VideoPlayerWithTracking
                lessonId={lesson.id}
                videoUrl={lesson.videoUrl!}
                title={lesson.title}
                initialProgress={lessonProgress}
                onProgressChange={setLessonProgress}
              />
            ) : (
              <div className="aspect-video w-full rounded-2xl bg-stone-50 border border-dashed border-stone-200 flex flex-col items-center justify-center p-6 text-stone-400">
                <Video className="w-12 h-12 mb-3 stroke-[1.5] text-stone-300 animate-pulse" />
                <p className="text-xs font-bold text-stone-600">Bài học này chưa có video giảng dạy trực tuyến.</p>
                <p className="text-[11px] text-stone-400 mt-1">Bạn có thể tham khảo tài liệu bài học và làm bài tập thực hành ở cột bên phải.</p>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-6">
          <VisualDktSkillProfile
            subjectId={subject.id}
            subjectName={subject.name}
            onOpenChallengeTest={() => setShowChallengeModal(true)}
            isFullView={false}
          />

          {(() => {
            const allProbs = lesson.problems || [];
            const standardProblems = allProbs.filter(
              (p) => !p.title.includes('[Bài Bổ Trợ') && !p.title.includes('[Bài Bổ Trợ AI]') && !p.title.includes('[Bài Bổ Trợ DKT]')
            );
            const aiRemedialProblems = allProbs.filter(
              (p) => p.title.includes('[Bài Bổ Trợ') || p.title.includes('[Bài Bổ Trợ AI]') || p.title.includes('[Bài Bổ Trợ DKT]')
            );

            const mergedExercises: AiExerciseItem[] = [...aiExercises];

            return (
              <>
                <AiInsertedContent
                  lessonId={lesson.id}
                  lessonTitle={lesson.title}
                  subjectCode={subject.code}
                  subjectName={subject.name}
                  quizzes={aiQuizzes}
                  exercises={aiExercises}
                  onRefresh={fetchPersonalizationData}
                  onSelectProblem={onSelectProblem}
                />

                <div className="bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs space-y-4">
                  <div className="flex items-center justify-between border-b border-stone-150 pb-3">
                    <div className="flex items-center gap-2">
                      <Paperclip className="w-4.5 h-4.5 text-blue-600" />
                      <h3 className="text-sm font-extrabold text-stone-900">Tài Liệu Bài Học</h3>
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      {attachmentFiles.length} file
                    </span>
                  </div>

                  {attachmentFiles.length > 0 ? (
                    <div className="space-y-2.5">
                      {attachmentFiles.map((file: any) => (
                        <div key={file.id || file.url} className="p-3.5 bg-stone-50 border border-stone-200/80 rounded-2xl flex flex-col gap-2 shadow-2xs">
                          <div className="flex items-center gap-2.5 overflow-hidden">
                            <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                            <div className="truncate">
                              <h4 className="text-xs font-bold text-stone-900 truncate" title={file.filename}>
                                {file.filename}
                              </h4>
                              <p className="text-[10px] text-stone-500 font-mono">
                                {(file.size / (1024 * 1024)).toFixed(2)} MB • {file.mimeType || 'Document'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-1 border-t border-stone-200/60">
                            <a
                              href={file.url}
                              target="_blank"
                              rel="noreferrer"
                              className="flex-1 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 font-extrabold text-[11px] rounded-xl border border-amber-200 shadow-2xs flex items-center justify-center gap-1 transition-all text-decoration-none"
                              title="Xem trước tệp tin"
                            >
                              <Eye className="w-3.5 h-3.5 text-amber-600" />
                              <span>Xem trước</span>
                            </a>

                            <a
                              href={file.url}
                              download={file.filename}
                              target="_blank"
                              rel="noreferrer"
                              className="flex-1 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-[11px] rounded-xl shadow-xs flex items-center justify-center gap-1 transition-all text-decoration-none"
                              title="Tải tệp tin về máy"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Tải về</span>
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-5 text-center text-stone-400 text-xs italic bg-stone-50 rounded-2xl border border-dashed border-stone-200">
                      Bài học này chưa có tài liệu đính kèm.
                    </div>
                  )}
                </div>

                <div className="bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs space-y-4">
                  <div className="flex items-center justify-between border-b border-stone-150 pb-3">
                    <div className="flex items-center gap-2">
                      <Code2 className="w-5 h-5 text-emerald-600" />
                      <h3 className="text-sm font-extrabold text-stone-900">Bài Tập Thực Hành</h3>
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {standardProblems.length} bài
                    </span>
                  </div>

                  {!isExercisesUnlocked && (
                    <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-2.5 text-amber-900 text-xs shadow-2xs">
                      <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
                      <div className="space-y-0.5">
                        <p className="font-extrabold text-[11px] text-amber-900">Bài tập đang bị khóa</p>
                        <p className="text-[11px] text-amber-800 leading-snug">
                          Bạn cần xem ít nhất <strong>80% video bài giảng</strong> để mở khóa danh sách bài tập thực hành.
                        </p>
                      </div>
                    </div>
                  )}

                  {standardProblems.length > 0 ? (
                    <div className="space-y-3">
                      {standardProblems.map((prob, pIdx) => {
                        const probType = prob.problemType || (isSql ? 'SQL' : isWeb ? 'WEB_FRONTEND' : 'ALGO');
                        const matchedProb = (problems || []).find((p) => p.id === prob.id);
                        const isSolvedProb =
                          prob.isSolved ||
                          prob.userSubmissionStatus === 'ACCEPTED' ||
                          Boolean(matchedProb && (matchedProb.isSolved || matchedProb.userSubmissionStatus === 'ACCEPTED'));
                        const isAttemptedProb =
                          prob.isAttempted ||
                          prob.attempted ||
                          Boolean(matchedProb && (matchedProb.isAttempted || matchedProb.attempted));

                        return (
                          <div
                            key={prob.id}
                            onClick={() => {
                              if (isExercisesUnlocked) {
                                onSelectProblem(prob.id, probType);
                              }
                            }}
                            className={`p-3.5 border rounded-2xl transition-all space-y-2 group ${
                              !isExercisesUnlocked
                                ? 'bg-stone-100/70 border-stone-200/70 opacity-75 cursor-not-allowed select-none'
                                : isSolvedProb
                                ? 'bg-emerald-50/70 hover:bg-emerald-100/80 border-emerald-300 cursor-pointer shadow-2xs'
                                : isAttemptedProb
                                ? 'bg-amber-50/60 hover:bg-amber-100/60 border-amber-300 cursor-pointer'
                                : 'bg-stone-50 hover:bg-emerald-50/50 border-stone-200 hover:border-emerald-300 cursor-pointer'
                            }`}
                            title={!isExercisesUnlocked ? 'Vui lòng xem đủ 80% video bài giảng để mở khóa bài tập này' : ''}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {isSolvedProb ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 fill-emerald-100 shrink-0" />
                                ) : null}
                                <span
                                  className={`font-bold text-xs line-clamp-1 ${
                                    !isExercisesUnlocked
                                      ? 'text-stone-500'
                                      : isSolvedProb
                                      ? 'text-emerald-950 font-extrabold'
                                      : 'text-stone-900 group-hover:text-emerald-700 transition-colors'
                                  }`}
                                >
                                  {pIdx + 1}. {prob.title}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500 pt-1">
                              <span className="text-[10px] text-stone-500 font-semibold">{prob.category || 'Bài tập thực hành'}</span>
                              {isExercisesUnlocked ? (
                                isSolvedProb ? (
                                  <span className="text-emerald-800 font-black inline-flex items-center gap-1 bg-emerald-100/90 border border-emerald-300 px-2.5 py-0.5 rounded-full text-[10.5px]">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Đã hoàn thành</span>
                                  </span>
                                ) : isAttemptedProb ? (
                                  <span className="text-amber-800 font-bold inline-flex items-center gap-1 bg-amber-100/80 px-2.5 py-0.5 rounded-full text-[10.5px]">
                                    <span>Làm lại</span>
                                    <Play className="w-3 h-3 fill-amber-700" />
                                  </span>
                                ) : (
                                  <span className="text-emerald-700 font-bold inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                                    <span>Làm bài ngay</span>
                                    <Play className="w-3 h-3 fill-emerald-700" />
                                  </span>
                                )
                              ) : (
                                <span className="text-stone-400 font-bold inline-flex items-center gap-1">
                                  <Lock className="w-3 h-3 text-stone-400" />
                                  <span>Bị khóa</span>
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-6 text-center text-stone-400 text-xs italic bg-stone-50 rounded-2xl border border-dashed border-stone-200">
                      Bài học này hiện chưa có bài tập đi kèm riêng. Bạn có thể luyện tập ở danh sách tổng bài tập môn học.
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </div>
      </div>

      <ChallengeTestModal
        lessonId={lesson.id}
        lessonTitle={lesson.title}
        subjectCode={subject.code}
        subjectName={subject.name}
        isOpen={showChallengeModal}
        onClose={() => setShowChallengeModal(false)}
        onCompleted={() => {
          setShowChallengeModal(false);
          fetchPersonalizationData();
        }}
      />
    </div>
  </div>
  );
};

