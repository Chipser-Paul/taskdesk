import { test } from 'node:test';
import assert from 'node:assert/strict';
import { imageRef } from './imagerefs.ts';
import { pickBlock, type Picked } from './picker.ts';
import { parseMessageForRestore, shiftImageRefs } from './restore.ts';

const ATTACHED = 'Attached files (open them with the Read tool):';

function samplePick(overrides: Partial<Picked> = {}): Picked {
  return {
    url: 'http://localhost:3000/settings',
    title: 'Settings',
    tag: 'button',
    classes: ['btn', 'primary'],
    selector: 'main > button.primary',
    path: 'main > button.primary',
    text: 'Save',
    html: '<button class="btn primary">Save</button>',
    rect: { x: 10, y: 20, width: 80, height: 32 },
    visible: { x: 10, y: 20, width: 80, height: 32 },
    viewport: { width: 1280, height: 800 },
    dpr: 1,
    styles: {},
    component: { framework: 'react', chain: ['Settings'], file: 'web/Settings.tsx', line: 42, column: 5 },
    ...overrides,
  };
}

test('restores images, non-image files, and shifts [image #n] chips by existing count', () => {
  const raw = [
    'Check [image #1] and [image #2] against the spec.',
    '',
    ATTACHED,
    '- /tmp/first.png (image #1)',
    '- /tmp/notes.md',
    '- /tmp/second.png (image #2)',
  ].join('\n');

  const res = parseMessageForRestore(raw);
  assert.equal(res.body, 'Check [image #1] and [image #2] against the spec.');
  assert.equal(res.quote, null);
  assert.deepEqual(res.pickOnly, []);
  assert.deepEqual(res.files, [
    { path: '/tmp/first.png', image: true },
    { path: '/tmp/second.png', image: true },
    { path: '/tmp/notes.md', image: false },
  ]);

  assert.equal(shiftImageRefs(res.body, 0), 'Check [image #1] and [image #2] against the spec.');
  assert.equal(
    shiftImageRefs(res.body, 2),
    `Check ${imageRef(3)} and ${imageRef(4)} against the spec.`,
  );
});

test('restores both screenshot-backed and screenshot-less picked elements without leaving metadata in body', () => {
  const withShot = samplePick();
  const noShot = samplePick({
    selector: 'footer > a.help',
    path: 'footer > a.help',
    tag: 'a',
    classes: ['help'],
    text: 'Help',
    html: '<a class="help">Help</a>',
    visible: null,
    component: undefined,
  });
  const block = pickBlock([
    { pick: withShot, n: 1 },
    { pick: noShot, n: 0 },
  ]);
  const raw = [
    'Fix spacing on [image #1]',
    '',
    block,
    '',
    ATTACHED,
    '- /tmp/shot.png (image #1)',
  ].join('\n');

  const res = parseMessageForRestore(raw);
  assert.equal(res.body, 'Fix spacing on [image #1]');
  assert.equal(res.files.length, 1);
  assert.equal(res.files[0].path, '/tmp/shot.png');
  assert.equal(res.files[0].image, true);
  assert.equal(res.files[0].pick?.selector, 'main > button.primary');
  assert.equal(res.files[0].pick?.tag, 'button');
  assert.equal(res.files[0].pick?.component?.file, 'web/Settings.tsx');
  assert.equal(res.files[0].pick?.component?.line, 42);

  assert.equal(res.pickOnly.length, 1);
  assert.equal(res.pickOnly[0].selector, 'footer > a.help');
  assert.equal(res.pickOnly[0].tag, 'a');
  assert.equal(res.pickOnly[0].url, 'http://localhost:3000/settings');
});

test('restores a quoted message with attachments and keeps plain text messages unchanged', () => {
  const quoted = [
    "[Replying to the agent's message]",
    '> Ready to ship?',
    '',
    'See [image #1] first.',
    '',
    ATTACHED,
    '- /tmp/diff.png (image #1)',
  ].join('\n');

  const qRes = parseMessageForRestore(quoted);
  assert.deepEqual(qRes.quote, { who: "the agent's message", excerpt: 'Ready to ship?' });
  assert.equal(qRes.body, 'See [image #1] first.');
  assert.deepEqual(qRes.files, [{ path: '/tmp/diff.png', image: true }]);

  const plain = parseMessageForRestore('Just a plain follow-up');
  assert.equal(plain.body, 'Just a plain follow-up');
  assert.equal(plain.quote, null);
  assert.deepEqual(plain.files, []);
  assert.deepEqual(plain.pickOnly, []);
});
