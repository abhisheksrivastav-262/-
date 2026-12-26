import { NextResponse } from 'next/server';
import { getAdminActor } from '../../../auth/admin';

export const runtime = 'nodejs';

export async function GET() {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db) return NextResponse.json({ error: error || 'सक्रिय Super Admin लॉगिन आवश्यक है।' }, { status: 403 });
  if (actor.role !== 'super_admin') return NextResponse.json({ error: 'जनमत प्रतिक्रियाएँ देखने की अनुमति नहीं है।' }, { status: 403 });
  const { data, error: queryError } = await db
    .from('contact_enquiries')
    .select('id,name,mobile,subject,message,status,created_at')
    .eq('subject', 'जनमत संग्रह प्रस्ताव')
    .neq('status', 'archived')
    .order('created_at', { ascending: false })
    .limit(1000);
  if (queryError) return NextResponse.json({ error: 'जनमत प्रतिक्रियाएँ लोड नहीं हुईं।' }, { status: 503 });
  return NextResponse.json({ submissions: data || [] }, { headers: { 'Cache-Control': 'private, no-store', Pragma: 'no-cache' } });
}

export async function DELETE(request: Request) {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db || actor.role !== 'super_admin') {
    return NextResponse.json({ error: error || 'केवल सक्रिय Super Admin हटा सकते हैं।' }, { status: 403 });
  }
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: 'अमान्य प्रतिक्रिया संदर्भ।' }, { status: 400 });
  }
  const { data, error: updateError } = await db.from('contact_enquiries')
    .update({ status: 'archived' }).eq('id', id)
    .eq('subject', 'जनमत संग्रह प्रस्ताव').neq('status', 'archived').select('id').maybeSingle();
  if (updateError) return NextResponse.json({ error: 'प्रतिक्रिया हटाई नहीं जा सकी।' }, { status: 503 });
  if (!data) return NextResponse.json({ error: 'प्रतिक्रिया उपलब्ध नहीं है।' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
