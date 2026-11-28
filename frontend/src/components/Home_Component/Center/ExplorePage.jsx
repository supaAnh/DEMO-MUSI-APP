import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useHorizontalRailFade } from '../../../hooks/useHorizontalRailFade';
import { createPortal } from 'react-dom';
import { ArrowDownWideNarrow, Disc3, Headphones, ListMusic, Play, Sparkles, TrendingUp, History, ChevronLeft, ChevronRight, EllipsisVertical, ListEnd, Radio, ListPlus, MessageSquareWarning, ListChevronsUpDown, ChevronUp, LoaderCircle } from 'lucide-react';
import { FastAverageColor } from 'fast-average-color';
import styles from './ExplorePage.module.css';
import SongCover from '../../UI/SongCover/SongCover';
import { getExploreContent, getExploreItems, getExploreLibraries } from '../../../api/explore';
import { getRecommendedSongs } from '../../../api/song';
import { usePreferences } from '../../../context/PreferencesContext';
import { clearListeningHistory, getListeningHistory } from '../../../api/listening';
import { getFollowingArtists } from '../../../api/artist';
import Tooltip from '../../UI/Tooltip/Tooltip';
import FavoriteSongButton from '../../UI/FavoriteSongButton/FavoriteSongButton';
import AddToPlaylistPopup from '../../UI/LibraryActions/AddToPlaylistPopup';
import mobileSegmented from '../../UI/FilterTag/MobileSegmented.module.css';
import SongDiscussion from '../../UI/SongDiscussion/SongDiscussion';

const FILTERS = [
    { id: 'all', label: 'Tất cả' },
    { id: 'playlist', label: 'Playlist' },
    { id: 'album', label: 'Album' },
];
const MOBILE_LAYOUT_QUERY = '(max-width: 760px), (min-width: 761px) and (max-width: 1100px), (min-width: 1101px) and (max-width: 1366px) and (max-height: 1024px) and (hover: none) and (pointer: coarse)';

const HorizontalRailControls = ({ railRef, itemCount, label, t }) => {
    const [position, setPosition] = useState({ canScroll: false, canPrev: false, canNext: false });

    useEffect(() => {
        const rail = railRef.current;
        if (!rail) return undefined;

        const update = () => {
            const maxScroll = rail.scrollWidth - rail.clientWidth;
            setPosition({
                canScroll: maxScroll > 2,
                canPrev: rail.scrollLeft > 2,
                canNext: maxScroll - rail.scrollLeft > 2,
            });
        };

        rail.addEventListener('scroll', update, { passive: true });
        const resizeObserver = new ResizeObserver(update);
        resizeObserver.observe(rail);
        if (rail.firstElementChild) resizeObserver.observe(rail.firstElementChild);
        update();

        return () => {
            rail.removeEventListener('scroll', update);
            resizeObserver.disconnect();
        };
    }, [railRef, itemCount]);

    const scroll = direction => railRef.current?.scrollBy({
        left: direction * Math.max(220, Math.round(railRef.current.clientWidth * 0.72)),
        behavior: 'smooth',
    });

    if (!position.canScroll) return null;

    return (
        <div className={styles.railControls} role="group" aria-label={t(label)}>
            <Tooltip text={t('Cuộn sang trái')} placement="top">
                <button type="button" onClick={() => scroll(-1)} disabled={!position.canPrev} aria-label={t('Cuộn sang trái')}>
                    <ChevronLeft size={17} />
                </button>
            </Tooltip>
            <Tooltip text={t('Cuộn sang phải')} placement="top">
                <button type="button" onClick={() => scroll(1)} disabled={!position.canNext} aria-label={t('Cuộn sang phải')}>
                    <ChevronRight size={17} />
                </button>
            </Tooltip>
        </div>
    );
};

