import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
import { canIssueMembershipCard, deriveMembershipStatus, getVerificationUrl } from '../app/id-card-domain.ts';

const cardMigration = readFileSync(new URL('../supabase/migrations/202611030009_secure_member_id_cards.sql', import.meta.url), 'utf8');

test('pending applications and members without an existing membership number cannot receive cards', () => {
  assert.equal(canIssueMembershipCard('pending', 'ABVDS-2026-000001'), false);
  assert.equal(canIssueMembershipCard('approved', null), false);
  assert.equal(canIssueMembershipCard('approved', '  '), false);
});

test('only approved members with an existing membership number are eligible', () => {
  assert.equal(canIssueMembershipCard('approved', 'ABVDS-2026-000001'), true);
});

test('verification status reflects current suspended, inactive, expired and invalid states', () => {
  const base = { hasCard: true, revoked: false, memberStatus: 'approved', accountStatus: 'active', profileActive: true, today: '2026-11-09' };
  assert.equal(deriveMembershipStatus(base), 'Active');
  assert.equal(deriveMembershipStatus({ ...base, memberStatus: 'blocked' }), 'Suspended');
  assert.equal(deriveMembershipStatus({ ...base, accountStatus: 'suspended' }), 'Suspended');
  assert.equal(deriveMembershipStatus({ ...base, accountStatus: 'suspended', revoked: true }), 'Suspended');
  assert.equal(deriveMembershipStatus({ ...base, accountStatus: 'inactive', profileActive: false }), 'Inactive');
  assert.equal(deriveMembershipStatus({ ...base, memberValidUntil: '2026-11-08' }), 'Inactive');
  assert.equal(deriveMembershipStatus({ ...base, cardValidUntil: '2026-11-08' }), 'Inactive');
  assert.equal(deriveMembershipStatus({ ...base, hasCard: false }), 'Invalid');
  assert.equal(deriveMembershipStatus({ ...base, revoked: true }), 'Invalid');
});

test('verification URLs carry only the opaque token and use the official origin by default', () => {
  assert.equal(getVerificationUrl('a1b2-token'), 'https://www.vdssamiti.com/verify/a1b2-token');
  assert.equal(getVerificationUrl('opaque', 'https://example.test/'), 'https://example.test/verify/opaque');
});

test('QR renderer creates a scannable SVG from the verification URL', () => {
  const svg = renderToStaticMarkup(createElement(QRCodeSVG, { value: getVerificationUrl('a1b2-token'), level: 'Q' }));
  assert.match(svg, /^<svg/);
  assert.match(svg, /<path/);
});

