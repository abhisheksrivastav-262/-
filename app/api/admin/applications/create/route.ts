import { NextResponse } from 'next/server';
import { getAdminActor, isUnitInScope } from '../../../../auth/admin';

export const runtime = 'nodejs';
const BUCKET = 'membership-application-photos';
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const FEATURE_SCHEMA_FIELDS = ['requested_membership_no', 'public_directory_consent', 'public_photo_consent'];
const read = (form: FormData, key: string) => String(form.get(key) || '').trim();

function isMissingFeatureSchema(error: { code?: string } | null | undefined) {
  return error?.code === 'PGRST204' || error?.code === '42703';
}

type ApplicationDatabase = NonNullable<Awaited<ReturnType<typeof getAdminActor>>['db']>;

async function cleanupUnreferencedPhoto(db: ApplicationDatabase, photoPath: string) {
  // A confirmed insert may have committed despite an uncertain transport error.
  // Remove the private object only after a successful reference check.
  try {
    const { data: references, error } = await db.from('membership_applications').select('id').eq('photo_path', photoPath).limit(1);
    if (error || references?.length) return;
    await db.storage.from(BUCKET).remove([photoPath]);
  } catch {
    // Keep the private photo when its reference state cannot be established.
  }
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && value <= new Date().toISOString().slice(0, 10);
}

function detectMime(bytes: Uint8Array) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'image/png';
  return null;
}

