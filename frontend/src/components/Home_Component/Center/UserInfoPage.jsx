import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useHorizontalRailFade } from '../../../hooks/useHorizontalRailFade';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, CalendarDays, Camera, Check, Copy, Disc3, EllipsisVertical, Globe2, Headphones, ImagePlus, ListChevronsUpDown, ListMusic, LoaderCircle, LockKeyhole, Mic2, Music2, Play, Plus, Save, Trash2, UserCheck, UserPlus, UserRound, UsersRound, X } from 'lucide-react';
import { FastAverageColor } from 'fast-average-color';
import styles from './UserInfoPage.module.css';
import MobileBackButton from '../../UI/MobileBackButton/MobileBackButton';
import { checkUsernameAvailability, followUser, getMyProfile, getPublicProfile, unfollowUser, updateMyProfile } from '../../../api/user';
import { uploadBannerVideoAsset, uploadImageAsset } from '../../../api/cloudinaryService';
import { deleteLibraryItem, getLibraryItem, updateLibraryItem } from '../../../api/LibraryItem';
import { createAlbum } from '../../../api/album';
import { getListeningActivity, getListeningHistory } from '../../../api/listening';
import { getFollowingArtists } from '../../../api/artist';
import { fetchPersonalizedSongSuggestions } from '../../../services/personalizedSongSuggestions';
import { usePreferences } from '../../../context/PreferencesContext';
import CreatorContentManager from './CreatorContentManager';
import ManageLibraryPopup from '../../UI/LibraryActions/ManageLibraryPopup';
import FavoriteSongButton from '../../UI/FavoriteSongButton/FavoriteSongButton';

const count = value => Number(value || 0).toLocaleString();
const defaultCrop = () => ({ x: 50, y: 50, zoom: 1 });
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const getCropTransform = crop => {
    const offsetX = (50 - crop.x) * (crop.zoom - 1);
    const offsetY = (50 - crop.y) * (crop.zoom - 1);
    return `translate(${offsetX}%, ${offsetY}%) scale(${crop.zoom})`;
};

