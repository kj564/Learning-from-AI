/**
 * API: /api/v1/mabar/challenges/runs/[run_id] — submit answer / advance.
 * Per pelajarin RECON-DEEP-v9: POST { token, value? } → two modes:
 *
 * 1. Submit answer: { token, value: "<option_id>" }
 *    → { data: { index, answer: { value, correct, points, ms }, question: {...with correctOptionId}, score, streak, last } }
 *
 * 2. Advance to next: { token } (no value)
 *    → { data: { done: bool, step: { runId, token, playerId, index, total, seconds, question, serverNow } | { done, score, correct, ms, improved } } }
 *
 * Scoring formula (reverse-engineered from pelajarin):
 *   points = 1000 * (1 - response_ms / (2 * seconds_per_question * 1000))
 *   correct + fast = high points (max 1000 if instant)
 *   correct + slow = low (→ 0 if response_ms = 2× seconds)
 *   wrong = 0 points
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';

function sanitizeQuestion(q: any, revealAnswer: boolean) {
  return {
    id: q.id,
    type: q.type || 'mc',
    prompt: q.prompt,
    image: q.image || null,
    options: (q.options || []).map((o: any) => ({ id: o.id, text: o.text, image: o.image || null })),
    correctOptionId: revealAnswer ? q.correctOptionId : null,
    acceptedAnswers: q.acceptedAnswers || [],
    slider: q.slider || null,
  };
}

function calculatePoints(responseMs: number, secondsPerQuestion: number): number {
  // pelajarin formula: 1000 * (1 - ms / (2 * seconds * 1000))
  const max = 2 * secondsPerQuestion * 1000;
  const factor = Math.max(0, 1 - responseMs / max);
  return Math.round(1000 * factor);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ run_id: string }> }) {
  const user = await ensureDevUser(req);
  const { run_id } = await params;
  const body = await req.json().catch(() => ({}));
  const { token, value } = body as any;

  if (!token) {
    return error('VALIDATION_ERROR', 'token is required', 422);
  }

  // Find the run by token (token auth, NOT JWT — pelajarin pattern)
  const run = await db.mabarRun.findUnique({ where: { token } });
  if (!run || run.id !== run_id) {
    return error('NOT_FOUND', 'Run not found', 404);
  }
  if (run.playerId !== user.id) {
    return error('FORBIDDEN', 'Not your run', 403);
  }
  if (run.done) {
    return error('GONE', 'Run already completed', 410);
  }

  const challenge = await db.mabarChallenge.findUnique({ where: { id: run.challengeId } });
  if (!challenge) {
    return error('NOT_FOUND', 'Challenge not found', 404);
  }
  const quiz = await db.mabarQuiz.findUnique({ where: { id: challenge.quizId } });
  if (!quiz) {
    return error('NOT_FOUND', 'Quiz not found', 404);
  }
  const questions = JSON.parse(quiz.questionsJson || '[]');
  const answers = JSON.parse(run.answersJson || '[]');

  if (value !== undefined) {
    // === SUBMIT ANSWER ===
    const currentQuestion = questions[run.currentIndex];
    if (!currentQuestion) {
      return error('GONE', 'No more questions', 410);
    }

    // Calculate response time (from question start — we track via answers length * rough estimate)
    // In real pelajarin, client sends ms; here we approximate from last answer timestamp
    const lastAnswer = answers[answers.length - 1];
    const questionStartMs = lastAnswer?.answeredAt ? new Date(lastAnswer.answeredAt).getTime() : run.startedAt.getTime();
    const responseMs = Date.now() - questionStartMs;

    // Check correctness
    const correctOptionId = currentQuestion.correctOptionId;
    const isCorrect = value === correctOptionId;
    const points = isCorrect ? calculatePoints(responseMs, challenge.secondsPerQuestion) : 0;

    // Update streak
    const newStreak = isCorrect ? run.streak + 1 : 0;

    // Record answer
    const answerRecord = {
      questionId: currentQuestion.id,
      value,
      correct: isCorrect,
      points,
      ms: responseMs,
      answeredAt: new Date().toISOString(),
    };
    answers.push(answerRecord);

    const newScore = run.score + points;
    const isLast = run.currentIndex === questions.length - 1;

    await db.mabarRun.update({
      where: { id: run.id },
      data: {
        score: newScore,
        streak: newStreak,
        answersJson: JSON.stringify(answers),
      },
    });

    return setDevUserCookie(success({
      index: run.currentIndex,
      answer: {
        value,
        correct: isCorrect,
        points,
        ms: responseMs,
      },
      question: sanitizeQuestion(currentQuestion, true), // reveal correctOptionId
      score: newScore,
      streak: newStreak,
      last: isLast,
    }), user.id);

  } else {
    // === ADVANCE TO NEXT ===
    const nextIndex = run.currentIndex + 1;

    if (nextIndex >= questions.length) {
      // === FINAL RESULTS ===
      const correctCount = answers.filter((a: any) => a.correct).length;
      const totalMs = answers.reduce((sum: number, a: any) => sum + a.ms, 0);

      await db.mabarRun.update({
        where: { id: run.id },
        data: {
          currentIndex: nextIndex,
          done: true,
          completedAt: new Date(),
        },
      });

      // Update challenge entries (scoreboard)
      const entries = JSON.parse(challenge.entriesJson || '[]');
      const existingEntryIndex = entries.findIndex((e: any) => e.playerId === user.id);
      const entry = {
        playerId: user.id,
        name: run.playerName,
        avatar: run.playerAvatar || 'pai',
        score: run.score,
        correct: correctCount,
        total: questions.length,
        ms: totalMs,
        at: Date.now(),
      };
      const improved = existingEntryIndex === -1 || run.score > (entries[existingEntryIndex]?.score || 0);
      if (existingEntryIndex >= 0) {
        if (improved) entries[existingEntryIndex] = entry;
      } else {
        entries.push(entry);
      }
      // Sort by score desc
      entries.sort((a: any, b: any) => b.score - a.score);
      await db.mabarChallenge.update({
        where: { id: challenge.id },
        data: { entriesJson: JSON.stringify(entries) },
      });

      return setDevUserCookie(success({
        done: true,
        score: run.score,
        correct: correctCount,
        ms: totalMs,
        improved,
      }), user.id);
    }

    // Next question
    await db.mabarRun.update({
      where: { id: run.id },
      data: { currentIndex: nextIndex },
    });

    const nextQuestion = sanitizeQuestion(questions[nextIndex], false);

    return setDevUserCookie(success({
      done: false,
      step: {
        runId: run.id,
        token: run.token,
        playerId: user.id,
        index: nextIndex,
        total: questions.length,
        seconds: challenge.secondsPerQuestion,
        question: nextQuestion,
        serverNow: Date.now(),
      },
    }), user.id);
  }
}
