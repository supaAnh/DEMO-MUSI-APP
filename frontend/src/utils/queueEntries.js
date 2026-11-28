const newQueueEntryId = () => globalThis.crypto.randomUUID();

export const createQueueEntries = songs => (songs || []).map(song => ({
    ...song,
    queueEntryId: newQueueEntryId()
}));

export const restoreQueueEntries = songs => {
    const seen = new Set();
    return (Array.isArray(songs) ? songs.filter(song => song && typeof song === 'object') : []).map(song => {
        const entryId = song.queueEntryId;
        const queueEntryId = typeof entryId === 'string' && entryId && !seen.has(entryId)
            ? entryId
            : newQueueEntryId();
        seen.add(queueEntryId);
        return { ...song, queueEntryId };
    });
};

export const getActiveQueueIndex = (queue, currentSong) => {
    if (!Array.isArray(queue) || !currentSong?.id) return -1;
    if (currentSong.queueEntryId) {
        return queue.findIndex(song => song.queueEntryId === currentSong.queueEntryId);
    }
    const matchingIndexes = queue.flatMap((song, index) => song.id === currentSong.id ? [index] : []);
    return matchingIndexes.length === 1 ? matchingIndexes[0] : -1;
};

export const getQueueEntryKey = song => String(song?.queueEntryId || song?.id || '');

export const createShuffleBag = (queue, currentSong, random = Math.random) => {
    const currentIndex = getActiveQueueIndex(queue, currentSong);
    const bag = (Array.isArray(queue) ? queue : [])
        .filter((_, index) => index !== currentIndex)
        .map(getQueueEntryKey)
        .filter(Boolean);

    for (let index = bag.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(random() * (index + 1));
        [bag[index], bag[swapIndex]] = [bag[swapIndex], bag[index]];
    }

    return bag;
};

export const takeShuffleEntry = (queue, currentSong, bag = [], played = [], random = Math.random) => {
    const entries = Array.isArray(queue) ? queue : [];
    const currentIndex = getActiveQueueIndex(entries, currentSong);
    const candidates = entries.filter((_, index) => index !== currentIndex);
    if (!candidates.length) return { song: null, bag: [] };

    const candidateByKey = new Map(candidates.map(song => [getQueueEntryKey(song), song]));
    let nextBag = (Array.isArray(bag) ? bag : []).filter(key => candidateByKey.has(key));
    const queuedKeys = new Set(nextBag);
    const currentKey = currentIndex >= 0 ? getQueueEntryKey(entries[currentIndex]) : '';
    let playedKeys = new Set(Array.isArray(played) ? played : []);
    if (currentKey) playedKeys.add(currentKey);

    if (nextBag.length === 0) {
        const unplayedKeys = candidates
            .map(getQueueEntryKey)
            .filter(key => key && !playedKeys.has(key));
        if (unplayedKeys.length) {
            nextBag = createShuffleBag(unplayedKeys.map(queueEntryId => ({ queueEntryId })), null, random);
        } else {
            playedKeys = new Set(currentKey ? [currentKey] : []);
            nextBag = createShuffleBag(entries, currentSong, random);
        }
    } else {
        const newlyQueued = candidates
            .map(getQueueEntryKey)
            .filter(key => key && !queuedKeys.has(key) && !playedKeys.has(key));
        if (newlyQueued.length) {
            const additions = createShuffleBag(newlyQueued.map(queueEntryId => ({ queueEntryId })), null, random);
            nextBag.push(...additions);
        }
    }

    const [nextKey, ...remainingBag] = nextBag;
    if (nextKey) playedKeys.add(nextKey);
    return { song: candidateByKey.get(nextKey) || null, bag: remainingBag, played: [...playedKeys] };
};

export const takeShuffleFutureEntry = (queue, currentSong, future = []) => {
    const entries = Array.isArray(queue) ? queue : [];
    const currentIndex = getActiveQueueIndex(entries, currentSong);
    const candidates = entries.filter((_, index) => index !== currentIndex);
    const candidateByKey = new Map(candidates.map(song => [getQueueEntryKey(song), song]));
    const nextFuture = Array.isArray(future) ? future.filter(key => candidateByKey.has(key)) : [];
    let song = null;

    while (nextFuture.length && !song) {
        song = candidateByKey.get(nextFuture.pop()) || null;
    }

    return { song, future: nextFuture };
};

export const createPlaylistQueueEntries = (songs, selectedSong, selectedIndex = -1) => {
    const list = Array.isArray(songs) ? songs : [];
    const index = Number.isInteger(selectedIndex) && list[selectedIndex]?.id === selectedSong.id
        ? selectedIndex
        : list.findIndex(song => song === selectedSong || song.id === selectedSong.id);
    return createQueueEntries(index >= 0
        ? [...list.slice(index), ...list.slice(0, index)]
        : [selectedSong, ...list]);
};

export const selectQueueEntry = (queue, song, index = -1) => {
    const entries = restoreQueueEntries(queue);
    const selectedIndex = Number.isInteger(index) && queue[index]?.id === song.id
        ? index
        : song.queueEntryId
            ? entries.findIndex(entry => entry.queueEntryId === song.queueEntryId)
            : queue.indexOf(song);
    return { queue: entries, song: entries[selectedIndex] || song };
};
