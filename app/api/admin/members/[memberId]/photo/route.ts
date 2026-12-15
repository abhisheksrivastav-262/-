import { NextResponse } from 'next/server';
import { getAdminActor, isUnitInScope } from '../../../../../auth/admin';

export const runtime = 'nodejs';
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const PHOTO_PATH = /^applications\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png)$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ memberId: string }> }) {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db) return NextResponse.json({ error: error || 'अनुमति नहीं है।' }, { status: 403 });
  if (!['super_admin', 'admin'].includes(actor.role)) {
    return NextResponse.json({ error: 'अनुमति नहीं है।' }, { status: 403 });
  }

  const { memberId } = await params;
  if (!UUID_PATTERN.test(memberId)) return NextResponse.json({ error: 'अमान्य सदस्य।' }, { status: 400 });

  const { data: member, error: memberError } = await db
    .from('members')
    .select('id,unit_id,photo_path')
    .eq('id', memberId)
    .maybeSingle();
  if (memberError || !member || !member.photo_path || !PHOTO_PATH.test(member.photo_path)) {
    return NextResponse.json({ error: 'फोटो उपलब्ध नहीं है।' }, { status: 404 });
  }
  if (actor.role !== 'super_admin' && !await isUnitInScope(db, actor, member.unit_id)) {
    return NextResponse.json({ error: 'अनुमति नहीं है।' }, { status: 403 });
  }

  const { data: file, error: fileError } = await db.storage
    .from('membership-application-photos')
    .download(member.photo_path);
  if (fileError || !file) return NextResponse.json({ error: 'फोटो उपलब्ध नहीं है।' }, { status: 404 });

  const mime = member.photo_path.endsWith('.jpg') ? 'image/jpeg' : member.photo_path.endsWith('.png') ? 'image/png' : null;
  if (!mime) return NextResponse.json({ error: 'फोटो उपलब्ध नहीं है।' }, { status: 404 });

  return new Response(await file.arrayBuffer(), {
    status: 200,
    headers: { 'Content-Type': mime, 'Cache-Control': 'private, no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' },
  });
}
