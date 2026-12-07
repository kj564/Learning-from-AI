/**
 * API: /api/v1/experiments/event — track A/B exposure/conversion events.
 * Per pelajarin RECON-DEEP-v12 §3.3: POST {unit, test_key, event_type, metadata}
 * → { data: { status: 'received' } }
 *
 * Marks assignment as exposed (if event_type = 'exposure').
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';

export async function POST(req: NextRequest) {
  const user = await ensureDevUser(req);
  const body = await req.json().catch(() => ({}));
  const { test_key, event_type, metadata, unit } = body as any;

  if (!test_key || !event_type) {
    return error('VALIDATION_ERROR', 'test_key and event_type are required', 422);
  }

  const unitId = unit || user.id;

  // Mark as exposed if exposure event
  if (event_type === 'exposure') {
    await db.experimentAssignment.updateMany({
      where: { testKey: test_key, unitId: unitId, exposed: false },
      data: { exposed: true },
    });
  }

  // In prod: store event in analytics table. In dev: just acknowledge.
  // (pelajarin stores via /analytics/track which we already have)

  return setDevUserCookie(success({
    status: 'received',
  }), user.id);
}
