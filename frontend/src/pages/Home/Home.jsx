import React, { lazy, Suspense, startTransition, useOptimistic, useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";
import styles from "./Home.module.css";

import NavBar from "../../components/Home_Component/NavBar/NavBar";
import LeftSideBar from "../../components/Home_Component/LeftSideBar/LeftSideBar";
import Center from "../../components/Home_Component/Center/Center";
import BottomBar from "../../components/Home_Component/BottomBar/BottomBar";
import MobileBackButton from "../../components/UI/MobileBackButton/MobileBackButton";
import SearchBar from "../../components/Search_Component/SearchBar/SearchBar";

import { getRandomSongsByArtist, getSongRadio, getYouTubeCover, toggleLikeSongApi, getLikedSongIdsApi, recordSongView } from "../../api/song";
import { fetchPersonalizedSongSuggestions } from '../../services/personalizedSongSuggestions';
import { updateLibraryItem, deleteLibraryItem, removeSongFromPlaylist, recordLibraryAccess, removeFromLibrary } from "../../api/LibraryItem";
import { getPlaybackState, recordListeningActivity, recordSongPlay, savePlaybackState } from "../../api/listening";
import { recordPlaybackFailure } from "../../api/moderation";
import { createPlaylistQueueEntries, createQueueEntries, createShuffleBag, getActiveQueueIndex, getQueueEntryKey, restoreQueueEntries, selectQueueEntry, takeShuffleEntry, takeShuffleFutureEntry } from "../../utils/queueEntries";

const PLAYER_STATE_KEY = "musirist_player_state";
const DEFAULT_PLAYBACK_QUEUE_LIMIT = 100;
const AUTO_QUEUE_TARGET = 3;
const RECOMMENDATION_BATCH_SIZE = 12;
const MAX_RECOMMENDATION_FEED_SIZE = 24;
const MAX_USED_RECOMMENDATION_IDS = 150;
const MAX_PLAYBACK_HISTORY_SIZE = 100;
// Tablet shares the compact navigation and Center page flow used on phones.
const MOBILE_BREAKPOINT_QUERY = "(max-width: 1100px), (min-width: 1101px) and (max-width: 1366px) and (max-height: 1024px) and (hover: none) and (pointer: coarse)";
const RightSideBar = lazy(() => import("../../components/Home_Component/RightSideBar/RightSideBar"));
const YouTubePlayer = lazy(() => import("../../components/Home_Component/RightSideBar/YouTubePlayer"));
const UserInfoPage = lazy(() => import("../../components/Home_Component/Center/UserInfoPage"));
const loadPlayerPage = () => import("../../components/Home_Component/Center/PlayerPage");
const preloadPlayerPage = () => loadPlayerPage().catch(() => undefined);
const PlayerPage = lazy(loadPlayerPage);
const Toast = lazy(() => import("../../components/UI/Toast/Toast"));

const getPlayerStateKey = (userId) => `${PLAYER_STATE_KEY}_${userId}`;

const readPlayerState = (userId) => {
    if (!userId) return null;
    try {
        return JSON.parse(localStorage.getItem(getPlayerStateKey(userId)) || "null");
    } catch {
        return null;
    }
};

const persistPlayerState = (userId, song, time, savedQueue = []) => {
    if (!userId || !song?.id) return;
    try {
        localStorage.setItem(getPlayerStateKey(userId), JSON.stringify({
            song,
            time: Number.isFinite(time) ? time : 0,
            queue: savedQueue,
            savedAt: Date.now()
        }));
    } catch (error) {
        console.warn("Không thể lưu tiến trình phát nhạc:", error);
    }
};

const Home = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const authResult = useOutletContext();
    const [isMobileViewport, setIsMobileViewport] = useState(
        () => typeof window !== 'undefined' && window.matchMedia(MOBILE_BREAKPOINT_QUERY).matches
    );
    const profileMatch = location.pathname.match(/^\/profile(?:\/([^/]+))?\/?$/);
    const isProfilePage = Boolean(profileMatch);
    const profileUserId = profileMatch?.[1] ? decodeURIComponent(profileMatch[1]) : null;
    const [userId, setUserId] = useState(null);
    const [isRightSideBar, setIsRightSideBar] = useState(false);
    const [mobileSection, setMobileSection] = useState('discover');
    const [mobileSearchReturn, setMobileSearchReturn] = useState(null);
    const [uploadReturnLocation, setUploadReturnLocation] = useState(null);
    const [selectedItem, setSelectedItem] = useState(null);
    const [isExplore, setIsExplore] = useState(true);
    const [isAdminOpen, setIsAdminOpen] = useState(false);
    const [isProfileEditOpen, setIsProfileEditOpen] = useState(false);
    const [isCreatePlaylistOpen, setIsCreatePlaylistOpen] = useState(false);
    const [isUploadPopupOpen, setIsUploadPopupOpen] = useState(false);
    const [creatorContentRefreshKey, setCreatorContentRefreshKey] = useState(0);
    const [isPlayerScreenOpen, setIsPlayerScreenOpen] = useState(false);
    const [isPlayerDragPreview, setIsPlayerDragPreview] = useState(false);
    const [isMobilePlayerDragging, setIsMobilePlayerDragging] = useState(false);
    const [isPlayerPageDragOpened, setIsPlayerPageDragOpened] = useState(false);
    const playerDragResetTimerRef = useRef(null);
    const playerDragBarTopRef = useRef(0);
    useEffect(() => () => {
        window.clearTimeout(playerDragResetTimerRef.current);
        document.documentElement.style.removeProperty('--mobile-player-reveal-top');
        document.documentElement.style.removeProperty('--mobile-player-drag-progress');
    }, []);
    const [playerCloseSignal, setPlayerCloseSignal] = useState(0);
    const [userRole, setUserRole] = useState('user');
    const [userAvatar, setUserAvatar] = useState(null);
    const [centerHistory, setCenterHistory] = useState([]);
    const [sharedTarget] = useState(() => {
        const params = new URLSearchParams(window.location.search);
        const type = params.has("album") ? "album" : params.has("playlist") ? "playlist" : params.has("artist") ? "artist" : null;
        const id = type ? params.get(type) : null;
        return type && id ? { type, id } : null;
    });

    // Trạng thái phát nhạc
    const restoredTimeRef = useRef(0);
    const [currentSong, setCurrentSong] = useState(null);
    const [playerPageCover, setPlayerPageCover] = useState(null);
    const [isBottomBarDismissed, setIsBottomBarDismissed] = useState(false);
    const playerCoverCacheRef = useRef(new Map());
    const playerCoverRequestsRef = useRef(new Map());
    const playerOpenRequestRef = useRef(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [playerVolume, setPlayerVolume] = useState(100);

    const preparePlayerCover = useCallback(song => {
        const fallback = song?.coverImg || song?.cover || song?.thumbnail || null;
        if (song?.provider !== 'youtube') return Promise.resolve(fallback);
        const songId = String(song?.id || '');
        const videoId = String(song?.videoId || song?.source_video_id || songId.replace(/^youtube:/, ''));
        if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return Promise.resolve(fallback);
        const canRefreshFromApi = songId && !songId.startsWith('youtube:');
        const cacheKey = songId || `youtube:${videoId}`;
        if (playerCoverCacheRef.current.has(cacheKey)) return Promise.resolve(playerCoverCacheRef.current.get(cacheKey));
        if (playerCoverRequestsRef.current.has(cacheKey)) return playerCoverRequestsRef.current.get(cacheKey);

        const loadImageSize = url => new Promise(resolve => {
            if (!url) return resolve(null);
            const image = new Image();
            image.onload = () => resolve({ url, width: image.naturalWidth, height: image.naturalHeight });
            image.onerror = () => resolve(null);
            image.src = url;
            if (image.complete && image.naturalWidth) resolve({ url, width: image.naturalWidth, height: image.naturalHeight });
        });

        const request = (async () => {
            const apiCover = canRefreshFromApi ? await getYouTubeCover(songId).catch(() => null) : null;
            const candidates = [
                apiCover,
                `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
                `https://i.ytimg.com/vi/${videoId}/hq720.jpg`,
                fallback
            ].filter((url, index, urls) => url && urls.indexOf(url) === index);
            const imageOptions = [];
            for (const candidate of candidates) {
                const image = await loadImageSize(candidate);
                if (!image) continue;
                imageOptions.push(image);
                if (image.width >= 1280 && image.height >= 720) return image.url;
            }
            // PlayerPage displays this image at a much larger size than list
            // covers. Keep the previous artwork (or the neutral backdrop) if
            // YouTube has no 720p thumbnail instead of enlarging a low-res one.
            return imageOptions
                .filter(image => image.width >= 1280 && image.height >= 720)
                .sort((a, b) => (b.width * b.height) - (a.width * a.height))[0]?.url || null;
        })().then(readyCover => {
            if (readyCover) playerCoverCacheRef.current.set(cacheKey, readyCover);
            return readyCover;
        }).catch(() => null).finally(() => playerCoverRequestsRef.current.delete(cacheKey));
        playerCoverRequestsRef.current.set(cacheKey, request);
        return request;
    }, []);

    useEffect(() => {
        if (!currentSong) return undefined;
        let isCurrentTrack = true;
        const songId = currentSong.id;
        void preparePlayerCover(currentSong).then(cover => {
            if (!isCurrentTrack) return;
            setPlayerPageCover({ songId, cover });
        });
        return () => { isCurrentTrack = false; };
    }, [currentSong?.id, currentSong?.provider, currentSong?.videoId, preparePlayerCover]);
    const [isShuffle, setIsShuffle] = useState(false);
    const shuffleBagRef = useRef([]);
    const shufflePlayedRef = useRef([]);
    const shuffleFutureRef = useRef([]);
    const [isRepeat, setIsRepeat] = useState(false);

    // Hàng đợi phát tiếp theo (LoadingNext)
    const [queue, setQueue] = useState([]);
    const queueRef = useRef(queue);
    queueRef.current = queue;
    const playbackQueueLimitRef = useRef(DEFAULT_PLAYBACK_QUEUE_LIMIT);
    const currentSongRef = useRef(currentSong);
    currentSongRef.current = currentSong;
    const [recommendedSongs, setRecommendedSongs] = useState([]);
    const recommendedSongsRef = useRef(recommendedSongs);
    recommendedSongsRef.current = recommendedSongs;
    const [recommendationsLoading, setRecommendationsLoading] = useState(false);
    const recommendationsLoadingRef = useRef(false);
    const recommendationsLoadPromiseRef = useRef(null);
    const recommendationsExhaustedRef = useRef(false);
    const recommendationsRequestVersionRef = useRef(0);
    const usedRecommendationIdsRef = useRef(new Set());
    const [shuffleOrderKeys, setShuffleOrderKeys] = useState([]);
    const [shuffleDisplayOrderKeys, setShuffleDisplayOrderKeys] = useState([]);
    const [history, setHistory] = useState([]);
    const [listeningHistoryVersion, setListeningHistoryVersion] = useState(0);
    const [libraryRefreshKey, setLibraryRefreshKey] = useState(0);
    const [centerRefreshKey, setCenterRefreshKey] = useState(0);

    const displayedQueue = useMemo(() => {
        if (!isShuffle || queue.length < 2) return queue;
        const queueByKey = new Map(queue.map(song => [getQueueEntryKey(song), song]));
        const seen = new Set();
        const ordered = shuffleDisplayOrderKeys.map(key => {
            if (!key || seen.has(key)) return null;
            seen.add(key);
            return queueByKey.get(key) || null;
        }).filter(Boolean);
        return [...ordered, ...queue.filter(song => !seen.has(getQueueEntryKey(song)))];
    }, [queue, isShuffle, shuffleDisplayOrderKeys]);

    const markRecommendationUsed = idValue => {
        const id = idValue == null ? '' : String(idValue);
        if (!id) return;
        recommendationsExhaustedRef.current = false;
        const usedIds = usedRecommendationIdsRef.current;
        usedIds.delete(id);
        usedIds.add(id);
        while (usedIds.size > MAX_USED_RECOMMENDATION_IDS) {
            usedIds.delete(usedIds.values().next().value);
        }
    };

    const loadMoreRecommendations = useCallback(() => {
        const requestUserId = userId;
        if (!requestUserId || recommendationsExhaustedRef.current) return Promise.resolve([]);
        if (recommendationsLoadingRef.current) return recommendationsLoadPromiseRef.current || Promise.resolve([]);

        const requestVersion = ++recommendationsRequestVersionRef.current;
        recommendationsLoadingRef.current = true;
        setRecommendationsLoading(true);
        const currentId = currentSongRef.current?.id == null ? '' : String(currentSongRef.current.id);
        const queuedIds = queueRef.current.map(song => String(song?.id || '')).filter(Boolean);
        const feedIds = recommendedSongsRef.current.map(song => String(song?.id || '')).filter(Boolean);
        const usedIds = [...usedRecommendationIdsRef.current];
        const feedSet = new Set(feedIds);
        const usedSet = new Set(usedIds);
        const excludedFromPlayback = [...new Set([...queuedIds, currentId, ...usedIds, ...feedIds])].filter(Boolean).slice(0, 180);
        const activeRequest = () => requestVersion === recommendationsRequestVersionRef.current && requestUserId === userId;

        const requestPromise = (async () => {
            try {
                let batch = await fetchPersonalizedSongSuggestions({ limit: RECOMMENDATION_BATCH_SIZE, excludeIds: excludedFromPlayback });
                let freshSongs = (Array.isArray(batch) ? batch : []).filter(song => song?.id && !feedSet.has(String(song.id)) && !usedSet.has(String(song.id)) && String(song.id) !== currentId && !queuedIds.includes(String(song.id)));
                let repeatFallback = false;

                if (!freshSongs.length) {
                    const repeatExclusions = [...new Set([...queuedIds, currentId, ...feedIds])].filter(Boolean).slice(0, 180);
                    batch = await fetchPersonalizedSongSuggestions({ limit: RECOMMENDATION_BATCH_SIZE, excludeIds: repeatExclusions, allowRepeat: true });
                    freshSongs = (Array.isArray(batch) ? batch : []).filter(song => song?.id && !feedSet.has(String(song.id)) && String(song.id) !== currentId && !queuedIds.includes(String(song.id)));
                    repeatFallback = freshSongs.length > 0;
                }

                if (!freshSongs.length) {
                    batch = await fetchPersonalizedSongSuggestions({ limit: RECOMMENDATION_BATCH_SIZE, excludeIds: [...feedIds, currentId].filter(Boolean), allowRepeat: true });
                    freshSongs = (Array.isArray(batch) ? batch : []).filter(song => song?.id && !feedSet.has(String(song.id)) && String(song.id) !== currentId);
                    repeatFallback = freshSongs.length > 0;
                }

                if (!freshSongs.length && Array.isArray(batch)) {
                    const reusableSong = batch.find(song => song?.id && !feedSet.has(String(song.id)));
                    if (reusableSong) {
                        freshSongs = [reusableSong];
                        repeatFallback = true;
                    }
                }
                if (!activeRequest()) return [];
                if (!freshSongs.length) {
                    recommendationsExhaustedRef.current = true;
                    return [];
                }

                recommendationsExhaustedRef.current = false;
                if (repeatFallback) freshSongs.forEach(song => usedRecommendationIdsRef.current.delete(String(song.id)));
                const merged = [...recommendedSongsRef.current, ...freshSongs].slice(-MAX_RECOMMENDATION_FEED_SIZE);
                recommendedSongsRef.current = merged;
                setRecommendedSongs(merged);
                return freshSongs;
            } catch (error) {
                console.warn('Không thể tải thêm bài hát đề xuất:', error);
                return [];
            } finally {
                if (activeRequest()) {
                    recommendationsLoadingRef.current = false;
                    setRecommendationsLoading(false);
                }
            }
        })();
        recommendationsLoadPromiseRef.current = requestPromise;
        void requestPromise.finally(() => {
            if (recommendationsLoadPromiseRef.current === requestPromise) recommendationsLoadPromiseRef.current = null;
        });
        return requestPromise;
    }, [userId]);

    // Danh sách ID bài hát yêu thích
    const [likedSongIds, setLikedSongIds] = useState([]);
    const [optimisticLikedSongIds, updateOptimisticLike] = useOptimistic(likedSongIds, (ids, { id, liked }) => {
        const remaining = ids.filter(songId => String(songId) !== id);
        return liked ? [...remaining, id] : remaining;
    });
    const [favoriteCount, setFavoriteCount] = useState(null);
    const likedSongIdsRef = useRef(likedSongIds);
    likedSongIdsRef.current = likedSongIds;
    const pendingFavoriteIdsRef = useRef(new Set());
    const playbackFailureTimesRef = useRef(new Map());
    const [toast, setToast] = useState(null);

    useEffect(() => {
        const mediaQuery = window.matchMedia(MOBILE_BREAKPOINT_QUERY);
        const handleViewportChange = event => setIsMobileViewport(event.matches);
        mediaQuery.addEventListener('change', handleViewportChange);
        return () => mediaQuery.removeEventListener('change', handleViewportChange);
    }, []);

    useEffect(() => {
        let idleId;
        let timeoutId;
        const preload = () => { void preloadPlayerPage(); };
        if (typeof window.requestIdleCallback === 'function') {
            idleId = window.requestIdleCallback(preload, { timeout: 1200 });
        } else {
            timeoutId = window.setTimeout(preload, 250);
        }
        return () => {
            if (idleId !== undefined) window.cancelIdleCallback?.(idleId);
            window.clearTimeout(timeoutId);
        };
    }, []);

    useEffect(() => {
        if (!isMobileViewport && mobileSection !== 'discover') {
            setMobileSection('discover');
            setMobileSearchReturn(null);
            setSelectedItem(null);
            setIsExplore(true);
            setIsAdminOpen(false);
        }
    }, [isMobileViewport, mobileSection]);

    const recordAndRefreshListeningHistory = (songId) => {
        recordSongPlay(songId)
            .then(() => setListeningHistoryVersion(version => version + 1))
            .catch(error => console.warn('Không thể lưu lịch sử nghe:', error));
    };
    const isPersistedSong = (song) => Boolean(song?.id) && !(song.provider === 'youtube' && String(song.id).startsWith('youtube:'));

    const audioRef = useRef(null);
    const youtubePlayerRef = useRef(null);
    const listenProgressRef = useRef({ songId: null, listenedSeconds: 0, lastMediaTime: null, counted: false });
    const pendingActivitySecondsRef = useRef(0);
    const activityRequestRef = useRef(false);
    const playbackSnapshotRef = useRef(null);
    const wasPlayingRef = useRef(false);
    playbackSnapshotRef.current = { userId, currentSong, currentTime, queue };

    const showToast = useCallback((message, type = "success") => {
        setToast({ message, type, id: Date.now() });
    }, []);

    const clearToast = useCallback(() => setToast(null), []);

    const flushListeningActivity = useCallback(() => {
        if (!userId || activityRequestRef.current || pendingActivitySecondsRef.current < 1) return;
        const seconds = Math.min(60, Math.floor(pendingActivitySecondsRef.current));
        pendingActivitySecondsRef.current -= seconds;
        activityRequestRef.current = true;
        const now = new Date();
        const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        recordListeningActivity({ date, seconds })
            .catch(error => {
                pendingActivitySecondsRef.current += seconds;
                console.warn('Không thể lưu thời lượng nghe:', error);
            })
            .finally(() => {
                activityRequestRef.current = false;
                if (pendingActivitySecondsRef.current >= 15) flushListeningActivity();
            });
    }, [userId]);

    const trackListenProgress = useCallback((song, mediaTime, mediaDuration) => {
        if (!song?.id) return;
        const tracker = listenProgressRef.current;
        if (tracker.songId !== song.id) {
            listenProgressRef.current = { songId: song.id, listenedSeconds: 0, lastMediaTime: mediaTime, counted: false };
            return;
        }
        if (!isPlaying || !userId || !Number.isFinite(mediaTime)) {
            tracker.lastMediaTime = mediaTime;
            return;
        }

        if (Number.isFinite(tracker.lastMediaTime)) {
            const delta = mediaTime - tracker.lastMediaTime;
            // Ignore seek jumps and stalled/rewound media; count only elapsed playback.
            if (delta > 0 && delta <= 2.5) {
                tracker.listenedSeconds += delta;
                pendingActivitySecondsRef.current += delta;
                if (pendingActivitySecondsRef.current >= 15) flushListeningActivity();
            }
        }
        tracker.lastMediaTime = mediaTime;

        const threshold = Number.isFinite(mediaDuration) && mediaDuration > 0
            ? Math.min(30, Math.max(3, mediaDuration * 0.5))
            : 30;
        if (tracker.counted || tracker.listenedSeconds < threshold || !isPersistedSong(song)) return;

        tracker.counted = true;
        recordSongView(song.id).catch(error => {
            if (listenProgressRef.current.songId === song.id) listenProgressRef.current.counted = false;
            console.warn('Không thể ghi nhận lượt nghe thực:', error);
        });
    }, [flushListeningActivity, isPlaying, userId]);

    useEffect(() => {
        if (!userId) return undefined;
        const flushInterval = window.setInterval(flushListeningActivity, 15000);
        const flushOnHide = () => flushListeningActivity();
        document.addEventListener('visibilitychange', flushOnHide);
        window.addEventListener('pagehide', flushOnHide);
        return () => {
            window.clearInterval(flushInterval);
            document.removeEventListener('visibilitychange', flushOnHide);
            window.removeEventListener('pagehide', flushOnHide);
            flushListeningActivity();
        };
    }, [flushListeningActivity, userId]);

    useEffect(() => {
        listenProgressRef.current = {
            songId: currentSong?.id || null,
            listenedSeconds: 0,
            lastMediaTime: null,
            counted: false
        };
    }, [currentSong?.id]);

    useEffect(() => {
        recommendationsRequestVersionRef.current += 1;
        recommendationsLoadingRef.current = false;
        recommendationsLoadPromiseRef.current = null;
        recommendationsExhaustedRef.current = false;
        usedRecommendationIdsRef.current = new Set();
        recommendedSongsRef.current = [];
        setRecommendedSongs([]);
        if (!userId) {
            setRecommendationsLoading(false);
            return;
        }
        void loadMoreRecommendations();
    }, [userId, loadMoreRecommendations]);

    useEffect(() => {
        const currentId = currentSong?.id == null ? '' : String(currentSong.id);
        recommendationsExhaustedRef.current = false;
        if (!currentId || !recommendedSongsRef.current.some(song => String(song.id) === currentId)) return;
        markRecommendationUsed(currentId);
        const remaining = recommendedSongsRef.current.filter(song => String(song.id) !== currentId);
        recommendedSongsRef.current = remaining;
        setRecommendedSongs(remaining);
    }, [currentSong?.id]);

    useEffect(() => {
        if (!userId || recommendationsLoadingRef.current || recommendationsExhaustedRef.current) return;
        const currentId = currentSong?.id == null ? '' : String(currentSong.id);
        const queuedIds = new Set(queue.map(song => String(song?.id || '')));
        const availableCount = recommendedSongs.filter(song => {
            const id = String(song?.id || '');
            return id && id !== currentId && !queuedIds.has(id) && !usedRecommendationIdsRef.current.has(id);
        }).length;
        if (availableCount < 5) void loadMoreRecommendations();
    }, [userId, currentSong?.id, queue, recommendedSongs, loadMoreRecommendations]);

    // Dùng kết quả xác thực đã có từ ProtectedRoute để tránh gọi /auth/verify lần thứ hai.
    useEffect(() => {
        let isMounted = true;
        const account = authResult?.user;
        const currentUserId = account?.id;
        if (!currentUserId) return () => { isMounted = false; };

        setUserId(currentUserId);
        setUserRole(account?.role || 'user');
        setUserAvatar(account?.avatar || null);
        const localSaved = readPlayerState(currentUserId);

        const playbackRequest = authResult?.homeBootstrapPromise
            ? authResult.homeBootstrapPromise.then(bootstrap => {
                if (bootstrap.playbackError) throw bootstrap.playbackError;
                return bootstrap.playbackState;
            })
            : getPlaybackState();

        playbackRequest.then(remote => {
            if (!isMounted) return;
            const saved = remote?.song && (!localSaved || new Date(remote.updatedAt).getTime() >= (localSaved.savedAt || 0))
                ? { song: remote.song, time: remote.time, queue: remote.queue }
                : localSaved;
            restoredTimeRef.current = saved?.time || 0;
            setCurrentSong(saved?.song || null);
            setCurrentTime(saved?.time || 0);
            const restoredQueue = restoreQueueEntries(saved?.queue);
            queueRef.current = restoredQueue;
            playbackQueueLimitRef.current = Math.max(AUTO_QUEUE_TARGET + 1, restoredQueue.length || DEFAULT_PLAYBACK_QUEUE_LIMIT);
            setQueue(restoredQueue);
            if (saved?.song?.provider === 'youtube') setIsRightSideBar(true);
            localStorage.removeItem(PLAYER_STATE_KEY);
        }).catch(error => {
            console.warn('Không thể đồng bộ tiến trình nghe từ tài khoản:', error);
            if (!isMounted) return;
            restoredTimeRef.current = localSaved?.time || 0;
            setCurrentSong(localSaved?.song || null);
            setCurrentTime(localSaved?.time || 0);
            const restoredQueue = restoreQueueEntries(localSaved?.queue);
            queueRef.current = restoredQueue;
            playbackQueueLimitRef.current = Math.max(AUTO_QUEUE_TARGET + 1, restoredQueue.length || DEFAULT_PLAYBACK_QUEUE_LIMIT);
            setQueue(restoredQueue);
        });

        return () => { isMounted = false; };
    }, [authResult]);

    // 1. Tải danh sách bài hát yêu thích ban đầu từ BE
    useEffect(() => {
        const fetchLikedSongs = async () => {
            try {
                const ids = authResult?.homeBootstrapPromise
                    ? await authResult.homeBootstrapPromise.then(bootstrap => {
                        if (bootstrap.likedSongsError) throw bootstrap.likedSongsError;
                        return bootstrap.likedSongIds;
                    })
                    : await getLikedSongIdsApi();
                const normalizedIds = (ids || []).map(String);
                likedSongIdsRef.current = normalizedIds;
                setLikedSongIds(normalizedIds);
                setFavoriteCount(normalizedIds.length);
            } catch (error) {
                console.error("Lỗi khi tải danh sách bài hát yêu thích:", error);
            }
        };

        fetchLikedSongs();
    }, [authResult]);

    // 2. Xử lý audio play / pause khi isPlaying hoặc currentSong thay đổi
    useEffect(() => {
        if (!audioRef.current) return;

        if (currentSong && currentSong.audio_url) {
            const audio = audioRef.current;
            audio.pause();
            audio.removeAttribute('src');
            audio.load();
            audio.src = currentSong.audio_url;
            if (restoredTimeRef.current === 0) setCurrentTime(0);
            if (isPlaying) {
                audio.play().catch((err) => {
                    console.warn("Autoplay bị chặn hoặc đang tải:", err);
                });
            }
        } else if (currentSong?.provider === 'youtube') {
            audioRef.current.pause();
            audioRef.current.removeAttribute('src');
            audioRef.current.load();
            setCurrentTime(restoredTimeRef.current || 0);
            setDuration(0);
            setIsRightSideBar(true);
        } else {
            audioRef.current.pause();
            audioRef.current.removeAttribute('src');
            audioRef.current.load();
        }
    }, [currentSong]);

    useEffect(() => {
        if (currentSong?.provider !== 'youtube' || !youtubePlayerRef.current) return undefined;
        const timer = window.setInterval(() => {
            const player = youtubePlayerRef.current;
            if (!player?.getCurrentTime) return;
            const time = player.getCurrentTime();
            const length = player.getDuration();
            if (Number.isFinite(time)) {
                setCurrentTime(time);
                trackListenProgress(currentSong, time, length);
            }
            if (Number.isFinite(length) && length > 0) setDuration(length);
        }, 500);
        return () => window.clearInterval(timer);
    }, [currentSong, trackListenProgress]);

    useEffect(() => {
        if (!currentSong) return undefined;
        if (!userId) return undefined;
        const timeoutId = setTimeout(() => persistPlayerState(userId, currentSong, currentTime, queue), 250);
        return () => clearTimeout(timeoutId);
    }, [userId, currentSong, currentTime, queue]);

    useEffect(() => {
        const persistOnPageHide = () => {
            persistPlayerState(userId, currentSong, currentTime, queue);
            if (isPersistedSong(currentSong)) savePlaybackState({ song: currentSong, time: currentTime, queue }).catch(() => {});
        };
        window.addEventListener("pagehide", persistOnPageHide);
        return () => window.removeEventListener("pagehide", persistOnPageHide);
    }, [userId, currentSong, currentTime, queue]);

    useEffect(() => {
        if (!userId || !isPlaying) return undefined;
        const intervalId = window.setInterval(() => {
            const snapshot = playbackSnapshotRef.current;
            if (!snapshot?.userId || !isPersistedSong(snapshot.currentSong)) return;
            savePlaybackState({ song: snapshot.currentSong, time: snapshot.currentTime, queue: snapshot.queue })
                .catch(error => console.warn('Không thể đồng bộ tiến trình nghe:', error));
        }, 10000);
        return () => window.clearInterval(intervalId);
    }, [userId, isPlaying]);

    useEffect(() => {
        if (wasPlayingRef.current && !isPlaying) {
            const snapshot = playbackSnapshotRef.current;
            if (snapshot?.userId && isPersistedSong(snapshot.currentSong)) {
                savePlaybackState({ song: snapshot.currentSong, time: snapshot.currentTime, queue: snapshot.queue })
                    .catch(error => console.warn('Không thể đồng bộ tiến trình nghe:', error));
            }
        }
        wasPlayingRef.current = isPlaying;
    }, [isPlaying]);

    const handleTogglePlay = () => {
        if (!currentSong) return;
        setIsBottomBarDismissed(false);

        if (currentSong.provider === 'youtube') {
            const player = youtubePlayerRef.current;
            if (!player) return;
            const nextIsPlaying = !isPlaying;
            setIsPlaying(nextIsPlaying);
            if (nextIsPlaying) player.playVideo();
            else player.pauseVideo();
            return;
        }

        if (!isPlaying) {
            audioRef.current?.play().then(() => {
                setIsPlaying(true);
            }).catch((err) => console.warn(err));
        } else {
            audioRef.current?.pause();
            setIsPlaying(false);
        }
    };

    const handlePauseForSeek = () => {
        if (!currentSong) return;
        if (currentSong.provider === 'youtube') youtubePlayerRef.current?.pauseVideo?.();
        else audioRef.current?.pause();
        setIsPlaying(false);
    };

    const handleDismissBottomBar = () => {
        if (currentSong?.provider === 'youtube') youtubePlayerRef.current?.pauseVideo?.();
        else audioRef.current?.pause();
        setIsPlaying(false);
        setIsBottomBarDismissed(true);
    };

    const handleResumeAfterSeek = () => {
        if (!currentSong) return;
        if (currentSong.provider === 'youtube') {
            youtubePlayerRef.current?.playVideo?.();
            setIsPlaying(true);
            return;
        }
        audioRef.current?.play()
            .then(() => setIsPlaying(true))
            .catch(error => console.warn('Không thể phát lại sau khi tua:', error));
    };

    // 3. Cập nhật thời gian phát nhạc
    const handleTimeUpdate = () => {
        if (currentSong?.provider !== 'youtube' && audioRef.current) {
            const mediaTime = audioRef.current.currentTime;
            setCurrentTime(mediaTime);
            trackListenProgress(currentSong, mediaTime, audioRef.current.duration || duration);
        }
    };

    const handleLoadedMetadata = () => {
        if (currentSong?.provider !== 'youtube' && audioRef.current) {
            setDuration(audioRef.current.duration || 0);
            if (restoredTimeRef.current > 0) {
                audioRef.current.currentTime = Math.min(restoredTimeRef.current, audioRef.current.duration || restoredTimeRef.current);
                setCurrentTime(audioRef.current.currentTime);
                restoredTimeRef.current = 0;
            }
        }
    };

    const handleYouTubeReady = () => {
        if (restoredTimeRef.current > 0 && currentSong?.provider === 'youtube') {
            const resumeTime = restoredTimeRef.current;
            youtubePlayerRef.current?.seekTo?.(resumeTime, true);
            setCurrentTime(resumeTime);
            restoredTimeRef.current = 0;
        }
    };

    useEffect(() => {
        const handlePlayerShortcut = (event) => {
            const target = event.target;
            if (target instanceof Element && target.closest('input, textarea, select, button, a[href], [contenteditable="true"], [role="button"], [role="dialog"], [role="menu"]')) return;
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            if (!currentSong) return;

            if (event.code === 'Space') {
                event.preventDefault();
                handleTogglePlay();
            } else if (event.key === 'ArrowRight' && audioRef.current) {
                event.preventDefault();
                audioRef.current.currentTime = Math.min(audioRef.current.duration || Infinity, audioRef.current.currentTime + 5);
            } else if (event.key === 'ArrowLeft' && audioRef.current) {
                event.preventDefault();
                audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 5);
            } else if (event.key.toLowerCase() === 'n') {
                handleNext();
            } else if (event.key.toLowerCase() === 'b') {
                handlePrev();
            }
        };

        window.addEventListener('keydown', handlePlayerShortcut);
        return () => window.removeEventListener('keydown', handlePlayerShortcut);
    }, [currentSong, isPlaying, queue, isShuffle, history]);

    // 4. Hàm phát bài hát chính từ Search, Center (Album/Playlist), hoặc LoadingNext
    const handlePlaySong = async (song, sourceContext = 'direct', sourceList = [], sourceIndex = -1) => {
        if (!song) return;
        setIsBottomBarDismissed(false);
        const queueSelection = sourceContext === 'queue'
            ? selectQueueEntry(Array.isArray(sourceList) && sourceList.length ? sourceList : queue, song, sourceIndex)
            : null;
        const playlistEntries = sourceContext === 'album' || sourceContext === 'playlist'
            ? createPlaylistQueueEntries(sourceList, song, sourceIndex)
            : null;
        if (sourceContext !== 'queue') playbackQueueLimitRef.current = DEFAULT_PLAYBACK_QUEUE_LIMIT;
        if (playlistEntries) playbackQueueLimitRef.current = Math.max(AUTO_QUEUE_TARGET + 1, playlistEntries.length);
        else if (sourceContext === 'radio') playbackQueueLimitRef.current = Math.max(AUTO_QUEUE_TARGET + 1, (sourceList || []).length + 1);
        const selectedSong = queueSelection?.song || playlistEntries?.[0] || song;
        // Warm both the PlayerPage chunk and the selected track's high-resolution
        // cover as soon as playback starts, so opening the page is ready immediately.
        void preloadPlayerPage();
        void preparePlayerCover(selectedSong);
        listenProgressRef.current = { songId: song.id, listenedSeconds: 0, lastMediaTime: null, counted: false };
        if (isPersistedSong(song)) recordAndRefreshListeningHistory(song.id);

        if (sourceContext === 'album' || sourceContext === 'playlist') {
            const accessedItem = selectedItem;
            if (accessedItem?.id && accessedItem.type === sourceContext) {
                recordLibraryAccess(accessedItem.id, sourceContext)
                    .then(() => setLibraryRefreshKey(previous => previous + 1))
                    .catch(error => console.warn('Không thể cập nhật LibraryItem đã nghe:', error));
            }
        }

        const formattedSong = {
            ...selectedSong,
            coverImg: selectedSong.cover || selectedSong.coverImg,
            artist: selectedSong.artist || 'Chưa rõ nghệ sĩ'
        };
        if (sourceContext !== 'queue' && !playlistEntries) delete formattedSong.queueEntryId;
        restoredTimeRef.current = 0;

        const replacePlaybackQueue = entries => {
            const nextQueue = entries || [];
            queueRef.current = nextQueue;
            setQueue(nextQueue);
            if (isShuffle) {
                shuffleBagRef.current = createShuffleBag(nextQueue, formattedSong);
                shufflePlayedRef.current = [getQueueEntryKey(formattedSong)];
                setShuffleOrderKeys(shuffleBagRef.current);
                const activeIndex = getActiveQueueIndex(nextQueue, formattedSong);
                const activeKey = activeIndex >= 0 ? getQueueEntryKey(nextQueue[activeIndex]) : '';
                const sequence = [activeKey, ...shuffleBagRef.current].filter(Boolean);
                const sequenceKeys = new Set(sequence);
                setShuffleDisplayOrderKeys([...sequence, ...nextQueue.map(getQueueEntryKey).filter(key => !sequenceKeys.has(key))]);
            } else {
                setShuffleOrderKeys([]);
                setShuffleDisplayOrderKeys([]);
            }
        };

        // Keep the current randomized order when selecting an item from the queue.
        // A new shuffle path is only created when playback switches to another source.
        const keepShuffleSequence = isShuffle && sourceContext === 'queue';
        if (keepShuffleSequence) {
            const selectedQueueKey = getQueueEntryKey(formattedSong);
            shuffleBagRef.current = shuffleBagRef.current.filter(key => key !== selectedQueueKey);
            shufflePlayedRef.current = [...new Set([...shufflePlayedRef.current, selectedQueueKey])];
            shuffleFutureRef.current = [];
            setShuffleOrderKeys(previous => previous.filter(key => key !== selectedQueueKey));
        } else {
            shuffleBagRef.current = [];
            shufflePlayedRef.current = [];
            shuffleFutureRef.current = [];
        }

        if (currentSong && (currentSong.id !== formattedSong.id || currentSong.queueEntryId !== formattedSong.queueEntryId)) {
            setHistory(prevHistory => [...prevHistory, currentSong].slice(-MAX_PLAYBACK_HISTORY_SIZE));
        }
        setCurrentSong(formattedSong);
        setIsPlaying(true);
        setCurrentTime(0);
        setDuration(0);
        if (formattedSong.provider === 'youtube') {
            setIsRightSideBar(true);
        }
        setIsRightSideBar(true); // Tự động mở RightSideBar để xem thông tin và hàng đợi

        // A. Nếu phát từ Album hoặc Playlist: cập nhật hàng đợi theo danh sách của Album/Playlist đó
        if (sourceContext === 'album' || sourceContext === 'playlist') {
            replacePlaybackQueue(playlistEntries.map(s => ({
                ...s,
                coverImg: s.cover || s.coverImg,
                artist: s.artist || 'Chưa rõ nghệ sĩ'
            })));
        }

        // B. Nếu phát từ Search: bốc random các bài hát của cùng 1 nghệ sĩ để vào LoadingNext
        else if (sourceContext === 'search') {
            try {
                const randomSongs = await getRandomSongsByArtist(song.artist, song.id);
                const searchEntries = createQueueEntries([formattedSong, ...(randomSongs || []).filter(item => String(item.id) !== String(song.id))]);
                playbackQueueLimitRef.current = Math.max(AUTO_QUEUE_TARGET + 1, searchEntries.length);
                setCurrentSong(searchEntries[0]);
                replacePlaybackQueue(searchEntries);
            } catch (error) {
                console.error("Lỗi khi lấy bài hát cùng nghệ sĩ:", error);
                replacePlaybackQueue(createQueueEntries([formattedSong]));
            }
        }

        // C. Nếu phát từ LoadingNext (queue): xóa bài này khỏi queue
        else if (sourceContext === 'queue') {
            // Queue playback changes the current item, not the original queue order.
            if (!keepShuffleSequence) replacePlaybackQueue(queue);
        } else if (sourceContext === 'radio') {
            replacePlaybackQueue(createQueueEntries((sourceList || []).filter(item => item.id !== song.id).map(item => ({ ...item, coverImg: item.cover || item.coverImg }))));
        } else if (sourceContext === 'recommendation') {
            const recommendationId = String(formattedSong.id);
            markRecommendationUsed(recommendationId);
            const remainingRecommendations = recommendedSongsRef.current.filter(item => String(item.id) !== recommendationId);
            recommendedSongsRef.current = remainingRecommendations;
            setRecommendedSongs(remainingRecommendations);
            recommendationsExhaustedRef.current = false;
            const recommendationEntry = createQueueEntries([formattedSong])[0];
            setCurrentSong(recommendationEntry);
            replacePlaybackQueue([recommendationEntry]);
        } else if (sourceContext !== 'queue') {
            const directEntry = createQueueEntries([formattedSong])[0];
            setCurrentSong(directEntry);
            replacePlaybackQueue([directEntry]);
        }
    };

    const handleStartRadio = async (song) => {
        try {
            const radioSongs = await getSongRadio(song.id);
            playbackQueueLimitRef.current = Math.max(AUTO_QUEUE_TARGET + 1, (radioSongs || []).length + 1);
            await handlePlaySong(song, 'radio', radioSongs);
            showToast('Đã tạo radio dựa trên bài hát này');
        } catch (error) {
            showToast(error.response?.data?.message || 'Không thể tạo radio lúc này', 'error');
        }
    };

    const handleAppendToQueue = useCallback((songs = [], { silent = false } = {}) => {
        const queuedIds = new Set(queueRef.current.map(song => String(song?.id || '')));
        const formattedSongs = songs.filter(song => {
            const id = String(song?.id || '');
            if (!id || queuedIds.has(id)) return false;
            queuedIds.add(id);
            return true;
        }).map(song => ({
            ...song,
            coverImg: song.cover || song.coverImg,
            artist: song.artist || 'Chưa rõ nghệ sĩ'
        }));

        if (formattedSongs.length > 0) {
            const entries = createQueueEntries(formattedSongs);
            const activeSong = currentSongRef.current;
            const missingActiveSong = !silent && activeSong?.id && !queueRef.current.some(item => String(item.id) === String(activeSong.id));
            const baseQueue = missingActiveSong ? [...createQueueEntries([activeSong]), ...queueRef.current] : queueRef.current;
            const configuredLimit = Math.max(AUTO_QUEUE_TARGET + 1, playbackQueueLimitRef.current || DEFAULT_PLAYBACK_QUEUE_LIMIT);
            const nextUntrimmedQueue = [...baseQueue, ...entries];
            const queueLimit = silent ? configuredLimit : Math.min(DEFAULT_PLAYBACK_QUEUE_LIMIT, Math.max(configuredLimit, nextUntrimmedQueue.length));
            playbackQueueLimitRef.current = queueLimit;
            const overflowCount = Math.max(0, nextUntrimmedQueue.length - queueLimit);
            const trimmedEntries = nextUntrimmedQueue.slice(0, overflowCount);
            const nextQueue = nextUntrimmedQueue.slice(overflowCount);
            const trimmedKeys = new Set(trimmedEntries.map(getQueueEntryKey));
            queueRef.current = nextQueue;
            setQueue(nextQueue);
            const addedIds = new Set(entries.map(entry => String(entry.id)));
            const remainingRecommendations = recommendedSongsRef.current.filter(song => !addedIds.has(String(song.id)));
            if (remainingRecommendations.length !== recommendedSongsRef.current.length) {
                recommendedSongsRef.current = remainingRecommendations;
                recommendationsExhaustedRef.current = false;
                setRecommendedSongs(remainingRecommendations);
            }
            shuffleBagRef.current = shuffleBagRef.current.filter(key => !trimmedKeys.has(key));
            shufflePlayedRef.current = shufflePlayedRef.current.filter(key => !trimmedKeys.has(key));
            shuffleFutureRef.current = shuffleFutureRef.current.filter(key => !trimmedKeys.has(key));
            if (isShuffle) {
                const retainedKeys = new Set(nextQueue.map(getQueueEntryKey));
                const addedEntries = entries.filter(entry => retainedKeys.has(getQueueEntryKey(entry)));
                const addedKeys = createShuffleBag(addedEntries, null);
                shuffleBagRef.current.push(...addedKeys);
                setShuffleOrderKeys(previous => [...previous.filter(key => !trimmedKeys.has(key)), ...addedKeys]);
                setShuffleDisplayOrderKeys(previous => [...previous.filter(key => !trimmedKeys.has(key)), ...addedKeys]);
            } else {
                setShuffleOrderKeys(previous => previous.filter(key => !trimmedKeys.has(key)));
                setShuffleDisplayOrderKeys(previous => previous.filter(key => !trimmedKeys.has(key)));
            }
            if (!silent) showToast(overflowCount > 0
                ? `Đã thêm bài hát; bỏ ${overflowCount} bài đầu để giữ giới hạn danh sách phát`
                : "Đã thêm vào cuối danh sách phát thành công");
        } else {
            if (!silent) showToast(songs.length ? "Bài hát đã có trong danh sách phát" : "Danh sách hiện tại không có bài hát", "info");
        }
    }, [isShuffle, showToast]);

    useEffect(() => {
        if (!userId || !currentSong?.id) return;
        const activeIndex = getActiveQueueIndex(queue, currentSong);
        const upcomingCount = activeIndex < 0 ? queue.length : queue.length - activeIndex - 1;
        if (upcomingCount >= AUTO_QUEUE_TARGET) return;

        const queuedIds = new Set(queue.map(item => String(item?.id || '')));
        const candidate = recommendedSongs.find(item => {
            const id = String(item?.id || '');
            return id && id !== String(currentSong.id) && !queuedIds.has(id) && !usedRecommendationIdsRef.current.has(id);
        });
        if (candidate) {
            handleAppendToQueue([candidate], { silent: true });
        } else if (!recommendationsLoadingRef.current && !recommendationsExhaustedRef.current) {
            void loadMoreRecommendations();
        }
    }, [userId, currentSong, queue, recommendedSongs, handleAppendToQueue, loadMoreRecommendations]);

    const handleUpdateLibraryItem = async (item, payload) => {
        try {
            const updated = await updateLibraryItem(item.id, item.type, payload);
            setSelectedItem(previous => previous && previous.id === item.id
                ? { ...previous, ...updated, type: item.type }
                : previous);
            setLibraryRefreshKey(previous => previous + 1);
            setCenterRefreshKey(previous => previous + 1);
            showToast("Đã cập nhật thành công");
            return true;
        } catch (error) {
            showToast("Không thể cập nhật mục này", "error");
            return false;
        }
    };

    const handleDeleteLibraryItem = async (item) => {
        try {
            await deleteLibraryItem(item.id, item.type);
            setSelectedItem(null);
            setLibraryRefreshKey(previous => previous + 1);
            setCenterRefreshKey(previous => previous + 1);
            showToast(`Đã xóa ${item.type === "album" ? "Album" : "Playlist"}`);
            return true;
        } catch (error) {
            showToast("Không thể xóa mục này", "error");
            return false;
        }
    };

    const handleRemoveFromLibrary = async (item) => {
        try {
            await removeFromLibrary(item.id, item.type);
            if (selectedItem?.id === item.id && selectedItem?.type === item.type) setSelectedItem(null);
            setLibraryRefreshKey(previous => previous + 1);
            setCenterRefreshKey(previous => previous + 1);
            showToast('Đã xóa khỏi thư viện hiển thị');
            return true;
        } catch (error) {
            showToast('Không thể xóa mục khỏi thư viện', 'error');
            return false;
        }
    };

    const handlePlaylistCreated = (playlist) => {
        setSelectedItem({
            ...playlist,
            type: 'playlist',
            owner: playlist.owner || 'Bạn',
            trackCount: playlist.trackCount ?? playlist.songs?.length ?? 0,
            songs: playlist.songs || []
        });
        setLibraryRefreshKey(previous => previous + 1);
        setCenterRefreshKey(previous => previous + 1);
        showToast(playlist.alreadyImported ? 'Playlist YouTube này đã có trong thư viện' : playlist.sourceProvider === 'youtube' ? 'Đã nhập playlist YouTube vào thư viện' : 'Đã tạo playlist mới');
    };

    const handleRemoveSongFromPlaylist = async (song) => {
        if (!selectedItem || selectedItem.type !== "playlist") return;
        try {
            await removeSongFromPlaylist(selectedItem.id, song.id);
            setLibraryRefreshKey(previous => previous + 1);
            setCenterRefreshKey(previous => previous + 1);
        } catch (error) {
            showToast("Không thể xóa bài hát khỏi playlist", "error");
        }
    };

    const handleToggleShuffle = () => {
        const nextShuffleState = !isShuffle;
        shuffleBagRef.current = nextShuffleState ? createShuffleBag(queue, currentSong) : [];
        const currentQueueIndex = getActiveQueueIndex(queue, currentSong);
        const currentKey = currentQueueIndex >= 0 ? getQueueEntryKey(queue[currentQueueIndex]) : '';
        shufflePlayedRef.current = nextShuffleState && currentQueueIndex >= 0
            ? [currentKey]
            : [];
        shuffleFutureRef.current = [];
        setShuffleOrderKeys(nextShuffleState ? [...shuffleBagRef.current] : []);
        if (nextShuffleState) {
            const sequence = [currentKey, ...shuffleBagRef.current].filter(Boolean);
            const sequenceKeys = new Set(sequence);
            setShuffleDisplayOrderKeys([...sequence, ...queue.map(getQueueEntryKey).filter(key => !sequenceKeys.has(key))]);
        } else {
            setShuffleDisplayOrderKeys([]);
        }
        setIsShuffle(nextShuffleState);
    };

    // 5. Bài tiếp theo
    const handleNext = () => {
        setIsBottomBarDismissed(false);
        const currentQueueIndex = getActiveQueueIndex(queue, currentSong);
        if (queue.length === 0 || (currentQueueIndex >= 0 && queue.length === 1)) return;

        // Stop the active YouTube video before changing state so it cannot keep
        // playing while the iframe loads the next queue entry.
        if (currentSong?.provider === 'youtube') {
            youtubePlayerRef.current?.pauseVideo?.();
        }

        let nextSong;
        if (isShuffle) {
            const futureResult = takeShuffleFutureEntry(queue, currentSong, shuffleFutureRef.current);
            shuffleFutureRef.current = futureResult.future;
            if (futureResult.song) {
                nextSong = futureResult.song;
                setShuffleOrderKeys([...futureResult.future].reverse().concat(shuffleBagRef.current));
            } else {
                const result = takeShuffleEntry(queue, currentSong, shuffleBagRef.current, shufflePlayedRef.current);
                shuffleBagRef.current = result.bag;
                shufflePlayedRef.current = result.played;
                nextSong = result.song;
                setShuffleOrderKeys([...result.bag]);
            }
        }

        if (!nextSong) {
            const nextIndex = currentQueueIndex >= 0
                ? (currentQueueIndex + 1) % queue.length
                : 0;
            nextSong = queue[nextIndex];
        }
        listenProgressRef.current = { songId: nextSong.id, listenedSeconds: 0, lastMediaTime: null, counted: false };
        if (isPersistedSong(nextSong)) recordAndRefreshListeningHistory(nextSong.id);

        if (currentSong) {
            setHistory(prevHistory => [...prevHistory, currentSong].slice(-MAX_PLAYBACK_HISTORY_SIZE));
        }
        setCurrentSong(nextSong);
        setIsPlaying(true);
    };

    // 6. Bài trước đó
    const handlePrev = () => {
        setIsBottomBarDismissed(false);
        const returnToPreviousSong = () => {
            const previousSong = history[history.length - 1];
            if (isShuffle && currentSong) {
                shuffleFutureRef.current.push(getQueueEntryKey(currentSong));
            }
            listenProgressRef.current = { songId: previousSong.id, listenedSeconds: 0, lastMediaTime: null, counted: false };
            if (isPersistedSong(previousSong)) recordAndRefreshListeningHistory(previousSong.id);
            setHistory(items => items.slice(0, -1));
            setCurrentSong(previousSong);
            setIsPlaying(true);
        };

        if (currentSong?.provider === 'youtube') {
            if (history.length === 0) {
                youtubePlayerRef.current?.seekTo?.(0, true);
                return;
            }
            returnToPreviousSong();
            return;
        }
        if (history.length === 0 && audioRef.current && audioRef.current.currentTime > 3) {
            audioRef.current.currentTime = 0;
            return;
        } else if (history.length > 0) {
            returnToPreviousSong();
            return;
        } else {
            // Replay bài hiện tại nếu không có lịch sử
            if (audioRef.current) {
                audioRef.current.currentTime = 0;
            }
        }
    };

    // 7. Xử lý khi bài hát kết thúc
    const hasUpcomingQueueSongs = () => {
        if (!queue.length) return false;
        const activeIndex = getActiveQueueIndex(queue, currentSong);
        if (activeIndex < 0) return true;
        if (!isShuffle) return activeIndex < queue.length - 1;

        const pendingKeys = new Set([...shuffleFutureRef.current, ...shuffleBagRef.current]);
        const playedKeys = new Set(shufflePlayedRef.current);
        return queue.some((song, index) => {
            if (index === activeIndex) return false;
            const key = getQueueEntryKey(song);
            return pendingKeys.has(key) || !playedKeys.has(key);
        });
    };

    const getPendingQueueSongIds = () => {
        if (isShuffle) {
            const pendingKeys = new Set([...shuffleFutureRef.current, ...shuffleBagRef.current]);
            return queue.filter(song => pendingKeys.has(getQueueEntryKey(song))).map(song => String(song?.id || ''));
        }
        const activeIndex = getActiveQueueIndex(queue, currentSong);
        return (activeIndex < 0 ? queue : queue.slice(activeIndex + 1)).map(song => String(song?.id || ''));
    };

    const playNextRecommendedSong = async () => {
        const currentId = currentSong?.id == null ? '' : String(currentSong.id);
        const pendingIds = new Set(getPendingQueueSongIds());
        const canPlay = song => {
            const id = String(song?.id || '');
            return id && id !== currentId && !pendingIds.has(id) && !usedRecommendationIdsRef.current.has(id);
        };
        let nextSong = recommendedSongs.find(canPlay);
        if (!nextSong) {
            const addedSongs = await loadMoreRecommendations();
            nextSong = addedSongs.find(canPlay);
        }
        if (!nextSong) return false;
        void handlePlaySong(nextSong, 'recommendation');
        return true;
    };

    const handleSongEnded = async () => {
        if (isRepeat) {
            if (currentSong?.provider === 'youtube') {
                youtubePlayerRef.current?.seekTo?.(0, true);
                youtubePlayerRef.current?.playVideo?.();
                return;
            }
            if (audioRef.current) {
                audioRef.current.currentTime = 0;
                audioRef.current.play();
            }
        } else if (hasUpcomingQueueSongs()) {
            handleNext();
        } else if (!(await playNextRecommendedSong())) {
            setIsPlaying(false);
        }
    };

    const handleAudioError = (event) => {
        if (!currentSong?.id || currentSong.provider === 'youtube' || event.currentTarget?.networkState === 0) return;
        const now = Date.now();
        const lastReportedAt = playbackFailureTimesRef.current.get(currentSong.id) || 0;
        if (now - lastReportedAt < 60_000) return;
        playbackFailureTimesRef.current.set(currentSong.id, now);
        if (playbackFailureTimesRef.current.size > 100) {
            const oldestSongId = playbackFailureTimesRef.current.keys().next().value;
            playbackFailureTimesRef.current.delete(oldestSongId);
        }
        recordPlaybackFailure(currentSong.id, event.currentTarget?.error?.code || 'media_error').catch(() => {});
    };

    // 8. Xử lý nút Star (yêu thích bài hát)
    const handleToggleLike = (songOrId) => {
        const songId = typeof songOrId === 'object' ? songOrId?.id : songOrId;
        if (!songId || String(songId).startsWith('youtube:')) return;
        const normalizedSongId = String(songId);
        if (pendingFavoriteIdsRef.current.has(normalizedSongId)) return;

        const shouldLike = !optimisticLikedSongIds.some(id => String(id) === normalizedSongId);
        const likedSong = typeof songOrId === 'object' ? songOrId : [currentSong, ...queueRef.current, ...recommendedSongsRef.current].find(song => String(song?.id) === normalizedSongId);
        const favoritePlaylistId = selectedItem?.title === 'Yêu thích' ? selectedItem.id : null;
        const previousChange = favoritePlaylistId ? selectedItem.favoriteChanges?.[normalizedSongId] : undefined;
        const updateFavoriteChange = (liked, song = likedSong) => {
            if (!favoritePlaylistId) return;
            setSelectedItem(previous => {
                if (previous?.id !== favoritePlaylistId || previous.title !== 'Yêu thích') return previous;
                return { ...previous, favoriteChanges: { ...previous.favoriteChanges, [normalizedSongId]: { liked, song } } };
            });
        };
        pendingFavoriteIdsRef.current.add(normalizedSongId);
        updateFavoriteChange(shouldLike);
        setFavoriteCount(optimisticLikedSongIds.length + (shouldLike ? 1 : -1));
        const commitLike = isLiked => {
            const nextIds = likedSongIdsRef.current.filter(id => String(id) !== normalizedSongId);
            if (isLiked) nextIds.push(normalizedSongId);
            likedSongIdsRef.current = nextIds;
            setLikedSongIds(nextIds);
            setFavoriteCount(nextIds.length);
            updateFavoriteChange(isLiked);
        };

        startTransition(async () => {
            updateOptimisticLike({ id: normalizedSongId, liked: shouldLike });
            try {
                const result = await toggleLikeSongApi(normalizedSongId);
                const confirmedLike = typeof result?.isLiked === 'boolean' ? result.isLiked : shouldLike;
                startTransition(() => commitLike(confirmedLike));
                showToast(confirmedLike ? "Đã thêm vào danh sách yêu thích" : "Đã bỏ khỏi danh sách yêu thích");
            } catch (error) {
                console.error("Lỗi khi cập nhật yêu thích:", error);
                try {
                    const serverIds = (await getLikedSongIdsApi({ throwOnError: true })).map(String);
                    if (serverIds.includes(normalizedSongId) === shouldLike) {
                        startTransition(() => commitLike(shouldLike));
                        showToast(shouldLike ? "Đã thêm vào danh sách yêu thích" : "Đã bỏ khỏi danh sách yêu thích");
                        return;
                    }
                } catch (refreshError) {
                    console.warn('Không thể xác nhận trạng thái yêu thích sau lỗi cập nhật:', refreshError);
                }
                if (favoritePlaylistId) {
                    setSelectedItem(previous => {
                        if (previous?.id !== favoritePlaylistId || previous.title !== 'Yêu thích') return previous;
                        const favoriteChanges = { ...previous.favoriteChanges };
                        if (previousChange) favoriteChanges[normalizedSongId] = previousChange;
                        else delete favoriteChanges[normalizedSongId];
                        return { ...previous, favoriteChanges };
                    });
                }
                setFavoriteCount(likedSongIdsRef.current.length);
                showToast(error?.message || "Không thể cập nhật danh sách yêu thích", "error");
            } finally {
                pendingFavoriteIdsRef.current.delete(normalizedSongId);
            }
        });
    };

    const handleToggleRightSideBar = () => {
        if (isPlayerScreenOpen) {
            setIsRightSideBar(true);
            setPlayerCloseSignal(previous => previous + 1);
            return;
        }
        setIsRightSideBar(prev => !prev);
    };

    const handleMobileSectionChange = section => {
        if (section === 'search' && mobileSection !== 'search') {
            setMobileSearchReturn({
                section: isProfilePage ? 'discover' : mobileSection,
                selectedItem,
                isExplore,
                isAdminOpen,
                pathname: location.pathname,
                search: location.search,
            });
        } else if (section !== 'search') {
            setMobileSearchReturn(null);
        }

        if (isProfilePage && section !== 'search') navigate('/');
        if (section === 'search') {
            // Keep the current center state mounted so Search can return to it instantly.
        } else if (section === 'discover') {
            if (mobileSection !== 'discover' || selectedItem || isAdminOpen) {
                setCenterHistory(previous => [...previous, { selectedItem, isExplore, isAdminOpen }]);
            }
            setSelectedItem(null);
            setIsExplore(true);
            setIsAdminOpen(false);
        } else {
            setSelectedItem(null);
            setIsExplore(false);
            setIsAdminOpen(false);
        }
        setMobileSection(section);
    };

    const handleOpenUpload = () => {
        if (isMobileViewport) {
            if (isProfilePage) setUploadReturnLocation({ pathname: location.pathname, search: location.search, state: location.state });
            handleMobileSectionChange('upload');
        }
        else setIsUploadPopupOpen(true);
    };

    const handleCreatorContentChanged = () => setCreatorContentRefreshKey(previous => previous + 1);

    const handleOpenCreatorStats = () => {
        setCenterHistory(previous => [...previous, { selectedItem, isExplore, isAdminOpen, mobileSection }]);
        setSelectedItem(null);
        setIsExplore(false);
        setIsAdminOpen(false);
        setMobileSection('creator-stats');
    };

    const handleMobileSearchBack = () => {
        const previous = mobileSearchReturn;
        if (!previous) {
            setMobileSection('discover');
            setSelectedItem(null);
            setIsExplore(true);
            setIsAdminOpen(false);
            return;
        }

        setMobileSection(previous.section);
        setSelectedItem(previous.selectedItem);
        setIsExplore(previous.isExplore);
        setIsAdminOpen(previous.isAdminOpen);
        setMobileSearchReturn(null);
        const previousUrl = `${previous.pathname || '/'}${previous.search || ''}`;
        const currentUrl = `${location.pathname}${location.search}`;
        if (previousUrl !== currentUrl) navigate(previousUrl);
    };

    const navigateCenterToItem = (item) => {
        setMobileSearchReturn(null);
        setMobileSection('discover');
        if (isProfilePage) navigate('/');
        setCenterHistory(previous => [...previous, { selectedItem, isExplore, isAdminOpen }]);
        setSelectedItem(item);
        setIsExplore(false);
        setIsAdminOpen(false);
    };

    const openUserProfile = (user) => {
        setMobileSearchReturn(null);
        if (isMobileViewport) setMobileSection('discover');
        navigate(user?.id ? `/profile/${encodeURIComponent(user.id)}` : '/profile', {
            state: {
                profileReturnState: {
                    section: mobileSection,
                    selectedItem,
                    isExplore,
                    isAdminOpen,
                },
            },
        });
    };

    const handleCenterBack = () => {
        if (isPlayerScreenOpen) {
            setIsPlayerScreenOpen(false);
            setIsPlayerDragPreview(false);
            setIsMobilePlayerDragging(false);
            setIsPlayerPageDragOpened(false);
            window.clearTimeout(playerDragResetTimerRef.current);
            document.documentElement.style.removeProperty('--mobile-player-reveal-top');
            document.documentElement.style.removeProperty('--mobile-player-drag-progress');
            return;
        }
        if (isProfilePage) {
            const previous = location.state?.profileReturnState;
            if (previous) {
                setMobileSection(previous.section || 'discover');
                setSelectedItem(previous.selectedItem ?? null);
                setIsExplore(previous.isExplore ?? true);
                setIsAdminOpen(previous.isAdminOpen ?? false);
            } else {
                setMobileSection('discover');
                setSelectedItem(null);
                setIsExplore(true);
                setIsAdminOpen(false);
            }
            navigate('/');
            return;
        }
        if (isMobileViewport && mobileSection === 'creator-stats') {
            setCenterHistory(previous => {
                if (!previous.length) {
                    setMobileSection('account');
                    setSelectedItem(null);
                    setIsExplore(false);
                    setIsAdminOpen(false);
                    return previous;
                }
                const next = [...previous];
                const prior = next.pop();
                setSelectedItem(prior.selectedItem ?? null);
                setIsExplore(prior.isExplore ?? false);
                setIsAdminOpen(prior.isAdminOpen ?? false);
                setMobileSection(prior.mobileSection || 'account');
                return next;
            });
            return;
        }
        if (isMobileViewport && mobileSection === 'upload') {
            if (uploadReturnLocation) {
                const previous = uploadReturnLocation;
                setUploadReturnLocation(null);
                setMobileSection('discover');
                navigate(`${previous.pathname}${previous.search || ''}`, { state: previous.state });
                return;
            }
            setMobileSection('account');
            setSelectedItem(null);
            setIsExplore(false);
            setIsAdminOpen(false);
            return;
        }
        if (isMobileViewport && mobileSection !== 'discover') {
            setMobileSection('discover');
            setIsExplore(true);
            setSelectedItem(null);
            setIsAdminOpen(false);
            return;
        }
        setCenterHistory(previous => {
            if (!previous.length) return previous;
            const next = [...previous];
            const prior = next.pop();
            setSelectedItem(prior.selectedItem);
            setIsExplore(prior.isExplore);
            setIsAdminOpen(prior.isAdminOpen);
            if (prior.mobileSection) setMobileSection(prior.mobileSection);
            return next;
        });
    };

    const handleOpenPlayerScreen = async () => {
        if (playerOpenRequestRef.current || isPlayerScreenOpen) return;
        playerOpenRequestRef.current = true;
        void preloadPlayerPage();
        try {
            let latestSong = playbackSnapshotRef.current?.currentSong || currentSong;
            let selectedCover = await preparePlayerCover(latestSong);
            const activeSong = playbackSnapshotRef.current?.currentSong || currentSong;
            if (activeSong?.id !== latestSong?.id) {
                latestSong = activeSong;
                selectedCover = await preparePlayerCover(latestSong);
            }
            setPlayerPageCover({ songId: latestSong?.id, cover: selectedCover });
            if (!isMobileViewport || isProfilePage) setMobileSection('discover');
            if (isProfilePage) navigate('/');
            setIsPlayerScreenOpen(true);
        } finally {
            playerOpenRequestRef.current = false;
        }
    };

    const handleMobilePlayerDragStart = ({ barTop }) => {
        window.clearTimeout(playerDragResetTimerRef.current);
        playerDragBarTopRef.current = barTop;
        document.documentElement.style.setProperty('--mobile-player-reveal-top', `${barTop}px`);
        document.documentElement.style.setProperty('--mobile-player-drag-progress', '0');
        setIsPlayerPageDragOpened(true);
        setIsMobilePlayerDragging(true);
        setIsPlayerDragPreview(true);
    };

    const handleMobilePlayerDragProgress = ({ top, progress }) => {
        document.documentElement.style.setProperty('--mobile-player-reveal-top', `${Math.max(0, top)}px`);
        document.documentElement.style.setProperty('--mobile-player-drag-progress', `${Math.max(0, Math.min(1, progress))}`);
    };

    const handleMobilePlayerDragEnd = shouldOpen => {
        setIsMobilePlayerDragging(false);
        if (shouldOpen) {
            document.documentElement.style.setProperty('--mobile-player-reveal-top', '0px');
            document.documentElement.style.setProperty('--mobile-player-drag-progress', '1');
            setIsPlayerPageDragOpened(true);
            void handleOpenPlayerScreen();
            playerDragResetTimerRef.current = window.setTimeout(() => {
                setIsPlayerDragPreview(false);
                playerDragResetTimerRef.current = null;
                document.documentElement.style.removeProperty('--mobile-player-reveal-top');
                document.documentElement.style.removeProperty('--mobile-player-drag-progress');
            }, 280);
            return;
        }

        document.documentElement.style.setProperty('--mobile-player-reveal-top', `${playerDragBarTopRef.current}px`);
        document.documentElement.style.setProperty('--mobile-player-drag-progress', '0');
        playerDragResetTimerRef.current = window.setTimeout(() => {
            setIsPlayerDragPreview(false);
            setIsPlayerPageDragOpened(false);
            playerDragResetTimerRef.current = null;
            document.documentElement.style.removeProperty('--mobile-player-reveal-top');
            document.documentElement.style.removeProperty('--mobile-player-drag-progress');
        }, 280);
    };

    const handleSeek = (nextTime) => {
        const safeTime = Math.max(0, Math.min(Number(nextTime) || 0, duration || Number(nextTime) || 0));
        setCurrentTime(safeTime);
        if (currentSong?.provider === 'youtube') {
            youtubePlayerRef.current?.seekTo?.(safeTime, true);
        } else if (audioRef.current) {
            audioRef.current.currentTime = safeTime;
        }
    };

    const isCurrentSongLiked = Boolean(currentSong && optimisticLikedSongIds.some(id => String(id) === String(currentSong.id)));
    const handleRemoveQueueSong = song => {
        const removedKey = getQueueEntryKey(song);
        const nextQueue = queueRef.current.filter(item => getQueueEntryKey(item) !== removedKey);
        queueRef.current = nextQueue;
        setQueue(nextQueue);
        shuffleBagRef.current = shuffleBagRef.current.filter(key => key !== removedKey);
        shufflePlayedRef.current = shufflePlayedRef.current.filter(key => key !== removedKey);
        shuffleFutureRef.current = shuffleFutureRef.current.filter(key => key !== removedKey);
        setShuffleOrderKeys(previous => previous.filter(key => key !== removedKey));
        setShuffleDisplayOrderKeys(previous => previous.filter(key => key !== removedKey));
    };
    const handleReorderQueue = reorderedQueue => {
        queueRef.current = reorderedQueue;
        setQueue(reorderedQueue);
        if (isShuffle) {
            const currentIndex = getActiveQueueIndex(reorderedQueue, currentSong);
            const currentKey = currentIndex >= 0 ? getQueueEntryKey(reorderedQueue[currentIndex]) : '';
            const order = reorderedQueue.map(getQueueEntryKey).filter(key => key !== currentKey);
            shuffleBagRef.current = order;
            setShuffleOrderKeys(order);
            setShuffleDisplayOrderKeys(reorderedQueue.map(getQueueEntryKey));
        }
    };
    const rightSideBar = !isMobileViewport && (
        <Suspense fallback={null}>
        <RightSideBar
            isOpen={isRightSideBar}
            currSong={currentSong}
            queue={displayedQueue}
            recommendedSongs={recommendedSongs}
            recommendationsLoading={recommendationsLoading}
            onPlaySong={(song, source = 'queue', sourceList = [], sourceIndex = -1) => handlePlaySong(song, source === 'recommendation' ? 'recommendation' : 'queue', sourceList, sourceIndex)}
            onAppendToQueue={handleAppendToQueue}
            onReorderQueue={handleReorderQueue}
            onRemoveFromQueue={handleRemoveQueueSong}
            onToggleLike={handleToggleLike}
            likedSongIds={optimisticLikedSongIds}
            youtubePlayerRef={youtubePlayerRef}
            isPlaying={isPlaying}
            onPausePlayback={handleTogglePlay}
            playerVolume={playerVolume}
            onYouTubePlayingChange={playing => { if (currentSong?.provider === 'youtube') setIsPlaying(playing); }}
            onYouTubeEnded={() => { if (currentSong?.provider === 'youtube') handleSongEnded(); }}
            onYouTubeDuration={seconds => { if (currentSong?.provider === 'youtube') setDuration(seconds); }}
            onYouTubeError={() => showToast('Video YouTube này không thể phát trong trình phát nhúng.', 'error')}
            onYouTubeReady={handleYouTubeReady}
            userId={userId}
            onActionComplete={showToast}
        />
        </Suspense>
    );

    return (
        <div className={styles['home-container']}>
            {toast && <Suspense fallback={null}><Toast toast={toast} onClose={clearToast} /></Suspense>}
            {(!isMobileViewport || (!isPlayerScreenOpen && !isCreatePlaylistOpen)) && <NavBar
                onToggleLibrary={() => handleMobileSectionChange('library')}
                isLibraryOpen={mobileSection === 'library'}
                mobileSection={mobileSection}
                mobileSearchReturn={mobileSearchReturn}
                isProfilePage={isProfilePage}
                isMobileViewport={isMobileViewport}
                isPlayerScreenOpen={isPlayerScreenOpen}
                onSearch={() => handleMobileSectionChange('search')}
                onSearchBack={handleMobileSearchBack}
                onNotifications={() => handleMobileSectionChange('notifications')}
                onAccount={() => handleMobileSectionChange('account')}
                showLibrary
                onSelectLibraryItem={navigateCenterToItem}
                onPlaySong={(song) => handlePlaySong(song, 'search')}
                onSelectArtist={navigateCenterToItem}
                onSelectUser={openUserProfile}
                onProfile={openUserProfile}
                onExplore={() => handleMobileSectionChange('discover')}
                onCenterBack={handleCenterBack}
                canGoCenterBack={isProfilePage || centerHistory.length > 0 || (isMobileViewport && mobileSection !== 'discover')}
                userRole={userRole}
                userAvatar={userAvatar}
                isUploadOpen={isUploadPopupOpen}
                onUploadOpenChange={setIsUploadPopupOpen}
                onUploadComplete={handleCreatorContentChanged}
                onAdmin={['moderator', 'admin', 'super_admin'].includes(userRole) ? () => { if (isProfilePage) navigate('/'); setCenterHistory(previous => [...previous, { selectedItem, isExplore, isAdminOpen, mobileSection }]); setMobileSection('discover'); setIsAdminOpen(true); setIsExplore(false); setSelectedItem(null); } : null}
                adminLabel={userRole === 'moderator' ? 'Kiểm duyệt' : 'Quản trị'}
            />}

            {isProfilePage ? (
                <div className={styles['profile-page-shell']}>
                    {isMobileViewport && !isProfileEditOpen && <MobileBackButton floating onClick={mobileSection === 'search' ? handleMobileSearchBack : handleCenterBack} />}
                    <div className={`${styles['mobile-profile-retained']} ${isMobileViewport && mobileSection === 'search' ? styles['mobile-profile-retained-hidden'] : ''}`}>
                        <Suspense fallback={null}><UserInfoPage
                            profileUserId={profileUserId}
                            onSelectLibraryItem={navigateCenterToItem}
                            onPlaySong={(song, context) => handlePlaySong(song, context)}
                            onToggleLike={handleToggleLike}
                            likedSongIds={optimisticLikedSongIds}
                            listeningHistoryVersion={listeningHistoryVersion}
                            refreshKey={centerRefreshKey}
                            onAvatarChange={setUserAvatar}
                            onUpload={handleOpenUpload}
                            onActionComplete={showToast}
                            onContentChanged={handleCreatorContentChanged}
                            contentRefreshKey={creatorContentRefreshKey}
                            isMobilePage={isMobileViewport}
                            onEditStateChange={setIsProfileEditOpen}
                        /></Suspense>
                        {rightSideBar}
                    </div>
                    {isMobileViewport && mobileSection === 'search' && (
                        <section className={styles['mobile-profile-search']} aria-labelledby="mobile-profile-search-title">
                            <h1 id="mobile-profile-search-title">Tìm kiếm</h1>
                            <SearchBar
                                isPage
                                onSelectLibraryItem={navigateCenterToItem}
                                onPlaySong={song => handlePlaySong(song, 'search')}
                                onSelectArtist={navigateCenterToItem}
                                onSelectUser={openUserProfile}
                            />
                        </section>
                    )}
                </div>
            ) : <div className={styles['body-container']}>
                {!isMobileViewport && <div className={styles['library-slot']}>
                <LeftSideBar
                    selectedItem={selectedItem}
                    onSelectItem={navigateCenterToItem}
                    sharedTarget={sharedTarget}
                    refreshKey={libraryRefreshKey}
                    onPlaylistCreated={handlePlaylistCreated}
                    onActionComplete={showToast}
                    onRemoveFromLibrary={handleRemoveFromLibrary}
                    onUpdateLibraryItem={handleUpdateLibraryItem}
                    onDeleteLibraryItem={handleDeleteLibraryItem}
                    favoriteCount={favoriteCount}
                    onCreatePlaylistOpenChange={setIsCreatePlaylistOpen}
                />
                </div>}

                <div className={styles['center-column']}>
                    <Center
                        className={styles['center-container']}
                        selectedItem={selectedItem}
                        onPlaySong={handlePlaySong}
                        onToggleLike={handleToggleLike}
                        likedSongIds={optimisticLikedSongIds}
                        onStartRadio={handleStartRadio}
                        currentSong={currentSong}
                        isPlaying={isPlaying}
                        onTogglePlay={handleTogglePlay}
                        onAppendToQueue={handleAppendToQueue}
                        onUpdate={handleUpdateLibraryItem}
                        onDelete={handleDeleteLibraryItem}
                        onRemoveFromPlaylist={handleRemoveSongFromPlaylist}
                        onActionComplete={showToast}
                        refreshKey={centerRefreshKey}
                        libraryRefreshKey={libraryRefreshKey}
                        isMobileViewport={isMobileViewport}
                        onCreatePlaylistOpenChange={setIsCreatePlaylistOpen}
                        isExplore={isExplore && !selectedItem}
                        userAvatar={userAvatar}
                        onModeration={userRole === 'moderator' ? () => { setCenterHistory(previous => [...previous, { selectedItem, isExplore, isAdminOpen, mobileSection }]); setMobileSection('discover'); setIsAdminOpen(true); setIsExplore(false); setSelectedItem(null); } : undefined}
                        onUpload={handleOpenUpload}
                        onUploadComplete={handleCreatorContentChanged}
                        onContentChanged={handleCreatorContentChanged}
                        contentRefreshKey={creatorContentRefreshKey}
                        mobileSection={isMobileViewport ? mobileSection : 'discover'}
                        mobileSearchReturn={mobileSearchReturn}
                        mobilePlayerPage={isMobileViewport && (isPlayerScreenOpen || isPlayerDragPreview) ? (
                            <Suspense fallback={null}><PlayerPage
                                currentSong={currentSong}
                                preparedCover={playerPageCover?.songId === currentSong?.id ? playerPageCover.cover : null}
                                preparedCoverReady={playerPageCover?.songId === currentSong?.id}
                                isPlaying={isPlaying}
                                queue={displayedQueue}
                                recommendedSongs={recommendedSongs}
                                recommendationsLoading={recommendationsLoading}
                                currentTime={currentTime}
                                duration={duration}
                                isShuffle={isShuffle}
                                isRepeat={isRepeat}
                                closeSignal={playerCloseSignal}
                                onBack={handleCenterBack}
                                onPlaySong={handlePlaySong}
                                onAppendToQueue={handleAppendToQueue}
                                onReorderQueue={handleReorderQueue}
                                onRemoveSong={handleRemoveQueueSong}
                                onToggleLike={handleToggleLike}
                                likedSongIds={optimisticLikedSongIds}
                                userId={userId}
                                onActionComplete={showToast}
                                onTogglePlay={handleTogglePlay}
                                onPausePlayback={handlePauseForSeek}
                                onResumePlayback={handleResumeAfterSeek}
                                onNext={handleNext}
                                onPrev={handlePrev}
                                onToggleShuffle={handleToggleShuffle}
                                onToggleRepeat={() => setIsRepeat(previous => !previous)}
                                onSeek={handleSeek}
                                isMobileCenterPage
                                dragOpened={isPlayerPageDragOpened}
                            /></Suspense>
                        ) : null}
                        mobilePlayerDragPreview={isPlayerDragPreview}
                        isMobilePlayerDragging={isMobilePlayerDragging}
                        onMobileSectionChange={handleMobileSectionChange}
                        onOpenCreatorStats={handleOpenCreatorStats}
                        onBack={handleCenterBack}
                        onSearchBack={handleMobileSearchBack}
                        isAdmin={isAdminOpen}
                        isModerator={userRole === 'moderator'}
                        isSuperAdmin={userRole === 'super_admin'}
                        userRole={userRole}
                        userId={userId}
                        listeningHistoryVersion={listeningHistoryVersion}
                        homeBootstrapPromise={authResult?.homeBootstrapPromise}
                        onSelectLibraryItem={navigateCenterToItem}
                        onExplorePlaySong={(song, context) => handlePlaySong(song, context)}
                        onSelectArtist={navigateCenterToItem}
                        onSelectUser={openUserProfile}
                        sharedTarget={sharedTarget}
                        onPlaylistCreated={handlePlaylistCreated}
                        onRemoveFromLibrary={handleRemoveFromLibrary}
                        favoriteCount={favoriteCount}
                    />

                </div>

                {rightSideBar}
            </div>}

            {(!isMobileViewport || (!isPlayerScreenOpen && !isCreatePlaylistOpen)) && <BottomBar
                onToggleRightSideBar={handleToggleRightSideBar}
                currSong={currentSong}
                isRightSideBar={isRightSideBar}
                isPlaying={isPlaying}
                isDismissed={isBottomBarDismissed}
                onDismiss={handleDismissBottomBar}
                onTogglePlay={handleTogglePlay}
                onNext={handleNext}
                onPrev={handlePrev}
                audioRef={audioRef}
                isLiked={isCurrentSongLiked}
                onToggleLike={handleToggleLike}
                isShuffle={isShuffle}
                onToggleShuffle={handleToggleShuffle}
                isRepeat={isRepeat}
                onToggleRepeat={() => setIsRepeat(prev => !prev)}
                youtubePlayerRef={youtubePlayerRef}
                onPlayerVolumeChange={setPlayerVolume}
                onOpenPlayer={handleOpenPlayerScreen}
                isPlayerScreenOpen={isPlayerScreenOpen}
                isMobilePlayerDragging={isMobilePlayerDragging}
                onPlayerDragStart={handleMobilePlayerDragStart}
                onPlayerDragProgress={handleMobilePlayerDragProgress}
                onPlayerDragEnd={handleMobilePlayerDragEnd}
            />}

            {isPlayerScreenOpen && !isMobileViewport && (
                <Suspense fallback={null}><PlayerPage
                    currentSong={currentSong}
                    preparedCover={playerPageCover?.songId === currentSong?.id ? playerPageCover.cover : null}
                    preparedCoverReady={playerPageCover?.songId === currentSong?.id}
                    isPlaying={isPlaying}
                    queue={displayedQueue}
                    recommendedSongs={recommendedSongs}
                    recommendationsLoading={recommendationsLoading}
                    currentTime={currentTime}
                    duration={duration}
                    isShuffle={isShuffle}
                    isRepeat={isRepeat}
                    closeSignal={playerCloseSignal}
                    onBack={handleCenterBack}
                    onPlaySong={handlePlaySong}
                    onAppendToQueue={handleAppendToQueue}
                    onReorderQueue={handleReorderQueue}
                    onRemoveSong={handleRemoveQueueSong}
                    onToggleLike={handleToggleLike}
                    likedSongIds={optimisticLikedSongIds}
                    userId={userId}
                    onActionComplete={showToast}
                    onTogglePlay={handleTogglePlay}
                    onPausePlayback={handlePauseForSeek}
                    onResumePlayback={handleResumeAfterSeek}
                    onNext={handleNext}
                    onPrev={handlePrev}
                    onToggleShuffle={handleToggleShuffle}
                    onToggleRepeat={() => setIsRepeat(previous => !previous)}
                    onSeek={handleSeek}
                /></Suspense>
            )}

            {/* Thẻ audio ẩn điều khiển toàn bộ âm thanh của ứng dụng */}
            <audio 
                ref={audioRef}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                onEnded={() => { if (currentSong?.provider !== 'youtube') handleSongEnded(); }}
                onError={handleAudioError}
                onPlay={() => { if (currentSong?.provider !== 'youtube') setIsPlaying(true); }}
                onPause={() => { if (currentSong?.provider !== 'youtube') setIsPlaying(false); }}
            />

            {isMobileViewport && currentSong?.provider === 'youtube' && currentSong.videoId && (
                <div className={styles['mobile-youtube-player']} aria-hidden="true">
                    <Suspense fallback={null}>
                        <YouTubePlayer
                            song={currentSong}
                            playerRef={youtubePlayerRef}
                            isPlaying={isPlaying}
                            volume={playerVolume}
                            onPlayingChange={playing => setIsPlaying(playing)}
                            onEnded={handleSongEnded}
                            onDuration={setDuration}
                            onError={() => showToast('Video YouTube này không thể phát trong trình phát nhúng.', 'error')}
                            onReady={handleYouTubeReady}
                        />
                    </Suspense>
                </div>
            )}
        </div>
    );
};

export default Home;