const ExplorePage = ({ onSelectItem, onPlaySong, onToggleLike, likedSongIds = [], listeningHistoryVersion = 0, homeBootstrapPromise, onStartRadio, onAppendToQueue, onActionComplete, userId }) => {
    const { t, language } = usePreferences();
    const [content, setContent] = useState({ songs: [], newSongs: [], albums: [], playlists: [] });
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('all');
    const [librarySort, setLibrarySort] = useState('newest');
    const [expandedSections, setExpandedSections] = useState({});
    const [libraryPages, setLibraryPages] = useState({ all: [], playlist: [], album: [] });
    const [libraryHasMore, setLibraryHasMore] = useState({ all: true, playlist: true, album: true });
    const [libraryVisibleCount, setLibraryVisibleCount] = useState(4);
    const [isLoadingLibraries, setIsLoadingLibraries] = useState(false);
    const [loadingSections, setLoadingSections] = useState({});
    const sectionLoadLocks = useRef(new Set());
    const sectionHasMore = useRef({ trending: true, releases: true });
    const [isMobileLayout, setIsMobileLayout] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_LAYOUT_QUERY).matches);
    const [recentSongs, setRecentSongs] = useState([]);
    const [recommendedSongs, setRecommendedSongs] = useState([]);
    const [followedArtists, setFollowedArtists] = useState([]);
    const [coverColors, setCoverColors] = useState({});
    const [menuSong, setMenuSong] = useState(null);
    const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
    const [addSong, setAddSong] = useState(null);
    const [discussionSong, setDiscussionSong] = useState(null);
    const colorExtractor = useMemo(() => new FastAverageColor(), []);
    const historyRailRef = useRef(null);
    const recommendationsRailRef = useRef(null);
    const releaseRailRef = useRef(null);
    const libraryRailRef = useRef(null);
    const libraryLoadSentinelRef = useRef(null);
    const libraryLoadLockRef = useRef(false);
    const activeLibraryFilterRef = useRef(filter);
    useHorizontalRailFade(historyRailRef, recentSongs.length);
    useHorizontalRailFade(recommendationsRailRef, recommendedSongs.length);
    useHorizontalRailFade(releaseRailRef, content.newSongs.length);
    const menuRef = useRef(null);
    const menuButtonRef = useRef(null);
    const menuAnchorRef = useRef(null);

    useLayoutEffect(() => {
        if (!menuSong || !menuRef.current || !menuAnchorRef.current) return;
        const menuRect = menuRef.current.getBoundingClientRect();
        const itemRect = menuAnchorRef.current.getBoundingClientRect();
        const top = Math.max(8, Math.min(itemRect.top + itemRect.height / 2 - menuRect.height / 2, window.innerHeight - menuRect.height - 8));
        const left = Math.max(8, Math.min(menuPosition.left, window.innerWidth - menuRect.width - 8));
        if (top !== menuPosition.top || left !== menuPosition.left) setMenuPosition({ top, left });
    }, [menuSong, menuPosition.left, menuPosition.top]);

    useEffect(() => {
        const mobileQuery = window.matchMedia(MOBILE_LAYOUT_QUERY);
        const updateLayout = event => setIsMobileLayout(event.matches);
        updateLayout(mobileQuery);
        mobileQuery.addEventListener('change', updateLayout);
        return () => mobileQuery.removeEventListener('change', updateLayout);
    }, []);

    const visibleItems = (items, sectionKey, desktopLimit = Infinity) => {
        const mobileLimit = Math.min(expandedSections[sectionKey] ?? 4, items.length);
        const limit = isMobileLayout
            ? mobileLimit
            : desktopLimit;
        return items.slice(0, limit);
    };

    const loadMoreSection = async sectionKey => {
        if (sectionLoadLocks.current.has(sectionKey) || !sectionHasMore.current[sectionKey]) return;
        sectionLoadLocks.current.add(sectionKey);
        setLoadingSections(previous => ({ ...previous, [sectionKey]: true }));
        try {
            const listKey = sectionKey === 'trending' ? 'songs' : 'newSongs';
            const offset = content[listKey].length;
            const response = await getExploreItems({ type: sectionKey, offset, limit: 10 });
            const nextItems = (response.items || []).filter(item => !content[listKey].some(existing => String(existing.id) === String(item.id)));
            if (nextItems.length) {
                setContent(previous => ({ ...previous, [listKey]: [...previous[listKey], ...nextItems] }));
                setExpandedSections(previous => ({ ...previous, [sectionKey]: (previous[sectionKey] ?? 4) + nextItems.length }));
            }
            sectionHasMore.current[sectionKey] = Boolean(response.hasMore && nextItems.length);
        } catch (error) {
            console.error('Không thể tải thêm nội dung khám phá:', error);
        } finally {
            sectionLoadLocks.current.delete(sectionKey);
            setLoadingSections(previous => ({ ...previous, [sectionKey]: false }));
        }
    };

    const renderSectionToggle = (sectionKey, itemCount) => {
        if (!isMobileLayout || itemCount <= 4) return null;
        const visibleCount = Math.min(expandedSections[sectionKey] ?? 4, itemCount);
        const canExpand = visibleCount < itemCount;
        const isExpanded = visibleCount > 4;
        const showMoreButton = canExpand && <button
            type="button"
            className={styles.showMoreButton}
            onClick={() => {
                const currentCount = Math.min(expandedSections[sectionKey] ?? 4, itemCount);
                if (['trending', 'releases'].includes(sectionKey) && currentCount >= itemCount && sectionHasMore.current[sectionKey]) {
                    loadMoreSection(sectionKey);
                    return;
                }
                setExpandedSections(previous => ({ ...previous, [sectionKey]: Math.min(currentCount + 10, itemCount) }));
            }}
            aria-expanded={isExpanded}
        >
            <ListChevronsUpDown size={18} aria-hidden="true" />
            <span>{loadingSections[sectionKey] ? t('Đang tải thêm...') : t('Xem thêm')}</span>
        </button>;
        const collapseButton = isExpanded && <button
            type="button"
            className={`${styles.showMoreButton} ${styles.collapseButton}`}
            onClick={() => setExpandedSections(previous => ({ ...previous, [sectionKey]: 4 }))}
            aria-expanded="false"
        >
            <ChevronUp size={18} aria-hidden="true" />
            <span>{t('Thu gọn')}</span>
        </button>;
        return <div className={`${styles.sectionToggles} ${isExpanded ? styles.sectionTogglesExpanded : ''}`}>
            {isExpanded && collapseButton}
            {showMoreButton}
        </div>;
    };

    const toggleSongMenu = (event, song) => {
        event.stopPropagation();
        if (String(menuSong?.id) === String(song.id)) {
            setMenuSong(null);
            return;
        }
        const rect = event.currentTarget.getBoundingClientRect();
        const item = event.currentTarget.closest(`.${styles.trendingRow}`) || event.currentTarget;
        const itemRect = item.getBoundingClientRect();
        const menuWidth = Math.min(280, window.innerWidth - 16);
        const menuHeight = 220;
        menuAnchorRef.current = item;
        setMenuPosition({
            top: Math.max(8, Math.min(itemRect.top + itemRect.height / 2 - menuHeight / 2, window.innerHeight - menuHeight - 8)),
            left: Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8)),
        });
        menuButtonRef.current = event.currentTarget;
        setMenuSong(song);
    };

    useEffect(() => {
        if (!menuSong) return undefined;
        const closeMenu = event => {
            if (menuRef.current?.contains(event.target) || menuButtonRef.current?.contains(event.target)) return;
            setMenuSong(null);
        };
        const closeOnEscape = event => {
            if (event.key === 'Escape') setMenuSong(null);
        };
        document.addEventListener('pointerdown', closeMenu);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('pointerdown', closeMenu);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [menuSong]);

    useEffect(() => {
        let active = true;
        const contentRequest = homeBootstrapPromise
            ? homeBootstrapPromise.then(bootstrap => {
                if (bootstrap.exploreContentError) throw bootstrap.exploreContentError;
                return bootstrap.exploreContent;
            })
            : getExploreContent();
        contentRequest
            .then(data => { if (active) setContent({ songs: [], newSongs: [], albums: [], playlists: [], ...data }); })
            .catch(error => console.error('Không thể tải Khám phá:', error))
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [homeBootstrapPromise]);

    useEffect(() => {
        let active = true;
        const artistsRequest = homeBootstrapPromise
            ? homeBootstrapPromise.then(bootstrap => {
                if (bootstrap.followingArtistsError) throw bootstrap.followingArtistsError;
                return bootstrap.followingArtists;
            })
            : getFollowingArtists();
        artistsRequest.then(data => { if (active) setFollowedArtists(data || []); })
            .catch(error => console.error('Không thể tải nghệ sĩ đang theo dõi:', error));
        return () => { active = false; };
    }, [homeBootstrapPromise]);

    useEffect(() => {
        let active = true;
        const historyRequest = homeBootstrapPromise && listeningHistoryVersion === 0
            ? homeBootstrapPromise.then(bootstrap => {
                if (bootstrap.listeningHistoryError) throw bootstrap.listeningHistoryError;
                return bootstrap.listeningHistory;
            })
            : getListeningHistory();
        historyRequest
            .then(data => { if (active) setRecentSongs(data); })
            .catch(error => console.error('Không thể tải lịch sử nghe:', error));
        return () => { active = false; };
    }, [homeBootstrapPromise, listeningHistoryVersion]);

    useEffect(() => {
        if (!userId) {
            setRecommendedSongs([]);
            return undefined;
        }
        let active = true;
        setRecommendedSongs([]);
        getRecommendedSongs({ limit: 12 })
            .then(songs => { if (active) setRecommendedSongs(songs || []); })
            .catch(error => {
                if (active) setRecommendedSongs([]);
                console.error('Không thể tải bài hát đề xuất:', error);
            });
        return () => { active = false; };
    }, [listeningHistoryVersion, userId]);

    const libraries = useMemo(() => [
        ...content.playlists.map(item => ({ ...item, type: 'playlist' })),
        ...content.albums.map(item => ({ ...item, type: 'album' })),
    ].sort((a, b) => {
        const dateDifference = new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
        if (dateDifference) return librarySort === 'newest' ? -dateDifference : dateDifference;
        return String(a.title || '').localeCompare(String(b.title || ''), 'vi');
    }), [content.albums, content.playlists, librarySort]);
    const filteredLibraries = useMemo(() => filter === 'all' ? libraries : libraries.filter(item => item.type === filter), [filter, libraries]);
    const featured = content.featuredItem || libraries[0] || content.newSongs[0] || content.songs[0];
    const featuredIsSong = Boolean(featured?.audio_url);
    const featuredCover = featured?.cover || featured?.avatar;
    const featuredArtwork = featuredCover
        || content.newSongs.find(song => song.cover)?.cover
        || content.songs.find(song => song.cover)?.cover;
    const newSongs = useMemo(() => content.newSongs.filter(song => song.id !== featured?.id).slice(0, 12), [content.newSongs, featured?.id]);
    const recentLibraries = filteredLibraries;
    const loadedLibraries = useMemo(() => [...recentLibraries, ...(libraryPages[filter] || [])], [filter, libraryPages, recentLibraries]);
    useHorizontalRailFade(libraryRailRef, `${filter}:${libraryVisibleCount}:${loadedLibraries.length}`);
    const visibleLibraries = useMemo(() => loadedLibraries.slice(0, isMobileLayout ? libraryVisibleCount : loadedLibraries.length), [isMobileLayout, libraryVisibleCount, loadedLibraries]);
    const canLoadMoreLibraries = libraryHasMore[filter] !== false;

    const loadMoreLibraries = async () => {
        if (libraryLoadLockRef.current || !isMobileLayout || !canLoadMoreLibraries) return;
        libraryLoadLockRef.current = true;
        setIsLoadingLibraries(true);
        try {
            if (libraryVisibleCount < loadedLibraries.length) {
                await new Promise(resolve => window.setTimeout(resolve, 220));
                if (activeLibraryFilterRef.current === filter) {
                    setLibraryVisibleCount(count => Math.min(count + 10, loadedLibraries.length));
                }
                return;
            }

            const response = await getExploreLibraries({
                offset: recentLibraries.length + (libraryPages[filter] || []).length,
                limit: 10,
                type: filter,
            });
            const nextItems = response.items || [];
            if (nextItems.length) {
                setLibraryPages(previous => ({ ...previous, [filter]: [...(previous[filter] || []), ...nextItems] }));
                if (activeLibraryFilterRef.current === filter) {
                    setLibraryVisibleCount(count => count + nextItems.length);
                }
            }
            setLibraryHasMore(previous => ({ ...previous, [filter]: Boolean(response.hasMore && nextItems.length) }));
        } catch (error) {
            console.error('Không thể tải thêm album và playlist:', error);
        } finally {
            libraryLoadLockRef.current = false;
            setIsLoadingLibraries(false);
        }
    };

    useEffect(() => {
        const rail = libraryRailRef.current;
        const sentinel = libraryLoadSentinelRef.current;
        if (!rail || !sentinel || !isMobileLayout || !canLoadMoreLibraries || isLoadingLibraries) return undefined;

        const observer = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting)) loadMoreLibraries();
        }, { root: rail, rootMargin: '0px 24px 0px 0px', threshold: 0.01 });
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [canLoadMoreLibraries, filter, isLoadingLibraries, isMobileLayout, libraryVisibleCount, loadedLibraries.length]);

    useEffect(() => {
        let active = true;
        const colorTargets = [
            ...recentSongs.map(song => [`history-${song.id}`, song.cover]),
            ...visibleLibraries.map(item => [`library-${item.type}-${item.id}`, item.avatar || item.cover]),
            ...newSongs.map(song => [`release-${song.id}`, song.cover]),
        ].filter(([, cover]) => cover);

        Promise.all(colorTargets.map(async ([key, cover]) => {
            try {
                const image = new Image();
                image.crossOrigin = 'anonymous';
                image.src = cover;
                await image.decode();

                const width = Math.max(1, Math.round(image.naturalWidth * 0.6));
                const height = Math.max(1, Math.round(image.naturalHeight * 0.76));
                const result = colorExtractor.getColor(image, {
                    algorithm: 'dominant',
                    mode: 'speed',
                    left: Math.round((image.naturalWidth - width) / 2),
                    top: Math.round((image.naturalHeight - height) / 2),
                    width,
                    height,
                    step: 4,
                    ignoredColor: [0, 0, 0, 255, 72],
                    defaultColor: [110, 120, 128, 255],
                });
                if (result.error) throw result.error;
                return [key, result.rgb];
            } catch {
                return [key, null];
            }
        })).then(entries => {
            if (active) setCoverColors(Object.fromEntries(entries.filter(([, color]) => color)));
        });

        return () => { active = false; };
    }, [colorExtractor, newSongs, recentSongs, visibleLibraries]);

    useEffect(() => () => colorExtractor.destroy(), [colorExtractor]);

    const formatDate = value => {
        if (!value) return '';
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '';
        return date.toLocaleDateString(language === 'en' ? 'en-US' : 'vi-VN', { day: 'numeric', month: 'short' });
    };

    const openLibraryItem = item => onSelectItem?.({
        ...item,
        type: item.type,
        owner: item.owner?.username || item.owner || 'Người dùng',
    });

    const playFeatured = () => {
        if (featuredIsSong) onPlaySong?.(featured, 'search');
        else if (featured) openLibraryItem(featured);
        else document.getElementById('discover-new-releases')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const renderLibraryCard = item => {
        const creatorAvatar = item.owner?.avatar || item.ownerAvatar || item.artist?.avatar || item.artistAvatar;
        const creatorName = item.owner?.username || (typeof item.owner === 'string' ? item.owner : '') || item.artist?.name || item.artistName || t('Cộng đồng');
        return (
        <button type="button" className={styles.libraryCard} key={`${item.type}-${item.id}`} onClick={() => openLibraryItem(item)} style={{ '--item-accent': coverColors[`library-${item.type}-${item.id}`] || 'var(--surface-raised)' }}>
            <span className={styles.libraryCover}>
                <SongCover src={item.avatar || item.cover} alt={item.title} iconSize={32} />
                {creatorAvatar && <img className={styles.libraryCreatorAvatar} src={creatorAvatar} alt="" />}
                <span className={styles.coverPlay}><Play size={17} fill="currentColor" /></span>
            </span>
            <strong>{item.title}</strong>
            <small>{t(item.type === 'album' ? 'Album' : 'Playlist')} · {creatorName}</small>
        </button>
        );
    };

    return (
        <>
        <main className={styles.page}>
            <header className={styles.topline}>
                <div>
                    <span className={styles.kicker}>MUSI · DISCOVERY</span>
                    <h1>{t('Khám phá')}</h1>
                    <p>{t('Tìm giai điệu mới cho khoảnh khắc của bạn.')}</p>
                </div>
            </header>

            {loading ? <div className={`${styles.skeletonGrid} ${isMobileLayout ? styles.mobileSkeletonGrid : ''}`} aria-busy="true" aria-label={t('Đang tải dữ liệu...')}>
                <div className={styles.heroSkeleton} />
                {isMobileLayout ? <>
                    <div className={styles.mobileSkeletonSection}><i /><b /><div className={styles.mobileHistorySkeletons}>{[1, 2].map(index => <div className={styles.mobileHistorySkeleton} key={index}><i /><span><b /><b /></span></div>)}</div></div>
                    <div className={styles.mobileSkeletonSection}><i /><b /><div className={styles.mobileReleaseSkeletons}>{[1, 2, 3].map(index => <div className={styles.mobileReleaseSkeleton} key={index}><i /><b /><b /></div>)}</div></div>
                    <div className={styles.mobileSkeletonSection}><i /><b /><div className={styles.mobileLibrarySkeletons}>{[1, 2, 3, 4].map(index => <div className={styles.mobileLibrarySkeleton} key={index}><i /><b /><b /></div>)}</div></div>
                    <div className={styles.mobileSkeletonSection}><i /><b /><div className={styles.mobileArtistSkeletons}>{[1, 2].map(index => <i key={index} />)}</div></div>
                    <div className={styles.mobileSkeletonSection}><i /><b /><div className={styles.mobileTrendingSkeletons}>{[1, 2, 3, 4].map(index => <div className={styles.mobileTrendingSkeleton} key={index}><i /><span><b /><b /></span></div>)}</div></div>
                </> : <div className={styles.quickSkeletons}>{[1, 2, 3, 4].map(index => <div className={styles.skeleton} key={index} />)}</div>}
            </div> : <>
                <section className={styles.hero} aria-label={t('GỢI Ý HÔM NAY')}>
                    {featuredArtwork && <img className={styles.heroBackdrop} src={featuredArtwork} alt="" onError={event => { event.currentTarget.style.display = 'none'; }} />}
                    <div className={styles.heroScrim} />
                    <div className={styles.heroText}>
                        <span className={styles.eyebrow}><Sparkles size={14} /> {t('GỢI Ý HÔM NAY')}</span>
                        <h2>{featured?.title || t('Giai điệu dành cho bạn')}</h2>
                        <p>{featured
                            ? `${t(featuredIsSong ? 'Bài hát' : featured.type === 'playlist' ? 'Playlist' : 'Album')} · ${featured.artist || featured.owner?.username || t('Cộng đồng')}`
                            : t('Chưa có nội dung nổi bật. Hãy quay lại sau để khám phá thêm âm nhạc.')}</p>
                        <button type="button" className={styles.primaryAction} onClick={playFeatured}>
                            <Play size={16} fill="currentColor" /> {t(featuredIsSong ? 'Phát ngay' : 'Khám phá ngay')}
                        </button>
                    </div>
                    <div className={styles.heroArtwork}>
                        <SongCover src={featuredArtwork} alt={featured?.title || t('Giai điệu dành cho bạn')} iconSize={62} />
                    </div>
                </section>

                {recentSongs.length > 0 && <section className={styles.section}>
                    <div className={styles.sectionHeading}>
                        <div><span className={styles.sectionKicker}><History size={14} /> {t('Tiếp tục nghe')}</span><h2>{t('Nghe gần đây')}</h2></div>
                        <div className={styles.headingActions}>
                            <HorizontalRailControls railRef={historyRailRef} itemCount={recentSongs.length} label="Điều hướng lịch sử nghe" t={t} />
                            <button type="button" className={styles.textAction} onClick={async () => {
                                try { await clearListeningHistory(); setRecentSongs([]); }
                                catch (error) { console.error('Không thể xóa lịch sử nghe:', error); }
                            }}>{t('Xóa lịch sử')}</button>
                        </div>
                    </div>
                    <div className={styles.historyRail} ref={historyRailRef}>
                        {visibleItems(recentSongs, 'history', 8).map(song => <article className={styles.historyCard} key={song.id} style={{ '--item-accent': coverColors[`history-${song.id}`] || 'var(--surface-raised)' }}>
                            <button type="button" className={styles.historyPlay} onClick={() => onPlaySong?.(song, 'search')}>
                                <span className={styles.historyCover}><SongCover src={song.cover} alt={song.title} iconSize={20} /><Play className={styles.historyPlayIcon} size={19} fill="currentColor" /></span>
                                <span className={styles.historyCopy}><strong>{song.title}</strong><small>{t('EP')} · {song.artist || t('Chưa rõ nghệ sĩ')}<span className={styles.inlineViews}>{Number(song.total_views || 0).toLocaleString()} {t('lượt nghe')}</span></small></span>
                            </button>
                        </article>)}
                    </div>
                    {renderSectionToggle('history', recentSongs.length)}
                </section>}

                {recommendedSongs.length > 0 && <section className={styles.section} aria-label={t('Bài hát dành cho bạn')}>
                    <div className={styles.sectionHeading}>
                        <div><span className={styles.sectionKicker}><Sparkles size={14} /> {t('GỢI Ý CÁ NHÂN')}</span><h2>{t('Bài hát dành cho bạn')}</h2></div>
                        <HorizontalRailControls railRef={recommendationsRailRef} itemCount={recommendedSongs.length} label="Điều hướng bài hát đề xuất" t={t} />
                    </div>
                    <div className={styles.historyRail} ref={recommendationsRailRef}>
                        {visibleItems(recommendedSongs, 'recommendations', 8).map(song => <article className={styles.historyCard} key={song.id} style={{ '--item-accent': coverColors[`recommendation-${song.id}`] || 'var(--surface-raised)' }}>
                            <button type="button" className={styles.historyPlay} onClick={() => onPlaySong?.(song, 'search')} aria-label={`${t('Phát')} ${song.title}`}>
                                <span className={styles.historyCover}><SongCover src={song.coverImg || song.cover} alt={song.title} iconSize={20} /><Play className={styles.historyPlayIcon} size={19} fill="currentColor" /></span>
                                <span className={styles.historyCopy}><strong>{song.title}</strong><small>{song.artist || t('Chưa rõ nghệ sĩ')}<span className={styles.inlineViews}>{t(song.recommendationReason || 'Đang thịnh hành')}</span></small></span>
                            </button>
                        </article>)}
                    </div>
                    {renderSectionToggle('recommendations', recommendedSongs.length)}
                </section>}

                {content.settings?.showPopularSongs !== false && <section className={styles.section} id="discover-new-releases">
                    <div className={styles.sectionHeading}>
                        <div><span className={styles.sectionKicker}>{t('Mới được tải lên')}</span><h2>{t('Bản phát hành mới')}</h2></div>
                        <div className={styles.headingActions}>
                            <span className={styles.sectionNote}>{t('Nhạc mới từ cộng đồng')}</span>
                            <HorizontalRailControls railRef={releaseRailRef} itemCount={newSongs.length} label="Điều hướng bản phát hành mới" t={t} />
                        </div>
                    </div>
                    {newSongs.length ? <div className={styles.releaseRail} ref={releaseRailRef}>
                        {visibleItems(newSongs, 'releases').map(song => <button type="button" className={styles.releaseCard} key={song.id} onClick={() => onPlaySong?.(song, 'search')} style={{ '--release-accent': coverColors[`release-${song.id}`] || 'var(--surface-raised)' }}>
                            <span className={styles.releaseTint} aria-hidden="true" />
                            <span className={styles.releaseArtwork}><SongCover src={song.cover} alt={song.title} iconSize={30} /><span className={styles.releasePlay}><Play size={18} fill="currentColor" /></span></span>
                            <span className={styles.releaseMeta}><strong>{song.title}</strong><small>{t('EP')} · {song.artist || t('Chưa rõ nghệ sĩ')}</small><small className={styles.releaseDate}>{formatDate(song.createdAt)}</small></span>
                        </button>)}
                    </div> : <div className={styles.empty}><Disc3 size={22} /><span>{t('Chưa có bài hát mới để hiển thị.')}</span></div>}
                    {renderSectionToggle('releases', newSongs.length)}
                </section>}

                {content.settings?.showLibraries !== false && <section className={styles.section}>
                    <div className={styles.sectionHeading}>
                        <div><span className={styles.sectionKicker}>{t('Vừa cập nhật')}</span><h2>{t('Mới trên MUSI')}</h2></div>
                        <div className={styles.sectionTools}>
                            <div className={`${styles.filters} ${mobileSegmented.control}`} role="group" aria-label={t('Lọc nội dung')} style={{ '--filter-index': Math.max(0, FILTERS.findIndex(option => option.id === filter)) }}>
                                {FILTERS.map(option => <button key={option.id} type="button" className={filter === option.id ? styles.filterActive : ''} onClick={() => {
                                    if (filter === option.id) return;
                                    activeLibraryFilterRef.current = option.id;
                                    setFilter(option.id);
                                    setLibraryVisibleCount(4);
                                    setExpandedSections(previous => ({ ...previous, libraries: 4 }));
                                    if (libraryRailRef.current) libraryRailRef.current.scrollLeft = 0;
                                }} aria-pressed={filter === option.id}>{t(option.label)}</button>)}
                            </div>
                            <button type="button" className={styles.librarySortButton} onClick={() => setLibrarySort(current => current === 'newest' ? 'oldest' : 'newest')} aria-label={`${t('Sắp xếp')} · ${t(librarySort === 'newest' ? 'Mới nhất trước' : 'Cũ nhất trước')}`} title={t(librarySort === 'newest' ? 'Mới nhất trước' : 'Cũ nhất trước')} aria-pressed={librarySort === 'oldest'}>
                                <ArrowDownWideNarrow className={librarySort === 'oldest' ? styles.sortReversed : ''} size={18} aria-hidden="true" />
                            </button>
                            <HorizontalRailControls railRef={libraryRailRef} itemCount={loadedLibraries.length} label="Điều hướng album và playlist" t={t} />
                        </div>
                    </div>
                    {recentLibraries.length || libraryPages[filter]?.length ? <div className={styles.libraryRail} ref={libraryRailRef}>
                        {visibleLibraries.map(renderLibraryCard)}
                        {canLoadMoreLibraries && (isLoadingLibraries
                            ? <span className={styles.libraryLoader} role="status" aria-label={t('Đang tải thêm')}><LoaderCircle size={22} /></span>
                            : <span className={styles.libraryLoadSentinel} ref={libraryLoadSentinelRef} aria-hidden="true" />)}
                    </div>
                        : <div className={styles.empty}><ListMusic size={22} /><span>{t('Chưa có Playlist hoặc Album công khai.')}</span></div>}
                </section>}

                {followedArtists.length > 0 && <section className={styles.section}>
                    <div className={styles.sectionHeading}><div><span className={styles.sectionKicker}>{t('Dành cho bạn')}</span><h2>{t('Nghệ sĩ bạn theo dõi')}</h2></div></div>
                    <div className={styles.artistPills}>{visibleItems(followedArtists, 'artists').map(artist => <button type="button" key={artist.artistKey} onClick={() => onSelectItem?.({ id: artist.name, title: artist.name, type: 'artist' })}>{artist.name}</button>)}</div>
                    {renderSectionToggle('artists', followedArtists.length)}
                </section>}

                {content.settings?.showPopularSongs !== false && <section className={styles.section}>
                    <div className={styles.sectionHeading}>
                        <div><span className={styles.sectionKicker}><TrendingUp size={14} /> {t('Đang được lắng nghe')}</span><h2>{t('Đang thịnh hành')}</h2></div>
                        <span className={styles.sectionNote}>{t('Theo lượt nghe')}</span>
                    </div>
                    {content.songs.length ? <div className={styles.trendingList}>{visibleItems(content.songs, 'trending', 8).map((song, index) => {
                        return <div key={song.id} className={`${styles.trendingRow} ${String(menuSong?.id) === String(song.id) ? styles.trendingMenuOpen : ''}`}>
                            <button type="button" className={styles.trendingMain} onClick={() => onPlaySong?.(song, 'search')} aria-label={`${t('Phát')} ${song.title}`}>
                                <span className={styles.rank}>{String(index + 1).padStart(2, '0')}</span>
                                <span className={styles.trendingCover}><SongCover src={song.cover} alt={song.title} iconSize={20} /><Play className={styles.trendingPlay} size={17} fill="currentColor" /></span>
                                <span className={styles.trendingCopy}><small>{song.artist || t('Chưa rõ nghệ sĩ')}<span className={styles.inlineViews}>{Number(song.total_views || 0).toLocaleString()} {t('lượt nghe')}</span></small><strong>{song.title}</strong></span>
                            </button>
                            <span className={styles.trendingActions}>
                                <FavoriteSongButton song={song} isLiked={likedSongIds.some(id => String(id) === String(song.id))} onToggleLike={onToggleLike} />
                                <span className={styles.views}>{Number(song.total_views || 0).toLocaleString()} {t('lượt nghe')}</span>
                                <button type="button" ref={String(menuSong?.id) === String(song.id) ? menuButtonRef : undefined} className={styles.trendingMore} onClick={event => toggleSongMenu(event, song)} aria-label={`${t('Tùy chọn bài hát')} ${song.title}`} aria-expanded={String(menuSong?.id) === String(song.id)}>
                                    <EllipsisVertical size={20} />
                                </button>
                            </span>
                        </div>;
                    })}</div> : <div className={styles.empty}><Headphones size={22} /><span>{t('Chưa có bài hát công khai để hiển thị.')}</span></div>}
                    {renderSectionToggle('trending', content.songs.length)}
                </section>}
            </>}
        </main>
        {menuSong && createPortal(
            <div ref={menuRef} className={`${styles.trendingMenu} liquid-glass-panel`} style={{ top: menuPosition.top, left: menuPosition.left }} role="menu">
                <button type="button" role="menuitem" onClick={() => { onAppendToQueue?.([menuSong]); onActionComplete?.('Đã thêm bài hát vào cuối danh sách phát'); setMenuSong(null); }}><ListEnd size={16} aria-hidden="true" /><span>{t('Thêm vào cuối danh sách phát hiện tại')}</span></button>
                {!(menuSong.provider === 'youtube' && String(menuSong.id).startsWith('youtube:')) && <>
                    <button type="button" role="menuitem" onClick={() => { onStartRadio?.(menuSong); setMenuSong(null); }}><Radio size={16} aria-hidden="true" />{t('Phát bài hát')}</button>
                    <button type="button" role="menuitem" onClick={() => { setAddSong(menuSong); setMenuSong(null); }}><ListPlus size={16} aria-hidden="true" />{t('Thêm vào playlist')}</button>
                    <button type="button" role="menuitem" onClick={() => { setDiscussionSong(menuSong); setMenuSong(null); }}><MessageSquareWarning size={16} aria-hidden="true" />{t('Bình luận / Báo cáo')}</button>
                </>}
            </div>,
            document.body
        )}
        {addSong && <AddToPlaylistPopup song={addSong} multiSelect onClose={() => setAddSong(null)} onAdded={selected => {
            const titles = selected.map(playlist => playlist.title);
            onActionComplete?.(titles.length ? `Đã cập nhật playlist: ${titles.join(', ')}` : 'Đã cập nhật playlist', 'success');
        }} />}
        {discussionSong && <SongDiscussion song={discussionSong} userId={userId} onClose={() => setDiscussionSong(null)} onActionComplete={onActionComplete} />}
        </>
    );
};

export default ExplorePage;
