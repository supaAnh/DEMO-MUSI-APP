const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveAvailableThumbnail, extractYoutubeVideoId } = require('./youtube-playlist.service');

test('accepts YouTube video links and rejects malformed or injected video identifiers', () => {
    assert.equal(extractYoutubeVideoId('https://youtu.be/AbCdEf123_-'), 'AbCdEf123_-');
    assert.equal(extractYoutubeVideoId('https://www.youtube.com/watch?v=AbCdEf123_-'), 'AbCdEf123_-');
    for (const input of [
        'https://youtube.com.evil.test/watch?v=AbCdEf123_-',
        'javascript:alert(1)',
        'https://user:pass@youtube.com/watch?v=AbCdEf123_-',
        'https://youtube.com/watch?v=AbCdEf123_\' OR 1=1',
        `https://youtube.com/watch?v=AbCdEf123_-&x=${'a'.repeat(2048)}`
    ]) assert.throws(() => extractYoutubeVideoId(input));
});

test('skips a high-resolution URL that fails and selects the next working image', async () => {
    const thumbnails = {
        high: { url: 'https://i.ytimg.com/vi/example/hqdefault.jpg' },
        maxres: { url: 'https://i.ytimg.com/vi/example/maxresdefault.jpg' },
        uhd: { url: 'https://i.ytimg.com/vi/example/uhd.jpg' }
    };
    const checked = [];
    const selected = await resolveAvailableThumbnail(thumbnails, async url => {
        checked.push(url);
        return url !== thumbnails.uhd.url;
    });
    assert.deepEqual(selected, { cover: thumbnails.maxres.url, verified: true });
    assert.deepEqual(checked, [thumbnails.uhd.url, thumbnails.maxres.url]);
});

test('ignores non-YouTube URLs and falls back to a small cover if checks fail', async () => {
    const high = 'https://i.ytimg.com/vi/example/hqdefault.jpg';
    const checked = [];
    const selected = await resolveAvailableThumbnail({ uhd: { url: 'https://example.com/cover.jpg' }, high: { url: high } }, async url => {
        checked.push(url);
        return false;
    });
    assert.deepEqual(checked, [high]);
    assert.deepEqual(selected, { cover: high, verified: false });
});
