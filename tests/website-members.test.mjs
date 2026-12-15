import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EMPTY_DIRECTORY_FILTER, filterDirectoryItems, getDirectoryFilterOptions } from '../app/member-directory-filter.ts';

const publicMembersPage = readFileSync(new URL('../app/(website)/members/page.tsx', import.meta.url), 'utf8');
const publicDirectory = readFileSync(new URL('../app/(website)/members/public-members-directory.tsx', import.meta.url), 'utf8');
const websiteMembersApi = readFileSync(new URL('../app/api/admin/website-members/route.ts', import.meta.url), 'utf8');
const memberPhotoApi = readFileSync(new URL('../app/api/admin/members/[memberId]/photo/route.ts', import.meta.url), 'utf8');

test('public /members directory renders only serial number, passport-size photo, name, and designation', () => {
  assert.match(publicDirectory, /className="passport-photo"/);
  assert.match(publicDirectory, /क्रमांक #\{index \+ 1\}/);
  assert.match(publicDirectory, /\{member\.full_name\}/);
  assert.match(publicDirectory, /\{member\.designation_name \|\| 'समिति सदस्य'\}/);
  assert.doesNotMatch(publicDirectory, /member\.state|member\.district|member\.unit_name|member\.block/);
  assert.match(publicMembersPage, /PublicMembersDirectory/);
});

test('filterDirectoryItems and getDirectoryFilterOptions filter by state, district, block, unit, and designation', () => {
  const sample = [
    {
      id: 'm1',
      full_name: 'राम शर्मा',
      designation_id: 'd1',
      designation_name: 'जिला अध्यक्ष',
      state: 'उत्तर प्रदेश',
      district: 'लखनऊ',
      tehsil: 'सरोजिनी नगर',
      block: 'बंथरा',
      unit_id: 'u1',
      unit_name: 'लखनऊ जिला इकाई',
      unit_level: 4,
    },
    {
      id: 'm2',
      full_name: 'श्याम वर्मा',
      designation_id: null,
      designation_name: null,
      state: 'उत्तर प्रदेश',
      district: 'वाराणसी',
      tehsil: 'पिंडरा',
      block: 'बड़ागांव',
      unit_id: 'u2',
      unit_name: 'वाराणसी मंडल',
      unit_level: 3,
    },
  ];

  const byState = filterDirectoryItems(sample, { ...EMPTY_DIRECTORY_FILTER, state: 'उत्तर प्रदेश' });
  assert.equal(byState.length, 2);

  const byDistrict = filterDirectoryItems(sample, { ...EMPTY_DIRECTORY_FILTER, state: 'उत्तर प्रदेश', district: 'लखनऊ' });
  assert.deepEqual(byDistrict.map((m) => m.id), ['m1']);

  const byBlock = filterDirectoryItems(sample, { ...EMPTY_DIRECTORY_FILTER, block: 'बड़ागांव' });
  assert.deepEqual(byBlock.map((m) => m.id), ['m2']);

  const byGeneralMember = filterDirectoryItems(sample, { ...EMPTY_DIRECTORY_FILTER, designationId: '__member__' });
  assert.deepEqual(byGeneralMember.map((m) => m.id), ['m2']);

  const optionsForLucknow = getDirectoryFilterOptions(sample, { ...EMPTY_DIRECTORY_FILTER, state: 'उत्तर प्रदेश', district: 'लखनऊ' });
  assert.deepEqual(optionsForLucknow.blocks, ['बंथरा', 'सरोजिनी नगर']);
  assert.deepEqual(optionsForLucknow.units.map((u) => u.id), ['u1']);
  assert.equal(optionsForLucknow.hasGeneralMember, true);
});

test('website-members admin API enforces admin/super_admin role and unit scope', () => {
  assert.match(websiteMembersApi, /\['super_admin', 'admin'\]\.includes\(actor\.role\)/);
  assert.match(websiteMembersApi, /isUnitInScope\(db, actor, member\.unit_id\)/);
  assert.match(websiteMembersApi, /isUnitInScope\(db, actor, app\.assigned_unit_id\)/);
  assert.match(memberPhotoApi, /\['super_admin', 'admin'\]\.includes\(actor\.role\)/);
  assert.match(memberPhotoApi, /isUnitInScope\(db, actor, member\.unit_id\)/);
});
