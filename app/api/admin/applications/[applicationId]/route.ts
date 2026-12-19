import { NextResponse } from 'next/server';
import { canReviewStage, getAdminActor } from '../../../../auth/admin';
import { adminDeletionDisabledMessage, SECURE_ADMIN_DELETIONS_ENABLED } from '../../content/permanent-delete-config.mjs';

export const runtime = 'nodejs';

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const PRIVATE_PHOTO_BUCKET = 'membership-application-photos';
const PRIVATE_APPLICATION_PHOTO_PATH = /^applications\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png)$/i;

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ applicationId: string }> },
) {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db) return NextResponse.json({ error: error || 'सक्रिय Admin सत्र आवश्यक है।' }, { status: 403 });
  if (!SECURE_ADMIN_DELETIONS_ENABLED) return NextResponse.json({ error: adminDeletionDisabledMessage }, { status: 410 });

  const { applicationId } = await params;
  if (!UUID_PATTERN.test(applicationId)) return NextResponse.json({ error: 'आवेदन संदर्भ मान्य नहीं है।' }, { status: 400 });

  const { data: application, error: applicationError } = await db.from('membership_applications')
    .select('id,full_name,status,approval_stage,assigned_unit_id,photo_path')
    .eq('id', applicationId)
    .maybeSingle();
  if (applicationError) return NextResponse.json({ error: 'आवेदन की जाँच नहीं हो सकी।' }, { status: 503 });
  if (!application || application.status !== 'pending') {
    return NextResponse.json({ error: 'केवल लंबित आवेदन हटाया जा सकता है।' }, { status: 404 });
  }
  if (!await canReviewStage(db, actor, application)) {
    return NextResponse.json({ error: 'यह आवेदन आपके समीक्षा चरण या संगठन क्षेत्र में नहीं है।' }, { status: 403 });
  }

  const { data: deletedRows, error: deleteError } = await db.from('membership_applications')
    .delete()
    .eq('id', applicationId)
    .eq('status', 'pending')
    .select('id');
  if (deleteError || deletedRows?.length !== 1) {
    if (deleteError?.code === '23503') {
      return NextResponse.json({ error: 'इस आवेदन से audit record जुड़ा है। Audit history सुरक्षित रखते हुए हटाने के लिए Migration 013 लागू करें।' }, { status: 409 });
    }
    return NextResponse.json({ error: 'आवेदन नहीं हटाया गया। संभव है कि उसकी स्थिति बदल गई हो।' }, { status: 409 });
  }

  let photoRemoved = !application.photo_path;
  if (application.photo_path && PRIVATE_APPLICATION_PHOTO_PATH.test(application.photo_path)) {
    const { data: otherReferences, error: photoReferenceError } = await db.from('membership_applications')
      .select('id')
      .eq('photo_path', application.photo_path)
      .limit(1);
    if (photoReferenceError) {
      photoRemoved = false;
    } else if (!otherReferences?.length) {
      const { error: storageError } = await db.storage.from(PRIVATE_PHOTO_BUCKET).remove([application.photo_path]);
      photoRemoved = !storageError;
    }
  } else if (application.photo_path) {
    photoRemoved = false;
  }

  const { error: logError } = await db.from('activity_logs').insert({
    actor_id: actor.user.id,
    org_unit_id: application.assigned_unit_id,
    action: 'membership.application.deleted',
    entity_type: 'membership_applications',
    entity_id: applicationId,
    details: { deleted_by: actor.role, name_retained: false, private_photo_removed: photoRemoved },
  });
  if (logError) console.error('Application deletion audit entry failed:', logError.code || 'database_error');
  if (!photoRemoved) console.error('Deleted application private photo cleanup failed.');

  return NextResponse.json({ ok: true, photo_removed: photoRemoved }, { headers: { 'Cache-Control': 'no-store' } });
}
