import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const script = readFileSync(new URL('../portal.js', import.meta.url), 'utf8');
const context = { document: { addEventListener() {} }, URL };
runInNewContext(script, context);

const destinations = href => context.getMicrosoft365Destinations(href);

test('E26A and E26B course cards link to their assigned Itslearning topics', () => {
  const links = [...html.matchAll(
    /<a href="([^"]+)" target="_blank" rel="noopener noreferrer">\s*<i class="bi bi-[1-4]-circle"><\/i>\s*<div class="link-card-title">Forløb 2\.([1-4])<\/div>\s*<div class="link-card-sub">(E26[AB]) Itslearning<\/div>\s*<\/a>/g
  )].map(([, href, course, hold]) => ({ href, course, hold }));

  assert.deepEqual(links, [
    { href: 'https://ek.itslearning.com/plans/courses/7904/topics/26762', course: '1', hold: 'E26A' },
    { href: 'https://ek.itslearning.com/plans/courses/7904/topics/26763', course: '2', hold: 'E26A' },
    { href: 'https://ek.itslearning.com/plans/courses/7904/topics/26764', course: '3', hold: 'E26A' },
    { href: 'https://ek.itslearning.com/plans/courses/7904/topics/26765', course: '4', hold: 'E26A' },
    { href: 'https://ek.itslearning.com/plans/courses/7905/topics/26766', course: '1', hold: 'E26B' },
    { href: 'https://ek.itslearning.com/plans/courses/7905/topics/26767', course: '2', hold: 'E26B' },
    { href: 'https://ek.itslearning.com/plans/courses/7905/topics/26768', course: '3', hold: 'E26B' },
    { href: 'https://ek.itslearning.com/plans/courses/7905/topics/26769', course: '4', hold: 'E26B' }
  ]);
});

test('cards without links do not interrupt portal initialization', () => {
  assert.equal(destinations(null), null);
  assert.equal(destinations(undefined), null);
});

test('Microsoft 365 toggle is present and defaults to desktop links', () => {
  assert.match(html, /id="m365-browser" type="checkbox"/);
  assert.doesNotMatch(html, /id="m365-browser" type="checkbox" checked/);
  assert.match(html, /Office 365-apps/);
  assert.doesNotMatch(html, /(?:link-card-title|link-card-sub)">[^<]*Desktop/);
});

test('Teams links support desktop and browser destinations', () => {
  const web = 'https://teams.microsoft.com/l/team/19%3Aclass/conversations?groupId=123&tenantId=456';
  assert.deepEqual(
    JSON.parse(JSON.stringify(destinations(web))),
    {
      browser: web,
      desktop: 'msteams://teams.microsoft.com/l/team/19%3Aclass/conversations?groupId=123&tenantId=456'
    }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(destinations(`msteams://${web}`))),
    {
      browser: web,
      desktop: 'msteams://teams.microsoft.com/l/team/19%3Aclass/conversations?groupId=123&tenantId=456'
    }
  );
});

test('Outlook inbox and compose links preserve recipients', () => {
  assert.deepEqual(
    JSON.parse(JSON.stringify(destinations('https://outlook.office.com/mail/'))),
    { browser: 'https://outlook.office.com/mail/', desktop: 'ms-outlook://' }
  );
  const compose = 'https://outlook.office.com/mail/deeplink/compose?to=class@stud.kea.dk,teacher@ek.dk';
  assert.equal(
    destinations(compose).desktop,
    'ms-outlook://compose?to=class%40stud.kea.dk%2Cteacher%40ek.dk'
  );
});

test('Office app launchers and existing document links can switch destinations', () => {
  assert.deepEqual(
    JSON.parse(JSON.stringify(destinations('https://www.office.com/launch/excel'))),
    { browser: 'https://www.office.com/launch/excel', desktop: 'ms-excel:' }
  );
  const document = 'ms-excel:ofe|u|https://example.sharepoint.com/sites/team/plan.xlsx';
  assert.deepEqual(
    JSON.parse(JSON.stringify(destinations(document))),
    {
      browser: 'https://example.sharepoint.com/:x:/r/sites/team/plan.xlsx?web=1',
      desktop: document
    }
  );
});

