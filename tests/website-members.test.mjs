import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EMPTY_DIRECTORY_FILTER, filterDirectoryItems, getDirectoryFilterOptions } from '../app/member-directory-filter.ts';

const publicMembersPage = readFileSync(new URL('../app/(website)/members/page.tsx', import.meta.url), 'utf8');
const publicDirectory = readFileSync(new URL('../app/(website)/members/public-members-directory.tsx', import.meta.url), 'utf8');
const websiteMembersApi = readFileSync(new URL('../app/api/admin/website-members/route.ts', import.meta.url), 'utf8');
const memberPhotoApi = readFileSync(new URL('../app/api/admin/members/[memberId]/photo/route.ts', import.meta.url), 'utf8');
const publicMemberPhotoApi = readFileSync(new URL('../app/api/public/members/[memberId]/photo/route.ts', import.meta.url), 'utf8');
const publicProfileApi = readFileSync(new URL('../app/api/admin/members/[memberId]/public-profile/route.ts', import.meta.url), 'utf8');
const websiteMembersManager = readFileSync(new URL('../app/dashboard/[role]/website-members-manager.tsx', import.meta.url), 'utf8');
const memberPhotoStorage = readFileSync(new URL('../app/member-photo-storage.ts', import.meta.url), 'utf8');
const deleteApplicationApi = readFileSync(new URL('../app/api/admin/applications/[applicationId]/route.ts', import.meta.url), 'utf8');
const deleteApplicationMigration = readFileSync(new URL('../supabase/migrations/202612180013_application_delete_preserves_audit.sql', import.meta.url), 'utf8');
const homePage = readFileSync(new URL('../app/(website)/page.tsx', import.meta.url), 'utf8');

test('public /members directory renders only serial number, passport-size photo, name, and designation', () => {
  assert.match(publicDirectory, /className="passport-photo"/);
  assert.match(publicDirectory, /क्रमांक #\{index \+ 1\}/);
  assert.match(publicDirectory, /\{member\.full_name\}/);
  assert.match(publicDirectory, /\{member\.designation_name \|\| 'समिति सदस्य'\}/);
  assert.doesNotMatch(publicDirectory, /member\.state|member\.district|member\.unit_name|member\.block/);
  assert.match(publicMembersPage, /PublicMembersDirectory/);
  assert.match(publicMembersPage, /\.eq\('public_directory_consent', true\)/);
  assert.match(publicMembersPage, /\.eq\('public_directory', true\)/);
  assert.match(publicMembersPage, /public_photo && member\.public_photo_consent && member\.photo_path/);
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

test('website member directory shows newest approved member first with chronological ascending serials and reversible audited removal', () => {
  assert.match(websiteMembersApi, /created_at: member\.created_at/);
  assert.match(websiteMembersApi, /action === 'remove_from_website'/);
  assert.match(websiteMembersApi, /isUnitInScope\(db, actor, member\.unit_id\)/);
  assert.match(websiteMembersApi, /membership\.website_listing_removed/);
  assert.match(websiteMembersApi, /rollbackError/);
  assert.match(websiteMembersManager, /\.sort\(\(a, b\) => Date\.parse\(b\.created_at\) - Date\.parse\(a\.created_at\)/);
  assert.match(websiteMembersManager, /chronologicalPublicMembers\.findIndex\(\(item\) => item\.id === member\.id\) \+ 1/);
  assert.match(websiteMembersManager, /वेबसाइट सूची से हटाएँ/);
  assert.match(websiteMembersManager, /वेबसाइट सूची से हटाए गए सदस्य/);
  assert.match(websiteMembersManager, /सदस्यता रिकॉर्ड सुरक्षित रहेगा/);
});

test('public-list switches require an explicit consent attestation and save both flags together', () => {
  assert.match(websiteMembersManager, /window\.confirm\('सदस्य की स्पष्ट अनुमति पहले से प्राप्त होने की पुष्टि/);
  assert.match(websiteMembersManager, /consent_attested: consentAttested/);
  assert.match(publicProfileApi, /body\.consent_attested === true/);
  assert.match(publicProfileApi, /public_directory_consent: directoryConsent/);
  assert.match(publicProfileApi, /public_photo_consent: photoConsent/);
  assert.match(publicProfileApi, /admin_confirmed_member_consent/);
  assert.match(websiteMembersManager, /checked=\{member\.public_directory\}/);
  assert.match(websiteMembersManager, /checked=\{member\.public_photo\}/);
});

test('member photo proxy supports only trusted legacy Supabase image URLs and preserves public consent gates', () => {
  assert.match(memberPhotoStorage, /url\.origin !== new URL\(configuredUrl\)\.origin/);
  assert.match(memberPhotoStorage, /membership-application-photos', 'public-media/);
  assert.match(memberPhotoStorage, /url\.pathname\.match/);
  assert.match(memberPhotoStorage, /sign\|public\|authenticated/);
  assert.match(memberPhotoStorage, /PRIVATE_APPLICATION_PHOTO\.test\(path\)/);
  assert.match(memberPhotoStorage, /isSafePublicMediaPath\(path\)/);
  assert.match(publicMemberPhotoApi, /public_directory_consent !== true/);
  assert.match(publicMemberPhotoApi, /public_photo_consent !== true/);
  assert.match(publicMemberPhotoApi, /downloadMemberPhoto\(db, member\.photo_path\)/);
});

test('pending application removal is scoped, keeps audit rows through SET NULL, and cleans private application photos', () => {
  assert.match(websiteMembersApi, /can_delete: await canReviewStage\(db, actor, app\)/);
  assert.match(websiteMembersManager, /क्या आप \$\{applicant\.full_name\} का लंबित आवेदन स्थायी रूप से हटाना चाहते हैं/);
  assert.match(websiteMembersManager, /method: 'DELETE'/);
  assert.match(deleteApplicationApi, /application\.status !== 'pending'/);
  assert.match(deleteApplicationApi, /canReviewStage\(db, actor, application\)/);
  assert.match(deleteApplicationApi, /deleteError\?\.code === '23503'/);
  assert.match(deleteApplicationApi, /Migration 013 लागू करें/);
  assert.match(deleteApplicationApi, /PRIVATE_PHOTO_BUCKET/);
  assert.match(deleteApplicationApi, /deletedRows\?\.length !== 1/);
  assert.match(deleteApplicationMigration, /ON DELETE SET NULL/);
  assert.doesNotMatch(deleteApplicationMigration, /UPDATE\s+public\.activity_logs/i);
});

test('provided justice banner is seeded as the managed, responsive-safe home hero artwork', () => {
  const imageMigration = readFileSync(new URL('../supabase/migrations/202612180017_complete_public_image_management.sql', import.meta.url), 'utf8');
  assert.match(homePage, /readSiteImageSlots\('home'\)/);
  assert.match(homePage, /slot_key === 'home_hero'/);
  assert.match(imageMigration, /\('home_hero'.*?'\/images\/timely-justice-banner\.jpg'/s);
  assert.match(homePage, /className="hero-photo"/);
  assert.match(homePage, /linear-gradient\(90deg,rgba\(8,28,45/);
  assert.doesNotMatch(homePage, /hero-copy-band/);
});
