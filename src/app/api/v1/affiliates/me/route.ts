/**
 * API: /api/v1/affiliates/me — affiliate registration check.
 * Per pelajarin RECON-DEEP-v7: GET → { data: { registered: bool } }
 *
 * Simple boolean — is the current user registered as an affiliate?
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success } from '@/lib/learning';
import { db } from '@/lib/db';

export async function GET(req: NextRequest) {
  const user = await ensureDevUser(req);

  // Check if user has an affiliate code
  const code = await db.affiliateCode.findUnique({ where: { userId: user.id } });

  return setDevUserCookie(success({
    registered: !!code,
  }), user.id);
}
