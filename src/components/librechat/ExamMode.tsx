'use client';

/**
 * ExamMode — standalone exam player (P1 SA+Exam).
 *
 * Plays a mixed exam paper assembled from questions across notes/modules:
 * one question per screen, countdown timer, MC option buttons or a
 * short-answer text field, then a score screen with per-question review.
 * SA answers are graded client-side with the same keyword grading the
 * server uses for quiz completion (src/lib/quiz-grading.ts).
 *
 * Wired into BimoApp via BimoExamsView (user menu → Exams → click exam → ExamMode).
 * Usage:
 *   <ExamMode examId={exam.id} durationMinutes={30} onExit={...} />
 *   // or with pre-loaded questions (no fetch):
 *   <ExamMode questions={paper.questions} title="Ujian Biologi" onExit={...} />
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Clock, CheckCircle, XCircle, ChevronLeft, ChevronRight, Flag,
  RotateCcw, Trophy, Loader2, X, Lightbulb, FileText, Play, GraduationCap,
} from 'lucide-react';
import { toast } from 'sonner';
import { getExam, processExam } from '@/lib/pelajarin-api';
import { gradeShortAnswer, gradeMultipleChoice } from '@/lib/quiz-grading';

export interface ExamQuestion {
  id?: string;
  question_id?: string;
  type: 'mc' | 'sa';
  question: string;
  options?: string[] | null;
  keywords?: string[];
  answer: string;
  explanation?: string | null;
  hint?: string | null;
  difficulty?: string;
  xp?: number;
  note_title?: string | null;
}

export interface ExamResult {
  correct: number;
  total: number;
  score: number; // 0..1
  xpEarned: number;
  perQuestion: Array<{ question: ExamQuestion; correct: boolean; given: string | number | null }>;
}

export interface ExamModeProps {
  /** Load this exam (GET /exams/{id}); its latest paper is played. */
  examId?: string;
  /** Play a specific paper of the exam instead of the latest one. */
  paperId?: string;
  /** Pre-loaded questions — skips the fetch entirely when given. */
  questions?: ExamQuestion[];
  title?: string;
  /** Countdown in minutes (default 30). 0 = no timer. */
  durationMinutes?: number;
  onExit?: () => void;
  onFinish?: (result: ExamResult) => void;
}

type Phase = 'loading' | 'intro' | 'playing' | 'finished';