const cropImageFile = async ({ file, sourceUrl, crop, aspect, filename }) => {
    if (!file && !sourceUrl) return undefined;
    // Keep animated banner frames intact; their crop is stored as profile metadata.
    if (aspect !== 1 && (file?.type === 'image/gif' || file?.type === 'video/mp4' || (!file && /\.(?:gif|mp4)(?:$|[?#])/i.test(sourceUrl)))) return file;
    if (!file && crop.x === 50 && crop.y === 50 && crop.zoom === 1) return undefined;
    const imageBlob = file || await fetch(sourceUrl).then(response => {
        if (!response.ok) throw new Error('Không thể tải ảnh để áp dụng khung cắt.');
        return response.blob();
    });
    const image = await createImageBitmap(imageBlob);
    try {
        const width = aspect === 1 ? 512 : 1600;
        const height = Math.round(width / aspect);
        const scale = Math.max(width / image.width, height / image.height) * crop.zoom;
        const drawnWidth = image.width * scale;
        const drawnHeight = image.height * scale;
        const offsetX = (drawnWidth - width) * crop.x / 100;
        const offsetY = (drawnHeight - height) * crop.y / 100;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        context.drawImage(image, -offsetX, -offsetY, drawnWidth, drawnHeight);
        const blob = await new Promise((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('Không thể xử lý ảnh đã căn chỉnh.')), 'image/jpeg', .92));
        return new File([blob], `${filename}.jpg`, { type: 'image/jpeg' });
    } finally {
        image.close();
    }
};

const UserInfoPage = ({ profileUserId = null, onSelectLibraryItem, onPlaySong, onToggleLike, likedSongIds = [], onAvatarChange, onEditStateChange, onUpload, onActionComplete, onContentChanged, contentRefreshKey = 0, isMobilePage = false, listeningHistoryVersion = 0, refreshKey = 0 }) => {
    const { t, language } = usePreferences();
    const [profile, setProfile] = useState(null);
    const [libraries, setLibraries] = useState([]);
    const [libraryColors, setLibraryColors] = useState({});
    const [recentSongs, setRecentSongs] = useState([]);
    const [showAllRecentSongs, setShowAllRecentSongs] = useState(false);
    const [libraryMenuItemId, setLibraryMenuItemId] = useState(null);
    const [libraryMenuPosition, setLibraryMenuPosition] = useState({ top: 8, left: 8 });
    const [editingLibraryItem, setEditingLibraryItem] = useState(null);
    const [deletingLibraryItem, setDeletingLibraryItem] = useState(null);
    const [libraryActionBusy, setLibraryActionBusy] = useState(false);
    const [showCreateAlbumForm, setShowCreateAlbumForm] = useState(false);
    const [newAlbumTitle, setNewAlbumTitle] = useState('');
    const [listeningActivity, setListeningActivity] = useState([]);
    const [activityMonth, setActivityMonth] = useState(() => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), 1);
    });
    const [activityLoading, setActivityLoading] = useState(true);
    const [followingArtists, setFollowingArtists] = useState([]);
    const [suggestedSongs, setSuggestedSongs] = useState([]);
    const [suggestionsLoading, setSuggestionsLoading] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [editOpen, setEditOpen] = useState(false);
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileError, setProfileError] = useState('');
    const [followError, setFollowError] = useState('');
    const [followLoading, setFollowLoading] = useState(false);
    const [draft, setDraft] = useState({ displayName: '', username: '', bio: '' });
    const [usernameStatus, setUsernameStatus] = useState('idle');
    const [avatarFile, setAvatarFile] = useState(null);
    const [bannerFile, setBannerFile] = useState(null);
    const [avatarPreview, setAvatarPreview] = useState('');
    const [bannerPreview, setBannerPreview] = useState('');
    const [avatarCrop, setAvatarCrop] = useState(defaultCrop);
    const [bannerCrop, setBannerCrop] = useState(defaultCrop);
    const [bannerAspect, setBannerAspect] = useState(2.5);
    const [usernameCopied, setUsernameCopied] = useState(false);
    const [isPageScrolling, setIsPageScrolling] = useState(false);
    const pageScrollTimerRef = useRef(null);
    const libraryGridRef = useRef(null);
    useHorizontalRailFade(libraryGridRef, libraries.length);
    const avatarInputRef = useRef(null);
    const bannerInputRef = useRef(null);
    const bannerFrameRef = useRef(null);
    const cropDragRef = useRef(null);
    const colorExtractor = useMemo(() => new FastAverageColor(), []);

    const handlePageScroll = event => {
        const page = event.currentTarget;
        const viewportHeight = page.clientHeight;
        const scrollRange = page.scrollHeight - viewportHeight;
        const thumbHeight = Math.min(viewportHeight, Math.max(28, viewportHeight * viewportHeight / page.scrollHeight));
        const thumbOffset = scrollRange > 0
            ? (page.scrollTop / scrollRange) * (viewportHeight - thumbHeight)
            : 0;
        page.style.setProperty('--page-scrollbar-thumb-height', `${thumbHeight}px`);
        page.style.setProperty('--page-scrollbar-thumb-offset', `${thumbOffset}px`);
        setIsPageScrolling(true);
        window.clearTimeout(pageScrollTimerRef.current);
        pageScrollTimerRef.current = window.setTimeout(() => setIsPageScrolling(false), 700);
    };

    useEffect(() => () => window.clearTimeout(pageScrollTimerRef.current), []);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setLoadError(false);
        if (profileUserId) {
            setLibraries([]);
            setRecentSongs([]);
            setFollowingArtists([]);
            setListeningActivity([]);
            getPublicProfile(profileUserId)
                .then(async publicProfile => {
                    if (!active) return;
                    if (!publicProfile.isSelf) {
                        setProfile(publicProfile);
                        return;
                    }

                    const [profileResult, libraryResult, historyResult, followingResult] = await Promise.allSettled([
                        getMyProfile(), getLibraryItem(), getListeningHistory(), getFollowingArtists()
                    ]);
                    if (!active) return;
                    if (profileResult.status === 'fulfilled') {
                        setProfile(profileResult.value);
                        onAvatarChange?.(profileResult.value?.avatar || null);
                    } else {
                        setLoadError(true);
                    }
                    if (libraryResult.status === 'fulfilled') setLibraries(Array.isArray(libraryResult.value) ? libraryResult.value : []);
                    if (historyResult.status === 'fulfilled') setRecentSongs(Array.isArray(historyResult.value) ? historyResult.value : []);
                    if (followingResult.status === 'fulfilled') setFollowingArtists(Array.isArray(followingResult.value) ? followingResult.value : []);
                })
                .catch(() => { if (active) setLoadError(true); })
                .finally(() => { if (active) setLoading(false); });
            return () => { active = false; };
        }

        Promise.allSettled([getMyProfile(), getLibraryItem(), getListeningHistory(), getFollowingArtists()])
            .then(([profileResult, libraryResult, historyResult, followingResult]) => {
                if (!active) return;
                if (profileResult.status === 'fulfilled') {
                    setProfile(profileResult.value);
                    onAvatarChange?.(profileResult.value?.avatar || null);
                }
                else setLoadError(true);
                if (libraryResult.status === 'fulfilled') setLibraries(Array.isArray(libraryResult.value) ? libraryResult.value : []);
                if (historyResult.status === 'fulfilled') setRecentSongs(Array.isArray(historyResult.value) ? historyResult.value : []);
                if (followingResult.status === 'fulfilled') setFollowingArtists(Array.isArray(followingResult.value) ? followingResult.value : []);
            })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [profileUserId, refreshKey]);

    useEffect(() => {
        if (!listeningHistoryVersion || (profileUserId && profile?.isSelf !== true)) return undefined;
        let active = true;
        getListeningHistory()
            .then(history => { if (active) setRecentSongs(Array.isArray(history) ? history : []); })
            .catch(() => {});
        return () => { active = false; };
    }, [listeningHistoryVersion, profileUserId, profile?.isSelf]);

    useEffect(() => {
        let active = true;
        if (profileUserId && profile?.isSelf !== true) {
            setListeningActivity([]);
            setActivityLoading(false);
            return () => { active = false; };
        }
        setActivityLoading(true);
        getListeningActivity(activityMonth.getFullYear(), activityMonth.getMonth() + 1)
            .then(rows => { if (active) setListeningActivity(Array.isArray(rows) ? rows : []); })
            .catch(() => { if (active) setListeningActivity([]); })
            .finally(() => { if (active) setActivityLoading(false); });
        return () => { active = false; };
    }, [profileUserId, profile?.isSelf, activityMonth, listeningHistoryVersion, refreshKey]);

    useEffect(() => {
        let active = true;
        if (!profile?.id || (profileUserId && !profile.isSelf)) {
            setSuggestedSongs([]);
            setSuggestionsLoading(false);
            return () => { active = false; };
        }
        setSuggestionsLoading(true);
        fetchPersonalizedSongSuggestions({ limit: 6 })
            .then(songs => { if (active) setSuggestedSongs(songs); })
            .catch(() => { if (active) setSuggestedSongs([]); })
            .finally(() => { if (active) setSuggestionsLoading(false); });
        return () => { active = false; };
    }, [profile?.id, profile?.isSelf, profileUserId, listeningHistoryVersion, refreshKey]);

    const ownedItems = useMemo(() => libraries
        .filter(item => item.owner === 'Bạn' || item.isOwner)
        .map(item => ({ ...item, type: item.type || (item.albumId ? 'album' : 'playlist') })), [libraries]);
    const publicPlaylists = useMemo(() => Array.isArray(profile?.publicPlaylists)
        ? profile.publicPlaylists.map(item => ({ ...item, type: 'playlist', isOwner: false, isPublic: true }))
        : [], [profile?.publicPlaylists]);

    const artistRecommendations = useMemo(() => {
        const recommendations = new Map();
        const normalizeArtist = value => String(value || '').trim().toLocaleLowerCase();
        const unknownArtists = new Set(['unknown artist', 'chưa rõ nghệ sĩ']);

        recentSongs.forEach(song => {
            const name = String(song.artist || song.artistName || song.artist_name || '').trim();
            const key = normalizeArtist(name);
            if (!key || unknownArtists.has(key) || recommendations.has(key)) return;
            recommendations.set(key, {
                name,
                avatar: song.artistAvatar || song.artist_avatar || song.cover || '',
                fromListeningHistory: true,
            });
        });

        followingArtists.forEach(artist => {
            const name = String(artist.name || artist.artistName || artist.artist_name || '').trim();
            const key = normalizeArtist(name);
            if (!key || recommendations.has(key)) {
                if (key && recommendations.has(key)) {
                    const current = recommendations.get(key);
                    recommendations.set(key, {
                        ...current,
                        avatar: current.avatar || artist.avatar || artist.cover || '',
                        followers: artist.followers ?? artist.followerCount ?? 0,
                        isFollowing: true,
                    });
                }
                return;
            }
            recommendations.set(key, {
                name,
                avatar: artist.avatar || artist.cover || '',
                followers: artist.followers ?? artist.followerCount ?? 0,
                isFollowing: true,
                fromListeningHistory: false,
            });
        });

        return [...recommendations.values()].slice(0, 4);
    }, [followingArtists, recentSongs]);

    useEffect(() => {
        let active = true;
        const targets = [
            ...ownedItems.map(item => [`${item.type}-${item.id}`, item.cover || item.avatar]),
            ...publicPlaylists.map(item => [`${item.type}-${item.id}`, item.cover || item.avatar])
        ].filter(([, url]) => url);
        Promise.all(targets.map(async ([key, url]) => {
            try {
                const image = new Image();
                image.crossOrigin = 'anonymous';
                image.src = url;
                await image.decode();
                const result = colorExtractor.getColor(image, {
                    algorithm: 'dominant', mode: 'speed', step: 4,
                    left: Math.round(image.naturalWidth * .2),
                    top: Math.round(image.naturalHeight * .12),
                    width: Math.max(1, Math.round(image.naturalWidth * .6)),
                    height: Math.max(1, Math.round(image.naturalHeight * .76)),
                    ignoredColor: [0, 0, 0, 255, 72], defaultColor: [110, 120, 128, 255]
                });
                return [key, result.error ? null : result.rgb];
            } catch { return [key, null]; }
        })).then(colors => { if (active) setLibraryColors(Object.fromEntries(colors.filter(([, color]) => color))); });
        return () => { active = false; };
    }, [colorExtractor, ownedItems, publicPlaylists]);

    useEffect(() => () => colorExtractor.destroy(), [colorExtractor]);

    useEffect(() => {
        if (!libraryMenuItemId) return undefined;
        const closeMenu = event => {
            if (!event.target.closest?.('[data-library-quick-actions]')) setLibraryMenuItemId(null);
        };
        document.addEventListener('pointerdown', closeMenu);
        return () => document.removeEventListener('pointerdown', closeMenu);
    }, [libraryMenuItemId]);

    useEffect(() => {
        const bannerFrame = bannerFrameRef.current;
        if (!bannerFrame || typeof ResizeObserver === 'undefined') return undefined;
        const updateAspect = () => {
            const { width, height } = bannerFrame.getBoundingClientRect();
            if (width > 0 && height > 0) setBannerAspect(width / height);
        };
        const observer = new ResizeObserver(updateAspect);
        observer.observe(bannerFrame);
        updateAspect();
        return () => observer.disconnect();
    }, [loading, profile]);
    const dateLocale = language === 'en' ? 'en-US' : 'vi-VN';
    const joinedDate = profile?.createdAt
        ? new Intl.DateTimeFormat(dateLocale, { month: 'long', year: 'numeric' }).format(new Date(profile.createdAt))
        : null;
    const avatar = profile?.avatar || import.meta.env.VITE_DEFAULT_AVATAR;
    const username = profile?.username || t('Người dùng MUSI');
    const displayName = profile?.displayName || profile?.display_name || profile?.fullName || profile?.full_name || username;
    const followerCount = profile?.followerCount ?? profile?.followersCount ?? profile?.followers_count ?? 0;
    const isOwnProfile = !profileUserId || profile?.isSelf === true;
    const handleSaveLibraryItem = async payload => {
        if (!editingLibraryItem) return;
        setLibraryActionBusy(true);
        try {
            const updated = await updateLibraryItem(editingLibraryItem.id, editingLibraryItem.type, payload);
            setLibraries(items => items.map(item => item.id === updated.id ? { ...item, ...updated } : item));
            setEditingLibraryItem(null);
            onActionComplete?.(t('Đã cập nhật thành công'));
            onContentChanged?.();
        } catch (error) {
            onActionComplete?.(error.response?.data?.message || t('Không thể cập nhật mục này'), 'error');
        } finally {
            setLibraryActionBusy(false);
        }
    };
    const handleToggleLibraryVisibility = async item => {
        setLibraryActionBusy(true);
        try {
            const updated = await updateLibraryItem(item.id, item.type, { isPublic: !(item.isPublic ?? item.is_public !== false) });
            setLibraries(items => items.map(current => current.id === updated.id ? { ...current, ...updated } : current));
            setLibraryMenuItemId(null);
            onActionComplete?.(t('Đã cập nhật quyền riêng tư'));
            onContentChanged?.();
        } catch (error) {
            onActionComplete?.(error.response?.data?.message || t('Không thể cập nhật quyền riêng tư'), 'error');
        } finally {
            setLibraryActionBusy(false);
        }
    };
    const handleDeleteLibraryContent = async () => {
        if (!deletingLibraryItem) return;
        setLibraryActionBusy(true);
        try {
            await deleteLibraryItem(deletingLibraryItem.id, deletingLibraryItem.type);
            setLibraries(items => items.filter(item => item.id !== deletingLibraryItem.id));
            setDeletingLibraryItem(null);
            onActionComplete?.(t(deletingLibraryItem.type === 'album' ? 'Đã xóa album.' : 'Đã xóa playlist.'));
            onContentChanged?.();
        } catch (error) {
            onActionComplete?.(error.response?.data?.message || t('Không thể xóa mục này'), 'error');
        } finally {
            setLibraryActionBusy(false);
        }
    };
    const handleCreateAlbum = async event => {
        event.preventDefault();
        if (!newAlbumTitle.trim()) return;
        setLibraryActionBusy(true);
        try {
            const album = await createAlbum({ title: newAlbumTitle.trim() });
            setLibraries(items => [{ ...album, type: 'album', owner: 'Bạn', isOwner: true, isPublic: album.is_public !== false }, ...items.filter(item => item.id !== album.id)]);
            setNewAlbumTitle('');
            setShowCreateAlbumForm(false);
            onActionComplete?.(t('Đã tạo album.'));
            onContentChanged?.();
        } catch (error) {
            onActionComplete?.(error.response?.data?.message || t('Không thể tạo album.'), 'error');
        } finally {
            setLibraryActionBusy(false);
        }
    };
    const biography = profile?.bio || profile?.biography || profile?.about || '';
    const bannerUrl = profile?.bannerUrl || profile?.banner_url || '';
    const canUseAnimatedBanner = ['member', 'admin', 'super_admin'].includes(profile?.role);
    const bannerIsGif = bannerFile?.type === 'image/gif' || (!bannerFile && /\.gif(?:$|[?#])/i.test(bannerUrl));
    const bannerIsVideo = bannerFile?.type === 'video/mp4' || (!bannerFile && /\.mp4(?:$|[?#])/i.test(bannerUrl));
    const bannerIsAnimated = bannerIsGif || bannerIsVideo;
    const savedBannerCrop = {
        x: Number(profile?.bannerCrop?.x ?? profile?.banner_crop_x ?? 50),
        y: Number(profile?.bannerCrop?.y ?? profile?.banner_crop_y ?? 50),
        zoom: Number(profile?.bannerCrop?.zoom ?? profile?.banner_crop_zoom ?? 1)
    };
    const activityDateLocale = language === 'en' ? 'en-US' : 'vi-VN';
    const activityDays = useMemo(() => {
        const year = activityMonth.getFullYear();
        const monthIndex = activityMonth.getMonth();
        const dayCount = new Date(year, monthIndex + 1, 0).getDate();
        const activityByDate = new Map(listeningActivity.map(item => [item.date, Number(item.listenedSeconds) || 0]));
        const days = Array.from({ length: dayCount }, (_, index) => {
            const date = new Date(year, monthIndex, index + 1);
            const dateKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(index + 1).padStart(2, '0')}`;
            const seconds = activityByDate.get(dateKey) || 0;
            const minutes = Math.round(seconds / 60);
            const level = seconds <= 0 ? 0 : minutes < 5 ? 1 : minutes < 20 ? 2 : minutes < 60 ? 3 : 4;
            return { date, dateKey, seconds, level };
        });
        return { days };
    }, [activityMonth, language, listeningActivity]);
    const activityMonthLabel = new Intl.DateTimeFormat(activityDateLocale, { month: 'long', year: 'numeric' }).format(activityMonth);
    const activityTotalSeconds = listeningActivity.reduce((sum, item) => sum + (Number(item.listenedSeconds) || 0), 0);
    const activityTotalLabel = activityTotalSeconds >= 3600
        ? `${(activityTotalSeconds / 3600).toFixed(1)} ${t('giờ nghe')}`
        : `${Math.round(activityTotalSeconds / 60)} ${t('phút nghe')}`;
    const shiftActivityMonth = amount => setActivityMonth(current => new Date(current.getFullYear(), current.getMonth() + amount, 1));
    const renderFollowActionGroup = () => <div className={styles.followActionGroup}>
        <button type="button" className={`${styles.followButton} liquid-glass`} onClick={handleToggleFollow} disabled={followLoading} aria-pressed={Boolean(profile.isFollowing)}>
            {followLoading ? <LoaderCircle size={17} className={styles.followSpinner} /> : profile.isFollowing ? <UserCheck size={17} /> : <UserPlus size={17} />}
            {t(followLoading ? 'Đang cập nhật...' : profile.isFollowing ? 'Đang theo dõi' : 'Theo dõi')}
        </button>
        {followError && <span className={styles.followError} role="alert">{followError}</span>}
    </div>;
    const renderBioFollowGroup = (includeFollow = true) => <div className={styles.bioFollowGroup}>
        <div className={`${styles.bannerBio} liquid-glass`}>
            <span>{t('Tiểu sử')}</span>
            <p>{biography || t('Chưa có tiểu sử')}</p>
        </div>
        {includeFollow && !isOwnProfile && renderFollowActionGroup()}
    </div>;
    const renderActivityCalendar = () => <section className={`${styles.bannerActivity} liquid-glass`} aria-label={t('Lịch hoạt động')}>
        <div className={styles.sideHeading}>
            <div><span className={styles.eyebrow}>{t('HOẠT ĐỘNG CỦA BẠN')}</span><h2>{t('Lịch hoạt động')}</h2></div>
        </div>
        <div className={styles.activityMonthRow}>
            <strong>{activityMonthLabel}</strong>
            <div>
                <button type="button" onClick={() => shiftActivityMonth(-1)} aria-label={t('Tháng trước')}><ArrowLeft size={14} /></button>
                <button type="button" onClick={() => shiftActivityMonth(1)} disabled={activityMonth.getFullYear() === new Date().getFullYear() && activityMonth.getMonth() === new Date().getMonth()} aria-label={t('Tháng sau')}><ArrowRight size={14} /></button>
            </div>
        </div>
        <div className={`${styles.activityCalendar} ${activityLoading ? styles.activityLoading : ''}`} aria-busy={activityLoading}>
            {activityDays.days.map(day => {
                const duration = day.seconds >= 3600
                    ? `${(day.seconds / 3600).toFixed(1)} ${t('giờ nghe')}`
                    : `${Math.round(day.seconds / 60)} ${t('phút nghe')}`;
                const today = new Date();
                const isToday = day.date.getFullYear() === today.getFullYear()
                    && day.date.getMonth() === today.getMonth()
                    && day.date.getDate() === today.getDate();
                return <span key={day.dateKey} role="img" className={`${styles.activityDay} ${styles[`activityLevel${day.level}`]} ${isToday ? styles.activityToday : ''}`} aria-label={`${new Intl.DateTimeFormat(activityDateLocale, { dateStyle: 'long' }).format(day.date)} · ${duration}`} />;
            })}
        </div>
        <div className={styles.activityFooter}>
            <span>{activityTotalLabel}</span>
            <div className={styles.activityLegend} aria-label={t('Ít hoạt động đến nhiều hoạt động')}>
                <span>{t('Ít')}</span>
                {[0, 1, 2, 3, 4].map(level => <i key={level} className={styles[`activityLevel${level}`]} />)}
                <span>{t('Nhiều')}</span>
            </div>
        </div>
    </section>;

    useEffect(() => {
        if (!avatarFile) { setAvatarPreview(''); return undefined; }
        const url = URL.createObjectURL(avatarFile);
        setAvatarPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [avatarFile]);

    useEffect(() => {
        if (!bannerFile) { setBannerPreview(''); return undefined; }
        const url = URL.createObjectURL(bannerFile);
        setBannerPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [bannerFile]);

    useEffect(() => {
        if (!editOpen) return;
        setDraft({ displayName, username: profile?.username || '', bio: biography });
        setUsernameStatus('idle');
        setAvatarFile(null);
        setBannerFile(null);
        setAvatarCrop(defaultCrop());
        setBannerCrop({
            x: Number(profile?.bannerCrop?.x ?? profile?.banner_crop_x ?? 50),
            y: Number(profile?.bannerCrop?.y ?? profile?.banner_crop_y ?? 50),
            zoom: Number(profile?.bannerCrop?.zoom ?? profile?.banner_crop_zoom ?? 1)
        });
        setProfileError('');
    }, [editOpen]);

    useEffect(() => {
        if (!editOpen) return undefined;
        const username = draft.username.trim();
        if (!/^[A-Za-z0-9._-]{2,50}$/.test(username)) {
            setUsernameStatus(username ? 'invalid' : 'idle');
            return undefined;
        }
        if (username.toLocaleLowerCase() === String(profile?.username || '').toLocaleLowerCase()) {
            setUsernameStatus('available');
            return undefined;
        }
        let active = true;
        setUsernameStatus('checking');
        const timer = window.setTimeout(() => {
            checkUsernameAvailability(username)
                .then(available => { if (active) setUsernameStatus(available ? 'available' : 'taken'); })
                .catch(() => { if (active) setUsernameStatus('error'); });
        }, 350);
        return () => { active = false; window.clearTimeout(timer); };
    }, [editOpen, draft.username, profile?.username]);

    useEffect(() => {
        if (!editOpen) return undefined;
        const onKeyDown = event => {
            if (event.key === 'Escape' && !savingProfile) setEditOpen(false);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [editOpen, savingProfile]);

    useEffect(() => {
        onEditStateChange?.(Boolean(isMobilePage && editOpen && isOwnProfile));
        return () => onEditStateChange?.(false);
    }, [editOpen, isMobilePage, isOwnProfile, onEditStateChange]);

    const handleImageSelect = (event, setFile, setCrop, allowGif = false) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        const isAnimatedBanner = file.type === 'image/gif' || file.type === 'video/mp4';
        if (isAnimatedBanner && !allowGif) {
            setProfileError(t('Banner động chỉ dành cho hội viên và quản trị viên.'));
            return;
        }
        if (isAnimatedBanner && file.size > 100 * 1024 * 1024) {
            setProfileError(t('Banner động không được vượt quá 100 MB.'));
            return;
        }
        const allowedTypes = allowGif
            ? ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4']
            : ['image/jpeg', 'image/png', 'image/webp'];
        const maxSize = 8 * 1024 * 1024;
        if (!allowedTypes.includes(file.type) || file.size > maxSize) {
            setProfileError(t(allowGif ? 'Ảnh banner JPG, PNG hoặc WebP tối đa 8 MB.' : 'Chọn ảnh JPG, PNG hoặc WebP tối đa 8 MB.'));
            return;
        }
        setProfileError('');
        setCrop(defaultCrop());
        setFile(file);
    };

    const startCropDrag = (event, crop) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        event.preventDefault();
        const rect = event.currentTarget.getBoundingClientRect();
        cropDragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, width: rect.width, height: rect.height, crop };
        if (event.currentTarget.setPointerCapture) event.currentTarget.setPointerCapture(event.pointerId);
    };

    const moveCropDrag = (event, setCrop) => {
        const drag = cropDragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const deltaX = event.clientX - drag.startX;
        const deltaY = event.clientY - drag.startY;
        setCrop({ ...drag.crop, x: clamp(drag.crop.x - deltaX / drag.width * 100, 0, 100), y: clamp(drag.crop.y - deltaY / drag.height * 100, 0, 100) });
    };

    const endCropDrag = event => {
        if (cropDragRef.current?.pointerId === event.pointerId) cropDragRef.current = null;
    };

    const handleSaveProfile = async event => {
        event.preventDefault();
        setProfileError('');
        setSavingProfile(true);
        try {
            const [avatarUploadFile, bannerUploadFile] = await Promise.all([
                cropImageFile({ file: avatarFile, sourceUrl: avatar, crop: avatarCrop, aspect: 1, filename: 'profile-avatar' }),
                cropImageFile({ file: bannerFile, sourceUrl: bannerUrl, crop: bannerCrop, aspect: bannerAspect, filename: 'profile-banner' })
            ]);
            const [avatarAsset, bannerAsset] = await Promise.all([
                avatarUploadFile ? uploadImageAsset(avatarUploadFile, undefined, { purpose: 'profile-avatar' }) : Promise.resolve(undefined),
                bannerUploadFile
                    ? (bannerUploadFile.type === 'video/mp4'
                        ? uploadBannerVideoAsset(bannerUploadFile)
                        : uploadImageAsset(bannerUploadFile, undefined, { purpose: 'profile-banner' }))
                    : Promise.resolve(undefined)
            ]);
            const payload = { ...draft };
            if (avatarAsset) payload.avatar = avatarAsset;
            if (bannerAsset) payload.banner = bannerAsset;
            const uploadedBannerIsAnimated = bannerUploadFile?.type === 'image/gif' || bannerUploadFile?.type === 'video/mp4';
            payload.bannerCrop = uploadedBannerIsAnimated || (!bannerUploadFile && bannerIsAnimated)
                ? bannerCrop
                : defaultCrop();
            const updated = await updateMyProfile(payload);
            onAvatarChange?.(updated?.avatar || null);
            setProfile(current => ({
                ...current,
                ...updated,
                display_name: updated.displayName,
                banner_url: updated.bannerUrl,
                bannerUrl: updated.bannerUrl
            }));
            setEditOpen(false);
        } catch (error) {
            setProfileError(error.response?.data?.error || error.message || t('Không thể cập nhật hồ sơ.'));
        } finally {
            setSavingProfile(false);
        }
    };

    const handleCopyUsername = async () => {
        try {
            await navigator.clipboard.writeText(profile.username || String(profile.id || '').slice(0, 8));
            setUsernameCopied(true);
            window.setTimeout(() => setUsernameCopied(false), 1400);
        } catch {
            setUsernameCopied(false);
        }
    };

    const handleToggleFollow = async () => {
        if (!profile?.id || isOwnProfile || followLoading) return;
        setFollowError('');
        setFollowLoading(true);
        try {
            const update = profile.isFollowing ? await unfollowUser(profile.id) : await followUser(profile.id);
            setProfile(current => ({ ...current, ...update }));
        } catch {
            setFollowError(t('Không thể cập nhật trạng thái theo dõi.'));
        } finally {
            setFollowLoading(false);
        }
    };

    const profileEditPanel = <section className={`${styles.editModal} ${isMobilePage ? styles.mobileEditPanel : ''} ${!isMobilePage ? 'liquid-glass-panel' : ''}`} role={isMobilePage ? undefined : 'dialog'} aria-modal={isMobilePage ? undefined : 'true'} aria-labelledby="profile-edit-title">
        <header className={`${styles.modalHeader} ${isMobilePage ? styles.mobileEditHeader : ''}`}>
            {isMobilePage && <MobileBackButton className={styles.editBackButton} onClick={() => !savingProfile && setEditOpen(false)} />}
            <div>{!isMobilePage && <span className={styles.eyebrow}>{t('HỒ SƠ CÁ NHÂN')}</span>}<h2 id="profile-edit-title">{t('Chỉnh sửa hồ sơ')}</h2></div>
            {!isMobilePage && <button type="button" className={styles.modalClose} onClick={() => setEditOpen(false)} disabled={savingProfile} aria-label={t('Đóng')}><X size={21} /></button>}
        </header>
        <form className={styles.editForm} onSubmit={handleSaveProfile}>
            <div className={styles.imageFields}>
                <div className={styles.imageField}>
                    <span>{t('Ảnh đại diện')}</span>
                    <span className={`${styles.avatarPicker} ${styles.cropPreview}`} onPointerDown={event => startCropDrag(event, avatarCrop)} onPointerMove={event => moveCropDrag(event, setAvatarCrop)} onPointerUp={endCropDrag} onPointerCancel={endCropDrag} onLostPointerCapture={endCropDrag} role="img" aria-label={t('Kéo ảnh để căn chỉnh')}>
                        {(avatarPreview || avatar) ? <img src={avatarPreview || avatar} alt="" style={{ objectPosition: `${avatarCrop.x}% ${avatarCrop.y}%`, transform: getCropTransform(avatarCrop) }} draggable="false" /> : <UserRound size={26} />}
                        <i><ImagePlus size={16} /></i>
                    </span>
                    <button type="button" className={styles.chooseImage} onClick={() => avatarInputRef.current?.click()}>{t('Chọn ảnh')}</button>
                    <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={event => handleImageSelect(event, setAvatarFile, setAvatarCrop)} />
                    {(avatarPreview || avatar) && <label className={styles.cropControl}><span>{t('Thu phóng')}</span><input type="range" min="1" max="3" step="0.01" value={avatarCrop.zoom} aria-label={t('Thu phóng ảnh đại diện')} onChange={event => setAvatarCrop(current => ({ ...current, zoom: Number(event.target.value) }))} /></label>}
                </div>
                <div className={styles.imageField}>
                    <span>{t('Ảnh banner')}</span>
                    <span className={`${styles.bannerPicker} ${styles.cropPreview}`} style={{ aspectRatio: String(bannerAspect) }} onPointerDown={event => startCropDrag(event, bannerCrop)} onPointerMove={event => moveCropDrag(event, setBannerCrop)} onPointerUp={endCropDrag} onPointerCancel={endCropDrag} onLostPointerCapture={endCropDrag} role="img" aria-label={t('Kéo ảnh để căn chỉnh')}>
                        {(bannerPreview || bannerUrl) && (bannerIsVideo
                            ? <video src={bannerPreview || bannerUrl} autoPlay loop muted playsInline style={{ objectPosition: `${bannerCrop.x}% ${bannerCrop.y}%`, transform: getCropTransform(bannerCrop) }} />
                            : <img src={bannerPreview || bannerUrl} alt="" style={{ objectPosition: `${bannerCrop.x}% ${bannerCrop.y}%`, transform: getCropTransform(bannerCrop) }} draggable="false" />)}
                        <i><ImagePlus size={17} /></i>
                    </span>
                    <button type="button" className={styles.chooseImage} onClick={() => bannerInputRef.current?.click()}>{t('Chọn ảnh')}</button>
                    <input ref={bannerInputRef} type="file" accept={canUseAnimatedBanner ? 'image/jpeg,image/png,image/webp,image/gif,video/mp4' : 'image/jpeg,image/png,image/webp'} onChange={event => handleImageSelect(event, setBannerFile, setBannerCrop, canUseAnimatedBanner)} />
                    {(bannerPreview || bannerUrl) && <label className={styles.cropControl}><span>{t('Thu phóng')}</span><input type="range" min="1" max="3" step="0.01" value={bannerCrop.zoom} aria-label={t('Thu phóng ảnh banner')} onChange={event => setBannerCrop(current => ({ ...current, zoom: Number(event.target.value) }))} /></label>}
                </div>
                <p className={styles.cropHint}>{t('Kéo ảnh trong khung để đổi vị trí')}</p>
            </div>
            <label className={styles.formField}><span>{t('Tên hiển thị')}</span><input required maxLength={120} value={draft.displayName} onChange={event => setDraft(current => ({ ...current, displayName: event.target.value }))} /></label>
            <label className={styles.formField}><span>{t('Username')}</span><div className={`${styles.usernameInput} ${usernameStatus === 'available' ? styles.usernameAvailable : ''} ${usernameStatus === 'taken' || usernameStatus === 'invalid' ? styles.usernameUnavailable : ''}`}><span>@</span><input required minLength={2} maxLength={50} pattern="[A-Za-z0-9._-]{2,50}" value={draft.username} aria-invalid={usernameStatus === 'taken' || usernameStatus === 'invalid'} aria-describedby="username-availability" onChange={event => setDraft(current => ({ ...current, username: event.target.value }))} /></div><small id="username-availability" className={`${styles.usernameFeedback} ${usernameStatus === 'available' ? styles.usernameFeedbackAvailable : ''} ${usernameStatus === 'taken' || usernameStatus === 'invalid' ? styles.usernameFeedbackUnavailable : ''}`} aria-live="polite">{usernameStatus === 'available' ? t('Có thể sử dụng') : usernameStatus === 'taken' ? t('Đã được sử dụng') : usernameStatus === 'invalid' ? t('Dùng 2–50 ký tự: chữ, số, dấu chấm, _ hoặc -') : usernameStatus === 'checking' ? t('Đang kiểm tra...') : usernameStatus === 'error' ? t('Chưa thể kiểm tra username') : ''}</small></label>
            <label className={styles.formField}><span>{t('Tiểu sử')} <small>{draft.bio.length}/300</small></span><textarea maxLength={300} rows={4} value={draft.bio} onChange={event => setDraft(current => ({ ...current, bio: event.target.value }))} /></label>
            <section className={styles.bioPreviewSection} aria-label={t('Xem trước tiểu sử')}>
                <p className={styles.bioPreviewTitle}>{t('Xem trước tiểu sử')}</p>
                <div className={`${styles.bannerBio} ${styles.bioPreview} liquid-glass`}><span>{t('Tiểu sử')}</span><p>{draft.bio || t('Chưa có tiểu sử')}</p></div>
            </section>
            <p className={styles.modalHint}>{t('Ảnh đại diện: JPG, PNG hoặc WebP tối đa 8 MB · banner tĩnh tối đa 8 MB; GIF và MP4 dành cho hội viên và quản trị viên tối đa 100 MB.')}</p>
            {profileError && <p className={styles.modalError} role="alert">{profileError}</p>}
            <button className={styles.saveProfile} type="submit" disabled={savingProfile || usernameStatus === 'taken' || usernameStatus === 'checking' || usernameStatus === 'invalid'}>
                {savingProfile ? <LoaderCircle size={17} className={styles.spinner} /> : <Save size={17} />}
                {t(savingProfile ? 'Đang lưu...' : 'Lưu thay đổi')}
            </button>
        </form>
    </section>;

    if (editOpen && isOwnProfile && isMobilePage) return <main className={`${styles.page} ${styles.mobileEditPage}`} data-scrollbar-visible={isPageScrolling ? 'true' : undefined} onScroll={handlePageScroll}>
        <div className={styles.pageScrollbarIndicator} aria-hidden="true" />
        {profileEditPanel}
    </main>;

    if (loading) return <main className={styles.page} data-scrollbar-visible={isPageScrolling ? 'true' : undefined} onScroll={handlePageScroll} aria-busy="true" aria-label={t('Đang tải dữ liệu...')}>
        <div className={styles.pageScrollbarIndicator} aria-hidden="true" />
        <div className={styles.layout}>
            <div className={styles.primaryColumn}>
                <section className={styles.heroSkeleton}><i /><span><b /><b /><b /><b /><b /><b /></span></section>
                <section className={styles.profileDetailsSkeleton}>
                    <div><i />{[0, 1, 2, 3, 4].map(item => <b key={item} />)}</div>
                    <div><i /><span>{Array.from({ length: 28 }, (_, item) => <b key={item} />)}</span></div>
                </section>
                <section className={styles.librarySkeleton}><i /><div className={styles.librarySkeletonRail}>{[0, 1, 2, 3, 4].map(item => <b key={item} />)}</div></section>
            </div>
            <aside className={styles.sideColumn}><section className={styles.sideSkeleton}><i />{[0, 1, 2].map(item => <b key={item} />)}</section></aside>
        </div>
    </main>;

    if (loadError || !profile) return <main className={styles.page} data-scrollbar-visible={isPageScrolling ? 'true' : undefined} onScroll={handlePageScroll}><div className={styles.pageScrollbarIndicator} aria-hidden="true" /><div className={styles.emptyState}><UserRound size={28} /><h1>{t('Không thể tải hồ sơ')}</h1><p>{t('Hãy thử tải lại trang.')}</p></div></main>;

    return <main className={styles.page} data-scrollbar-visible={isPageScrolling ? 'true' : undefined} onScroll={handlePageScroll}>
        <div className={styles.pageScrollbarIndicator} aria-hidden="true" />
        <div className={styles.layout}>
            <div className={styles.primaryColumn}>
                <section className={`${styles.profileCard} ${!isOwnProfile ? styles.publicProfileCard : ''}`} aria-label={t(isOwnProfile ? 'Hồ sơ của tôi' : 'Hồ sơ người dùng')}>
                    <div ref={bannerFrameRef} className={`${styles.banner} ${bannerUrl ? styles.hasBannerImage : ''}`} aria-hidden="true">
                        {bannerUrl && (bannerIsVideo
                            ? <video className={styles.bannerImage} src={bannerUrl} autoPlay loop muted playsInline style={{ objectPosition: `${savedBannerCrop.x}% ${savedBannerCrop.y}%`, transform: `scale(${savedBannerCrop.zoom})` }} />
                            : <img className={styles.bannerImage} src={bannerUrl} alt="" style={{ objectPosition: `${savedBannerCrop.x}% ${savedBannerCrop.y}%`, transform: `scale(${savedBannerCrop.zoom})` }} />)}
                        <span className={styles.bannerShade} />
                        {!bannerUrl && <><span /><span /><span /><i /><i /></>}
                    </div>
                    <div className={styles.profileContent}>
                        <div className={styles.avatar}>{avatar ? <img src={avatar} alt={t('Ảnh đại diện')} /> : <UserRound size={42} />}</div>
                        <div className={styles.identity}>
                            <h1>{displayName}</h1>
                            <div className={styles.handleRow}>
                                <p className={styles.handle}>@{profile.username || String(profile.id || '').slice(0, 8)}</p>
                                <button type="button" className={`${styles.copyUsername} liquid-glass`} onClick={handleCopyUsername} aria-label={t(usernameCopied ? 'Đã sao chép username' : 'Sao chép username')}>
                                    {usernameCopied ? <Check size={16} /> : <Copy size={16} />}
                                </button>
                            </div>
                            <div className={styles.mobileProfileAction}>
                                {isOwnProfile
                                    ? <button type="button" className={`${styles.mobileProfileEditButton} liquid-glass`} onClick={() => setEditOpen(true)}><Camera size={17} />{t('Chỉnh sửa hồ sơ')}</button>
                                    : renderFollowActionGroup()}
                            </div>
                            <div className={styles.profileMeta}>
                                <span><strong>{count(followerCount)}</strong><small>{t('người theo dõi')}</small></span>
                                <span><strong>{count(profile.followingCount ?? followingArtists.length)}</strong><small>{t('Đang theo dõi')}</small></span>
                            </div>
                            {joinedDate && <div className={styles.joinedRow}><CalendarDays size={14} />{t('Tham gia')} {joinedDate}</div>}
                        </div>
                    </div>
                    {renderBioFollowGroup()}
                    {isOwnProfile && renderActivityCalendar()}
                    {isOwnProfile && <div className={styles.bannerEditGroup}>
                        <button type="button" className={`${styles.bannerEdit} liquid-glass`} onClick={() => setEditOpen(true)}>
                            <Camera size={16} />{t('Chỉnh sửa hồ sơ')}
                        </button>
                    </div>}
                </section>

                <div className={styles.mobileProfileDetails}>
                    {renderBioFollowGroup(false)}
                    {isOwnProfile && renderActivityCalendar()}
                </div>

                {(isOwnProfile || profileUserId) && <section className={styles.librarySection}>
                    <div className={styles.sectionHeading}>
                        <div><span className={styles.eyebrow}>{t(isOwnProfile ? 'THƯ VIỆN' : 'THƯ VIỆN CÔNG KHAI')}</span><h2>{t(isOwnProfile ? 'Playlist và Album của tôi' : 'Playlist công khai')}</h2></div>
                        <div className={styles.libraryHeadingActions}>
                            {isOwnProfile && <button type="button" className={styles.createAlbumButton} onClick={() => setShowCreateAlbumForm(value => !value)}><Plus size={15} aria-hidden="true" />{t('Tạo album')}</button>}
                        </div>
                    </div>
                    {showCreateAlbumForm && isOwnProfile && <form className={styles.createAlbumInline} onSubmit={handleCreateAlbum}>
                        <input aria-label={t('Tên album')} autoFocus maxLength={200} placeholder={t('Nhập tên album')} value={newAlbumTitle} onChange={event => setNewAlbumTitle(event.target.value)} />
                        <button type="submit" disabled={libraryActionBusy || !newAlbumTitle.trim()}>{libraryActionBusy ? t('Đang tạo...') : t('Tạo')}</button>
                        <button type="button" onClick={() => { setShowCreateAlbumForm(false); setNewAlbumTitle(''); }}>{t('Hủy')}</button>
                    </form>}
                    {(isOwnProfile ? ownedItems : publicPlaylists).length ? <div className={styles.libraryGrid} ref={libraryGridRef}>{(isOwnProfile ? ownedItems : publicPlaylists).map(item => {
                        const cover = item.cover || item.avatar;
                        const creatorAvatar = item.owner?.avatar || item.ownerAvatar || item.artist?.avatar || item.artistAvatar || profile?.avatar;
                        const creatorName = item.owner?.username || (typeof item.owner === 'string' ? item.owner : '') || item.artist?.name || item.artistName || t('Cộng đồng');
                        const isAlbum = item.type === 'album';
                        const Icon = isAlbum ? Disc3 : ListMusic;
                        const canManage = isOwnProfile && item.title !== 'Yêu thích';
                        const isPublic = item.isPublic ?? item.is_public !== false;
                        return <article className={`${styles.libraryCard} ${canManage ? styles.libraryCardManageable : ''}`} key={`${item.type}-${item.id}`} style={{ '--item-accent': libraryColors[`${item.type}-${item.id}`] || 'var(--surface-raised)' }}>
                            <button type="button" className={styles.libraryCardMain} onClick={() => onSelectLibraryItem?.(item)}>
                                <span className={styles.libraryCover}>{cover ? <img src={cover} alt="" /> : <Icon size={27} />}{creatorAvatar && <img className={styles.libraryCreatorAvatar} src={creatorAvatar} alt="" />}<i><Play size={14} fill="currentColor" /></i></span>
                                <strong>{item.title}</strong><small>{t(isAlbum ? 'Album' : 'Playlist')} · {creatorName}</small>
                            </button>
                            {canManage && <>
                                <button type="button" data-library-quick-actions className={styles.libraryCardMenuTrigger} aria-label={`${t('Tùy chỉnh')} ${item.title}`} aria-expanded={libraryMenuItemId === item.id} onClick={event => { event.stopPropagation(); const rect = event.currentTarget.getBoundingClientRect(); setLibraryMenuPosition({ top: Math.min(rect.bottom + 6, window.innerHeight - 150), left: Math.max(8, Math.min(rect.right - 190, window.innerWidth - 198)) }); setLibraryMenuItemId(current => current === item.id ? null : item.id); }}><EllipsisVertical size={19} aria-hidden="true" /></button>
                                {libraryMenuItemId === item.id && createPortal(<div data-library-quick-actions className={styles.libraryQuickMenu} role="menu" style={{ top: libraryMenuPosition.top, left: libraryMenuPosition.left }} onClick={event => event.stopPropagation()}>
                                    <button type="button" role="menuitem" onClick={() => { setEditingLibraryItem(item); setLibraryMenuItemId(null); }}><ImagePlus size={16} aria-hidden="true" />{t('Chỉnh sửa')}</button>
                                    <button type="button" role="menuitem" disabled={libraryActionBusy} onClick={() => handleToggleLibraryVisibility(item)}>{isPublic ? <LockKeyhole size={16} aria-hidden="true" /> : <Globe2 size={16} aria-hidden="true" />}{isPublic ? t('Chuyển sang riêng tư') : t('Chuyển sang công khai')}</button>
                                    <button type="button" role="menuitem" className={styles.libraryQuickDelete} onClick={() => { setDeletingLibraryItem(item); setLibraryMenuItemId(null); }}><Trash2 size={16} aria-hidden="true" />{t('Xóa')}</button>
                                </div>, document.body)}
                            </>}
                        </article>;
                    })}</div> : <div className={styles.emptyInline}><ListMusic size={18} />{t(isOwnProfile ? 'Chưa có playlist hoặc album' : 'Người dùng chưa có playlist công khai.')}</div>}
                    {isOwnProfile && <CreatorContentManager
                        isMobileLayout={isMobilePage}
                        mode="profile"
                        onUpload={onUpload}
                        onPlaySong={onPlaySong}
                        onActionComplete={onActionComplete}
                        onContentChanged={onContentChanged}
                        refreshKey={contentRefreshKey}
                    />}
                </section>}

                {isOwnProfile && <section className={styles.recentSection}>
                    <div className={styles.sectionHeading}>
                        <div><span className={styles.eyebrow}>{t('TIẾP TỤC NGHE')}</span><h2>{t('Nghe gần đây')}</h2></div>
                    </div>
                    {recentSongs.length ? <>
                        <div className={styles.profileHistoryList}>
                        {recentSongs.slice(0, showAllRecentSongs ? recentSongs.length : 5).map((song, index) => <div className={styles.profileHistoryRow} key={`${song.id}-${index}`}>
                            <button type="button" className={styles.profileHistoryMain} onClick={() => onPlaySong?.(song, 'search')} aria-label={`${t('Phát')} ${song.title}`}>
                                <span className={styles.profileHistoryCover}>{song.cover ? <img src={song.cover} alt="" /> : <Music2 size={20} />}<i><Play size={18} fill="currentColor" /></i></span>
                                <span className={styles.profileHistoryCopy}><small>{song.artist || t('Chưa rõ nghệ sĩ')}<span className={styles.profileHistoryInlineViews}> · {Number(song.total_views || 0).toLocaleString()} {t('lượt nghe')}</span></small><strong>{song.title}</strong></span>
                            </button>
                            <FavoriteSongButton song={song} isLiked={likedSongIds.some(id => String(id) === String(song.id))} onToggleLike={onToggleLike} />
                            <span className={styles.profileHistoryViews}>{Number(song.total_views || 0).toLocaleString()} {t('lượt nghe')}</span>
                        </div>)}
                        </div>
                        {recentSongs.length > 5 && <button type="button" className={styles.recentMoreButton} onClick={() => setShowAllRecentSongs(value => !value)} aria-expanded={showAllRecentSongs}>
                            <ListChevronsUpDown size={18} />
                            <span>{t(showAllRecentSongs ? 'Thu gọn' : 'Xem thêm')}</span>
                        </button>}
                    </> : <div className={styles.emptyInline}><Headphones size={17} />{t('Chưa có lịch sử nghe')}</div>}
                </section>}
            </div>

            <aside className={styles.sideColumn}>
                <section className={styles.sidePanel}>
                    <div className={styles.sideHeading}><div><span className={styles.eyebrow}>{t(isOwnProfile ? 'ĐỀ XUẤT CHO BẠN' : 'NGHỆ SĨ LIÊN QUAN')}</span><h2>{t(isOwnProfile ? 'Khám phá nghệ sĩ' : 'Nghệ sĩ có thể bạn biết')}</h2></div></div>
                    {isOwnProfile && artistRecommendations.length ? <div className={styles.artistList}>{artistRecommendations.map((artist, index) => <button type="button" className={styles.artistItem} key={`${artist.name}-${index}`} onClick={() => onSelectLibraryItem?.({ id: artist.name, title: artist.name, type: 'artist' })}>
                        <span className={styles.artistAvatar}>{artist.avatar ? <img src={artist.avatar} alt="" /> : <Mic2 size={19} />}</span>
                        <span className={styles.artistText}><strong>{artist.name}</strong><small>{artist.fromListeningHistory ? t('Gợi ý từ lịch sử nghe gần đây') : `${count(artist.followers)} ${t('người theo dõi')}`}</small></span>
                    </button>)}</div> : !isOwnProfile && profile?.suggestedArtists?.length ? <div className={styles.artistList}>{profile.suggestedArtists.map((artist, index) => <button type="button" className={styles.artistItem} key={`${artist.name}-${index}`} onClick={() => onSelectLibraryItem?.({ id: artist.name, title: artist.name, type: 'artist' })}>
                        <span className={styles.artistAvatar}>{artist.avatar ? <img src={artist.avatar} alt="" /> : <Mic2 size={19} />}</span>
                        <span className={styles.artistText}><strong>{artist.name}</strong><small>{t('Gợi ý từ playlist công khai')}</small></span>
                    </button>)}</div> : <div className={styles.emptyInline}><UsersRound size={17} />{t(isOwnProfile ? 'Chưa có lịch sử nghe để gợi ý nghệ sĩ' : 'Chưa có nghệ sĩ để gợi ý.')}</div>}
                    {isOwnProfile && <div className={styles.songSuggestions}>
                        <div className={styles.sideHeading}><div><span className={styles.eyebrow}>{t('DỰA TRÊN GU NGHE CỦA BẠN')}</span><h2>{t('Có thể bạn sẽ thích')}</h2></div></div>
                        {suggestionsLoading && !suggestedSongs.length ? <div className={styles.emptyInline} aria-live="polite"><LoaderCircle size={16} className={styles.spinner} />{t('Đang tìm bài hát...')}</div>
                            : suggestedSongs.length ? <div className={styles.suggestedSongList}>{suggestedSongs.map(song => <button type="button" className={styles.suggestedSong} key={song.id} onClick={() => onPlaySong?.(song, 'recommendation')} aria-label={`${t('Phát')} ${song.title}`}>
                                <span className={styles.suggestedSongCover}>{song.coverImg || song.cover ? <img src={song.coverImg || song.cover} alt="" loading="lazy" /> : <Music2 size={18} />}</span>
                                <span className={styles.suggestedSongText}><strong>{song.title}</strong><small>{song.artist}</small></span>
                                <Play className={styles.suggestedSongPlay} size={16} aria-hidden="true" />
                            </button>)}</div>
                                : <div className={styles.emptyInline}><Music2 size={17} />{t('Chưa có bài hát phù hợp')}</div>}
                    </div>}
                </section>
            </aside>
        </div>
        {editOpen && isOwnProfile && !isMobilePage && createPortal(<div className={styles.modalBackdrop} onMouseDown={event => { if (event.target === event.currentTarget && !savingProfile) setEditOpen(false); }}>
            {profileEditPanel}
        </div>, document.body)}
        {editingLibraryItem && <ManageLibraryPopup item={editingLibraryItem} onClose={() => !libraryActionBusy && setEditingLibraryItem(null)} onSave={handleSaveLibraryItem} />}
        {deletingLibraryItem && <div className={styles.libraryDeleteBackdrop} onMouseDown={() => !libraryActionBusy && setDeletingLibraryItem(null)}>
            <section className={`${styles.libraryDeleteDialog} liquid-glass-panel`} role="alertdialog" aria-modal="true" aria-labelledby="library-delete-title" onMouseDown={event => event.stopPropagation()}>
                <h2 id="library-delete-title">{t(deletingLibraryItem.type === 'album' ? 'Xóa album?' : 'Xóa playlist?')}</h2>
                <p>{t(deletingLibraryItem.type === 'album' ? 'Bài hát trong album sẽ được giữ lại và chuyển sang chưa xếp album.' : 'Playlist sẽ bị xóa khỏi thư viện và không thể khôi phục.')}</p>
                <div><button type="button" onClick={() => setDeletingLibraryItem(null)} disabled={libraryActionBusy}>{t('Hủy')}</button><button type="button" className={styles.libraryDeleteConfirm} onClick={handleDeleteLibraryContent} disabled={libraryActionBusy}><Trash2 size={16} />{libraryActionBusy ? t('Đang xóa...') : t('Xóa')}</button></div>
            </section>
        </div>}
    </main>;
};

export default UserInfoPage;
