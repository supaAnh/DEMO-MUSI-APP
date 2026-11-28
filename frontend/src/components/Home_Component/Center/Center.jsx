import React, { lazy, Suspense, useState, useEffect, useRef } from "react";
import styles from "./Center.module.css";
import { LoaderCircle } from "lucide-react";

import LibraryPlaylist from "../../UI/CenterHome/LibraryPlaylist/LibraryPlaylist";
import { getLibraryItemDetails } from "../../../api/LibraryItem";
import ExplorePage from "./ExplorePage";
import LeftSideBar from "../LeftSideBar/LeftSideBar";
import SearchBar from "../../Search_Component/SearchBar/SearchBar";
import Icon_Notification from "../../UI/Icon_Notification/Icon_Notification";
import UserAvatar from '../../UI/UserAvatar/UserAvatar';
import MobileBackButton from '../../UI/MobileBackButton/MobileBackButton';

const AdminDashboard = lazy(() => import("./AdminDashboard"));
const ArtistPage = lazy(() => import("./ArtistPage"));
const CreatorStatsPage = lazy(() => import('./CreatorStatsPage'));
const PageUpload = lazy(() => import('../../Upload_Component/PageUpload/PageUpload'));

const Center = ({ selectedItem, className, onBack, onSearchBack, onPlaySong, onToggleLike, likedSongIds = [], onStartRadio, currentSong, isPlaying, onTogglePlay, onAppendToQueue, onUpdate, onDelete, onRemoveFromPlaylist, onActionComplete, refreshKey = 0, libraryRefreshKey = refreshKey, isMobileViewport = false, isExplore = false, mobileSection = 'discover', mobileSearchReturn = null, mobilePlayerPage = null, mobilePlayerDragPreview = false, isMobilePlayerDragging = false, onMobileSectionChange, onOpenCreatorStats, onUpload, onUploadComplete, onContentChanged, contentRefreshKey = 0, isAdmin = false, isModerator = false, isSuperAdmin = false, userRole = 'user', userAvatar, onModeration, onSelectLibraryItem, onExplorePlaySong, onSelectArtist, onSelectUser, userId, listeningHistoryVersion = 0, homeBootstrapPromise, sharedTarget, onPlaylistCreated, onRemoveFromLibrary, favoriteCount, onCreatePlaylistOpenChange }) => {
    const [details, setDetails] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [pullDistance, setPullDistance] = useState(0);
    const [pullRefreshVersion, setPullRefreshVersion] = useState(0);
    const pullStartYRef = useRef(null);
    const pullScrollTargetRef = useRef(null);
    const pullDistanceRef = useRef(0);

    const getPointerY = (event) => event.touches?.[0]?.clientY ?? event.clientY;

    useEffect(() => {
        if (!selectedItem || !selectedItem.id || selectedItem.type === 'artist') {
            setDetails(null);
            setIsLoading(false);
            return;
        }

        let isCurrentRequest = true;
        const fetchDetails = async () => {
            try {
                setIsLoading(true);
                setDetails(null);
                const data = await getLibraryItemDetails(selectedItem.id, selectedItem.type);
                if (isCurrentRequest) setDetails(data);
            } catch (error) {
                console.error("Lỗi khi tải chi tiết LibraryItem:", error);
                if (isCurrentRequest) {
                    setDetails({
                        ...selectedItem,
                        songs: []
                    });
                }
            } finally {
                if (isCurrentRequest) setIsLoading(false);
            }
        };

        fetchDetails();
        return () => { isCurrentRequest = false; };
    }, [selectedItem?.id, selectedItem?.type, refreshKey, pullRefreshVersion]);

    const handlePullStart = (event) => {
        if (event.target.closest?.('[data-disable-center-pull]')) return;
        if (event.type === 'mousedown' && event.button !== 0) return;
        const scrollTarget = event.target.closest('[data-pull-refresh-scroll]') || event.currentTarget;
        if (scrollTarget.scrollTop <= 0) {
            pullScrollTargetRef.current = scrollTarget;
            pullStartYRef.current = getPointerY(event);
        }
    };

    const handlePullMove = (event) => {
        if (pullStartYRef.current === null) return;
        const distance = getPointerY(event) - pullStartYRef.current;
        const nextDistance = distance > 0 ? Math.min(distance * 0.5, 88) : 0;
        pullDistanceRef.current = nextDistance;
        setPullDistance(nextDistance);
    };

    const handlePullEnd = () => {
        if (pullStartYRef.current === null) return;
        if (pullDistanceRef.current >= 35 && selectedItem?.id) setPullRefreshVersion(version => version + 1);
        setPullDistance(0);
        pullDistanceRef.current = 0;
        pullStartYRef.current = null;
        pullScrollTargetRef.current = null;
    };

    const playlistData = details || selectedItem;
    const selectedOwner = typeof selectedItem?.owner === 'string'
        ? selectedItem.owner
        : selectedItem?.owner?.username;
    const detailsOwner = typeof details?.owner === 'string'
        ? details.owner
        : details?.owner?.username;
    const ownerId = details?.owner?.id ?? selectedItem?.owner?.id;
    const favoriteChanges = selectedItem?.title === 'Yêu thích' ? Object.entries(selectedItem.favoriteChanges || {}) : [];
    const favoriteSongs = favoriteChanges.reduce((songs, [songId, change]) => {
        const remaining = songs.filter(song => String(song.id) !== songId);
        if (change.liked && change.song?.id) {
            remaining.unshift({ ...change.song, cover: change.song.cover || change.song.coverImg });
        }
        return remaining;
    }, [...(playlistData?.songs || [])]);
    const activePlaylist = playlistData
        ? {
            ...playlistData,
            ...(favoriteChanges.length ? { songs: favoriteSongs, trackCount: favoriteSongs.length } : {}),
            // Search results can be rendered before the detail request finishes.
            // Keep owner display data primitive in both the interim and final state.
            owner: detailsOwner || selectedOwner || 'Bạn',
            isOwner: details?.isOwner ?? selectedItem?.isOwner ?? (
                selectedItem?.owner === 'Bạn' ||
                Boolean(userId && ownerId === userId)
            )
        }
        : null;
    const isPlayingCurrentPlaylist = isPlaying && activePlaylist && activePlaylist.id === selectedItem?.id;
    const isMobileSectionPage = ['library', 'search', 'notifications', 'account', 'creator-stats', 'upload'].includes(mobileSection);
    // Search already turns the dedicated navbar button into a back action.
    // Avoid rendering a second back button over the search page itself.
    const showMobileBack = isMobileViewport && !mobilePlayerPage && mobileSection !== 'library' && mobileSection !== 'search' && (mobileSection !== 'discover' || isAdmin || Boolean(selectedItem));

    const handlePlaySongInPlaylist = (song, index, allSongs) => {
        if (onPlaySong) {
            onPlaySong(song, activePlaylist?.type || 'playlist', allSongs || activePlaylist?.songs || [], index);
        }
    };

    const handlePlayAll = () => {
        const isCurrentSongInPlaylist = activePlaylist?.songs?.some(song => song.id === currentSong?.id);
        if (isCurrentSongInPlaylist && onTogglePlay) {
            onTogglePlay();
            return;
        }

        if (activePlaylist && activePlaylist.songs && activePlaylist.songs.length > 0 && onPlaySong) {
            onPlaySong(activePlaylist.songs[0], activePlaylist?.type || 'playlist', activePlaylist.songs, 0);
        }
    };

    const renderMobileSection = (section = mobileSection) => {
        if (section === 'library') {
            return <LeftSideBar
                selectedItem={selectedItem}
                onSelectItem={onSelectLibraryItem}
                sharedTarget={sharedTarget}
                refreshKey={libraryRefreshKey}
                onPlaylistCreated={onPlaylistCreated}
                onActionComplete={onActionComplete}
                onRemoveFromLibrary={onRemoveFromLibrary}
                onUpdateLibraryItem={onUpdate}
                onDeleteLibraryItem={onDelete}
                favoriteCount={favoriteCount}
                isMobilePage
                onMobileBack={() => onMobileSectionChange?.('discover')}
                onCreatePlaylistOpenChange={onCreatePlaylistOpenChange}
            />;
        }

        if (section === 'search') {
            return <section className={styles.mobileSearchPage} aria-labelledby="center-mobile-search-title">
                <h1 id="center-mobile-search-title">Tìm kiếm</h1>
                <SearchBar
                    isPage
                    onSelectLibraryItem={onSelectLibraryItem}
                    onPlaySong={onPlaySong}
                    onSelectArtist={onSelectArtist || onSelectLibraryItem}
                    onSelectUser={onSelectUser}
                />
            </section>;
        }

        if (section === 'notifications') return <Icon_Notification role={userRole} isPage onSelectTarget={onSelectLibraryItem} />;
        if (section === 'account') return <UserAvatar isPage role={userRole} avtUrl={userAvatar} onProfile={onSelectUser} onModeration={onModeration} onOpenCreatorStats={onOpenCreatorStats} onUpload={onUpload} />;
        if (section === 'creator-stats') return <CreatorStatsPage onPlaySong={onExplorePlaySong} onUpload={onUpload} onActionComplete={onActionComplete} onContentChanged={onContentChanged} refreshKey={contentRefreshKey} />;
        if (section === 'upload') return <PageUpload onClose={onBack} onUploadComplete={onUploadComplete} />;
        return null;
    };

    const renderPrimaryContent = () => {
        if (isMobileViewport && selectedItem?.type === 'upload') return <PageUpload onClose={onBack} onUploadComplete={onUploadComplete} />;
        if (isAdmin) return <AdminDashboard onActionComplete={onActionComplete} isSuperAdmin={isSuperAdmin} moderationOnly={isModerator} />;
        if (isExplore) return <ExplorePage onSelectItem={onSelectLibraryItem} onPlaySong={onExplorePlaySong} onToggleLike={onToggleLike} likedSongIds={likedSongIds} listeningHistoryVersion={listeningHistoryVersion} homeBootstrapPromise={homeBootstrapPromise} onStartRadio={onStartRadio} onAppendToQueue={onAppendToQueue} onActionComplete={onActionComplete} userId={userId} />;
        if (selectedItem?.type === 'artist') return <ArtistPage artistName={selectedItem.title || selectedItem.id} onPlaySong={onExplorePlaySong} onSelectLibraryItem={onSelectLibraryItem} />;

        return <>
            {pullDistance > 0 && (
                <div className={styles['pull-indicator']} style={{ height: `${pullDistance}px` }}>
                    <LoaderCircle className={styles['pull-icon']} size={18} />
                </div>
            )}
            {isLoading ? (
                <div className={styles['loading-container']}>
                    <div className={styles['center-skeleton']}>
                        <div className={`${styles['skeleton-block']} ${styles['skeleton-header']}`}>
                            <span className={styles['skeleton-cover']} />
                            <span className={styles['skeleton-header-copy']}><i /><i /><i /></span>
                        </div>
                        <div className={styles['skeleton-actions']}>
                            <div className={styles['skeleton-block']} />
                            <div className={styles['skeleton-block']} />
                        </div>
                        <div className={styles['skeleton-song-list']}>
                            {[1, 2, 3, 4].map(index => <div className={styles['skeleton-song']} key={index}><div className={styles['skeleton-avatar']} /><div className={styles['skeleton-line']} /></div>)}
                        </div>
                        <LoaderCircle className={`${styles['pull-icon']} ${styles['spinning']}`} size={20} />
                    </div>
                </div>
            ) : (
                <LibraryPlaylist
                    playlist={activePlaylist}
                    onPlaySong={handlePlaySongInPlaylist}
                    onToggleLike={onToggleLike}
                    likedSongIds={likedSongIds}
                    currentSongId={currentSong?.id}
                    isPlayingCurrentPlaylist={isPlayingCurrentPlaylist}
                    onPlayAll={handlePlayAll}
                    onAppendToQueue={onAppendToQueue}
                    onUpdate={onUpdate}
                    onDelete={onDelete}
                    onRemoveFromPlaylist={onRemoveFromPlaylist}
                    onActionComplete={onActionComplete}
                    onStartRadio={onStartRadio}
                    userId={userId}
                />
            )}
        </>;
    };

    const retainedSection = mobileSection === 'search' ? (mobileSearchReturn?.section || 'discover') : mobileSection;
    const retainedContent = ['library', 'notifications', 'account', 'creator-stats', 'upload'].includes(retainedSection)
        ? renderMobileSection(retainedSection)
        : renderPrimaryContent();

    return (
        <div className={`${styles['container']} ${isAdmin ? styles['admin-scroll'] : ''} ${isMobileSectionPage ? styles.mobileSectionContainer : ''} ${className || ''}`} data-admin-scroll={isAdmin ? 'true' : undefined} data-pull-refresh-scroll="center" onTouchStart={handlePullStart} onTouchMove={handlePullMove} onTouchEnd={handlePullEnd} onTouchCancel={handlePullEnd} onMouseDown={handlePullStart} onMouseMove={handlePullMove} onMouseUp={handlePullEnd} onMouseLeave={handlePullEnd}>
            {showMobileBack && <MobileBackButton className={`${styles.mobileNestedBack} ${mobileSection !== 'discover' ? styles.mobileNestedBackInline : ''}`} onClick={mobileSection === 'search' ? onSearchBack : onBack} />}
            <div className={`${styles.mobilePersistentPage} ${mobileSection === 'search' ? styles.mobilePersistentPageHidden : ''}`} inert={Boolean(mobilePlayerPage)}>
        <Suspense fallback={<div className={styles['loading-container']} role="status" aria-label="Đang tải trang"><LoaderCircle className={styles['pull-icon']} size={20} /></div>}>
            {retainedContent}
        </Suspense>
            </div>
            {mobileSection === 'search' && <div className={styles.mobileSearchPageShell} inert={Boolean(mobilePlayerPage)}>{renderMobileSection('search')}</div>}
            {mobilePlayerPage && <div className={styles.mobilePlayerPageShell} data-disable-center-pull data-player-drag-preview={mobilePlayerDragPreview ? 'true' : undefined} data-player-dragging={isMobilePlayerDragging ? 'true' : 'false'}>{mobilePlayerPage}</div>}
        </div>
    );
};

export default Center;
