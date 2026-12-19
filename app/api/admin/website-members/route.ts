import { NextResponse } from 'next/server';
import { canReviewStage, getAdminActor, isUnitInScope } from '../../../auth/admin';

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function GET() {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db) return NextResponse.json({ error: error || 'अनुमति नहीं है।' }, { status: 403 });
  if (!['super_admin', 'admin'].includes(actor.role)) {
    return NextResponse.json({ error: 'केवल Admin या Super Admin वेबसाइट सदस्य सूची देख सकते हैं।' }, { status: 403 });
  }

  const [membersResult, appsResult, designationsResult, unitsResult] = await Promise.all([
    db
      .from('members')
      .select('id,user_id,full_name,unit_id,designation_id,state,district,tehsil,block,status,photo_path,public_directory,public_directory_consent,public_photo,public_photo_consent,valid_until,created_at')
      .eq('status', 'approved')
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(1000),
    db
      .from('membership_applications')
      .select('id,full_name,assigned_unit_id,approval_stage,state,district,tehsil,block,status,photo_path,created_at')
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(1000),
    db
      .from('designations')
      .select('id,name,active,sort_order')
      .eq('active', true)
      .order('sort_order')
      .order('name'),
    db
      .from('organizational_units')
      .select('id,name,level,state,district,locality')
      .eq('active', true)
      .limit(2000),
  ]);

  if (membersResult.error || appsResult.error || designationsResult.error || unitsResult.error) {
    return NextResponse.json({ error: 'वेबसाइट सदस्य सूची लोड नहीं हुई।' }, { status: 503 });
  }

  const today = new Date().toISOString().slice(0, 10);
  const eligiblePublicMembers = (membersResult.data || []).filter((member) =>
    member.public_directory === true
      && member.public_directory_consent === true
      && (!member.valid_until || member.valid_until >= today));
  const profileIds = [...new Set(eligiblePublicMembers.map((member) => member.user_id).filter((id): id is string => Boolean(id)))];
  const profilesResult = profileIds.length
    ? await db.from('profiles').select('id,is_active,account_status').in('id', profileIds)
    : { data: [], error: null };
  if (profilesResult.error) return NextResponse.json({ error: 'सार्वजनिक सदस्य क्रमांक की पुष्टि नहीं हो सकी।' }, { status: 503 });
  const profileMap = new Map((profilesResult.data || []).map((profile) => [profile.id, profile]));
  const publicSerials = new Map(eligiblePublicMembers
    .filter((member) => {
      if (!member.user_id) return true;
      const profile = profileMap.get(member.user_id);
      return profile?.is_active === true && profile.account_status === 'active';
    })
    .slice()
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id))
    .map((member, index) => [member.id, index + 1]));

  const designationMap = new Map((designationsResult.data || []).map((d) => [d.id, d.name]));
  const unitMap = new Map((unitsResult.data || []).map((u) => [u.id, u]));

  const scopedMembers = [];
  for (const member of membersResult.data || []) {
    if (actor.role !== 'super_admin' && !await isUnitInScope(db, actor, member.unit_id)) continue;
    const unit = member.unit_id ? unitMap.get(member.unit_id) : null;
    scopedMembers.push({
      id: member.id,
      full_name: member.full_name,
      designation_id: member.designation_id || null,
      designation_name: member.designation_id ? designationMap.get(member.designation_id) || null : null,
      state: member.state || unit?.state || null,
      district: member.district || unit?.district || null,
      tehsil: member.tehsil || null,
      block: member.block || unit?.locality || null,
      unit_id: member.unit_id || null,
      unit_name: unit?.name || null,
      unit_level: unit?.level ?? null,
      has_photo: Boolean(member.photo_path),
      public_directory: member.public_directory === true,
      public_directory_consent: member.public_directory_consent === true,
      public_photo: member.public_photo === true,
      public_photo_consent: member.public_photo_consent === true,
      public_serial_number: publicSerials.get(member.id) || null,
      created_at: member.created_at,
    });
  }

  const scopedApplicants = [];
  for (const app of appsResult.data || []) {
    if (actor.role !== 'super_admin' && !await isUnitInScope(db, actor, app.assigned_unit_id)) continue;
    const unit = app.assigned_unit_id ? unitMap.get(app.assigned_unit_id) : null;
    scopedApplicants.push({
      id: app.id,
      full_name: app.full_name,
      designation_id: null,
      designation_name: null,
      state: app.state || unit?.state || null,
      district: app.district || unit?.district || null,
      tehsil: app.tehsil || null,
      block: app.block || unit?.locality || null,
      unit_id: app.assigned_unit_id || null,
      unit_name: unit?.name || null,
      unit_level: unit?.level ?? null,
      has_photo: Boolean(app.photo_path),
      can_delete: await canReviewStage(db, actor, app),
      created_at: app.created_at,
    });
  }

  return NextResponse.json(
    {
      members: scopedMembers,
      pending_applicants: scopedApplicants,
      designations: designationsResult.data || [],
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}

export async function PATCH(request: Request) {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db) return NextResponse.json({ error: error || 'अनुमति नहीं है।' }, { status: 403 });
  if (!['super_admin', 'admin'].includes(actor.role)) {
    return NextResponse.json({ error: 'केवल Admin या Super Admin पदनाम बदल सकते हैं।' }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('invalid');
  } catch {
    return NextResponse.json({ error: 'अमान्य अनुरोध।' }, { status: 400 });
  }

  const memberId = typeof body.member_id === 'string' ? body.member_id : '';
  if (!UUID_PATTERN.test(memberId)) {
    return NextResponse.json({ error: 'सदस्य संदर्भ मान्य नहीं है।' }, { status: 400 });
  }

  if (body.action === 'remove_from_website') {
    const { data: member, error: memberError } = await db.from('members')
      .select('id,unit_id,status,public_directory,public_photo')
      .eq('id', memberId).maybeSingle();
    if (memberError) return NextResponse.json({ error: 'सदस्य की जाँच नहीं हो सकी।' }, { status: 503 });
    if (!member || member.status !== 'approved') return NextResponse.json({ error: 'केवल स्वीकृत सदस्य वेबसाइट सूची से हटाए जा सकते हैं।' }, { status: 404 });
    if (actor.role !== 'super_admin' && !await isUnitInScope(db, actor, member.unit_id)) {
      return NextResponse.json({ error: 'यह सदस्य आपके संगठन क्षेत्र में नहीं है।' }, { status: 403 });
    }
    if (!member.public_directory && !member.public_photo) return NextResponse.json({ ok: true, public_directory: false, public_photo: false });

    const { error: updateError } = await db.from('members').update({ public_directory: false, public_photo: false })
      .eq('id', memberId).eq('status', 'approved');
    if (updateError) return NextResponse.json({ error: 'सदस्य वेबसाइट सूची से नहीं हटे।' }, { status: 503 });
    const { error: auditError } = await db.from('activity_logs').insert({
      actor_id: actor.user.id,
      org_unit_id: member.unit_id,
      action: 'membership.website_listing_removed',
      entity_type: 'members',
      entity_id: memberId,
      details: { previous_public_directory: member.public_directory === true, previous_public_photo: member.public_photo === true },
    });
    if (auditError) {
      const { error: rollbackError } = await db.from('members')
        .update({ public_directory: member.public_directory === true, public_photo: member.public_photo === true })
        .eq('id', memberId).eq('status', 'approved');
      if (rollbackError) return NextResponse.json({ error: 'Audit log विफल हुई और वेबसाइट स्थिति restore नहीं हो सकी। तकनीकी सहायता लें।' }, { status: 500 });
      return NextResponse.json({ error: 'Audit log नहीं बनी; सदस्य की पुरानी वेबसाइट स्थिति restore कर दी गई।' }, { status: 503 });
    }
    return NextResponse.json({ ok: true, public_directory: false, public_photo: false }, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  const designationId = typeof body.designation_id === 'string' && body.designation_id
    ? body.designation_id
    : null;
  if (designationId && !UUID_PATTERN.test(designationId)) {
    return NextResponse.json({ error: 'पदनाम मान्य नहीं है।' }, { status: 400 });
  }

  const { data: member, error: memberError } = await db
    .from('members')
    .select('id,user_id,unit_id,status')
    .eq('id', memberId)
    .maybeSingle();
  if (memberError) return NextResponse.json({ error: 'सदस्य की जाँच नहीं हो सकी।' }, { status: 503 });
  if (!member || member.status !== 'approved') {
    return NextResponse.json({ error: 'केवल स्वीकृत सदस्य का पदनाम अपडेट हो सकता है।' }, { status: 404 });
  }
  if (actor.role !== 'super_admin' && !await isUnitInScope(db, actor, member.unit_id)) {
    return NextResponse.json({ error: 'यह सदस्य आपके संगठन क्षेत्र में नहीं है।' }, { status: 403 });
  }

  let designationName: string | null = null;
  if (designationId) {
    const { data: designation, error: desigError } = await db
      .from('designations')
      .select('id,name,active')
      .eq('id', designationId)
      .maybeSingle();
    if (desigError) return NextResponse.json({ error: 'पदनाम की जाँच नहीं हो सकी।' }, { status: 503 });
    if (!designation?.active) return NextResponse.json({ error: 'सक्रिय स्वीकृत पदनाम चुनें।' }, { status: 400 });
    designationName = designation.name;
  }

  const { error: updateError } = await db
    .from('members')
    .update({ designation_id: designationId })
    .eq('id', memberId)
    .eq('status', 'approved');
  if (updateError) return NextResponse.json({ error: 'पदनाम अपडेट नहीं हुआ।' }, { status: 503 });

  if (member.user_id) {
    await db.from('profiles').update({ designation_id: designationId }).eq('id', member.user_id);
  }

  await db.from('activity_logs').insert({
    actor_id: actor.user.id,
    org_unit_id: member.unit_id,
    action: 'membership.designation_updated',
    entity_type: 'members',
    entity_id: memberId,
    details: { designation_id: designationId, designation_name: designationName },
  });

  return NextResponse.json(
    { ok: true, designation_id: designationId, designation_name: designationName },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
