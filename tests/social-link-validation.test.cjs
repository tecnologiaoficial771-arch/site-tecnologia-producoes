const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const chunk3Base = fs.readFileSync(path.join(__dirname, '../previa-login/chunk-3.js'), 'utf8');
const chunk3 = chunk3Base.replace('    // Confere os mesmos limites', fs.readFileSync(path.join(__dirname, '../previa-login/chunk-3-social.js'), 'utf8') + '    // Confere os mesmos limites');
const begin = chunk3.indexOf('    function validateWhatsAppInvite(value) {');
const end = chunk3.indexOf('    // Confere os mesmos limites e a obrigatoriedade', begin);
assert.ok(begin >= 0 && end > begin, 'validators are present in production chunk');
const sandbox = { URL, Object, module: { exports: {} } };
vm.runInNewContext(`${chunk3.slice(begin, end)}\nmodule.exports = { validateWhatsAppInvite, validateYouTubeVideoUrl, validateVideoUrl, validateGroupUrl, storedVideoLink, storedGroupLink, buildSocialLinkFields };`, sandbox);
const validators = sandbox.module.exports;

const { validateVideoUrl, validateGroupUrl, storedVideoLink, storedGroupLink, buildSocialLinkFields } = validators;

test('accepts canonical HTTPS video links for all supported platforms', () => {
  assert.equal(validateVideoUrl('youtube', 'https://www.youtube.com/watch?v=XDwpAQMvsEA'), 'https://www.youtube.com/watch?v=XDwpAQMvsEA');
  assert.equal(validateVideoUrl('instagram', 'https://www.instagram.com/reel/ABC_def-12/?igsh=share'), 'https://www.instagram.com/reel/ABC_def-12/');
  assert.equal(validateVideoUrl('facebook', 'https://www.facebook.com/watch?v=123456'), 'https://www.facebook.com/watch/?v=123456');
  assert.equal(validateVideoUrl('facebook', 'https://fb.watch/AbC12/'), 'https://fb.watch/AbC12/');
  assert.equal(validateVideoUrl('tiktok', 'https://www.tiktok.com/@creator/video/1234567890123456789?is_from_webapp=1'), 'https://www.tiktok.com/@creator/video/1234567890123456789');
});

test('accepts WhatsApp invitation and public or invitation Telegram groups', () => {
  assert.equal(validateGroupUrl('whatsapp', 'https://chat.whatsapp.com/AbC_123'), 'https://chat.whatsapp.com/AbC_123');
  assert.equal(validateGroupUrl('telegram', 'https://t.me/MinhaComunidade'), 'https://t.me/MinhaComunidade');
  assert.equal(validateGroupUrl('telegram', 'https://t.me/+Abcdef123456'), 'https://t.me/+Abcdef123456');
  assert.equal(validateGroupUrl('telegram', 'https://t.me/joinchat/Abcdef123456'), 'https://t.me/joinchat/Abcdef123456');
});

test('rejects unsafe schemes, spoofed hosts, credentials, ports and unrelated paths', () => {
  for (const bad of [
    'javascript:alert(1)', 'http://www.instagram.com/reel/ABC123',
    'https://instagram.com.evil.test/reel/ABC123',
    'https://www.instagram.com@evil.test/reel/ABC123',
    'https://www.instagram.com:443/reel/ABC123',
    '//www.tiktok.com/@x/video/123456', 'https://www.tiktok.com/@x',
    'https://www.facebook.com/profile.php?id=123'
  ]) assert.equal(validateVideoUrl('instagram', bad) || validateVideoUrl('tiktok', bad) || validateVideoUrl('facebook', bad), null, bad);
  for (const bad of ['javascript:alert(1)', 'http://t.me/+Abcdef123456', 'https://t.me.evil.test/+Abcdef123456', 'https://user@t.me/+Abcdef123456', 'https://t.me:443/+Abcdef123456', 'https://t.me/+short']) {
    assert.equal(validateGroupUrl('telegram', bad), null, bad);
  }
  assert.equal(validateGroupUrl('whatsapp', 'https://chat.whatsapp.com/AbC_123?redirect=evil'), null);
});

test('legacy link fields remain readable and explicit empty new fields do not resurrect removed values', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(storedVideoLink({ youtubeVideoUrl: 'https://www.youtube.com/watch?v=XDwpAQMvsEA' }))), { platform: 'youtube', url: 'https://www.youtube.com/watch?v=XDwpAQMvsEA', invalid: false });
  assert.deepEqual(JSON.parse(JSON.stringify(storedGroupLink({ whatsappGroupLink: 'https://chat.whatsapp.com/AbC_123' }))), { platform: 'whatsapp', url: 'https://chat.whatsapp.com/AbC_123', invalid: false });
  assert.deepEqual(JSON.parse(JSON.stringify(storedVideoLink({ videoPlatform: '', videoUrl: '', youtubeVideoUrl: 'https://www.youtube.com/watch?v=XDwpAQMvsEA' }))), { platform: '', url: '', invalid: false });
  assert.deepEqual(JSON.parse(JSON.stringify(storedGroupLink({ groupPlatform: '', groupUrl: '', whatsappGroupLink: 'https://chat.whatsapp.com/AbC_123' }))), { platform: '', url: '', invalid: false });
});


test('new and edited records persist selected platforms and clear legacy aliases on removal', () => {
  const links = buildSocialLinkFields('telegram', 'https://t.me/MinhaComunidade', 'instagram', 'https://www.instagram.com/reel/ABC_def-12/');
  assert.deepEqual(JSON.parse(JSON.stringify(links)), {
    groupPlatform: 'telegram', groupUrl: 'https://t.me/MinhaComunidade',
    videoPlatform: 'instagram', videoUrl: 'https://www.instagram.com/reel/ABC_def-12/',
    whatsappGroupLink: '', youtubeVideoUrl: ''
  });
  const cleared = buildSocialLinkFields('', '', '', '');
  assert.deepEqual(JSON.parse(JSON.stringify(cleared)), {
    groupPlatform: '', groupUrl: '', videoPlatform: '', videoUrl: '',
    whatsappGroupLink: '', youtubeVideoUrl: ''
  });
  const saveCode = fs.readFileSync(path.join(__dirname, '../previa-login/chunk-6.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../previa-login/chunk-6-news.js'), 'utf8');
  assert.match(saveCode, /updateDoc\([^;]+editedFields\)/);
  assert.match(saveCode, /addDoc\([^;]+whatsappGroupLink,\s+youtubeVideoUrl/s);
});

test('admin form exposes labeled, initially closed selectors without any external auto-publishing claim', () => {
  const html = ['shell-04.html', 'shell-05.html'].map(file => fs.readFileSync(path.join(__dirname, '../previa-login', file), 'utf8')).join('\n');
  for (const id of ['news-group-platform', 'news-video-platform']) assert.match(html, new RegExp(`<label[^>]+for="${id}"`));
  for (const value of ['youtube', 'instagram', 'facebook', 'tiktok', 'whatsapp', 'telegram']) assert.match(html, new RegExp(`value="${value}"`));
  assert.doesNotMatch(html, /<details[^>]*\bopen\b/i);
  assert.match(html, /não publica nem envia conteúdo às redes/i);
});
