import { NextResponse } from 'next/server';
import { getAdminActor, isUnitInScope } from '../../../../auth/admin';

export const runtime = 'nodejs';

export async function GET() {
  const { actor, db, error } = await getAdminActor();
  if (!actor || !db) return NextResponse.json({ error: error || 'सक्रिय Admin लॉगिन आवश्यक है।' }, { status: 403 });
  if (!['super_admin', 'admin'].includes(actor.role)) {
    return NextResponse.json({ error: 'नियुक्ति पत्र केवल Admin और Super Admin खोल सकते हैं।' }, { status: 403 });
  }

  const today = new Date().toISOString().slice(0, 10);
  const { data, error: memberError } = await db
    .from('members')
    .select('id,full_name,membership_no,status,unit_id,designation_id,photo_path,address_line1,address_line2,tehsil,block,district,state,pincode,valid_until')
    .eq('status', 'approved')
    .not('membership_no', 'is', null)
    .or(`valid_until.is.null,valid_until.gte.${today}`)
    .order('approved_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(1000);
  if (memberError) return NextResponse.json({ error: 'स्वीकृत सदस्य सूची लोड नहीं हुई।' }, { status: 503 });

  const visible = [];
  for (const member of data || []) {
    if (actor.role !== 'super_admin' && !await isUnitInScope(db, actor, member.unit_id)) continue;
    if (!member.membership_no?.trim()) continue;
    visible.push(member);
  }
  const unitIds = [...new Set(visible.map((member) => member.unit_id).filter((id): id is string => Boolean(id)))];
  const designationIds = [...new Set(visible.map((member) => member.designation_id).filter((id): id is string => Boolean(id)))];
  const [unitResult, designationResult] = await Promise.all([
    unitIds.length ? db.from('organizational_units').select('id,name,state,district,locality').in('id', unitIds) : Promise.resolve({ data: [], error: null }),
    designationIds.length ? db.from('designations').select('id,name').in('id', designationIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (unitResult.error || designationResult.error) {
    return NextResponse.json({ error: 'सदस्य का पद या संगठन विवरण उपलब्ध नहीं हुआ।' }, { status: 503 });
  }
  const units = new Map((unitResult.data || []).map((unit) => [unit.id, unit]));
  const designations = new Map((designationResult.data || []).map((designation) => [designation.id, designation.name]));
  const candidates = visible.map((member) => {
    const unit = member.unit_id ? units.get(member.unit_id) : undefined;
    const address = [member.address_line1, member.address_line2, member.block, member.tehsil, member.district, member.state, member.pincode]
      .map((part) => typeof part === 'string' ? part.trim() : '')
      .filter(Boolean);
    const place = [unit?.locality, unit?.district, unit?.state].filter(Boolean).join(', ');
    return {
      id: member.id,
      full_name: member.full_name,
      membership_no: member.membership_no,
      designation: member.designation_id ? designations.get(member.designation_id) || 'सदस्य' : 'सदस्य',
      place: place || [member.district, member.state].filter(Boolean).join(', '),
      address: address.join(', ') || place || '—',
      photo_url: member.photo_path ? `/api/admin/members/${member.id}/photo` : null,
    };
  });
  return NextResponse.json({ candidates }, { headers: { 'Cache-Control': 'private, no-store', Pragma: 'no-cache' } });
}
