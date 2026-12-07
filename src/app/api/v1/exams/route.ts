/**
 * API: /api/v1/exams — list + create exams.
 *
 * GET  — page-based list, ?page&limit&search&subject_id
 * POST — create an exam { title, exam_type?, subject_id? }
 *        (questions are assembled later via POST /exams/[id]/process)
 *
 * Follows the repo's route pattern: dev-cookie auth via ensureDevUser,
 * {data} / {error} envelope from @/lib/learning, and the weekly exam
 * quota from PLAN_LIMITS (same as notes: getUsage + incrementUsage).
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, successWithPagination, error, validationError, parsePagination, pagePaginationMeta, getUsage, incrementUsage } from '@/lib/learning';
import { db } from '@/lib/db';

export async function GET(req: NextRequest) {
  const user = await ensureDevUser(req);
  const { page, limit } = parsePagination(req);
  const url = new URL(req.url);
  const search = url.searchParams.get('search') || '';
  const subjectId = url.searchParams.get('subject_id') || '';

  const where = {
    userId: user.id,
    ...(subjectId ? { subjectId } : {}),
    ...(search ? { title: { contains: search } } : {}),
  };

  const [exams, totalCount] = await Promise.all([
    db.exam.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: { subject: true, papers: { select: { id: true, title: true } } },
    }),
    db.exam.count({ where }),
  ]);

  return setDevUserCookie(successWithPagination(
    exams.map((e: Parameters<typeof serializeExam>[0]) => serializeExam(e)),
    pagePaginationMeta(page, limit, totalCount),
  ), user.id);
}

export async function POST(req: NextRequest) {
  const user = await ensureDevUser(req);
  const body = await req.json().catch(() => ({}));
  const { title, exam_type, subject_id } = body as any;

  if (!title || typeof title !== 'string' || !title.trim()) {
    return setDevUserCookie(validationError([{ field: 'body.title', message: 'Required', type: 'invalid_type' }]), user.id);
  }

  const usage = await getUsage(user.id);
  if (usage && !usage.canCreateExam) {
    return setDevUserCookie(error('LIMIT_EXCEEDED', 'Weekly exam limit reached. Upgrade to create more exams.', 402), user.id);
  }

  if (subject_id) {
    const subject = await db.subject.findUnique({ where: { id: subject_id } });
    if (!subject || subject.userId !== user.id) {
      return setDevUserCookie(validationError([{ field: 'body.subject_id', message: 'Subject not found', type: 'invalid_type' }]), user.id);
    }
  }

  const exam = await db.exam.create({
    data: {
      userId: user.id,
      title: title.trim(),
      examType: exam_type || 'quiz',
      status: 'pending',
      subjectId: subject_id || null,
    },
    include: { subject: true, papers: { select: { id: true, title: true } } },
  });

  await incrementUsage(user.id, 'examsUsed');

  return setDevUserCookie(success(serializeExam(exam), 201), user.id);
}

function serializeExam(e: {
  id: string; title: string; examType: string; status: string;
  subjectId: string | null; subjectIcon: string | null; subjectIconColor: string | null;
  paperCount: number; insightsCount: number;
  errorMessage: string | null; errorCode: string | null;
  createdAt: Date; updatedAt: Date;
  subject?: { id: string; name: string; icon: string | null; iconColor: string | null } | null;
  papers?: Array<{ id: string; title: string | null }>;
}) {
  return {
    id: e.id,
    title: e.title,
    exam_type: e.examType,
    status: e.status,
    subject_id: e.subjectId,
    subject_icon: e.subjectIcon,
    subject_icon_color: e.subjectIconColor,
    subject: e.subject ? { id: e.subject.id, name: e.subject.name, icon: e.subject.icon, icon_color: e.subject.iconColor } : null,
    paper_count: e.paperCount,
    insights_count: e.insightsCount,
    error_message: e.errorMessage,
    error_code: e.errorCode,
    papers: (e.papers || []).map((p) => ({ id: p.id, title: p.title })),
    created_at: e.createdAt,
    updated_at: e.updatedAt,
  };
}
