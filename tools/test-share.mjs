// node tools/test-share.mjs: share links, files and damaged input
import assert from 'node:assert/strict';
import { encodeText, decodeText, cleanText, findCode, toFile, fromFile, MAX_TEXT, MAX_LINK } from '../js/share.js';
const t = cleanText({ title: ' Mein  Traum ', by: 'mavi', lang: 'de', text: 'Ich träumte vom Meer.\r\n\r\n„Schön“, sagte sie. 😀\nİstanbul, ğüşöç' });
assert.deepEqual(t, { title: 'Mein Traum', by: 'mavi', lang: 'de', text: 'Ich träumte vom Meer.\n„Schön“, sagte sie. 😀\nİstanbul, ğüşöç' });
const code = await encodeText(t);
assert.match(code, /^1[\w-]+$/); assert.deepEqual(await decodeText(code), t);
assert.equal(findCode(`Schau mal! https://x.io/LeseLupe/#/t/${code} \nLG`), code); assert.equal(findCode('https://x.io/#/library'), null);
assert.deepEqual(fromFile(toFile(t)), t); assert.deepEqual(fromFile('\uFEFF' + toFile(t).replace(/\n/g, '\r\n')), t); assert.equal(fromFile('Hallo'), null);
for (const bad of ['', '1', '1abc', '2abcd', code.slice(0, -9), '0' + Buffer.from('{"a":1}').toString('base64url'), '0' + Buffer.from('[1,2,3,4]').toString('base64url'), '1@@@']) await assert.rejects(decodeText(bad), /damaged/, bad);
assert.equal(cleanText({ text: 'Bugün hava çok güzel ve ben bir kitap okuyorum.', lang: 'xx' }).lang, 'tr');
assert.throws(() => cleanText({ text: ' \n ' }), /no text/); assert.throws(() => cleanText({ text: 'a'.repeat(MAX_TEXT + 1) }), /too long/);
const z = Buffer.from(await new Response(new Blob([JSON.stringify(['', '', 'de', 'a'.repeat(5e6)])]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
await assert.rejects(decodeText('1' + z.toString('base64url')), /damaged/);
const { readFileSync } = await import('node:fs');
const em = JSON.parse(readFileSync(new URL('../books/emilia-galotti.json', import.meta.url))).chapters.flatMap(c => c.paras).join('\n');
for (const n of [1500, 5000, 10000, 20000]) { const l = (await encodeText(cleanText({ title: 'x', lang: 'de', text: em.slice(0, n) }))).length; console.log(`${n} characters -> ${l} in the link${l > MAX_LINK ? ' (file)' : ''}`); }
console.log('share: all passed');
