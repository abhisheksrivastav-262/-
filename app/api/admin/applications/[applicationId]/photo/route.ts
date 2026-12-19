import { NextResponse } from 'next/server';
import { canReviewStage, getAdminActor, isUnitInHierarchy } from '../../../../../auth/admin';
import { SECURE_ADMIN_DELETIONS_ENABLED } from '../../../content/permanent-delete-config.mjs';

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const PRIVATE_PHOTO_BUCKET = 'membership-application-photos';
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

function detectMime(bytes: Uint8Array) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'image/png';
  return null;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ applicationId: string }> },
) {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db) return NextResponse.json({ error: error || 'अनुमति नहीं है।' }, { status: 403 });

  const { applicationId } = await params;
  if (!UUID_PATTERN.test(applicationId)) return NextResponse.json({ error: 'आवेदन संदर्भ मान्य नहीं है।' }, { status: 400 });

  const { data: application, error: queryError } = await db
    .from('membership_applications')
    .select('id,status,approval_stage,assigned_unit_id,photo_path')
    .eq('id', applicationId)
    .maybeSingle();
  if (queryError) return NextResponse.json({ error: 'आवेदन फोटो की जाँच नहीं हो सकी।' }, { status: 503 });
  if (!application || !application.photo_path || !['pending', 'approved', 'rejected'].includes(application.status)) {
    return NextResponse.json({ error: 'आवेदन की फोटो उपलब्ध नहीं है।' }, { status: 404 });
  }
  const canViewPhoto = application.status === 'pending'
    ? await canReviewStage(db, actor, application)
    : actor.role === 'super_admin' || await isUnitInHierarchy(db, actor, application.assigned_unit_id);
  if (!canViewPhoto) {
    return NextResponse.json({ error: 'यह फोटो आपके समीक्षा चरण या संगठन क्षेत्र में नहीं है।' }, { status: 403 });
  }

  const { data, error: signedUrlError } = await db.storage
    .from(PRIVATE_PHOTO_BUCKET)
    .createSignedUrl(application.photo_path, 300);
  if (signedUrlError || !data?.signedUrl) {
    console.error('Membership photo signed URL failed:', signedUrlError?.name || 'storage_error');
    return NextResponse.json({ error: 'सुरक्षित फोटो लिंक नहीं बन सका।' }, { status: 503 });
  }

  return NextResponse.json({ photo_url: data.signedUrl }, {
    headers: { 'Cache-Control': 'private, no-store', 'Pragma': 'no-cache' },
  });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ applicationId: string }> },
) {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db) return NextResponse.json({ error: error || 'अनुमति नहीं है।' }, { status: 403 });
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > MAX_PHOTO_BYTES + 64 * 1024) return NextResponse.json({ error: 'फ़ोटो अनुरोध का कुल आकार अनुमत सीमा से अधिक है।' }, { status: 413 });
  const { applicationId } = await params;
  if (!UUID_PATTERN.test(applicationId)) return NextResponse.json({ error: 'आवेदन संदर्भ मान्य नहीं है।' }, { status: 400 });

  let form: FormData;
  try { form = await request.formData(); }
  catch { return NextResponse.json({ error: 'फोटो फ़ॉर्म पढ़ा नहीं जा सका।' }, { status: 400 }); }
  const photo = form.get('photo');
  if (!(photo instanceof File) || photo.size < 1 || photo.size > MAX_PHOTO_BYTES || !['image/jpeg','image/png'].includes(photo.type)) {
    return NextResponse.json({ error: 'नई फोटो JPG/PNG और 4 MB से छोटी होनी चाहिए।' }, { status: 400 });
  }

  const { data: application, error: queryError } = await db.from('membership_applications')
    .select('id,status,approval_stage,assigned_unit_id,photo_path')
    .eq('id', applicationId).maybeSingle();
  if (queryError) return NextResponse.json({ error: 'आवेदन की जाँच नहीं हो सकी।' }, { status: 503 });
  if (!application || application.status !== 'pending') return NextResponse.json({ error: 'केवल लंबित आवेदन की फोटो बदली जा सकती है।' }, { status: 404 });
  if (!await canReviewStage(db, actor, application)) return NextResponse.json({ error: 'यह आवेदन आपके समीक्षा चरण या संगठन क्षेत्र में नहीं है।' }, { status: 403 });

  const bytes = new Uint8Array(await photo.arrayBuffer());
  const mime = detectMime(bytes);
  if (!mime) return NextResponse.json({ error: 'फोटो फ़ाइल सही JPG या PNG नहीं है।' }, { status: 400 });
  const path = `applications/${crypto.randomUUID()}.${mime === 'image/jpeg' ? 'jpg' : 'png'}`;
  const { error: uploadError } = await db.storage.from(PRIVATE_PHOTO_BUCKET).upload(path, bytes, { contentType: mime, cacheControl: '0', upsert: false });
  if (uploadError) return NextResponse.json({ error: 'फोटो सुरक्षित रूप से upload नहीं हुई।' }, { status: 503 });

  const { data: updated, error: updateError } = await db.from('membership_applications')
    .update({ photo_path: path, photo_mime_type: mime, public_photo_consent: false })
    .eq('id', applicationId).eq('status', 'pending').eq('approval_stage', application.approval_stage).select('id');
  if (updateError || updated?.length !== 1) {
    await db.storage.from(PRIVATE_PHOTO_BUCKET).remove([path]);
    return NextResponse.json({ error: 'फोटो अपडेट नहीं हुई; आवेदन की स्थिति फिर से जाँचें।' }, { status: 409 });
  }
  if (application.photo_path && SECURE_ADMIN_DELETIONS_ENABLED) {
    const { error: cleanupError } = await db.storage.from(PRIVATE_PHOTO_BUCKET).remove([application.photo_path]);
    if (cleanupError) console.error('Replaced private membership photo cleanup failed:', cleanupError.name || 'storage_error');
  }
  const { error: logError } = await db.from('activity_logs').insert({
    actor_id: actor.user.id, target_application_id: applicationId, org_unit_id: application.assigned_unit_id,
    action: 'membership.application.photo_replaced', entity_type: 'membership_applications', entity_id: applicationId,
    details: { previous_photo_removed: Boolean(application.photo_path) && SECURE_ADMIN_DELETIONS_ENABLED, public_photo_consent_reset: true },
  });
  if (logError) console.error('Application photo edit audit entry failed:', logError.code || 'database_error');
  return NextResponse.json({ ok: true, public_photo_consent: false }, { headers: { 'Cache-Control': 'no-store' } });
}
