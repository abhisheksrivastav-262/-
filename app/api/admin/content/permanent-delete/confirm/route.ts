import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getVerifiedRole } from '../../../../../auth/server';
import { SECURE_PERMANENT_DELETE_ENABLED, isActiveSuperAdmin } from '../../permanent-delete-config.mjs';
import { createDeleteConfirmation } from '../../permanent-delete-token.mjs';
import { describeContentDeleteTarget } from '../../permanent-delete-targets.mjs';

export const runtime = 'nodejs';

function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

function serverClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

export async function POST(request: Request) {
  const auth = await getVerifiedRole();
  if (!isActiveSuperAdmin(auth)) return NextResponse.json({ error: 'सक्रिय Super Admin लॉगिन आवश्यक है।' }, { status: 403 });
  if (!sameOrigin(request)) return NextResponse.json({ error: 'सुरक्षा जाँच विफल हुई; उसी वेबसाइट से अनुरोध करें।' }, { status: 403 });
  if (!SECURE_PERMANENT_DELETE_ENABLED) return NextResponse.json({ error: 'स्थायी deletion अस्थायी रूप से बंद है। अभी Archive का उपयोग करें।' }, { status: 410 });

  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'अमान्य अनुरोध।' }, { status: 400 }); }
  const type = String(body.type || '');
  const id = String(body.id || '');
  const target = describeContentDeleteTarget(type);
  if (!target || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: 'अमान्य content type या record ID।' }, { status: 400 });
  }
  const db = serverClient();
  if (!db) return NextResponse.json({ error: 'Server database configuration is unavailable.' }, { status: 503 });

  let query = db.from(target.table).select(`id,${target.titleColumn}`).eq('id', id);
  if (target.pageSlug) query = query.eq('page_slug', target.pageSlug);
  const { data: record, error: readError } = await query.maybeSingle();
  if (readError) return NextResponse.json({ error: 'रिकॉर्ड की पुष्टि नहीं हो सकी।' }, { status: 503 });
  if (!record) return NextResponse.json({ error: 'यह सामग्री अब उपलब्ध नहीं है।' }, { status: 404 });

  const displayName = String((record as unknown as Record<string, unknown>)[target.titleColumn] || '').trim() || `${labelsForType(type)} (${id.slice(0, 8)})`;
  const confirmation = createDeleteConfirmation();
  const { error: clearError } = await db.from('admin_content_delete_confirmations')
    .delete().eq('actor_id', auth.user!.id).eq('content_type', type).eq('record_id', id).eq('action', 'permanent_delete');
  if (clearError) return NextResponse.json({ error: 'पुरानी confirmation सुरक्षित रूप से invalidate नहीं हुई; deletion रोका गया।' }, { status: 503 });

  const { error: insertError } = await db.from('admin_content_delete_confirmations').insert({
    token_hash: confirmation.tokenHash,
    actor_id: auth.user!.id,
    content_type: type,
    record_id: id,
    action: 'permanent_delete',
    expires_at: confirmation.expiresAt,
  });
  if (insertError) return NextResponse.json({ error: 'Deletion confirmation सुरक्षित रूप से जारी नहीं हुई।' }, { status: 503 });

  return NextResponse.json({
    token: confirmation.token,
    expiresAt: confirmation.expiresAt,
    contentType: type,
    contentLabel: labelsForType(type),
    recordId: id,
    recordTitle: displayName,
  }, { headers: { 'Cache-Control': 'no-store, private' } });
}

function labelsForType(type: string) {
  return type.replaceAll('_', ' ');
}
