// Every drawn screen of the app on the site wears the app's own Orbit theme. Its values live in the app's stylesheet,
// so a colour changed there and not here fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { uplink as uplinkApp } from '../src/uplink.mjs';

const site = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const app = readFileSync(new URL('assets/css/app.css', uplinkApp), 'utf8');
/** What a rule sets, by property, from the first rule that starts with [start]. */
const rule = (css, start) => {
  const i = css.indexOf(start);
  assert.ok(i >= 0, `no rule starts with ${start}`);
  const body = css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(m => [m[1], m[2].trim().toLowerCase()]));
};
const orbit = rule(app, ":root:root:root:root[data-theme-preset='orbit'] {");
const side = rule(app, "[data-theme-preset='orbit'] .app-side,");
const rail = rule(app, "[data-theme-preset='orbit'] .app-side.app-rail {");
const kit = site('public/mock/mock.css');

test('the drawing kit has the colours of the app’s Orbit theme', () => {
  const gm = rule(kit, '.gm {');
  for (let n = 1; n <= 12; n++) assert.equal(gm[`--g${n}`], orbit[`--glacier-gray-${n}`], `gray ${n}`);
  for (const [mine, theirs] of Object.entries({
    '--primary': '--app-orbit-primary', '--online': '--app-online', '--bubble-mine': '--app-bubble-mine',
    '--on-bubble-mine': '--app-on-bubble-mine', '--bubble-theirs': '--app-bubble-theirs', '--selection': '--app-graphite-selection',
    '--selection-stroke': '--app-selection-stroke', '--unread': '--app-graphite-unread', '--count': '--app-graphite-count',
    '--aside': '--app-graphite-aside', '--compose': '--app-graphite-compose',
  })) assert.equal(gm[mine], orbit[theirs], mine);
});

test('the list beside a chat and the rail have their own Orbit tones', () => {
  for (const [name, theirs] of [['.gm-side {', side], ['.gm-rail {', rail]]) {
    const mine = rule(kit, name);
    assert.ok(Object.keys(mine).length >= 3, name);
    for (const key of Object.keys(mine)) assert.equal(mine[key], theirs[key.replace('--', '--app-')], name + key);
  }
});

test('“Eight apps. One list.” is drawn in the same colours', () => {
  const ol = rule(site('src/redesigns/public/one-list.css'), '.ol-stage {');
  for (const [mine, theirs] of Object.entries({
    '--paper': orbit['--glacier-gray-1'], '--paper-2': orbit['--glacier-gray-2'], '--paper-3': orbit['--glacier-gray-3'],
    '--side': side['--app-paper'], '--side-2': side['--app-paper-2'], '--rail-paper': rail['--app-paper'], '--quiet': side['--app-ink-3'],
    '--selection': orbit['--app-graphite-selection'], '--unread': orbit['--app-graphite-unread'], '--online': orbit['--app-online'],
    '--mine': orbit['--app-bubble-mine'], '--theirs': orbit['--app-bubble-theirs'], '--compose': orbit['--app-graphite-compose'],
  })) assert.equal(ol[mine], theirs, mine);
});

test('the site’s own light theme leaves pictures of the app alone', () => {
  for (const file of ['mock', 'hero', 'features', 'h3-space', 'h3-plugins'])
    assert.doesNotMatch(site(`public/mock/${file}.css`), /data-theme='light'\][^{]*\.gm\b/, file);
});
