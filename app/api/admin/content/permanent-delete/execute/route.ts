import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getVerifiedRole } from '../../../../../auth/server';
import { SECURE_PERMANENT_DELETE_ENABLED, isActiveSuperAdmin } from '../../permanent-delete-config.mjs';
import { hashDeleteConfirmation } from '../../permanent-delete-token.mjs';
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
  const tokenHash = hashDeleteConfirmation(body.token);
  if (!target || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) || !tokenHash) {
    return NextResponse.json({ error: 'Confirmation अमान्य है। नया confirmation शुरू करें।' }, { status: 400 });
  }
  const confirmedTitle = typeof body.confirmedTitle === 'string' ? body.confirmedTitle : '';
  const db = serverClient();
  if (!db) return NextResponse.json({ error: 'Server database configuration is unavailable.' }, { status: 503 });

  let query = db.from(target.table).select(`id,${target.titleColumn}`).eq('id', id);
  if (target.pageSlug) query = query.eq('page_slug', target.pageSlug);
  const { data: record, error: readError } = await query.maybeSingle();
  if (readError) return NextResponse.json({ error: 'Deletion target verify नहीं हो सका।' }, { status: 503 });
  if (!record) return NextResponse.json({ error: 'सामग्री अब उपलब्ध नहीं है।' }, { status: 404 });
  const currentTitle = String((record as unknown as Record<string, unknown>)[target.titleColumn] || '').trim() || `${type.replaceAll('_', ' ')} (${id.slice(0, 8)})`;
  if (confirmedTitle !== currentTitle) return NextResponse.json({ error: 'नाम मेल नहीं खाता। रिकॉर्ड नहीं हटाया गया।' }, { status: 400 });

  const { data, error } = await db.rpc('admin_permanently_delete_content', {
    p_actor_id: auth.user!.id,
    p_content_type: type,
    p_record_id: id,
    p_token_hash: tokenHash,
  });
  if (error) {
    console.error('[admin-content] secure delete RPC failed', { type, code: error.code || 'RPC_ERROR' });
    return NextResponse.json({ error: 'सुरक्षित deletion पूरा नहीं हुआ। Confirmation दोबारा लें या सामग्री Archive करें।', code: error.code || 'RPC_ERROR' }, { status: 409 });
  }
  return NextResponse.json({ ok: true, id: data }, { headers: { 'Cache-Control': 'no-store, private' } });
}
