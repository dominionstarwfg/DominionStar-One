import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const social=read('assets/js/dashboard-social.js');
const community=read('assets/js/community-hub.js');
const dashboard=read('member-dashboard/index.html');
const member=read('assets/js/member-dashboard.js');
const topbar=read('assets/css/dominionstar-agent-polish-20261217.css');
const migration=read('supabase/migrations/20261217090000_love_reactions.sql');

test('Dashboard and Community present Love as the primary reaction',()=>{
  assert.match(social,/data-social="love"/);
  assert.match(social,/target_reaction:'love'/);
  assert.match(social,/viewerLoved/);
  assert.match(social,/loves===1\?'love':'loves'/);
  assert.match(social,/love:'<path d="M20\.84/);
  assert.doesNotMatch(social,/data-social="like"/);
  assert.match(community,/love:'❤️ Love'/);
  assert.match(community,/\['love','celebrate','support','insightful'\]/);
  assert.doesNotMatch(community,/like:'👍 Like'/);
});
test('Founder navigation exposes Command Center and Analytics only after server permission succeeds',()=>{
  assert.match(dashboard,/id="founderNavHeading" class="member-hidden"/);
  assert.match(dashboard,/id="founderControlLink" class="member-hidden" href="\/founder-control\//);
  assert.match(dashboard,/id="founderDashboardLink" class="member-hidden" href="\/founder-dashboard\//);
  assert.match(member,/supabase\.rpc\('is_dominionstar_founder'\)/);
  assert.match(member,/founderLinks\.forEach\(link => link\?\.classList\.remove\('member-hidden'\)\)/);
  assert.match(member,/founderNavHeading\?\.classList\.remove\('member-hidden'\)/);
});
test('Top-right dashboard identity and availability controls use readable contrast',()=>{
  assert.match(topbar,/\.dsos-top-profile-info>strong[\s\S]*color:#183a59!important/);
  assert.match(topbar,/\.dsos-top-profile-info>small[\s\S]*color:#405b75!important/);
  assert.match(topbar,/\.dsos-presence-control select[\s\S]*color:#294761!important/);
});
test('Database migration converts legacy Like rows and preserves approved-member authorization',()=>{
  assert.match(migration,/set reaction = 'love'[\s\S]*where reaction = 'like'/);
  assert.match(migration,/check \(reaction = any \(array\['love'/);
  assert.match(migration,/if target_reaction = 'like' then[\s\S]*target_reaction := 'love'/);
  assert.match(migration,/p\.verification_status = 'approved'/);
  assert.match(migration,/auth\.uid\(\)/);
});
