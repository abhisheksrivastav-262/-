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
    .order('created_at', { ascending: false })
    .limit(1000);
  if (queryError) return NextResponse.json({ error: 'जनमत प्रतिक्रियाएँ लोड नहीं हुईं।' }, { status: 503 });
  return NextResponse.json({ submissions: data || [] }, { headers: { 'Cache-Control': 'private, no-store', Pragma: 'no-cache' } });
}
