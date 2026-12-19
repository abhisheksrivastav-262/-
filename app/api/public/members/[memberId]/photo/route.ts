import { NextResponse } from 'next/server';
import { createServiceClient } from '../../../../../auth/admin';
import { downloadMemberPhoto } from '../../../../../member-photo-storage';

export const runtime = 'nodejs';
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ memberId: string }> }) {
  const { memberId } = await params;
  if (!UUID_PATTERN.test(memberId)) return NextResponse.json({ error: 'फोटो उपलब्ध नहीं है।' }, { status: 404 });
  const db = createServiceClient();
  if (!db) return NextResponse.json({ error: 'फोटो उपलब्ध नहीं है।' }, { status: 404 });

  const { data: member, error } = await db.from('members')
    .select('id,user_id,status,valid_until,public_directory,public_directory_consent,public_photo,public_photo_consent,photo_path')
    .eq('id', memberId).maybeSingle();
  const today = new Date().toISOString().slice(0, 10);
  if (error || !member || member.status !== 'approved' || member.public_directory !== true
      || member.public_directory_consent !== true || member.public_photo !== true
      || member.public_photo_consent !== true || !member.photo_path
      || (member.valid_until && member.valid_until < today)) {
    return NextResponse.json({ error: 'फोटो उपलब्ध नहीं है।' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }

  if (member.user_id) {
    const { data: profile, error: profileError } = await db.from('profiles')
      .select('is_active,account_status').eq('id', member.user_id).maybeSingle();
    if (profileError || !profile?.is_active || profile.account_status !== 'active') {
      return NextResponse.json({ error: 'फोटो उपलब्ध नहीं है।' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
  }

  const photo = await downloadMemberPhoto(db, member.photo_path);
  if (!photo) return NextResponse.json({ error: 'फोटो उपलब्ध नहीं है।' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });

  return new Response(await photo.data.arrayBuffer(), {
    status: 200,
    headers: { 'Content-Type': photo.mimeType, 'Cache-Control': 'private, no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' },
  });
}
