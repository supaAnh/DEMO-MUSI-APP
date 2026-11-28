import { getRecommendedSongs } from '../api/song';

// The backend ranks songs from listening history, likes and followed artists.
// Keep the client-side playable/deduplication rules shared by every feed.
export const fetchPersonalizedSongSuggestions = async ({ limit = 12, excludeIds = [], allowRepeat = false } = {}) => {
    const excluded = new Set(excludeIds.map(String).filter(Boolean));
    const songs = await getRecommendedSongs({ limit, excludeIds: [...excluded], allowRepeat });
    const seen = new Set();

    return (Array.isArray(songs) ? songs : []).filter(song => {
        const id = song?.id == null ? '' : String(song.id);
        if (!id || excluded.has(id) || seen.has(id) || !(song.audio_url || (song.provider === 'youtube' && song.videoId))) return false;
        seen.add(id);
        return true;
    });
};
