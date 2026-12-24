import { NextResponse } from 'next/server';
import { canReviewStage, getAdminActor, isUnitInHierarchy, isUnitInScope } from '../../../auth/admin';

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const PENDING_STAGES = ['pending_coordinator', 'pending_manager', 'pending_admin'] as const;
const FEATURE_SCHEMA_FIELDS = ['requested_membership_no', 'public_directory_consent', 'public_photo_consent'];

function isMissingFeatureSchema(error: { code?: string } | null | undefined) {
  return error?.code === 'PGRST204' || error?.code === '42703';
}

export async function GET() {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db) return NextResponse.json({ error: error || 'अनुमति नहीं है।' }, { status: 403 });

  const extendedQuery = await db
    .from('membership_applications')
    .select('id,full_name,parent_name,date_of_birth,gender,occupation,education,mobile,email,state,district,tehsil,block,address_line1,address_line2,pincode,referrer_name,referrer_member_no,declaration_accepted,message,status,approval_stage,assigned_unit_id,requested_membership_no,public_directory_consent,public_photo_consent,photo_path,created_at')
    .in('status', ['pending', 'approved', 'rejected'])
    .order('created_at', { ascending: false })
    .limit(1000);
  let data = extendedQuery.data;
  let featureSchemaReady = !extendedQuery.error;
  if (extendedQuery.error) {
    if (!isMissingFeatureSchema(extendedQuery.error)) {
      return NextResponse.json({ error: 'आवेदन लोड नहीं हुए। कृपया database connection और permissions जाँचें।' }, { status: 503 });
    }
    // Migration 010 adds these optional fields. Continue showing pending
    // applications against the older 008 schema so an unapplied migration
    // does not hide submitted forms from reviewers.
    const fallbackQuery = await db.from('membership_applications')
      .select('id,full_name,parent_name,date_of_birth,gender,occupation,education,mobile,email,state,district,tehsil,block,address_line1,address_line2,pincode,referrer_name,referrer_member_no,declaration_accepted,message,status,approval_stage,assigned_unit_id,photo_path,created_at')
      .in('status', ['pending', 'approved', 'rejected'])
      .order('created_at', { ascending: false })
      .limit(1000);
    if (fallbackQuery.error) return NextResponse.json({ error: 'आवेदन लोड नहीं हुए। कृपया database migration 008 की स्थिति जाँचें।' }, { status: 503 });
    data = (fallbackQuery.data || []).map((application) => ({
      ...application,
      requested_membership_no: null,
      public_directory_consent: false,
      public_photo_consent: false,
    }));
    featureSchemaReady = false;
  }

  const visibleApplications = [];
  for (const app of data || []) {
    if (app.status === 'pending') {
      if (await canReviewStage(db, actor, app)) visibleApplications.push(app);
    } else if (actor.role === 'super_admin' || await isUnitInHierarchy(db, actor, app.assigned_unit_id)) {
      visibleApplications.push(app);
    }
  }

  const unitIds = [...new Set(visibleApplications.map((app) => app.assigned_unit_id).filter((id): id is string => Boolean(id)))];
  const approvedEmails = [...new Set(visibleApplications.filter((app) => app.status === 'approved' && app.email).map((app) => String(app.email).toLowerCase()))];
  const [unitQuery, memberQuery] = await Promise.all([
    unitIds.length
      ? db.from('organizational_units').select('id,name,level,state,district,locality,active').in('id', unitIds)
      : Promise.resolve({ data: [], error: null }),
    approvedEmails.length
      ? db.from('members').select('id,email,membership_no,unit_id,designation_id,status').eq('status', 'approved').limit(1000)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (unitQuery.error) return NextResponse.json({ error: 'आवेदन की संगठन इकाई लोड नहीं हुई।' }, { status: 503 });
  const units = new Map((unitQuery.data || []).map((unit) => [unit.id, unit]));
  const membersByEmail = new Map(
    (memberQuery.data || [])
      .filter((m) => m.email)
      .map((m) => [String(m.email).toLowerCase(), {
        id: m.id,
        membership_no: m.membership_no,
        unit_id: m.unit_id || null,
        designation_id: m.designation_id || null,
      }]),
  );

  const applications = visibleApplications.map((app) => {
    const application = Object.fromEntries(Object.entries(app).filter(([key]) => key !== 'photo_path'));
    const approvedMember = app.status === 'approved' && app.email
      ? membersByEmail.get(String(app.email).toLowerCase()) || null
      : null;
    return {
      ...application,
      application_reference: `ABVDS-APP-${app.id.replaceAll('-', '').slice(0, 12).toUpperCase()}`,
      assigned_unit: app.assigned_unit_id ? units.get(app.assigned_unit_id) || null : null,
      member_id: approvedMember?.id || null,
      membership_no: approvedMember?.membership_no || null,
      member_unit_id: approvedMember?.unit_id || null,
      member_designation_id: approvedMember?.designation_id || null,
      has_photo: Boolean(app.photo_path),
    };
  });
  return NextResponse.json({ applications, actor_role: actor.role, feature_schema_ready: featureSchemaReady }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db) return NextResponse.json({ error: error || 'अनुमति नहीं है।' }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('invalid body');
  } catch {
    return NextResponse.json({ error: 'अमान्य अनुरोध।' }, { status: 400 });
  }

  // Actor identity and role always come from the verified server session.
  const id = typeof body.application_id === 'string' ? body.application_id : '';
  const action = typeof body.action === 'string' ? body.action : '';
  if (!UUID_PATTERN.test(id) || !['advance', 'approve', 'reject', 'keep_pending'].includes(action)) {
    return NextResponse.json({ error: 'अमान्य आवेदन कार्य।' }, { status: 400 });
  }

  const { data: app, error: appError } = await db
    .from('membership_applications')
    .select('id,status,approval_stage,assigned_unit_id,email,full_name')
    .eq('id', id)
    .maybeSingle();
  if (appError) return NextResponse.json({ error: 'आवेदन की जाँच नहीं हो सकी।' }, { status: 503 });
  if (!app) return NextResponse.json({ error: 'आवेदन नहीं मिला।' }, { status: 404 });
  if (app.status !== 'pending') {
    if (!['admin', 'super_admin'].includes(actor.role)) {
      return NextResponse.json({ error: 'लंबित आवेदन नहीं मिला।' }, { status: 404 });
    }
    if (actor.role !== 'super_admin' && !await isUnitInHierarchy(db, actor, app.assigned_unit_id)) {
      return NextResponse.json({ error: 'यह आवेदन आपके संगठन क्षेत्र में नहीं है।' }, { status: 403 });
    }
    if (action === 'keep_pending') {
      await db.from('membership_applications').update({ status: 'pending', approval_stage: 'pending_admin' }).eq('id', id);
      return NextResponse.json({ ok: true, status: 'pending', approval_stage: 'pending_admin' });
    }
    if (action === 'reject') {
      const reason = String(body.reason || '').trim().slice(0, 1000);
      if (reason.length < 3) return NextResponse.json({ error: 'अस्वीकृति का संक्षिप्त कारण लिखें।' }, { status: 400 });
      await db.from('membership_applications').update({
        status: 'rejected',
        approval_stage: 'rejected',
        rejection_reason: reason,
        final_reviewed_by: actor.user.id,
        final_reviewed_at: new Date().toISOString(),
      }).eq('id', id);
      if (app.email) {
        await db.from('members').update({ status: 'rejected' }).ilike('email', app.email);
      }
      return NextResponse.json({ ok: true });
    }
    if (action === 'approve' && app.status === 'approved') {
      const requestedUnitId = typeof body.unit_id === 'string' ? body.unit_id : '';
      const unitId = requestedUnitId || app.assigned_unit_id || '';
      if (!UUID_PATTERN.test(unitId) || !await isUnitInScope(db, actor, unitId)) {
        return NextResponse.json({ error: 'स्वीकृति के लिए अपने क्षेत्र की संगठन इकाई चुनें।' }, { status: 403 });
      }
      const designationId = typeof body.designation_id === 'string' && body.designation_id ? body.designation_id : null;
      if (designationId) {
        if (!UUID_PATTERN.test(designationId)) return NextResponse.json({ error: 'पदनाम मान्य नहीं है।' }, { status: 400 });
        const { data: desig } = await db.from('designations').select('id,active').eq('id', designationId).maybeSingle();
        if (!desig?.active) return NextResponse.json({ error: 'संगठन द्वारा स्वीकृत पदनाम चुनें।' }, { status: 400 });
      }
      await db.from('membership_applications').update({ assigned_unit_id: unitId }).eq('id', id);
      const { data: existingMember } = app.email
        ? await db.from('members').select('id,user_id').ilike('email', app.email).maybeSingle()
        : { data: null };
      if (existingMember) {
        await db.from('members').update({ unit_id: unitId, designation_id: designationId, status: 'approved' }).eq('id', existingMember.id);
        if (existingMember.user_id) {
          await db.from('profiles').update({ org_unit_id: unitId, designation_id: designationId }).eq('id', existingMember.user_id);
        }
        return NextResponse.json({ ok: true, member_id: existingMember.id });
      }
      await db.from('membership_applications').update({ status: 'pending', approval_stage: 'pending_admin' }).eq('id', id);
    } else if (action === 'approve' && app.status === 'rejected') {
      await db.from('membership_applications').update({ status: 'pending', approval_stage: 'pending_admin' }).eq('id', id);
    }
  } else {
    if (!await canReviewStage(db, actor, app)) {
      return NextResponse.json({ error: 'यह आवेदन आपके चरण या संगठन क्षेत्र में नहीं है।' }, { status: 403 });
    }
    if (!PENDING_STAGES.includes(app.approval_stage as (typeof PENDING_STAGES)[number])) {
      return NextResponse.json({ error: 'आवेदन का समीक्षा चरण मान्य नहीं है।' }, { status: 409 });
    }
  }

  if (action === 'keep_pending') {
    const { error: logError } = await db.from('activity_logs').insert({
      actor_id: actor.user.id,
      target_application_id: id,
      org_unit_id: app.assigned_unit_id,
      action: 'membership.review.kept_pending',
      entity_type: 'membership_applications',
      entity_id: id,
      details: { approval_stage: app.approval_stage },
    });
    if (logError) return NextResponse.json({ error: 'आवेदन लंबित है, लेकिन audit entry नहीं लिखी जा सकी।' }, { status: 500 });
    return NextResponse.json({ ok: true, status: 'pending', approval_stage: app.approval_stage });
  }

  if (action === 'advance') {
    if (!['coordinator', 'manager', 'super_admin'].includes(actor.role)) {
      return NextResponse.json({ error: 'इस समीक्षा चरण की अनुमति नहीं है।' }, { status: 403 });
    }
    const nextStage = app.approval_stage === 'pending_coordinator'
      ? 'pending_manager'
      : app.approval_stage === 'pending_manager'
        ? 'pending_admin'
        : null;
    if (!nextStage) return NextResponse.json({ error: 'यह आवेदन अगले समीक्षा चरण में नहीं जा सकता।' }, { status: 409 });

    const reviewFields = app.approval_stage === 'pending_coordinator'
      ? { coordinator_reviewed_by: actor.user.id, coordinator_reviewed_at: new Date().toISOString() }
      : { manager_reviewed_by: actor.user.id, manager_reviewed_at: new Date().toISOString() };
    const { data: updatedRows, error: updateError } = await db
      .from('membership_applications')
      .update({ ...reviewFields, approval_stage: nextStage })
      .eq('id', id)
      .eq('status', 'pending')
      .eq('approval_stage', app.approval_stage)
      .select('id');
    if (updateError) return NextResponse.json({ error: 'समीक्षा चरण अपडेट नहीं हुआ।' }, { status: 503 });
    if (updatedRows?.length !== 1) {
      return NextResponse.json({ error: 'आवेदन किसी अन्य अनुरोध से बदल चुका है; इसे फिर से लोड करें।' }, { status: 409 });
    }

    const { error: logError } = await db.from('activity_logs').insert({
      actor_id: actor.user.id,
      target_application_id: id,
      org_unit_id: app.assigned_unit_id,
      action: `membership.review.${app.approval_stage}`,
      entity_type: 'membership_applications',
      entity_id: id,
      details: { next_stage: nextStage },
    });
    if (logError) return NextResponse.json({ error: 'चरण अपडेट हुआ, लेकिन audit entry नहीं लिखी जा सकी।' }, { status: 500 });
    return NextResponse.json({ ok: true, approval_stage: nextStage });
  }

  if (!['admin', 'super_admin'].includes(actor.role)) {
    return NextResponse.json({ error: 'अंतिम निर्णय केवल Admin या Super Admin कर सकता है।' }, { status: 403 });
  }

  if (action === 'reject') {
    const reason = String(body.reason || '').trim().slice(0, 1000);
    if (reason.length < 3) return NextResponse.json({ error: 'अस्वीकृति का संक्षिप्त कारण लिखें।' }, { status: 400 });

    const { data: updatedRows, error: updateError } = await db
      .from('membership_applications')
      .update({
        status: 'rejected',
        approval_stage: 'rejected',
        reviewed_by: actor.user.id,
        reviewed_at: new Date().toISOString(),
        final_reviewed_by: actor.user.id,
        final_reviewed_at: new Date().toISOString(),
        rejection_reason: reason,
      })
      .eq('id', id)
      .eq('status', 'pending')
      .eq('approval_stage', app.approval_stage)
      .select('id');
    if (updateError) return NextResponse.json({ error: 'आवेदन अस्वीकार नहीं हुआ।' }, { status: 503 });
    if (updatedRows?.length !== 1) {
      return NextResponse.json({ error: 'आवेदन किसी अन्य अनुरोध से बदल चुका है; इसे फिर से लोड करें।' }, { status: 409 });
    }

    const { error: logError } = await db.from('activity_logs').insert({
      actor_id: actor.user.id,
      target_application_id: id,
      org_unit_id: app.assigned_unit_id,
      action: 'membership.rejected',
      entity_type: 'membership_applications',
      entity_id: id,
      details: { reason },
    });
    if (logError) return NextResponse.json({ error: 'आवेदन अस्वीकार हुआ, लेकिन audit entry नहीं लिखी जा सकी।' }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const requestedUnitId = typeof body.unit_id === 'string' ? body.unit_id : '';
  const unitId = requestedUnitId || app.assigned_unit_id || '';
  if (!UUID_PATTERN.test(unitId) || !await isUnitInScope(db, actor, unitId)) {
    return NextResponse.json({ error: 'स्वीकृति के लिए अपने क्षेत्र की संगठन इकाई चुनें।' }, { status: 403 });
  }

  const designationId = typeof body.designation_id === 'string' && body.designation_id
    ? body.designation_id
    : null;
  if (designationId) {
    if (!UUID_PATTERN.test(designationId)) return NextResponse.json({ error: 'पदनाम मान्य नहीं है।' }, { status: 400 });
    const { data: designation, error: designationError } = await db
      .from('designations')
      .select('id,active')
      .eq('id', designationId)
      .maybeSingle();
    if (designationError) return NextResponse.json({ error: 'पदनाम की जाँच नहीं हो सकी।' }, { status: 503 });
    if (!designation?.active) return NextResponse.json({ error: 'संगठन द्वारा स्वीकृत पदनाम चुनें।' }, { status: 400 });
  }

  if (app.approval_stage !== 'pending_admin') {
    const directReady = actor.role === 'super_admin'
      ? (await db.rpc('super_admin_direct_approval_ready')).data === true
      : false;
    if (!directReady) {
      const { error: stageError } = await db
        .from('membership_applications')
        .update({
          approval_stage: 'pending_admin',
          reviewed_by: actor.user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('status', 'pending');
      if (stageError) {
        return NextResponse.json({ error: 'आवेदन को अंतिम समीक्षा चरण में नहीं भेजा जा सका।' }, { status: 503 });
      }
    }
  }

  const { data: authList, error: listError } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listError) return NextResponse.json({ error: 'मौजूदा Auth खाते की जाँच नहीं हो सकी।' }, { status: 503 });
  let targetUser = (authList.users || []).find(
    (user) => user.email?.toLowerCase() === String(app.email || '').toLowerCase(),
  );
  let createdByThisRequest = false;

  if (targetUser) {
    const [{ data: roleRows, error: roleError }, { data: member, error: memberError }] = await Promise.all([
      db.from('user_roles').select('role').eq('user_id', targetUser.id),
      db.from('members').select('id,user_id,email,status,membership_no').eq('user_id', targetUser.id).maybeSingle(),
    ]);
    if (roleError || memberError) return NextResponse.json({ error: 'मौजूदा खाते की सुरक्षा जाँच नहीं हो सकी।' }, { status: 503 });
    const existingRoles = (roleRows || []).map((row) => row.role);
    if (member) {
      if (actor.role !== 'super_admin') {
        return NextResponse.json({ error: 'पहले से स्वीकृत सदस्य खाते से आवेदन जोड़ने का अधिकार केवल Super Admin को है। मौजूदा भूमिका नहीं बदली गई।' }, { status: 403 });
      }
      if (member.status !== 'approved' || member.user_id !== targetUser.id || !member.email
        || member.email.trim().toLowerCase() !== String(app.email || '').trim().toLowerCase()) {
        return NextResponse.json({ error: 'ईमेल से जुड़ा सदस्य रिकॉर्ड स्पष्ट रूप से मेल नहीं खाता। भूमिका और सदस्यता रिकॉर्ड नहीं बदले गए; Admin से जाँच कराएँ।' }, { status: 409 });
      }
      if (targetUser.banned_until) {
        return NextResponse.json({ error: 'इस खाते पर प्रतिबंध है। Admin से जाँच कराएँ; भूमिका नहीं बदली गई।' }, { status: 409 });
      }
      const { data: linkedMemberId, error: linkError } = await db.rpc('approve_application_for_existing_member_with_details', {
        p_application_id: id,
        p_actor_id: actor.user.id,
        p_unit_id: unitId,
        p_designation_id: designationId,
      });
      if (linkError || !linkedMemberId) {
        const migrationMissing = linkError?.code === 'PGRST202' || linkError?.code === '42883';
        return NextResponse.json({ error: migrationMissing
          ? 'मौजूदा स्वीकृत सदस्य से आवेदन जोड़ने की सुरक्षित सेवा तैयार नहीं है। Migration 020 लागू और सत्यापित होने के बाद फिर प्रयास करें; आवेदन अभी लंबित है।'
          : linkError?.message?.includes('Requested membership number differs')
            ? 'आवेदन में दिया सदस्यता क्रमांक मौजूदा सदस्य के क्रमांक से अलग है। आवेदन का क्रमांक खाली करें या Admin से जाँच कराएँ; मौजूदा क्रमांक नहीं बदला गया।'
            : 'मौजूदा स्वीकृत सदस्य से आवेदन नहीं जुड़ा। आवेदन लंबित और खाता भूमिका अपरिवर्तित है; Admin database जाँच करें।',
        }, { status: migrationMissing ? 503 : 409 });
      }
      await db.from('notifications').insert({
        user_id: targetUser.id,
        title: 'सदस्यता आवेदन स्वीकृत',
        body: 'आपका आवेदन मौजूदा सदस्य रिकॉर्ड से जोड़ा गया है। आपके खाते की भूमिका नहीं बदली गई।',
        channel: 'in_app',
        delivery_status: 'queued',
      });
      return NextResponse.json({ ok: true, member_id: linkedMemberId, linked_existing_member: true }, { status: 200 });
    }
    if (existingRoles.some((role) => role !== 'member') || targetUser.banned_until) {
      return NextResponse.json({ error: 'इस ईमेल का दूसरा सक्रिय/विशेषाधिकार वाला खाता है। Admin से जाँच कराएँ; भूमिका नहीं बदली गई।' }, { status: 409 });
    }
  } else {
    const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
    const { data: invite, error: inviteError } = await db.auth.admin.inviteUserByEmail(app.email, {
      data: { full_name: app.full_name },
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent('/dashboard/member')}`,
    });
    if (inviteError || !invite.user) return NextResponse.json({
      error: 'Supabase Auth सदस्य का invitation email नहीं भेज सका। आवेदन pending रहेगा और official ID Card जारी नहीं होगा। Auth email delivery settings/provider, sender verification और rate limit जाँचें; फिर दोबारा प्रयास करें।',
    }, { status: 503 });
    targetUser = invite.user;
    createdByThisRequest = true;
  }

  const { data: memberId, error: rpcError } = await db.rpc('approve_membership_application_with_details', {
    p_application_id: id,
    p_user_id: targetUser.id,
    p_actor_id: actor.user.id,
    p_unit_id: unitId,
    p_designation_id: designationId,
  });
  if (rpcError || !memberId) {
    let invitationCleanupFailed = false;
    if (createdByThisRequest) {
      const { error: cleanupError } = await db.auth.admin.deleteUser(targetUser.id);
      invitationCleanupFailed = Boolean(cleanupError);
    }
    const approvalMigrationMissing = rpcError?.code === 'PGRST202' || rpcError?.code === '42883';
    const directApprovalMigrationMissing = actor.role === 'super_admin'
      && app.approval_stage !== 'pending_admin'
      && rpcError?.message?.includes('Application is not pending for final approval');
    return NextResponse.json({
      error: invitationCleanupFailed
        ? 'स्वीकृति पूरी नहीं हुई और नया invitation account हटाया नहीं जा सका; Admin को जाँच करनी होगी।'
        : directApprovalMigrationMissing
          ? 'सीधी अंतिम स्वीकृति के लिए पहले Migration 010 और फिर Migration 011 लागू करें: supabase/migrations/202612140011_super_admin_direct_final_approval.sql। आवेदन अभी लंबित है।'
        : approvalMigrationMissing
          ? 'अंतिम स्वीकृति सेवा तैयार नहीं है। Supabase में Migration 010 लागू करना आवश्यक है।'
          : 'सदस्य रिकॉर्ड और स्वीकृति पूरी नहीं हुई। आवेदन लंबित है; Admin database configuration जाँचे।',
    }, { status: 503 });
  }

  const { error: notificationError } = await db.from('notifications').insert({
    user_id: targetUser.id,
    title: 'सदस्यता स्वीकृत',
    body: 'आपका सदस्यता आवेदन स्वीकृत हो गया है। अपना ईमेल invitation खोलकर password सेट करें।',
    channel: 'in_app',
    delivery_status: 'queued',
  });
  return NextResponse.json({ ok: true, member_id: memberId, notification_logged: !notificationError }, { status: 200 });
}

export async function PATCH(request: Request) {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db) return NextResponse.json({ error: error || 'अनुमति नहीं है।' }, { status: 403 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('invalid body');
  } catch {
    return NextResponse.json({ error: 'अमान्य अनुरोध।' }, { status: 400 });
  }
  const id = typeof body.application_id === 'string' ? body.application_id : '';
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: 'आवेदन संदर्भ मान्य नहीं है।' }, { status: 400 });

  const { data: app, error: appError } = await db.from('membership_applications')
    .select('id,status,approval_stage,assigned_unit_id,photo_path')
    .eq('id', id).maybeSingle();
  if (appError) return NextResponse.json({ error: 'आवेदन की जाँच नहीं हो सकी।' }, { status: 503 });
  if (!app || app.status !== 'pending') return NextResponse.json({ error: 'संपादन योग्य लंबित आवेदन नहीं मिला।' }, { status: 404 });
  if (!await canReviewStage(db, actor, app)) return NextResponse.json({ error: 'यह आवेदन आपके समीक्षा चरण या संगठन क्षेत्र में नहीं है।' }, { status: 403 });

  const submittedFeatureField = FEATURE_SCHEMA_FIELDS.some((field) => Object.hasOwn(body, field));
  if (submittedFeatureField) {
    const { error: featureSchemaError } = await db.from('membership_applications')
      .select(FEATURE_SCHEMA_FIELDS.join(','))
      .limit(0);
    if (featureSchemaError && isMissingFeatureSchema(featureSchemaError)) {
      return NextResponse.json({ error: 'सदस्यता संख्या और सार्वजनिक सहमति संपादन के लिए Migration 010 लागू करना आवश्यक है। बाकी आवेदन विवरण सुरक्षित रखने के लिए इन्हें अभी नहीं बदला गया।' }, { status: 409 });
    }
    if (featureSchemaError) return NextResponse.json({ error: 'नई आवेदन सुविधाओं की schema जाँच नहीं हो सकी।' }, { status: 503 });
  }

  const allowedText = ['full_name','parent_name','mobile','email','date_of_birth','gender','occupation','education','state','district','tehsil','block','address_line1','address_line2','pincode','referrer_name','referrer_member_no','message','requested_membership_no'] as const;
  const update: Record<string, unknown> = {};
  for (const key of allowedText) {
    if (Object.hasOwn(body, key)) {
      if (typeof body[key] !== 'string') return NextResponse.json({ error: `आवेदन का ${key} फ़ील्ड सही नहीं है।` }, { status: 400 });
      const normalized = body[key].trim();
      update[key] = normalized || null;
    }
  }
  if (Object.hasOwn(body, 'public_photo_consent')) {
    if (typeof body.public_photo_consent !== 'boolean') return NextResponse.json({ error: 'फोटो सहमति मान्य नहीं है।' }, { status: 400 });
    if (body.public_photo_consent && !app.photo_path) return NextResponse.json({ error: 'फोटो सहमति के लिए आवेदन में फोटो उपलब्ध होनी चाहिए।' }, { status: 409 });
    update.public_photo_consent = body.public_photo_consent;
  }
  if (Object.hasOwn(body, 'public_directory_consent')) {
    if (typeof body.public_directory_consent !== 'boolean') return NextResponse.json({ error: 'सदस्य सूची सहमति मान्य नहीं है।' }, { status: 400 });
    update.public_directory_consent = body.public_directory_consent;
    if (body.public_directory_consent === false) update.public_photo_consent = false;
  }
  if (Object.hasOwn(body, 'assigned_unit_id')) {
    const unitId = typeof body.assigned_unit_id === 'string' ? body.assigned_unit_id : '';
    if (!UUID_PATTERN.test(unitId) || !await isUnitInScope(db, actor, unitId)) return NextResponse.json({ error: 'अपने संगठन क्षेत्र की सक्रिय इकाई चुनें।' }, { status: 403 });
    update.assigned_unit_id = unitId;
  }
  const strings = Object.fromEntries(Object.entries(update).filter(([key]) => key !== 'public_photo_consent' && key !== 'assigned_unit_id')) as Record<string, string | null>;
  if (strings.full_name !== undefined && (strings.full_name === null || strings.full_name.length < 2 || strings.full_name.length > 120)) return NextResponse.json({ error: 'पूरा नाम सही भरें।' }, { status: 400 });
  if (strings.parent_name !== undefined && (strings.parent_name === null || strings.parent_name.length < 2 || strings.parent_name.length > 120)) return NextResponse.json({ error: 'अभिभावक का नाम सही भरें।' }, { status: 400 });
  if (strings.mobile !== undefined && (strings.mobile === null || !/^[0-9+ ()-]{8,20}$/.test(strings.mobile) || strings.mobile.replace(/\D/g, '').length < 10)) return NextResponse.json({ error: 'मोबाइल नंबर सही भरें।' }, { status: 400 });
  if (strings.email !== undefined && (strings.email === null || strings.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(strings.email))) return NextResponse.json({ error: 'ईमेल पता सही भरें।' }, { status: 400 });
  if (strings.requested_membership_no !== undefined && strings.requested_membership_no !== null && (strings.requested_membership_no.length < 3 || strings.requested_membership_no.length > 40 || /[\u0000-\u001f\u007f]/.test(strings.requested_membership_no))) return NextResponse.json({ error: 'सदस्यता संख्या 3–40 अक्षरों की होनी चाहिए।' }, { status: 400 });
  if (strings.date_of_birth !== undefined && strings.date_of_birth !== null && !/^\d{4}-\d{2}-\d{2}$/.test(strings.date_of_birth)) return NextResponse.json({ error: 'जन्म तिथि सही भरें।' }, { status: 400 });
  if (strings.gender !== undefined && strings.gender !== null && !['male','female','other','prefer_not_to_say'].includes(strings.gender)) return NextResponse.json({ error: 'लिंग का विकल्प मान्य नहीं है।' }, { status: 400 });
  if (strings.occupation !== undefined && strings.occupation !== null && strings.occupation.length > 120) return NextResponse.json({ error: 'व्यवसाय का विवरण बहुत लंबा है।' }, { status: 400 });
  if (strings.education !== undefined && strings.education !== null && strings.education.length > 120) return NextResponse.json({ error: 'शिक्षा का विवरण बहुत लंबा है।' }, { status: 400 });
  if (strings.state !== undefined && (strings.state === null || strings.state.length < 2 || strings.state.length > 80)) return NextResponse.json({ error: 'राज्य का नाम सही भरें।' }, { status: 400 });
  if (strings.district !== undefined && (strings.district === null || strings.district.length < 2 || strings.district.length > 100)) return NextResponse.json({ error: 'जिले का नाम सही भरें।' }, { status: 400 });
  if (strings.address_line1 !== undefined && (strings.address_line1 === null || strings.address_line1.length < 4 || strings.address_line1.length > 200)) return NextResponse.json({ error: 'पता सही भरें।' }, { status: 400 });
  if (strings.address_line2 !== undefined && strings.address_line2 !== null && strings.address_line2.length > 200) return NextResponse.json({ error: 'अतिरिक्त पता बहुत लंबा है।' }, { status: 400 });
  if (strings.pincode !== undefined && (strings.pincode === null || !/^\d{6}$/.test(strings.pincode))) return NextResponse.json({ error: 'छह अंकों का पिन कोड भरें।' }, { status: 400 });
  if (strings.message !== undefined && strings.message !== null && strings.message.length > 3000) return NextResponse.json({ error: 'आवेदन संदेश बहुत लंबा है।' }, { status: 400 });
  if (strings.tehsil !== undefined && strings.tehsil !== null && strings.tehsil.length > 100) return NextResponse.json({ error: 'तहसील का नाम बहुत लंबा है।' }, { status: 400 });
  if (strings.block !== undefined && strings.block !== null && strings.block.length > 100) return NextResponse.json({ error: 'क्षेत्र का नाम बहुत लंबा है।' }, { status: 400 });
  if (strings.referrer_name !== undefined && strings.referrer_name !== null && strings.referrer_name.length > 120) return NextResponse.json({ error: 'संदर्भ नाम बहुत लंबा है।' }, { status: 400 });
  if (strings.referrer_member_no !== undefined && strings.referrer_member_no !== null && strings.referrer_member_no.length > 40) return NextResponse.json({ error: 'संदर्भ सदस्यता संख्या बहुत लंबी है।' }, { status: 400 });
  if (strings.date_of_birth !== undefined && strings.date_of_birth !== null) {
    const parsed = new Date(`${strings.date_of_birth}T00:00:00.000Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0,10) !== strings.date_of_birth || strings.date_of_birth > new Date().toISOString().slice(0,10)) return NextResponse.json({ error: 'जन्म तिथि सही भरें।' }, { status: 400 });
  }
  if (strings.date_of_birth === null) return NextResponse.json({ error: 'जन्म तिथि भरें।' }, { status: 400 });
  if (!Object.keys(update).length) return NextResponse.json({ error: 'बदलने के लिए कोई जानकारी नहीं मिली।' }, { status: 400 });

  if (typeof update.requested_membership_no === 'string') {
    const [{ data: member }, { data: duplicate }] = await Promise.all([
      db.from('members').select('id').eq('membership_no', update.requested_membership_no).maybeSingle(),
      db.from('membership_applications').select('id').eq('status', 'pending').eq('requested_membership_no', update.requested_membership_no).neq('id', id).maybeSingle(),
    ]);
    if (member || duplicate) return NextResponse.json({ error: 'यह सदस्यता संख्या पहले से उपयोग में है।' }, { status: 409 });
  }

  const { data: updated, error: updateError } = await db.from('membership_applications').update(update)
    .eq('id', id).eq('status', 'pending').eq('approval_stage', app.approval_stage).select('id');
  if (updateError) return NextResponse.json({ error: updateError.code === '23505' ? 'ईमेल, मोबाइल या सदस्यता संख्या पहले से दर्ज है।' : 'आवेदन संशोधित नहीं हुआ। Migration 010 लागू है?' }, { status: 503 });
  if (updated?.length !== 1) return NextResponse.json({ error: 'आवेदन उसी समय बदल गया। फिर से लोड करें।' }, { status: 409 });

  const { error: logError } = await db.from('activity_logs').insert({
    actor_id: actor.user.id, target_application_id: id, org_unit_id: app.assigned_unit_id,
    action: 'membership.application.edited', entity_type: 'membership_applications', entity_id: id,
    details: { fields: Object.keys(update) },
  });
  if (logError) console.error('Application edit audit entry failed:', logError.code || 'database_error');
  return NextResponse.json({ ok: true });
}