test('database card issuance is gated to approved members with an existing number', () => {
  assert.match(cardMigration, /new\.status='approved'\s+and nullif\(btrim\(new\.membership_no\),''\) is not null/);
  assert.match(cardMigration, /where m\.status='approved'[\s\S]*?nullif\(btrim\(m\.membership_no\),''\) is not null/);
  assert.match(cardMigration, /after insert or update of status on public\.members/i);
  assert.doesNotMatch(cardMigration, /update public\.members\s+set\s+membership_no/i);
  assert.match(cardMigration, /extensions\.digest\(/);
  assert.match(cardMigration, /extensions\.hmac\(/);
  assert.match(cardMigration, /vault\.decrypted_secrets/);
  assert.match(cardMigration, /get_id_card_qr_token/);
  assert.match(cardMigration, /tgtype=23/);
  assert.match(cardMigration, /a\.attnum = any\(t\.tgattr::smallint\[\]\)/);
  assert.match(cardMigration, /Unexpected members_issue_approved_id_card trigger exists/);
  assert.match(cardMigration, /pg_catalog\.gen_random_uuid\(\)/);
  assert.match(cardMigration, /has_table_privilege\(v_owner, 'vault\.decrypted_secrets', 'SELECT'\)/);
  assert.match(cardMigration, /grant execute on function public\.derive_id_card_qr_token/);
  assert.match(cardMigration, /Migration executor lacks INSERT on public\.id_cards/);
  assert.doesNotMatch(cardMigration, /revoke all on table public\.id_cards from service_role/i);
  assert.doesNotMatch(cardMigration, /insert into public\.id_cards\(id,member_id,token_hash,valid_until\)\s*values\s*\(v_token/i);
});

test('QR token is derived server-side and checked against the stored hash', () => {
  const server = readFileSync(new URL('../app/id-card-server.ts', import.meta.url), 'utf8');
  const memberRoute = readFileSync(new URL('../app/api/member/id-card/route.ts', import.meta.url), 'utf8');
  const adminRoute = readFileSync(new URL('../app/api/admin/members/[memberId]/id-card/route.ts', import.meta.url), 'utf8');
  const adminQrRoute = readFileSync(new URL('../app/api/admin/members/[memberId]/id-card/qr/route.ts', import.meta.url), 'utf8');
  assert.match(memberRoute, /member\.status !== 'approved'/);
  assert.match(adminRoute, /member\.status !== 'approved'/);
  assert.match(server, /rpc\('get_id_card_qr_token'/);
  assert.match(server, /hashMembershipCardToken\(token\) !== expectedHash/);
  assert.match(server, /rpc\('verify_id_card_token'/);
  assert.match(server, /p_token_hash: hashMembershipCardToken\(token\)/);
  assert.doesNotMatch(server, /\.eq\('token_hash', hashMembershipCardToken\(token\)\)/);
  assert.match(memberRoute, /qr_image_url: `\/api\/member\/id-card\/qr\?v=/);
  assert.match(adminRoute, /id-card\/qr/);
  assert.doesNotMatch(memberRoute, /getVerificationUrl\(card\.id\)/);
  assert.doesNotMatch(adminRoute, /getVerificationUrl\(card\.id\)/);
  assert.doesNotMatch(adminRoute, /verification_url|verificationUrl/);
  assert.match(adminQrRoute, /await getAdminActor\(\)/);
  assert.match(adminQrRoute, /isUnitInScope\(db, actor, member\.unit_id\)/);
  assert.match(adminQrRoute, /member\.status !== 'approved'/);
});

test('reissue preserves stable card identity and atomically rotates generation and token hash', () => {
  const migration = cardMigration;
  const adminRoute = readFileSync(new URL('../app/api/admin/members/[memberId]/id-card/route.ts', import.meta.url), 'utf8');
  const reissueSql = migration.match(/create or replace function public\.reissue_member_id_card\(p_member_id uuid\)([\s\S]*?)\$\$;/)?.[1];
  assert.ok(reissueSql, 'migration defines the server-only reissue RPC');
  assert.match(reissueSql, /auth\.role\(\).*service_role/s);
  assert.match(reissueSql, /from public\.members m[\s\S]*?for update/i);
  assert.match(reissueSql, /from public\.id_cards c[\s\S]*?for update/i);
  assert.match(reissueSql, /pg_catalog\.gen_random_uuid\(\)/);
  assert.match(reissueSql, /public\.derive_id_card_qr_token\(v_new_generation_id\)/);
  assert.match(reissueSql, /set token_generation_id = v_new_generation_id,[\s\S]*?token_hash = public\.hash_id_card_token\(v_token\)/);
  assert.doesNotMatch(reissueSql, /set\s+id\s*=/i);
  const updateSet = reissueSql.match(/update public\.id_cards\s+set([\s\S]*?)where/i)?.[1] || '';
  assert.doesNotMatch(updateSet, /\b(?:id|member_id)\s*=/i);
  assert.match(reissueSql, /where member_id = p_member_id\s+and id = v_card_id/i);
  assert.match(reissueSql, /return v_card_id/);
  assert.doesNotMatch(reissueSql, /return v_token/);
  assert.doesNotMatch(reissueSql, /membership_no\s*=/i);
  assert.match(migration, /grant execute on function public\.reissue_member_id_card\(uuid\) to service_role/i);
  assert.match(migration, /revoke all on function public\.reissue_member_id_card\(uuid\) from public, anon, authenticated/i);
  assert.match(adminRoute, /db\.rpc\('reissue_member_id_card'/);
  assert.doesNotMatch(adminRoute, /\.from\('id_cards'\)\s*\.update\(/);
  assert.match(adminRoute, /token_generation_rotated: true/);
  assert.doesNotMatch(adminRoute, /token_identity_rotated: true/);
});

test('reissue route retains verified actor, active account, role, and organizational scope gates', () => {
  const adminRoute = readFileSync(new URL('../app/api/admin/members/[memberId]/id-card/route.ts', import.meta.url), 'utf8');
  assert.match(adminRoute, /await getAdminActor\(\)/);
  assert.match(adminRoute, /!actor \|\| !db/);
  assert.match(adminRoute, /\['super_admin', 'admin'\]\.includes\(actor\.role\)/);
  assert.match(adminRoute, /actor\.role !== 'super_admin' && !await isUnitInScope\(db, actor, member\.unit_id\)/);
  assert.match(adminRoute, /member\.status !== 'approved' \|\| !member\.membership_no\?\.trim\(\)/);
  const postHandler = adminRoute.slice(adminRoute.indexOf('export async function POST'));
  assert.doesNotMatch(postHandler, /request\.json\(\)/);
});

test('verification rejects retired identities and reports revoked, expired, or inactive cards as non-active', () => {
  const server = readFileSync(new URL('../app/id-card-server.ts', import.meta.url), 'utf8');
  const base = { hasCard: true, revoked: false, memberStatus: 'approved', accountStatus: 'active', profileActive: true, today: '2026-11-11' };
  assert.equal(deriveMembershipStatus({ ...base, revoked: true }), 'Invalid');
  assert.equal(deriveMembershipStatus({ ...base, cardValidUntil: '2026-11-10' }), 'Inactive');
  assert.equal(deriveMembershipStatus({ ...base, accountStatus: 'inactive', profileActive: false }), 'Inactive');
  assert.equal(deriveMembershipStatus({ ...base, memberStatus: 'pending' }), 'Inactive');
  assert.match(server, /rpc\('verify_id_card_token'/);
  assert.match(server, /p_token_hash: hashMembershipCardToken\(token\)/);
  assert.doesNotMatch(server, /\.eq\('token_hash', hashMembershipCardToken\(token\)\)/);
  assert.match(server, /if \(!card \|\| typeof card\.member_id !== 'string'\) return \{ available: true as const, member: null \}/);
});

test('public verification page does not render mobile and photo remains explicitly public-only', () => {
  const page = readFileSync(new URL('../app/(website)/verify/[token]/page.tsx', import.meta.url), 'utf8');
  const server = readFileSync(new URL('../app/id-card-server.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /mobile/i);
  assert.match(page, /referrer: 'no-referrer'/);
  assert.match(server, /member\.public_photo === true/);
  assert.match(server, /rpc\('verify_id_card_token'/);
  assert.doesNotMatch(server, /console\.(?:log|error|warn).*token/i);
});

test('verification and reissue serialize on the stable card row and keep history linked', () => {
  const reissueSql = cardMigration.match(/create or replace function public\.reissue_member_id_card\(p_member_id uuid\)([\s\S]*?)\$\$;/)?.[1];
  assert.ok(reissueSql);
  assert.ok((reissueSql.match(/for update/gi) || []).length >= 2, 'member and card rows are locked');
  assert.match(reissueSql, /update public\.id_cards[\s\S]*?set token_generation_id = v_new_generation_id,[\s\S]*?token_hash = public\.hash_id_card_token\(v_token\)/);
  assert.doesNotMatch(reissueSql, /set\s+id\s*=/i);
  const verifySql = cardMigration.match(/create or replace function public\.verify_id_card_token\(p_token_hash text\)([\s\S]*?)\$\$;/)?.[1];
  assert.ok(verifySql);
  assert.match(verifySql, /where c\.token_hash=p_token_hash[\s\S]*?for update of c/i);
  assert.match(verifySql, /if not found or v_hash is distinct from p_token_hash then\s+return/i);
  assert.match(verifySql, /insert into public\.id_verifications[\s\S]*?id_card_id, token_generation_id, token_hash_snapshot, verification_status/i);
  assert.match(verifySql, /v_card_id, v_generation_id, v_hash, v_status/i);
  assert.match(cardMigration, /alter table public\.id_verifications add column if not exists token_generation_id uuid/i);
  assert.match(cardMigration, /id_verifications_id_card_id_fkey/);
  assert.match(reissueSql, /if not found then[\s\S]*?ID card changed during reissue/);
  assert.match(cardMigration, /^begin;/m);
  assert.match(cardMigration, /^commit;/m);
});

test('issuance seeds generation from stable card ID, and reissue rotates only generation/hash', () => {
  const issuer = cardMigration.match(/create or replace function public\.issue_approved_member_id_card\(\)([\s\S]*?)\$\$;/)?.[1];
  const backfill = cardMigration.slice(cardMigration.indexOf('with missing_cards as'));
  assert.ok(issuer);
  assert.match(issuer, /values \(v_card_id,new\.id,[\s\S]*?v_card_id\)/i);
  assert.match(backfill, /token_generation_id\)\s*select card_id,[\s\S]*?valid_until, card_id/i);

  const qrRoutes = [
    readFileSync(new URL('../app/api/member/id-card/qr/route.ts', import.meta.url), 'utf8'),
    readFileSync(new URL('../app/api/admin/members/[memberId]/id-card/qr/route.ts', import.meta.url), 'utf8'),
  ];
  for (const route of qrRoutes) {
    assert.match(route, /getIdCardQrSvg\(db, card\.id, card\.token_hash\)/);
    assert.doesNotMatch(route, /verificationUrl|token\s*:/i);
  }
  const cardApi = readFileSync(new URL('../app/api/member/id-card/route.ts', import.meta.url), 'utf8');
  assert.match(cardApi, /qr_image_url/);
  assert.doesNotMatch(cardApi, /verification_url|verificationUrl/);
});

test('history RPC is service-role-only and verification responses omit private mobile data', () => {
  const verifySql = cardMigration.match(/create or replace function public\.verify_id_card_token\(p_token_hash text\)([\s\S]*?)\$\$;/)?.[1];
  const server = readFileSync(new URL('../app/id-card-server.ts', import.meta.url), 'utf8');
  assert.ok(verifySql);
  assert.match(verifySql, /auth\.role\(\).*service_role/s);
  assert.match(cardMigration, /revoke all on function public\.verify_id_card_token\(text\) from public, anon, authenticated/i);
  assert.match(cardMigration, /grant execute on function public\.verify_id_card_token\(text\) to service_role/i);
  assert.match(cardMigration, /revoke all on function public\.get_id_card_qr_token\(uuid\) from public, anon, authenticated/i);
  assert.match(cardMigration, /revoke all on function public\.issue_approved_member_id_card\(\) from public, anon, authenticated/i);
  assert.match(cardMigration, /revoke all on function public\.reissue_member_id_card\(uuid\) from public, anon, authenticated/i);
  assert.match(verifySql, /p_token_hash !~ '\^\[0-9a-f\]\{64\}\$'/);
  assert.doesNotMatch(verifySql, /return query[\s\S]*?token_hash_snapshot/i);
  assert.doesNotMatch(server, /mobile\s*:/);
  assert.match(server, /member\.public_photo === true/);
});

test('migration preflights all reissue columns, assignment types, foreign keys, and grants before DDL', () => {
  const preflight = cardMigration.slice(0, cardMigration.indexOf('create or replace function public.derive_id_card_qr_token'));
  for (const requiredColumn of [
    "('members','id')",
    "('members','membership_no')",
    "('members','status')",
    "('members','valid_until')",
    "('id_cards','id')",
    "('id_cards','member_id')",
    "('id_cards','token_hash')",
    "('id_cards','valid_until')",
    "('id_cards','revoked_at')",
  ]) assert.ok(preflight.includes(requiredColumn), `preflight checks ${requiredColumn}`);
  assert.match(preflight, /members\.id must have UUID type/);
  assert.match(preflight, /id_cards\.id must have UUID type/);
  assert.match(preflight, /id_cards\.member_id must have UUID type/);
  assert.match(preflight, /pg_cast[\s\S]*?castcontext in \('i','a'\)/);
  assert.match(preflight, /token_hash must be text or varchar/);
  assert.match(preflight, /id_verifications_id_card_id_fkey/);
  assert.doesNotMatch(preflight, /A foreign key references public\.id_cards\.id/);
  assert.match(preflight, /Unexpected PUBLIC\/custom-role id_cards ACL/);
  assert.match(preflight, /anon\/authenticated has direct or inherited id_cards table\/column privileges/);
  assert.match(preflight, /service_role has id_cards privileges beyond the required SELECT\/INSERT\/UPDATE set/);
  assert.ok(cardMigration.indexOf("raise exception 'Unexpected PUBLIC/custom-role id_cards ACL") < cardMigration.indexOf('alter table public.id_cards'));
});

test('migration checks every row-lock and verification-history privilege it uses', () => {
  const migration = cardMigration;
  assert.match(migration, /has_table_privilege\(v_owner, 'public\.members', 'UPDATE'\)/);
  assert.match(migration, /has_table_privilege\(v_owner, 'public\.id_verifications', 'SELECT'\)/);
  assert.match(migration, /has_table_privilege\(v_owner,'public\.id_cards','UPDATE'\)/);
  assert.match(migration, /Reissue RPC owner cannot bypass verification-history RLS/);
  assert.match(migration, /auth\.role\(\).*service_role/s);
  assert.match(migration, /has_function_privilege\(v_owner,'auth\.role\(\)','EXECUTE'\)/);
  assert.match(migration, /valid non-partial UNIQUE index on token_hash/i);
  const tokenRpc = migration.match(/create or replace function public\.get_id_card_qr_token\(p_card_id uuid\)([\s\S]*?)\$\$;/)?.[1];
  assert.ok(tokenRpc);
  assert.doesNotMatch(tokenRpc, /for update/i, 'token artwork lookup does not require row-lock UPDATE rights');
});

test('migration and live preflight fail closed on unexpected get-token RPC ACLs', () => {
  const checkAt = cardMigration.indexOf('Audit every existing feature function before any DDL/ACL mutation');
  const createAt = cardMigration.indexOf('create or replace function public.get_id_card_qr_token(');
  const revokeAt = cardMigration.indexOf('revoke all on function public.get_id_card_qr_token(uuid)');
  assert.ok(checkAt >= 0 && checkAt < createAt && checkAt < revokeAt, 'existing direct ACL is audited before function replacement or ACL changes');
  const migrationPreflight = cardMigration.slice(0, createAt);
  assert.match(migrationPreflight, /aclexplode\(coalesce\(f\.proacl,acldefault\('f',f\.proowner\)\)\)/);
  assert.match(migrationPreflight, /acl\.is_grantable/);
  assert.match(migrationPreflight, /acl\.grantee=0/);
  assert.match(migrationPreflight, /acl\.grantee='service_role'::regrole::oid/);
  assert.match(migrationPreflight, /has_function_privilege\('anon',v_get_qr_rpc,'EXECUTE'\)/);
  assert.match(migrationPreflight, /has_function_privilege\('authenticated',v_get_qr_rpc,'EXECUTE'\)/);
  assert.match(cardMigration, /grant execute on function public\.get_id_card_qr_token\(uuid\) to service_role/i);

  const preflight = readFileSync(new URL('../supabase/preflight/009_live_final_preflight.sql', import.meta.url), 'utf8');
  assert.match(preflight, /grantee=effective_owner AND grantor=effective_owner THEN 'PASS'/);
  assert.match(preflight, /WHEN is_grantable THEN 'FAIL'/);
  assert.match(preflight, /WHEN has_function_privilege\(client\.role_oid,f\.oid,'EXECUTE'\) THEN 'FAIL'/);
  assert.match(preflight, /Effective EXECUTE may belong only to function owner/);
  assert.match(preflight, /direct grant-option entries fail above/);

  const directGrantStatus = ({ grantee, grantor, owner = 'function_owner', allowed = [], grantable = false }) =>
    grantee === owner && grantor === owner ? 'PASS'
      : !grantable && allowed.includes(grantee) ? 'PASS' : 'FAIL';
  assert.equal(directGrantStatus({ grantee: 'function_owner', grantor: 'function_owner', grantable: true }), 'PASS', 'owner default EXECUTE grant-option is inherent and permitted');
  assert.equal(directGrantStatus({ grantee: 'service_role', grantor: 'function_owner', allowed: ['service_role'] }), 'PASS', 'targeted non-grantable service_role EXECUTE is permitted');
  for (const grantee of ['PUBLIC', 'anon', 'authenticated', 'unrelated_custom_role']) {
    assert.equal(directGrantStatus({ grantee, grantor: 'function_owner', allowed: ['service_role'] }), 'FAIL', `${grantee} EXECUTE grant is rejected`);
  }
  assert.equal(directGrantStatus({ grantee: 'service_role', grantor: 'function_owner', allowed: ['service_role'], grantable: true }), 'FAIL', 'grantable service_role EXECUTE is rejected');
  assert.equal(directGrantStatus({ grantee: 'function_owner', grantor: 'unexpected_grantor', grantable: true }), 'FAIL', 'a non-inherent grant-option ACL to owner is not treated as default');

  const migrationAclSource = cardMigration.slice(0, cardMigration.indexOf('create or replace function public.get_id_card_qr_token('));
  assert.match(migrationAclSource, /acl\.is_grantable\s+or\s+acl\.grantee=0/);
  assert.match(preflight, /Migration 009 source currently rejects any acl\.is_grantable entry, including owner defaults/);
});

test('live Migration 009 preflight is SELECT-only and never returns Vault plaintext', () => {
  const sql = readFileSync(new URL('../supabase/preflight/009_live_final_preflight.sql', import.meta.url), 'utf8');
  const executable = sql.replace(/--[^\n]*/g, '').replace(/'(?:''|[^'])*'/g, "''").trim();
  const statements = executable.split(';').map((part) => part.trim()).filter(Boolean);
  assert.ok(statements.length >= 10, 'preflight contains multiple result sets');
  for (const statement of statements) assert.match(statement, /^(WITH|SELECT)\b/i, 'each statement starts with a read-only query');
  assert.doesNotMatch(executable, /\b(CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|GRANT|REVOKE|TRUNCATE|CALL|DO)\b/i);
  assert.match(sql, /vault\.secrets/);
  assert.doesNotMatch(sql, /vault\.decrypted_secrets|\bdecrypted_secret\b/i);
  const resultSet9 = sql.match(/-- Result set 9:[\s\S]*?(?=-- Result set 10:)/)?.[0];
  assert.ok(resultSet9);
  assert.match(resultSet9, /'REVIEW: secret length is not checked because this preflight never accesses decrypted Vault data'/);
  assert.match(resultSet9, /FROM vault\.secrets WHERE name='abvds_id_card_token_key'/);
  for (const expectedCheck of [
    'id_verifications_id_card_id_fkey',
    'id_verifications.id UUID',
    'id_verifications.viewed_at timestamp',
    'token_generation_id',
    'token_hash_snapshot',
    'verification_status',
    'id_verifications_card_viewed_idx',
    'pg_get_functiondef',
    'aclexplode',
    'members_assign_membership_number',
    'members_issue_approved_id_card',
    'verify_id_card_token',
  ]) assert.ok(sql.includes(expectedCheck), `preflight includes ${expectedCheck}`);
  for (const expectedPath of [
    'pg_catalog,extensions,vault',
    'pg_catalog,extensions',
    'pg_catalog,auth,extensions,vault',
    'pg_catalog,auth',
  ]) assert.ok(sql.includes(expectedPath), `preflight checks exact search_path ${expectedPath}`);
  assert.match(sql, /has_function_privilege\(r\.oid,f\.oid,'EXECUTE'\)/);
  assert.match(sql, /RPC owner auth\.role\(\) access/);
  assert.match(sql, /PASS: owner grant option is inherent in PostgreSQL default function ACL/);
  assert.match(sql, /service_role effective/);
  assert.match(sql, /effective column privilege incl\. role memberships/);
  assert.match(sql, /has_any_column_privilege\(r\.rolname,t\.oid,'REFERENCES'\)/);
});

test('live preflight validates Migration 007 membership trigger as BEFORE ROW insert/update-of-status', () => {
  const migration007 = readFileSync(new URL('../supabase/migrations/202611030007_membership_preflight_hardening.sql', import.meta.url), 'utf8');
  const preflight = readFileSync(new URL('../supabase/preflight/009_live_final_preflight.sql', import.meta.url), 'utf8');
  const resultSet11 = preflight.match(/-- Result set 11:[\s\S]*?(?=-- Result set 12:)/)?.[0];
  assert.ok(resultSet11, 'Result Set 11 exists');
  assert.match(migration007, /before insert or update of status on public\.members/i);
  assert.match(migration007, /trigger_type <> 23 -- ROW \| BEFORE \| INSERT \| UPDATE/i);
  assert.match(resultSet11, /t\.tgtype=23[\s\S]*?cardinality\(t\.tgattr::smallint\[\]\)=1[\s\S]*?a\.attnum=ANY\(t\.tgattr::smallint\[\]\)/);
  assert.match(resultSet11, /t\.tgenabled IN \('O','A'\)/);
  assert.match(resultSet11, /cardinality\(t\.tgattr::smallint\[\]\)=1/);
  assert.match(resultSet11, /a\.attnum=ANY\(t\.tgattr::smallint\[\]\)/);
  assert.match(resultSet11, /BEFORE ROW INSERT OR UPDATE OF status only; tgtype=23/);
  assert.doesNotMatch(resultSet11, /AFTER INSERT OR UPDATE OF status/);
  assert.match(resultSet11, /unexpected trigger fails closed/);
  assert.match(resultSet11, /Inventory of current triggers on members, id_cards, and id_verifications/);
});

test('migration and preflight require complete backfill SELECT visibility before DDL', () => {
  const preDdl = cardMigration.slice(0, cardMigration.indexOf('create or replace function public.derive_id_card_qr_token'));
  assert.ok(preDdl.includes("has_table_privilege(current_user, 'public.members', 'SELECT')"));
  assert.ok(preDdl.includes("has_table_privilege(current_user, 'public.id_cards', 'SELECT')"));
  assert.ok(preDdl.includes("has_table_privilege(current_user, 'public.id_cards', 'INSERT')"));
  assert.match(preDdl, /c.relrowsecurity[\s\S]*?executor.rolbypassrls or \(executor.oid=c.relowner and not c.relforcerowsecurity\)/);
  const resultSet10 = readFileSync(new URL('../supabase/preflight/009_live_final_preflight.sql', import.meta.url), 'utf8')
    .match(/-- Result set 10:[\s\S]*?(?=-- Result set 11:)/)?.[0];
  assert.ok(resultSet10);
  assert.match(resultSet10, /backfill executor visibility/);
  assert.match(resultSet10, /public.members.*SELECT/);
  assert.ok(resultSet10.includes("('public.id_cards','SELECT'::text)"));
  assert.ok(resultSet10.includes("('public.id_cards','INSERT'::text)"));
  assert.ok(resultSet10.includes('NOT rel.relrowsecurity OR executor.rolbypassrls'));
  assert.ok(resultSet10.includes('executor.oid=rel.relowner AND NOT rel.relforcerowsecurity'));
  assert.doesNotMatch(resultSet10, /WHEN p.oid IS NULL THEN 'PASS'[\s\S]*?RLS bypass/);
});

test('feature ACLs are audited before DDL and grant options fail closed', () => {
  const firstDdl = cardMigration.indexOf('create or replace function public.derive_id_card_qr_token');
  const preDdl = cardMigration.slice(0, firstDdl);
  assert.match(preDdl, /Audit every existing feature function before any DDL\/ACL mutation/);
  assert.match(preDdl, /aclexplode\(coalesce\(f.proacl,acldefault\('f',f.proowner\)\)\)/);
  assert.match(preDdl, /acl.is_grantable[\s\S]*?acl.grantee=0/);
  assert.match(preDdl, /unexpected or grantable direct EXECUTE ACL/);
  assert.match(preDdl, /has_function_privilege\(r\.oid,\s*v_get_qr_rpc,\s*'EXECUTE'\)/);
  assert.match(preDdl, /has_function_privilege\('anon',\s*v_get_qr_rpc,\s*'EXECUTE'\)/);
  assert.match(preDdl, /has_function_privilege\('authenticated',\s*v_get_qr_rpc,\s*'EXECUTE'\)/);
  for (const name of [
    'derive_id_card_qr_token(uuid)', 'hash_id_card_token(uuid)',
    'issue_approved_member_id_card()', 'get_id_card_qr_token(uuid)',
    'reissue_member_id_card(uuid)', 'verify_id_card_token(text)',
  ]) assert.ok(preDdl.includes(`public.${name}`), `pre-DDL ACL audit covers ${name}`);

  const reissueAcl = cardMigration.slice(cardMigration.indexOf('revoke all on function public.reissue_member_id_card'))
    .match(/do \$\$[\s\S]*?Unexpected direct EXECUTE grant exists on reissue RPC[\s\S]*?\$\$;/)?.[0];
  assert.ok(reissueAcl);
  assert.match(reissueAcl, /acl.is_grantable/);
  const helperRevoke = cardMigration.indexOf('revoke all on function public.derive_id_card_qr_token');
  const preAudit = cardMigration.indexOf('Audit every existing feature function before any DDL/ACL mutation');
  assert.ok(preAudit >= 0 && preAudit < helperRevoke, 'existing helper ACLs are audited before helper cleanup');

  const permits = ({ kind, grantee, owner = 'owner', grantable = false }) =>
    !grantable && (grantee === owner || (kind === 'rpc' && grantee === 'service_role')
      || (kind === 'helper' && ['executor', 'issuer_owner', 'rpc_owner', 'reissue_owner', 'verify_owner'].includes(grantee)));
  assert.equal(permits({ kind: 'rpc', grantee: 'service_role' }), true);
  assert.equal(permits({ kind: 'rpc', grantee: 'owner', grantable: true }), false, 'owner ACL grant options are rejected too');
  assert.equal(permits({ kind: 'helper', grantee: 'executor', grantable: true }), false, 'helper grant options are rejected');
  for (const grantee of ['service_role', 'PUBLIC', 'anon', 'authenticated', 'unexpected_role']) {
    assert.equal(permits({ kind: 'rpc', grantee, grantable: grantee === 'service_role' }), false);
  }
  for (const grantee of ['PUBLIC', 'anon', 'authenticated', 'unexpected_role']) {
    assert.equal(permits({ kind: 'helper', grantee }), false);
  }
});

test('Migration 009 and preflight enforce the exact Migration 007 trigger definition', () => {
  const migration007 = readFileSync(new URL('../supabase/migrations/202611030007_membership_preflight_hardening.sql', import.meta.url), 'utf8');
  const preflight = readFileSync(new URL('../supabase/preflight/009_live_final_preflight.sql', import.meta.url), 'utf8');
  const migrationPrerequisite = cardMigration.slice(0, cardMigration.indexOf('create or replace function public.derive_id_card_qr_token'));
  const resultSet11 = preflight.match(/-- Result set 11:[\s\S]*?(?=-- Result set 12:)/)?.[0];
  assert.match(migration007, /before insert or update of status on public.members[\s\S]*?for each row/i);
  assert.ok(migrationPrerequisite.includes("t.tgenabled in ('O','A')"));
  assert.match(migrationPrerequisite, /t\.tgtype=23[\s\S]*?cardinality\(t\.tgattr::smallint\[\]\)=1[\s\S]*?a\.attnum = any\(t\.tgattr::smallint\[\]\)/);
  assert.match(resultSet11, /t\.tgtype=23[\s\S]*?cardinality\(t\.tgattr::smallint\[\]\)=1[\s\S]*?a\.attnum=ANY\(t\.tgattr::smallint\[\]\)/);
  const acceptsUpdateColumns = (statusAttnum, updateAttnums) => updateAttnums.length === 1 && updateAttnums[0] === statusAttnum;
  assert.equal(acceptsUpdateColumns(4, [4]), true);
  assert.equal(acceptsUpdateColumns(4, [4, 5]), false, 'an additional UPDATE OF column is rejected');
});

test('preflight fails closed for disabled RLS, invalid hashes, and duplicate generations', () => {
  const preflight = readFileSync(new URL('../supabase/preflight/009_live_final_preflight.sql', import.meta.url), 'utf8');
  const resultSet5 = preflight.match(/-- Result set 5:[\s\S]*?(?=-- Result set 6:)/)?.[0];
  const resultSet12 = preflight.match(/-- Result set 12:[\s\S]*?(?=-- Result set 13:)/)?.[0];
  assert.ok(resultSet5.includes("c.relname IN ('id_cards','id_verifications') AND NOT rel.relrowsecurity THEN 'FAIL'"));
  assert.ok(resultSet12.includes("to_jsonb(c)->>'token_hash' IS NULL OR to_jsonb(c)->>'token_hash' !~ '^[0-9a-f]{64}$'"));
  assert.ok(resultSet12.includes("existing_cards_with_non_hex_or_non_64_hash',count(*)::bigint,'Migration 009 rejects"));
  assert.ok(resultSet12.includes("duplicate_current_generation_values',count(*)::bigint,'Migration 009 stops"));
  assert.ok(resultSet12.includes("duplicate_current_token_hash_values',count(*)::bigint,'Migration 009 requires token_hash uniqueness"));
  assert.equal([...preflight.matchAll(/-- Result set \d+:/g)].length, 15);
});

test('preflight emits explicit missing-column failures and validates index and constraint definitions', () => {
  const preflight = readFileSync(new URL('../supabase/preflight/009_live_final_preflight.sql', import.meta.url), 'utf8');
  const resultSet2 = preflight.match(/-- Result set 2:[\s\S]*?(?=-- Result set 3:)/)?.[0];
  const resultSet3 = preflight.match(/-- Result set 3:[\s\S]*?(?=-- Result set 4:)/)?.[0];
  const resultSet15 = preflight.match(/-- Result set 15:[\s\S]*$/)?.[0];
  assert.ok(resultSet2?.includes("SELECT 'FAIL','Missing required column: public.'"));
  assert.ok(resultSet2?.includes("LEFT JOIN pg_attribute a"));
  assert.ok(resultSet3?.includes('i.indisunique AND i.indisvalid AND i.indisready AND i.indpred IS NULL AND i.indimmediate IS TRUE AND i.indnkeyatts=1'));
  assert.ok(resultSet3?.includes("WHEN to_regclass('public.id_cards_token_generation_id_key') IS NOT NULL THEN 'FAIL'"));
  assert.ok(resultSet3?.includes("ELSE 'REVIEW' END"));
  assert.ok(resultSet15);
  assert.doesNotMatch(resultSet15, /ILIKE/);
  assert.match(resultSet15, /pg_get_expr\(c\.conbin,c\.conrelid\)/);
  assert.match(resultSet15, /position\('\^\[0-9a-f\]\{64\}\$' IN pg_get_expr/);
});

test('public applications remain private when optional consent columns are unavailable', () => {
  const route = readFileSync(new URL('../app/api/public-submission/route.ts', import.meta.url), 'utf8');
  const consentBlock = route.slice(route.indexOf('let consentRecorded = featureSchemaReady;'), route.indexOf('return NextResponse.json({\n    ok: true,\n    application_id: data'));
  assert.ok(consentBlock.includes('consentRecorded = false'));
  assert.ok(consentBlock.includes('the migration\'s defaults keep the application/photo non-public'));
  assert.doesNotMatch(consentBlock, /membership_applications'\)\.delete|storage\.from\(PHOTO_BUCKET\)\.remove/);
  assert.match(route, /consent_recorded: consentRecorded/);
  assert.match(route, /let consentRecorded = featureSchemaReady/);
});

test('public legacy submission probes optional columns before upload and omits them from the base RPC', () => {
  const route = readFileSync(new URL('../app/api/public-submission/route.ts', import.meta.url), 'utf8');
  const probe = route.indexOf(".select(FEATURE_SCHEMA_FIELDS.join(','))");
  const upload = route.indexOf(".storage.from(PHOTO_BUCKET).upload");
  const submitRpc = route.indexOf("db.rpc('submit_membership_application'");
  assert.ok(probe >= 0 && probe < upload && upload < submitRpc);
  assert.match(route, /function isMissingFeatureSchema\(error:[\s\S]*error\?\.code === 'PGRST204' \|\| error\?\.code === '42703'/);
  assert.match(route, /if \(featureSchemaError && !isMissingFeatureSchema\(featureSchemaError\)\)[\s\S]*status: 503/);
  const rpcArgs = route.slice(submitRpc, route.indexOf("});", submitRpc));
  assert.doesNotMatch(rpcArgs, /requested_membership_no|public_directory_consent|public_photo_consent/);
  assert.match(route, /if \(featureSchemaReady && \(publicDirectoryConsent \|\| publicPhotoConsent\)\)/);
  assert.match(route, /let consentRecorded = featureSchemaReady/);
});

test('admin-created applications keep optional fields off the legacy insert and enforce unit scope', () => {
  const route = readFileSync(new URL('../app/api/admin/applications/create/route.ts', import.meta.url), 'utf8');
  const probe = route.indexOf(".select(FEATURE_SCHEMA_FIELDS.join(','))");
  const photoUpload = route.indexOf(".storage.from(BUCKET).upload");
  const insert = route.indexOf(".insert(insertPayload)");
  assert.ok(probe >= 0 && probe < photoUpload && photoUpload < insert);
  assert.match(route, /if \(schemaError && !isMissingFeatureSchema\(schemaError\)\)[\s\S]*status: 503/);
  assert.match(route, /const insertPayload = featureSchemaReady[\s\S]*\? \{ \.\.\.baseInsert, requested_membership_no, public_directory_consent, public_photo_consent \}[\s\S]*: baseInsert/);
  assert.match(route, /assigned_unit_id && \(!UUID_PATTERN\.test\(assigned_unit_id\) \|\| !await isUnitInScope\(db, actor, assigned_unit_id\)\)/);
  assert.match(route, /if \(!assigned_unit_id && actor\.role !== 'super_admin'\)/);
  assert.match(route, /approval_stage: assigned_unit_id \? 'pending_coordinator' : 'pending_admin'/);
});

test('final approval requires an active in-scope unit and only reports migration missing for absent RPC', () => {
  const route = readFileSync(new URL('../app/api/admin/applications/route.ts', import.meta.url), 'utf8');
  const approval = route.slice(route.indexOf("const requestedUnitId"), route.indexOf("const { data: authList"));
  assert.match(approval, /!UUID_PATTERN\.test\(unitId\) \|\| !await isUnitInScope\(db, actor, unitId\)/);
  assert.match(route, /const approvalMigrationMissing = rpcError\?\.code === 'PGRST202' \|\| rpcError\?\.code === '42883'/);
  assert.match(route, /approvalMigrationMissing[\s\S]*Migration 010 लागू करना आवश्यक है[\s\S]*Admin database configuration जाँचे/);
  assert.doesNotMatch(route, /if \(rpcError\)[\s\S]{0,180}Migration 010 लागू करना आवश्यक है/);
});

test('admin photo cleanup is reference-checked and uncertain inserts do not delete a possibly attached photo', () => {
  const route = readFileSync(new URL('../app/api/admin/applications/create/route.ts', import.meta.url), 'utf8');
  const cleanup = route.match(/async function cleanupUnreferencedPhoto[\s\S]*?\n\}/)?.[0];
  assert.ok(cleanup);
  assert.match(cleanup, /if \(error \|\| references\?\.length\) return/);
  assert.ok(cleanup.indexOf(".eq('photo_path', photoPath)") < cleanup.indexOf('.storage.from(BUCKET).remove'));
  const uncertain = route.match(/catch \{\n    \/\/ A transport failure[\s\S]*?return NextResponse\.json\([\s\S]*?\n  \}/)?.[0];
  assert.ok(uncertain);
  assert.match(uncertain, /private photo retained/);
  assert.doesNotMatch(uncertain, /cleanupUnreferencedPhoto|\.remove\(/);
  assert.match(route, /if \(insertError \|\| !data\)[\s\S]*cleanupUnreferencedPhoto/);
});

test('application photo cleanup checks references and keeps files on uncertain RPC outcomes', () => {
  const route = readFileSync(new URL('../app/api/public-submission/route.ts', import.meta.url), 'utf8');
  const cleanup = route.match(/async function cleanupUnreferencedPhoto[\s\S]*?\n\}/)?.[0];
  assert.ok(cleanup);
  assert.match(cleanup, /\.eq\('photo_path', photoPath\)/);
  assert.match(cleanup, /referenceError \|\| references\?\.length/);
  assert.ok(cleanup.indexOf(".eq('photo_path', photoPath)") < cleanup.indexOf('.storage.from(PHOTO_BUCKET).remove'));

  const rpcCatch = route.match(/inserted = await db\.rpc\('submit_membership_application',[\s\S]*?\n  \} catch \{([\s\S]*?)\n  \}/)?.[1];
  assert.ok(rpcCatch);
  assert.match(rpcCatch, /outcome is uncertain; private photo retained/);
  assert.doesNotMatch(rpcCatch, /storage\.from\(PHOTO_BUCKET\)\.remove/);

  const rpcFailure = route.slice(route.indexOf('if (insertError || typeof data !== \'string\')'), route.indexOf('let consentRecorded'));
  assert.match(rpcFailure, /if \(insertError\?\.code\)[\s\S]*?cleanupUnreferencedPhoto/);
  assert.match(rpcFailure, /private photo retained for safety/);
});

test('admin application list falls back to the existing schema while Migration 010 is pending', () => {
  const route = readFileSync(new URL('../app/api/admin/applications/route.ts', import.meta.url), 'utf8');
  assert.match(route, /if \(extendedQuery\.error\)[\s\S]*?fallbackQuery/);
  assert.match(route, /feature_schema_ready: featureSchemaReady/);
  assert.match(route, /requested_membership_no: null,[\s\S]*?public_directory_consent: false,[\s\S]*?public_photo_consent: false/);
});

test('Migration 010 live preflight is SELECT-only and checks the migration’s actual objects', () => {
  const migration010 = readFileSync(new URL('../supabase/migrations/202611030010_admin_application_tools_and_public_members.sql', import.meta.url), 'utf8');
  const migration005 = readFileSync(new URL('../supabase/migrations/202611030005_user_scope_rls_and_approval.sql', import.meta.url), 'utf8');
  const migration008 = readFileSync(new URL('../supabase/migrations/202611030008_public_membership_applications.sql', import.meta.url), 'utf8');
  const preflight = readFileSync(new URL('../supabase/preflight/010_live_preflight.sql', import.meta.url), 'utf8');
  assert.equal([...preflight.matchAll(/-- Result Set \d+:/g)].length, 14);
  const migrationBody = migration010.match(/CREATE OR REPLACE FUNCTION public\.approve_membership_application_with_details\([\s\S]*?AS \$\$([\s\S]*?)\$\$;/i)?.[1];
  const preflightBody = preflight.match(/SELECT \$expected\$([\s\S]*?)\$expected\$ AS body/)?.[1];
  assert.ok(migrationBody, 'Migration 010 wrapper body exists');
  assert.ok(preflightBody, 'Preflight has a comparison-only expected body');
  const normalizeSqlBody = (value) => value.replace(/\s+/g, ' ').trim();
  assert.equal(normalizeSqlBody(preflightBody), normalizeSqlBody(migrationBody), 'wrapper body matches Migration 010');
  assert.ok(preflight.includes("public.approve_membership_application_with_details(uuid,uuid,uuid,uuid,uuid)"));
  assert.match(migration010, /CREATE OR REPLACE FUNCTION public\.approve_membership_application_with_details\([\s\S]*?\) RETURNS uuid\s+LANGUAGE plpgsql\s+SET search_path = pg_catalog, public, auth\s+AS \$\$/i);
  assert.match(preflight, /t\.identity_arguments<>'p_application_id uuid, p_user_id uuid, p_actor_id uuid, p_unit_id uuid, p_designation_id uuid'[\s\S]*?format_type\(t\.prorettype,NULL\)<>'uuid'[\s\S]*?t\.prosecdef IS TRUE OR t\.lanname<>'plpgsql'[\s\S]*?t\.proconfig IS DISTINCT FROM ARRAY\['search_path=pg_catalog, public, auth'\]/);
  assert.match(migration010, /REVOKE ALL ON FUNCTION public\.approve_membership_application_with_details\(uuid,uuid,uuid,uuid,uuid\)\s+FROM PUBLIC, anon, authenticated/i);
  assert.match(migration010, /GRANT EXECUTE ON FUNCTION public\.approve_membership_application_with_details\(uuid,uuid,uuid,uuid,uuid\)\s+TO service_role/i);
  assert.ok(preflight.includes("to_regrole('service_role')"));
  assert.ok(preflight.includes('aclexplode(coalesce('));
  assert.ok(preflight.includes('has_function_privilege(r.oid,fn.oid,\'EXECUTE\')'));
  const migrationIndex = migration010.match(/CREATE UNIQUE INDEX IF NOT EXISTS[\s\S]*?;/i)?.[0];
  assert.match(migrationIndex || '', /membership_applications_pending_requested_member_no_uidx[\s\S]*?ON public\.membership_applications\(requested_membership_no\)[\s\S]*?WHERE status = 'pending' AND requested_membership_no IS NOT NULL/i);
  assert.ok(preflight.includes("membership_applications_pending_requested_member_no_uidx"));
  assert.ok(preflight.includes("'status=''pending''::textandrequested_membership_noisnotnull'"));
  const set6All = preflight.match(/-- Result Set 6:[\s\S]*?(?=-- Result Set 7:)/)?.[0] || '';
  assert.match(set6All, /NOT idx\.indisunique OR NOT idx\.indisvalid OR NOT idx\.indisready OR NOT idx\.indimmediate/);
  assert.match(set6All, /idx\.indnkeyatts<>1 OR idx\.indnatts<>1 OR keyatt\.attname<>e\.column_name/);
  assert.match(set6All, /c\.relkind<>'i' OR idx\.indexrelid IS NULL OR tbl\.oid<>to_regclass\(e\.table_name\)/);
  assert.match(set6All, /tbl\.oid AS indexed_table_oid/);
  assert.match(set6All, /indexed_table_oid::regclass::text/);
  assert.doesNotMatch(set6All, /tbl\.oid::regclass::text/);
  assert.match(set6All, /tbl\.oid AS indexed_table_oid/);
  assert.match(set6All, /indexed_table_oid::regclass::text/);
  assert.doesNotMatch(set6All, /tbl\.oid::regclass::text/);
  assert.match(set6All, /i\.indisunique IS TRUE AND i\.indisvalid IS TRUE AND i\.indisready IS TRUE[\s\S]*?i\.indimmediate IS TRUE AND i\.indpred IS NULL[\s\S]*?i\.indnkeyatts=1 AND i\.indnatts=1[\s\S]*?a\.attname='membership_no'/);
  const migrationColumns = [...migration010.matchAll(/ADD COLUMN IF NOT EXISTS ([a-z_]+)/gi)].map((m) => m[1]).sort();
  const preflightAdditiveColumns = [...preflight.matchAll(/\('public','(?:membership_applications|members)','([a-z_]+)','ADDITIVE'\)/g)].map((m) => m[1]).sort();
  assert.deepEqual(preflightAdditiveColumns, migrationColumns, 'preflight additive columns match Migration 010 exactly');
  assert.ok(preflight.includes("to_regprocedure('auth.role()')"));
  assert.ok(preflight.includes("storage.buckets:membership-application-photos"));
  assert.ok(preflight.includes("roles inheriting service_role membership"));
  const set11Acl = preflight.match(/-- Result Set 11:[\s\S]*?(?=-- Result Set 12:)/)?.[0] || '';
  assert.match(set11Acl, /a\.grantee=e\.oid AND a\.grantor=e\.oid THEN 'PASS'/,
    'the migration executor’s own function EXECUTE default is owner access, even when the ACL row is non-grantable');
  assert.match(set11Acl, /Executor self-EXECUTE default; function owner access is inherent and expected/);
  assert.ok(set11Acl.includes('service_role_edges AS (') && set11Acl.includes('FROM pg_auth_members m') && set11Acl.includes('m.admin_option::text'),
    'the preflight reports the membership grantor/admin-option metadata instead of guessing managed membership provenance');
  assert.match(set11Acl, /pg_get_userbyid\(grantor\) AS ACL_scope_and_grantor/);
  assert.match(set11Acl, /rolinherit='\|\|r\.rolinherit::text/);
  assert.match(set11Acl, /WHEN r\.rolsuper OR r\.rolname=current_user THEN 'REVIEW'/,
    'superusers and the exact SQL migration executor require administrative review rather than an app-role FAIL');
  assert.match(set11Acl, /WHEN r\.rolname IN \('anon','authenticated'\) THEN 'FAIL'/,
    'client role service_role inheritance remains blocking');
  assert.match(set11Acl, /ELSE 'FAIL' END AS status/,
    'unexpected non-admin service_role inheritance remains blocking');
  assert.match(set11Acl, /inspect pg_auth_members grantor\/admin_option/);
  assert.doesNotMatch(set11Acl, /WHEN a\.grantee=e\.oid AND a\.grantor=e\.oid AND a\.is_grantable THEN 'PASS'/,
    'owner default ACL classification must not falsely require a grant option');
  assert.ok(preflight.includes('unexpected public policy: '));
  assert.ok(migration005.includes('create policy scoped_applications_read'));
  assert.ok(migration005.includes('create policy scoped_applications_update'));
  assert.ok(migration005.includes('create policy scoped_members_read'));
  assert.ok(migration005.includes('create policy applications_public_submit'));
  assert.match(migration008, /public_media_read[\s\S]*?super_admin_public_media_upload[\s\S]*?super_admin_public_media_update[\s\S]*?super_admin_public_media_delete/);
  for (const policyPredicate of [
    "'bucket_id=''public-media''::text'",
    "'bucket_id=''public-media''::textandhas_rolearray[''super_admin''::app_role]'",
  ]) {
    assert.ok(migration008.includes(policyPredicate), `Migration 008 contains expected policy expression ${policyPredicate}`);
    assert.ok(preflight.includes(policyPredicate), `preflight compares the same policy expression ${policyPredicate}`);
  }
  const set5 = preflight.match(/-- Result Set 5:[\s\S]*?(?=-- Result Set 6:)/)?.[0] || '';
  assert.match(set5, /r\.rolname='service_role' AND has_function_privilege\(r\.oid,fn\.oid,'EXECUTE'\) THEN 'PASS'[\s\S]*?r\.rolname='service_role' THEN 'REVIEW'/);
  const set6 = preflight.match(/-- Result Set 6:[\s\S]*?(?=-- Result Set 7:)/)?.[0] || '';
  assert.match(set6, /i\.indisvalid IS TRUE AND i\.indisready IS TRUE[\s\S]*?i\.indimmediate IS TRUE AND i\.indpred IS NULL[\s\S]*?i\.indnkeyatts=1 AND i\.indnatts=1[\s\S]*?a\.attname='membership_no'/);
  const set10 = preflight.match(/-- Result Set 10:[\s\S]*?(?=-- Result Set 11:)/)?.[0] || '';
  assert.match(set10, /current_user::regrole::oid=c\.relowner/);
  assert.match(set10, /current_user::regrole::oid=p\.proowner/);
  assert.doesNotMatch(set10, /regregprocedure/);
  assert.match(set10, /pg_has_role\(current_user,c\.relowner,'MEMBER'\)[\s\S]*?pg_has_role\(current_user,c\.relowner,'USAGE'\)/);
  assert.match(set10, /has_schema_privilege\(current_user,'public','CREATE'\)/);
  assert.match(set10, /pg_has_role\(current_user,p\.proowner,'MEMBER'\)[\s\S]*?pg_has_role\(current_user,p\.proowner,'USAGE'\)/);
  assert.match(set10, /membership and USAGE \(available privileges\); membership alone is not enough/);
  assert.doesNotMatch(set10, /WHEN pg_has_role\(current_user,[^)]+,'USAGE'\) THEN 'PASS'/);
  assert.match(preflight, /skip Result Set 10[\s\S]*skip Result Set 13/);
  assert.ok(preflight.includes("pending requested membership-number duplicates"));
  assert.ok(preflight.includes("t.tgtype<>23 OR t.tgenabled NOT IN ('O','A')"));
  assert.ok(preflight.includes('cardinality(t.tgattr::smallint[])<>1'));
  assert.ok(preflight.includes('status_attnum.attnum=ANY(t.tgattr::smallint[])'));
  assert.ok(preflight.includes('Expected BEFORE ROW INSERT OR UPDATE OF status only; tgtype=23'));
  assert.ok(preflight.includes('Migration 010 raises an exception before index creation'));
  assert.match(preflight, /IF NOT EXISTS/);

  // The expected function body is inert dollar-quoted text used for comparison.
  // Strip comments, quoted values, and dollar-quoted literals before checking
  // that every executable SQL statement begins with SELECT or WITH.
  const executable = preflight
    .replace(/--[^\n]*/g, ' ')
    .replace(/\$[A-Za-z_][A-Za-z0-9_]*\$[\s\S]*?\$[A-Za-z_][A-Za-z0-9_]*\$/g, ' ')
    .replace(/'(?:''|[^'])*'/g, ' ');
  const statements = executable.split(';').map((part) => part.trim()).filter(Boolean);
  assert.ok(statements.length >= 11);
  for (const statement of statements) {
    assert.match(statement, /^(WITH|SELECT)\b/i, `not read-only SQL: ${statement.slice(0, 100)}`);
  }
});