test('existing SharePoint document queries are preserved when browser mode is selected', () => {
  const document =
    'ms-excel:ofe|u|https://tenant.sharepoint.com/:x:/r/sites/team/Gruppe%20ark.xlsx?d=123&csf=1&e=abc';
  const result = destinations(document);
  assert.equal(
    result.browser,
    'https://tenant.sharepoint.com/:x:/r/sites/team/Gruppe%20ark.xlsx?d=123&csf=1&e=abc&web=1'
  );
  assert.doesNotMatch(result.browser, /^ms-/);
  assert.equal(new URL(result.browser).searchParams.get('web'), '1');
  assert.equal(result.desktop, document);
});

test('GUINark F27 shared workbook opens in Excel or its SharePoint browser viewer', () => {
  const link = html.match(
    /<a href="([^"]+)">\s*<i class="bi bi-file-earmark-spreadsheet"><\/i>\s*<div class="link-card-title">GUINark/
  );
  assert.ok(link, 'GUINark link should be present');
  const document = link[1].replaceAll('&amp;', '&');
  const result = destinations(document);

  assert.equal(
    result.desktop,
    'ms-excel:ofe|u|https://erhvervsakademikbenhavn-my.sharepoint.com/:x:/g/personal/guin_ek_dk/cQpQRPvErFJCQb18ZWgz3lkoEgUDsvcq6LVDnEr0xfk7rFnl8A'
  );
  assert.equal(
    result.browser,
    'https://erhvervsakademikbenhavn-my.sharepoint.com/:x:/g/personal/guin_ek_dk/cQpQRPvErFJCQb18ZWgz3lkoEgUDsvcq6LVDnEr0xfk7rFnl8A?web=1'
  );
});

test('F27 semester guide opens in PowerPoint or its SharePoint browser viewer', () => {
  const link = html.match(
    /<a href="([^"]+)">\s*<i class="bi bi-file-ppt"><\/i>\s*<div class="link-card-title">Semesterguide F27/
  );
  assert.ok(link, 'semester guide link should be present');
  const document = link[1].replaceAll('&amp;', '&');
  const result = destinations(document);

  assert.equal(
    result.desktop,
    'ms-powerpoint:ofe|u|https://erhvervsakademikbenhavn.sharepoint.com/:p:/r/sites/TeamBusinessIT/_layouts/15/Doc.aspx?sourcedoc=%7B8FB99CB2-1816-42AD-A6E9-E37EA46246C8%7D&file=2.%20semesterguide%20F27.pptx&action=edit&mobileredirect=true&share=cQqynLmPFhitQqbp436kYkbIEgUD2x3MZozD3ezwQNqYQOr_Dw'
  );
  assert.equal(
    result.browser,
    'https://erhvervsakademikbenhavn.sharepoint.com/:p:/r/sites/TeamBusinessIT/_layouts/15/Doc.aspx?sourcedoc=%7B8FB99CB2-1816-42AD-A6E9-E37EA46246C8%7D&file=2.+semesterguide+F27.pptx&action=edit&mobileredirect=true&share=cQqynLmPFhitQqbp436kYkbIEgUD2x3MZozD3ezwQNqYQOr_Dw&web=1'
  );
});

test('direct OneDrive document paths use the explicit Excel web viewer', () => {
  const document =
    'ms-excel:ofe|u|https://tenant-my.sharepoint.com/personal/user/Documents/Shared/Gruppeark.xlsx';
  const result = destinations(document);
  assert.equal(
    result.browser,
    'https://tenant-my.sharepoint.com/:x:/r/personal/user/Documents/Shared/Gruppeark.xlsx?web=1'
  );
  assert.equal(result.desktop, document);
});
