import { NextResponse } from 'next/server';
import { getAdminActor, isUnitInScope } from '../../../../../auth/admin';

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, { params }: { params: Promise<{ memberId: string }> }) {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db) return NextResponse.json({ error: error || 'सक्रिय Admin सत्र आवश्यक है।' }, { status: 403 });
  if (!['admin', 'super_admin'].includes(actor.role)) return NextResponse.json({ error: 'केवल Admin या Super Admin सार्वजनिक सदस्य सूची प्रबंधित कर सकते हैं।' }, { status: 403 });

  const { memberId } = await params;
  if (!UUID_PATTERN.test(memberId)) return NextResponse.json({ error: 'सदस्य संदर्भ मान्य नहीं है।' }, { status: 400 });
  let body: Record<string, unknown>;
  try { body = await request.json(); if (!body || Array.isArray(body) || typeof body !== 'object') throw new Error('invalid'); }
  catch { return NextResponse.json({ error: 'अमान्य अनुरोध।' }, { status: 400 }); }
  if (typeof body.public_directory !== 'boolean' || typeof body.public_photo !== 'boolean') {
    return NextResponse.json({ error: 'सदस्य सूची और फोटो की स्थिति स्पष्ट होनी चाहिए।' }, { status: 400 });
  }
  if (body.public_photo && !body.public_directory) return NextResponse.json({ error: 'फोटो दिखाने के लिए सदस्य सूची में नाम दिखना आवश्यक है।' }, { status: 400 });

  const { data: member, error: queryError } = await db.from('members')
    .select('id,status,unit_id,photo_path,public_directory_consent,public_photo_consent')
    .eq('id', memberId).maybeSingle();
  if (queryError) return NextResponse.json({ error: 'सदस्य की सार्वजनिक स्थिति जाँची नहीं जा सकी।' }, { status: 503 });
  if (!member || member.status !== 'approved') return NextResponse.json({ error: 'केवल approved सदस्य का public profile बदला जा सकता है।' }, { status: 404 });
  if (actor.role !== 'super_admin' && !await isUnitInScope(db, actor, member.unit_id)) return NextResponse.json({ error: 'यह सदस्य आपके संगठन क्षेत्र में नहीं है।' }, { status: 403 });
  if (body.public_directory && member.public_directory_consent !== true) return NextResponse.json({ error: 'सदस्य की सार्वजनिक नाम-सूची सहमति दर्ज नहीं है।' }, { status: 409 });
  if (body.public_photo && member.public_photo_consent !== true) return NextResponse.json({ error: 'सदस्य की फोटो प्रकाशित करने की अलग सहमति दर्ज नहीं है।' }, { status: 409 });
  if (body.public_photo && !member.photo_path) return NextResponse.json({ error: 'इस सदस्य की फोटो उपलब्ध नहीं है।' }, { status: 409 });

  const publicPhoto = body.public_directory ? body.public_photo : false;
  const { error: updateError } = await db.from('members').update({ public_directory: body.public_directory, public_photo: publicPhoto })
    .eq('id', memberId).eq('status', 'approved');
  if (updateError) return NextResponse.json({ error: 'सदस्य सूची की स्थिति अपडेट नहीं हुई। Migration 010 लागू है?' }, { status: 503 });
  const { error: logError } = await db.from('activity_logs').insert({
    actor_id: actor.user.id, target_user_id: null, org_unit_id: member.unit_id,
    action: body.public_directory ? 'membership.public_profile.enabled' : 'membership.public_profile.disabled',
    entity_type: 'members', entity_id: memberId,
    details: { public_directory: body.public_directory, public_photo: publicPhoto },
  });
  if (logError) console.error('Member public profile audit entry failed:', logError.code || 'database_error');
  return NextResponse.json({ ok: true, public_directory: body.public_directory, public_photo: publicPhoto }, { headers: { 'Cache-Control': 'private, no-store' } });
}
