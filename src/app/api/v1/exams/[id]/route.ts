/**
 * API: /api/v1/exams/[id] — get, update, delete a single exam.
 *
 * GET    — exam detail with subject + papers (questions parsed from JSON)
 * PATCH  — update title, exam_type, subject_id
 * DELETE — delete exam (papers cascade)
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error, notFound, forbidden, validationError } from '@/lib/learning';
import { db } from '@/lib/db';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;

  const exam = await db.exam.findUnique({
    where: { id },
    include: { subject: true, papers: { orderBy: { createdAt: 'asc' } } },
  });
  if (!exam) return setDevUserCookie(notFound('Exam not found'), user.id);
  if (exam.userId !== user.id) return setDevUserCookie(forbidden('You can only view your own exams'), user.id);

  return setDevUserCookie(success({
    id: exam.id,
    title: exam.title,
    exam_type: exam.examType,
    status: exam.status,
    subject_id: exam.subjectId,
    subject_icon: exam.subjectIcon,
    subject_icon_color: exam.subjectIconColor,
    subject: exam.subject ? { id: exam.subject.id, name: exam.subject.name, icon: exam.subject.icon, icon_color: exam.subject.iconColor } : null,
    paper_count: exam.paperCount,
    insights_count: exam.insightsCount,
    error_message: exam.errorMessage,
    error_code: exam.errorCode,
    papers: exam.papers.map((p: { id: string; title: string | null; sourceNoteIdsJson: string; questionsJson: string; createdAt: Date }) => ({
      id: p.id,
      title: p.title,
      source_note_ids: safeParseArray(p.sourceNoteIdsJson),
      questions: safeParseArray(p.questionsJson),
      created_at: p.createdAt,
    })),
    created_at: exam.createdAt,
    updated_at: exam.updatedAt,
  }), user.id);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;

  const exam = await db.exam.findUnique({ where: { id } });
  if (!exam) return setDevUserCookie(notFound('Exam not found'), user.id);
  if (exam.userId !== user.id) return setDevUserCookie(forbidden('You can only edit your own exams'), user.id);

  const body = await req.json().catch(() => ({}));
  const { title, exam_type, subject_id } = body as any;

  if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
    return setDevUserCookie(validationError([{ field: 'body.title', message: 'Must be a non-empty string', type: 'invalid_type' }]), user.id);
  }
  if (subject_id) {
    const subject = await db.subject.findUnique({ where: { id: subject_id } });
    if (!subject || subject.userId !== user.id) {
      return setDevUserCookie(validationError([{ field: 'body.subject_id', message: 'Subject not found', type: 'invalid_type' }]), user.id);
    }
  }

  const updated = await db.exam.update({
    where: { id },
    data: {
      ...(title !== undefined ? { title: title.trim() } : {}),
      ...(exam_type !== undefined ? { examType: exam_type } : {}),
      ...(subject_id !== undefined ? { subjectId: subject_id || null } : {}),
    },
  });

  return setDevUserCookie(success({ id: updated.id, title: updated.title, updated_at: updated.updatedAt }), user.id);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;

  const exam = await db.exam.findUnique({ where: { id } });
  if (!exam) return setDevUserCookie(notFound('Exam not found'), user.id);
  if (exam.userId !== user.id) return setDevUserCookie(forbidden('You can only delete your own exams'), user.id);

  await db.exam.delete({ where: { id } });

  return setDevUserCookie(success({ deleted: id }), user.id);
}

function safeParseArray(raw: string): any[] {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
