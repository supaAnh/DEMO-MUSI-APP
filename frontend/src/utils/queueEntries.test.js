import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlaylistQueueEntries, createQueueEntries, createShuffleBag, getActiveQueueIndex, getQueueEntryKey, restoreQueueEntries, selectQueueEntry, takeShuffleEntry, takeShuffleFutureEntry } from './queueEntries.js';

test('duplicate songs receive distinct queue identities', () => {
    const queue = createQueueEntries([{ id: 'song-1' }, { id: 'song-1' }]);
    assert.notEqual(queue[0].queueEntryId, queue[1].queueEntryId);
    assert.equal(getActiveQueueIndex(queue, queue[1]), 1);
    assert.equal(getActiveQueueIndex(queue, { id: 'song-1' }), -1);
    assert.equal(getActiveQueueIndex([...queue].reverse(), queue[1]), 0);
});

test('restored queues keep valid identities and repair legacy or repeated identities', () => {
    const entries = createQueueEntries([{ id: 'same' }, { id: 'same' }]);
    const restored = restoreQueueEntries([entries[0], { ...entries[0] }, { id: 'same' }]);
    assert.equal(restored[0].queueEntryId, entries[0].queueEntryId);
    assert.equal(new Set(restored.map(song => song.queueEntryId)).size, 3);
});

test('selecting the second legacy duplicate marks only that occurrence', () => {
    const oldQueue = [{ id: 'same' }, { id: 'same' }];
    const selected = selectQueueEntry(oldQueue, oldQueue[1], 1);
    assert.equal(getActiveQueueIndex(selected.queue, selected.song), 1);
    assert.notEqual(selected.song.queueEntryId, selected.queue[0].queueEntryId);
});

test('shuffle bag excludes the current queue entry and includes each other entry once', () => {
    const queue = createQueueEntries([{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]);
    const bag = createShuffleBag(queue, queue[1], () => 0);

    assert.equal(bag.length, 3);
    assert.equal(new Set(bag).size, 3);
    assert.equal(bag.includes(getQueueEntryKey(queue[1])), false);
    assert.deepEqual(new Set(bag), new Set([queue[0], queue[2], queue[3]].map(getQueueEntryKey)));
});

test('shuffle consumes every queue entry once before starting a new cycle', () => {
    const queue = createQueueEntries([{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]);
    let current = queue[0];
    let bag = createShuffleBag(queue, current, () => 0);
    let playedKeys = [getQueueEntryKey(current)];
    const playedThisCycle = [];

    for (let count = 0; count < queue.length - 1; count += 1) {
        const result = takeShuffleEntry(queue, current, bag, playedKeys, () => 0);
        assert.ok(result.song);
        playedThisCycle.push(getQueueEntryKey(result.song));
        current = result.song;
        bag = result.bag;
        playedKeys = result.played;
    }

    assert.equal(new Set(playedThisCycle).size, queue.length - 1);
    assert.equal(playedThisCycle.includes(getQueueEntryKey(queue[0])), false);
    const nextCycle = takeShuffleEntry(queue, current, bag, playedKeys, () => 0);
    assert.ok(nextCycle.song);
    assert.notEqual(getQueueEntryKey(nextCycle.song), getQueueEntryKey(current));
});

test('shuffle preserves pending order and adds newly queued entries without repeating the current entry', () => {
    const queue = createQueueEntries([{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]);
    const result = takeShuffleEntry(queue, queue[0], [getQueueEntryKey(queue[2])], [getQueueEntryKey(queue[0])], () => 0);

    assert.equal(result.song.queueEntryId, queue[2].queueEntryId);
    assert.equal(result.bag.length, 2);
    assert.equal(result.bag.includes(getQueueEntryKey(queue[0])), false);
    assert.equal(result.bag.includes(getQueueEntryKey(queue[2])), false);
    assert.deepEqual(new Set(result.bag), new Set([queue[1], queue[3]].map(getQueueEntryKey)));
});

test('shuffle next after one or more previous actions replays the forward history in order', () => {
    const queue = createQueueEntries([{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]);
    // Playback reached D, then Previous was pressed twice: C and B are current, D then C are next.
    const result = takeShuffleFutureEntry(queue, queue[1], [getQueueEntryKey(queue[3]), getQueueEntryKey(queue[2])]);

    assert.equal(result.song.queueEntryId, queue[2].queueEntryId);
    assert.deepEqual(result.future, [getQueueEntryKey(queue[3])]);
    const next = takeShuffleFutureEntry(queue, result.song, result.future);
    assert.equal(next.song.queueEntryId, queue[3].queueEntryId);
    assert.deepEqual(next.future, []);
});

test('shuffle forward history skips queue entries that were removed', () => {
    const queue = createQueueEntries([{ id: 'a' }, { id: 'c' }]);
    const result = takeShuffleFutureEntry(queue, queue[0], ['removed-entry', getQueueEntryKey(queue[1])]);

    assert.equal(result.song.queueEntryId, queue[1].queueEntryId);
    assert.deepEqual(result.future, []);
});

test('playlist playback keeps the selected duplicate in the queue as the current entry', () => {
    const list = [{ id: 'same', position: 'first' }, { id: 'other' }, { id: 'same', position: 'second' }];
    const queue = createPlaylistQueueEntries(list, list[2], 2);
    assert.deepEqual(queue.map(song => song.id), ['same', 'same', 'other']);
    assert.equal(queue[0].position, 'second');
    assert.equal(getActiveQueueIndex(queue, queue[0]), 0);
    assert.notEqual(queue[0].queueEntryId, queue[1].queueEntryId);
});

test('legacy playback matches a unique queued song without guessing between duplicates', () => {
    assert.equal(getActiveQueueIndex([{ id: 'same' }], { id: 'same' }), 0);
    assert.equal(getActiveQueueIndex([{ id: 'same' }, { id: 'same' }], { id: 'same' }), -1);
    assert.equal(getActiveQueueIndex([{ id: 'same', queueEntryId: 'other' }], { id: 'same', queueEntryId: 'removed' }), -1);
});