export async function POST(request: Request) {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db || !['admin', 'super_admin'].includes(actor.role)) {
    return NextResponse.json({ error: error || 'केवल सक्रिय Admin या Super Admin आवेदन दर्ज कर सकता है।' }, { status: 403 });
  }

  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > MAX_PHOTO_BYTES + 64 * 1024) return NextResponse.json({ error: 'फ़ॉर्म का कुल आकार अनुमत सीमा से अधिक है।' }, { status: 413 });

  let form: FormData;
  try { form = await request.formData(); }
  catch { return NextResponse.json({ error: 'आवेदन फ़ॉर्म पढ़ा नहीं जा सका।' }, { status: 400 }); }

  const full_name = read(form, 'full_name');
  const parent_name = read(form, 'parent_name');
  const date_of_birth = read(form, 'date_of_birth');
  const mobile = read(form, 'mobile');
  const email = read(form, 'email').toLowerCase();
  const address_line1 = read(form, 'address_line1');
  const state = read(form, 'state');
  const district = read(form, 'district');
  const pincode = read(form, 'pincode');
  const assigned_unit_id = read(form, 'assigned_unit_id') || null;
  const requested_membership_no = read(form, 'requested_membership_no') || null;
  const public_directory_consent = form.get('public_directory_consent') === 'true';
  const public_photo_consent = form.get('public_photo_consent') === 'true';
  const declaration_accepted = form.get('declaration_accepted') === 'true';
  const photoValue = form.get('photo');
  const photo = photoValue instanceof File && photoValue.size > 0 ? photoValue : null;

  if (full_name.length < 2 || full_name.length > 120 || parent_name.length < 2 || parent_name.length > 120 || !validDate(date_of_birth)) {
    return NextResponse.json({ error: 'पूरा नाम, अभिभावक का नाम और सही जन्म तिथि भरें।' }, { status: 400 });
  }
  if (!declaration_accepted) return NextResponse.json({ error: 'आवेदक की घोषणा पढ़कर सहमति दर्ज करें।' }, { status: 400 });
  const digits = mobile.replace(/\D/g, '');
  if (!/^[0-9+ ()-]{8,20}$/.test(mobile) || digits.length < 10 || digits.length > 15 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return NextResponse.json({ error: 'सही मोबाइल और ईमेल भरें।' }, { status: 400 });
  }
  if (address_line1.length < 4 || address_line1.length > 200 || state.length < 2 || district.length < 2 || !/^\d{6}$/.test(pincode)) {
    return NextResponse.json({ error: 'पूरा पता, राज्य, जिला और छह अंकों का पिन कोड भरें।' }, { status: 400 });
  }
  if (assigned_unit_id && (!UUID_PATTERN.test(assigned_unit_id) || !await isUnitInScope(db, actor, assigned_unit_id))) {
    return NextResponse.json({ error: 'अपने सक्रिय संगठन क्षेत्र की इकाई चुनें।' }, { status: 403 });
  }
  if (!assigned_unit_id && actor.role !== 'super_admin') {
    return NextResponse.json({ error: 'Admin को आवेदन दर्ज करते समय अपने क्षेत्र की सक्रिय इकाई चुननी होगी।' }, { status: 403 });
  }

  const { error: schemaError } = await db.from('membership_applications').select(FEATURE_SCHEMA_FIELDS.join(',')).limit(0);
  const featureSchemaReady = !schemaError;
  if (schemaError && !isMissingFeatureSchema(schemaError)) {
    return NextResponse.json({ error: 'आवेदन सुविधाओं की schema जाँच नहीं हो सकी।' }, { status: 503 });
  }
  if (!featureSchemaReady && (requested_membership_no || public_directory_consent || public_photo_consent)) {
    return NextResponse.json({ error: 'पहले Migration 010 लागू करें; manual सदस्यता संख्या और सार्वजनिक सहमति अभी save नहीं हो सकती।' }, { status: 409 });
  }
  if (featureSchemaReady && !public_directory_consent) {
    return NextResponse.json({ error: 'आवेदक की सार्वजनिक सदस्य सूची सहमति दर्ज करें।' }, { status: 400 });
  }
  if (requested_membership_no && (requested_membership_no.length < 3 || requested_membership_no.length > 40 || /[\u0000-\u001f\u007f]/.test(requested_membership_no))) {
    return NextResponse.json({ error: 'सदस्यता संख्या 3–40 अक्षरों की मान्य संख्या होनी चाहिए।' }, { status: 400 });
  }
  if (requested_membership_no && featureSchemaReady) {
    const [{ data: member }, { data: application }] = await Promise.all([
      db.from('members').select('id').eq('membership_no', requested_membership_no).maybeSingle(),
      db.from('membership_applications').select('id').eq('status', 'pending').eq('requested_membership_no', requested_membership_no).maybeSingle(),
    ]);
    if (member || application) return NextResponse.json({ error: 'यह सदस्यता संख्या पहले से दर्ज या समीक्षा में है।' }, { status: 409 });
  }
  if (public_photo_consent && !photo) {
    return NextResponse.json({ error: 'फोटो सार्वजनिक करने की सहमति के लिए फोटो फ़ाइल भी आवश्यक है।' }, { status: 400 });
  }
  if (photo && (photo.size > MAX_PHOTO_BYTES || !['image/jpeg', 'image/png'].includes(photo.type))) {
    return NextResponse.json({ error: 'फोटो JPG/PNG और 4 MB से छोटी होनी चाहिए।' }, { status: 400 });
  }

  const extra = {
    gender: read(form, 'gender') || null,
    occupation: read(form, 'occupation') || null,
    education: read(form, 'education') || null,
    address_line2: read(form, 'address_line2') || null,
    tehsil: read(form, 'tehsil') || null,
    block: read(form, 'block') || null,
    referrer_name: read(form, 'referrer_name') || null,
    referrer_member_no: read(form, 'referrer_member_no') || null,
    message: read(form, 'message') || null,
  };
  if (extra.gender && !['male', 'female', 'other', 'prefer_not_to_say'].includes(extra.gender)) {
    return NextResponse.json({ error: 'लिंग का विकल्प मान्य नहीं है।' }, { status: 400 });
  }

  let photoPath: string | null = null;
  if (photo) {
    const bytes = new Uint8Array(await photo.arrayBuffer());
    const mime = detectMime(bytes);
    if (!mime) return NextResponse.json({ error: 'फोटो फ़ाइल सही JPG या PNG नहीं है।' }, { status: 400 });
    photoPath = `applications/${crypto.randomUUID()}.${mime === 'image/jpeg' ? 'jpg' : 'png'}`;
    try {
      const { error: uploadError } = await db.storage.from(BUCKET).upload(photoPath, bytes, { contentType: mime, cacheControl: '0', upsert: false });
      if (uploadError) {
        await cleanupUnreferencedPhoto(db, photoPath);
        return NextResponse.json({ error: 'फोटो सुरक्षित रूप से upload नहीं हुई।' }, { status: 503 });
      }
    } catch {
      await cleanupUnreferencedPhoto(db, photoPath);
      return NextResponse.json({ error: 'फोटो upload की स्थिति स्पष्ट नहीं है; निजी फ़ाइल की जाँच के बाद retry करें।' }, { status: 503 });
    }
  }

  const baseInsert = {
    full_name, parent_name, date_of_birth, mobile, email, state, district, pincode,
    ...extra,
    status: 'pending', approval_stage: assigned_unit_id ? 'pending_coordinator' : 'pending_admin', assigned_unit_id,
    declaration_accepted, photo_path: photoPath,
    photo_mime_type: photoPath?.endsWith('.jpg') ? 'image/jpeg' : photoPath ? 'image/png' : null,
  };
  const insertPayload = featureSchemaReady
    ? { ...baseInsert, requested_membership_no, public_directory_consent, public_photo_consent }
    : baseInsert;
  let result: { data: { id: string } | null; error: { code?: string } | null };
  try {
    result = await db.from('membership_applications').insert(insertPayload).select('id').single();
  } catch {
    // A transport failure does not prove that the insert rolled back. Keep the
    // private photo so a late commit cannot leave an application without it.
    console.error('Admin application insert outcome uncertain; private photo retained.');
    return NextResponse.json({ error: 'आवेदन सहेजने की स्थिति स्पष्ट नहीं है; फोटो सुरक्षित रखी गई है। सूची refresh करके जाँचें।' }, { status: 503 });
  }
  const { data, error: insertError } = result;

  if (insertError || !data) {
    if (photoPath) await cleanupUnreferencedPhoto(db, photoPath);
    console.error('Admin-created membership application failed:', insertError?.code || 'database_error');
    return NextResponse.json({ error: insertError?.code === '23505' ? 'ईमेल, मोबाइल या सदस्यता संख्या पहले से आवेदन में है।' : 'आवेदन दर्ज नहीं हो सका। Database schema और connection जाँचें।' }, { status: 503 });
  }

  const { error: logError } = await db.from('activity_logs').insert({
    actor_id: actor.user.id, target_application_id: data.id, org_unit_id: assigned_unit_id,
    action: 'membership.application.created_for_applicant', entity_type: 'membership_applications', entity_id: data.id,
    details: {
      requested_membership_no: Boolean(requested_membership_no), photo_attached: Boolean(photoPath),
      public_directory_consent: featureSchemaReady && public_directory_consent,
      public_photo_consent: featureSchemaReady && public_photo_consent,
    },
  });
  if (logError) console.error('Admin application audit entry failed:', logError.code || 'database_error');

  return NextResponse.json({ ok: true, application_id: data.id, feature_schema_ready: featureSchemaReady, consent_recorded: featureSchemaReady }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}
