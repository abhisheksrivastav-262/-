import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeDesignationOption } from '../app/designation-domain.ts';

const designationsRoute = readFileSync(new URL('../app/api/admin/designations/route.ts', import.meta.url), 'utf8');
const designationControl = readFileSync(new URL('../app/designation-approval-control.tsx', import.meta.url), 'utf8');
const applicationManager = readFileSync(new URL('../app/dashboard/[role]/application-manager.tsx', import.meta.url), 'utf8');
const idCardView = readFileSync(new URL('../app/id-card-view.tsx', import.meta.url), 'utf8');

test('mergeDesignationOption deduplicates and sorts designations by sort_order and name', () => {
  const initial = [
    { id: '2', name: 'महामंत्री', sort_order: 2 },
    { id: '1', name: 'अध्यक्ष', sort_order: 1 },
  ];
  const merged = mergeDesignationOption(initial, { id: '3', name: 'कोषाध्यक्ष', sort_order: 1 });
  assert.deepEqual(merged.map((d) => d.id), ['1', '3', '2']);

  const updated = mergeDesignationOption(merged, { id: '3', name: 'प्रदेश कोषाध्यक्ष', sort_order: 1 });
  assert.equal(updated.length, 3);
  assert.equal(updated.find((d) => d.id === '3')?.name, 'प्रदेश कोषाध्यक्ष');
});

test('DesignationApprovalControl provides member vs office-bearer switch and inline designation creation', () => {
  assert.match(designationControl, /साधारण सदस्य \(कोई पदनाम नहीं\)/);
  assert.match(designationControl, /साधारण सदस्य रखें/);
  assert.match(designationControl, /पदाधिकारी बनाएँ/);
  assert.match(designationControl, /\+ नया पदनाम बनाएँ/);
  assert.match(designationControl, /fetch\('\/api\/admin\/designations'/);
  assert.match(applicationManager, /<DesignationApprovalControl/);
  assert.match(idCardView, /<DesignationApprovalControl/);
});

test('designations API allows both super_admin and admin and returns the created designation', () => {
  assert.match(designationsRoute, /\['super_admin','admin'\]\.includes\(actor\.role\)/);
  assert.match(designationsRoute, /\.select\('id,name,active,sort_order'\)/);
  assert.match(designationsRoute, /NextResponse\.json\(\{id:data\.id,designation:data\},\{status:201\}\)/);
});
