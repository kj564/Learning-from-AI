/**
 * API: /api/v1/experiments — A/B experiment assignments.
 * Per pelajarin RECON-DEEP-v12 §3.3: GET ?unit=<unit_id>
 * → { data: { unit, assignments: { testKey: variant } } }
 *
 * Returns user's assigned variants for all active experiments.
 * Auto-assigns if no existing assignment (random or first variant).
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success } from '@/lib/learning';
import { db } from '@/lib/db';

export async function GET(req: NextRequest) {
  const user = await ensureDevUser(req);
  const { searchParams } = new URL(req.url);
  const unit = searchParams.get('unit') || user.id;

  // Get all active experiments
  const experiments = await db.experiment.findMany({ where: { active: true } });

  // Get or create assignments for this unit
  const assignments: Record<string, string> = {};
  for (const exp of experiments) {
    let assignment = await db.experimentAssignment.findUnique({
      where: { testKey_unitId: { testKey: exp.testKey, unitId: unit } },
    });
    if (!assignment) {
      // Auto-assign: pick first variant (deterministic by unit hash)
      const variants = JSON.parse(exp.variantsJson || '["control"]') as string[];
      const hash = hashString(unit + exp.testKey);
      const variant = variants[hash % variants.length] || 'control';
      assignment = await db.experimentAssignment.create({
        data: { testKey: exp.testKey, unitId: unit, variant, exposed: false },
      });
    }
    assignments[exp.testKey] = assignment.variant;
  }

  return setDevUserCookie(success({
    unit,
    assignments,
  }), user.id);
}

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}