const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-body font-semibold rounded-full select-none transition-all duration-100 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:translate-y-[2px] bg-primary text-text-inverse shadow-[0_4px_0_var(--color-primary-dark)] hover:bg-primary-hover active:shadow-[0_2px_0_var(--color-primary-dark)] focus-visible:ring-primary h-11 px-5 text-[15px]';
const BTN_NEUTRAL =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-body font-semibold rounded-full select-none transition-all duration-100 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:translate-y-[2px] bg-neutral text-text-primary shadow-[0_4px_0_var(--color-neutral-edge)] hover:brightness-105 active:shadow-[0_2px_0_var(--color-neutral-edge)] focus-visible:ring-primary h-9 px-4 text-sm';
const BTN_GHOST =
  'inline-flex h-11 items-center gap-2 rounded-xl px-3 font-heading text-sm font-bold text-text-secondary disabled:opacity-40';

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ExamMode({
  examId,
  paperId,
  questions: presetQuestions,
  title,
  durationMinutes = 30,
  onExit,
  onFinish,
}: ExamModeProps) {
  const [phase, setPhase] = useState<Phase>(presetQuestions ? 'intro' : 'loading');
  const [questions, setQuestions] = useState<ExamQuestion[]>(presetQuestions || []);
  const [examTitle, setExamTitle] = useState(title || 'Ujian');
  const [hasPaper, setHasPaper] = useState(!!presetQuestions);
  const [processing, setProcessing] = useState(false);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string | number>>({});
  const [showHint, setShowHint] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(durationMinutes * 60);
  const [result, setResult] = useState<ExamResult | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadExam = useCallback(async () => {
    if (!examId) return;
    setPhase('loading');
    try {
      const res: any = await getExam(examId);
      const exam = res?.data ?? res;
      setExamTitle(exam?.title || title || 'Ujian');
      const papers: Array<{ id: string; questions?: ExamQuestion[] }> = exam?.papers || [];
      const paper = paperId
        ? papers.find((p) => p.id === paperId)
        : papers[papers.length - 1];
      if (paper && Array.isArray(paper.questions) && paper.questions.length > 0) {
        setQuestions(paper.questions);
        setHasPaper(true);
        setPhase('intro');
      } else {
        setQuestions([]);
        setHasPaper(false);
        setPhase('intro');
      }
    } catch {
      toast.error('Gagal memuat ujian');
      setPhase('intro');
    }
  }, [examId, paperId, title]);

  useEffect(() => {
    if (!presetQuestions && examId) loadExam();
  }, [presetQuestions, examId, loadExam]);

  // Countdown — auto-submits when time runs out.
  useEffect(() => {
    if (phase !== 'playing' || durationMinutes <= 0) return;
    timerRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [phase, durationMinutes]);

  const finish = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    const perQuestion = questions.map((q, i) => {
      const given = answers[i] ?? null;
      const correct =
        q.type === 'sa'
          ? gradeShortAnswer(typeof given === 'string' ? given : '', q.answer, q.keywords || []).correct
          : gradeMultipleChoice(
              typeof given === 'number' ? given : (given as string | null),
              q.options || [],
              q.answer,
            );
      return { question: q, correct, given };
    });
    const correctCount = perQuestion.filter((r) => r.correct).length;
    const xpEarned = perQuestion.reduce((sum, r) => sum + (r.correct ? (r.question.xp ?? 10) : 0), 0);
    const res: ExamResult = {
      correct: correctCount,
      total: questions.length,
      score: questions.length > 0 ? correctCount / questions.length : 0,
      xpEarned,
      perQuestion,
    };
    setResult(res);
    setPhase('finished');
    onFinish?.(res);
  }, [questions, answers, onFinish]);

  // Auto-submit at 0:00.
  useEffect(() => {
    if (phase === 'playing' && durationMinutes > 0 && secondsLeft <= 0) finish();
  }, [secondsLeft, phase, durationMinutes, finish]);

  async function handleProcess() {
    if (!examId) return;
    setProcessing(true);
    try {
      await processExam(examId, {});
      toast.success('Soal ujian disusun!');
      await loadExam();
    } catch {
      toast.error('Gagal menyusun soal ujian');
    } finally {
      setProcessing(false);
    }
  }

  function restart() {
    setAnswers({});
    setCurrent(0);
    setShowHint(false);
    setSecondsLeft(durationMinutes * 60);
    setResult(null);
    setPhase('playing');
  }

  const total = questions.length;
  const answeredCount = Object.keys(answers).length;

  // ---- Loading ---------------------------------------------------------
  if (phase === 'loading') {
    return (
      <div className="mx-auto flex w-full max-w-[1120px] flex-col items-center justify-center py-20">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-light">
          <Loader2 size={24} className="animate-spin text-primary" />
        </div>
        <p className="mt-4 text-sm text-text-secondary">Memuat ujian...</p>
      </div>
    );
  }

  // ---- Intro / no paper yet --------------------------------------------
  if (phase === 'intro') {
    return (
      <div className="mx-auto w-full max-w-[1120px] px-[clamp(28px,5vw,72px)] pb-20 pt-8 max-lg:px-5 max-lg:pb-[72px]">
        <div className="mx-auto flex min-h-[calc(100dvh-11rem)] w-full max-w-2xl flex-col px-5 py-8">
          <div className="m-auto w-full text-center">
            <GraduationCap size={48} className="mx-auto mb-4 text-text-muted" />
            <p className="mb-2 text-base font-semibold text-text-primary">{examTitle}</p>
            {hasPaper ? (
              <>
                <p className="mb-6 text-sm text-text-secondary">
                  {total} soal campuran lintas modul
                  {durationMinutes > 0 ? ` · ${durationMinutes} menit` : ' · tanpa batas waktu'}.
                  Jawab semua soal, lalu lihat skormu.
                </p>
                <div className="flex items-center justify-center gap-3">
                  {onExit && (
                    <button type="button" onClick={onExit} className={BTN_NEUTRAL}>Kembali</button>
                  )}
                  <button
                    type="button"
                    onClick={() => { setSecondsLeft(durationMinutes * 60); setPhase('playing'); }}
                    className={BTN_PRIMARY}
                  >
                    <Play size={16} /> Mulai Ujian
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mb-6 text-sm text-text-secondary">
                  Ujian ini belum punya soal. Susun soal dari kuis-kuis di catatan sumbernya dulu.
                </p>
                <div className="flex items-center justify-center gap-3">
                  {onExit && (
                    <button type="button" onClick={onExit} className={BTN_NEUTRAL}>Kembali</button>
                  )}
                  <button type="button" onClick={handleProcess} disabled={processing || !examId} className={BTN_PRIMARY}>
                    {processing ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
                    Susun Soal
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---- Finished: score + review ----------------------------------------
  if (phase === 'finished' && result) {
    const pct = Math.round(result.score * 100);
    return (
      <div className="mx-auto w-full max-w-[1120px] px-[clamp(28px,5vw,72px)] pb-20 pt-8 max-lg:px-5 max-lg:pb-[72px]">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-5 py-8">
          <div className="text-center">
            <Trophy size={48} className="mx-auto mb-4 text-primary" />
            <p className="mb-1 text-2xl font-bold text-text-primary">{pct}%</p>
            <p className="text-sm text-text-secondary">
              {result.correct} dari {result.total} soal benar · +{result.xpEarned} XP
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button type="button" onClick={restart} className={BTN_NEUTRAL}>
                <RotateCcw size={16} /> Ulangi Ujian
              </button>
              {onExit && (
                <button type="button" onClick={onExit} className={BTN_PRIMARY}>Selesai</button>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-3">
            {result.perQuestion.map((r, i) => {
              const givenText =
                r.given === null || r.given === undefined
                  ? '(tidak dijawab)'
                  : typeof r.given === 'number'
                    ? (r.question.options?.[r.given] ?? String(r.given))
                    : r.given;
              return (
                <div key={i} className={`rounded-2xl p-4 ${r.correct ? 'bg-success-light' : 'bg-error-light'}`}>
                  <div className="mb-1 flex items-start gap-2">
                    {r.correct
                      ? <CheckCircle size={18} className="mt-0.5 shrink-0 text-success" />
                      : <XCircle size={18} className="mt-0.5 shrink-0 text-error" />}
                    <p className="text-sm font-semibold text-text-primary">{i + 1}. {r.question.question}</p>
                  </div>
                  <p className="pl-6 text-sm text-text-secondary">Jawabanmu: {givenText}</p>
                  {!r.correct && (
                    <p className="pl-6 text-sm text-text-secondary">Jawaban benar: {r.question.answer}</p>
                  )}
                  {r.question.explanation && (
                    <p className="pl-6 text-sm text-text-primary">{r.question.explanation}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ---- Playing -----------------------------------------------------------
  const q = questions[current];
  if (!q) return null;
  const isSa = q.type === 'sa';
  const options: string[] = q.options || [];
  const given = answers[current];
  const timeUp = durationMinutes > 0 && secondsLeft <= 0;

  return (
    <div className="mx-auto w-full max-w-[1120px] px-[clamp(28px,5vw,72px)] pb-20 pt-8 max-lg:px-5 max-lg:pb-[72px]">
      <div className="mx-auto flex min-h-[calc(100dvh-11rem)] w-full max-w-2xl flex-col px-5 py-8">
        <div className="m-auto w-full">
          <div className="flex flex-col gap-6">
            {/* Top bar: counter + timer + exit */}
            <div className="flex items-center justify-between gap-3">
              <span className="font-body text-sm font-medium text-text-secondary">
                {current + 1} / {total} · {answeredCount} terjawab
              </span>
              <div className="flex items-center gap-2">
                {durationMinutes > 0 && (
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-body text-xs font-semibold ${secondsLeft < 300 ? 'bg-error-light text-error' : 'bg-surface-tertiary text-text-secondary'}`}>
                    <Clock size={14} /> {formatTime(secondsLeft)}
                  </span>
                )}
                {onExit && (
                  <button type="button" onClick={onExit} className={BTN_NEUTRAL} aria-label="Keluar dari ujian">
                    <X size={16} />
                  </button>
                )}
              </div>
            </div>

            {/* Progress bar */}
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-tertiary">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${(answeredCount / Math.max(1, total)) * 100}%` }}
              />
            </div>

            {/* Question */}
            <div className="py-2">
              {q.note_title && (
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">{q.note_title}</p>
              )}
              <h2 className="mb-4 font-heading text-xl font-bold text-text-primary sm:text-2xl">
                <div className="rich-text space-y-3"><p className="leading-relaxed">{q.question}</p></div>
              </h2>
              {q.hint && (
                <button type="button" onClick={() => setShowHint((v) => !v)} className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-warning-light px-3 py-1.5 font-body text-xs font-semibold text-warning transition-colors hover:bg-warning-light/70">
                  <Lightbulb size={12} /> Show Hint
                </button>
              )}
              {showHint && q.hint && (
                <div className="mb-4 rounded-xl bg-warning-light p-4"><p className="text-sm text-text-primary">{q.hint}</p></div>
              )}

              {isSa ? (
                <textarea
                  value={typeof given === 'string' ? given : ''}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [current]: e.target.value }))}
                  placeholder="Ketik jawaban singkatmu di sini..."
                  rows={3}
                  className="w-full resize-none rounded-2xl border-2 border-border bg-surface p-4 font-body text-sm text-text-primary outline-none focus:border-primary"
                />
              ) : (
                <div className="grid gap-3">
                  {options.map((opt, oi) => {
                    const isSelected = given === oi;
                    return (
                      <button
                        key={oi}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [current]: oi }))}
                        className={`flex items-center gap-3 rounded-2xl p-4 text-left transition-all ${isSelected ? 'bg-primary-light' : 'bg-surface-tertiary hover:bg-border'}`}
                      >
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold ${isSelected ? 'bg-primary text-text-inverse' : 'bg-surface-secondary text-text-secondary'}`}>
                          {String.fromCharCode(65 + oi)}
                        </div>
                        <span className="flex-1 font-body text-sm font-medium text-text-primary">{opt}</span>
                        {isSelected && <CheckCircle size={18} className="ml-auto flex-none text-primary" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Prev / Next / Submit */}
              <div className="mt-6 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => { if (current > 0) { setCurrent((c) => c - 1); setShowHint(false); } }}
                  disabled={current === 0}
                  className={BTN_GHOST}
                >
                  <ChevronLeft size={16} /> Previous
                </button>
                {current < total - 1 ? (
                  <button
                    type="button"
                    onClick={() => { setCurrent((c) => c + 1); setShowHint(false); }}
                    className={BTN_PRIMARY}
                  >
                    Next <ChevronRight size={16} />
                  </button>
                ) : (
                  <button type="button" onClick={finish} disabled={timeUp} className={BTN_PRIMARY}>
                    <Flag size={16} /> Selesai &amp; Lihat Skor
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
