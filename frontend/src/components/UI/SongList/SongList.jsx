import React from "react";
import { createPortal } from "react-dom";
import styles from "./SongList.module.css";
import { ListChevronsUpDown, Music, EllipsisVertical, ListEnd, Radio, ListPlus, MessageSquareWarning, ListMinus } from "lucide-react";
import AddToPlaylistPopup from "../LibraryActions/AddToPlaylistPopup";
import { usePreferences } from "../../../context/PreferencesContext";
import SongDiscussion from '../SongDiscussion/SongDiscussion';
import FavoriteSongButton from '../FavoriteSongButton/FavoriteSongButton';

const SongList = ({ songs = [], onPlaySong, onToggleLike, likedSongIds = [], onStartRadio, currentSongId, currentPlaylist, onAddToQueue, onRemoveFromPlaylist, onActionComplete, userId }) => {
    const [showAllSongs, setShowAllSongs] = React.useState(false);
    const [menuSongId, setMenuSongId] = React.useState(null);
    const [addSong, setAddSong] = React.useState(null);
    const [discussionSong, setDiscussionSong] = React.useState(null);
    const [menuPosition, setMenuPosition] = React.useState({ top: 0, left: 0 });
    const menuRef = React.useRef(null);
    const menuAnchorRef = React.useRef(null);
    const { t } = usePreferences();
    const visibleSongs = showAllSongs ? songs : songs.slice(0, 10);

    React.useEffect(() => {
        setShowAllSongs(false);
    }, [currentPlaylist?.id]);

    React.useLayoutEffect(() => {
        if (!menuSongId || !menuRef.current || !menuAnchorRef.current) return;
        const menuRect = menuRef.current.getBoundingClientRect();
        const rowRect = menuAnchorRef.current;
        const top = Math.max(8, Math.min(rowRect.top + rowRect.height / 2 - menuRect.height / 2, window.innerHeight - menuRect.height - 8));
        const left = Math.max(8, Math.min(menuPosition.left, window.innerWidth - menuRect.width - 8));
        if (top !== menuPosition.top || left !== menuPosition.left) setMenuPosition({ top, left });
    }, [menuSongId, menuPosition.left, menuPosition.top]);

    const handleMenuToggle = (event, songId) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const rowRect = event.currentTarget.closest(`.${styles['song-row']}`)?.getBoundingClientRect() || rect;
        const menuWidth = 250;
        menuAnchorRef.current = rowRect;
        setMenuPosition({
            top: rowRect.top + rowRect.height / 2 - 110,
            left: Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8))
        });
        setMenuSongId(menuSongId === songId ? null : songId);
    };

    React.useEffect(() => {
        if (!menuSongId) return undefined;
        const closeOnOutsideClick = (event) => {
            if (!event.target.closest(`.${styles['song-actions']}`) && !event.target.closest(`.${styles['song-menu']}`)) {
                setMenuSongId(null);
            }
        };
        document.addEventListener('mousedown', closeOnOutsideClick);
        return () => document.removeEventListener('mousedown', closeOnOutsideClick);
    }, [menuSongId]);
    if (!songs || songs.length === 0) {
        return (
            <div className={styles['empty-container']}>
                <p className={styles['empty-text']}>{t('Chưa có bài hát nào trong danh sách này.')}</p>
            </div>
        );
    }

    return (
        <div className={styles['song-list-container']}>
            {visibleSongs.map((song, index) => {
                const isPlayingCurrent = currentSongId && currentSongId === song.id;
                const canUseSongActions = !(song.provider === 'youtube' && String(song.id).startsWith('youtube:'));
                return (
                    <div 
                        key={song.id || index}
                        className={`${styles['song-row']} ${isPlayingCurrent ? styles['active-song'] : ''}`}
                        onClick={() => onPlaySong && onPlaySong(song, index, songs)}
                        aria-label={`${t('Phát')} ${song.title}`}
                    >
                        <span className={styles['index']}>
                            {String(index + 1).padStart(2, '0')}
                        </span>
                        {song.cover ? (
                            <img 
                                src={song.cover} 
                                alt={song.title} 
                                className={styles['cover-img']} 
                                onError={(e) => { e.target.style.display = 'none'; }}
                            />
                        ) : (
                            <div className={styles['cover-placeholder']}>
                                <Music size={16} />
                            </div>
                        )}
                        
                        <div className={styles['song-info']}>
                            <span className={styles['artist']}>
                                {song.artist || t('Chưa rõ nghệ sĩ')}
                                <span className={styles['inlineViews']}>{Number(song.total_views || 0).toLocaleString()} {t('lượt nghe')}</span>
                            </span>
                            <span className={`${styles['title']} ${isPlayingCurrent ? styles['playing-title'] : ''}`}>{song.title}</span>
                            <span className={styles['release-date']}>{song.createdAt ? new Date(song.createdAt).toLocaleDateString() : ''}</span>
                        </div>
                        <div className={styles['song-actions']} onClick={event => event.stopPropagation()}>
                            <FavoriteSongButton song={song} isLiked={likedSongIds.some(id => String(id) === String(song.id))} onToggleLike={onToggleLike} />
                            <span className={styles['view-count']}>{Number(song.total_views || 0).toLocaleString()} {t('lượt nghe')}</span>
                            <button type="button" className={styles['more-button']} onClick={event => handleMenuToggle(event, song.id)}>
                                <EllipsisVertical size={20} />
                            </button>
                            {menuSongId === song.id && createPortal(
                                <div ref={menuRef} className={`${styles['song-menu']} liquid-glass-panel`} style={{ top: menuPosition.top, left: menuPosition.left }}>
                                    <button onClick={() => { onAddToQueue?.(song); setMenuSongId(null); onActionComplete?.("Đã thêm bài hát vào cuối danh sách phát"); }}>
                                        <ListEnd size={16} aria-hidden="true" />{t('Thêm vào cuối danh sách phát hiện tại')}
                                    </button>
                                    {canUseSongActions && <button onClick={() => { onStartRadio?.(song); setMenuSongId(null); }}>
                                        <Radio size={16} aria-hidden="true" />{t('Phát bài hát')}
                                    </button>}
                                    {canUseSongActions && <button onClick={() => { setAddSong(song); setMenuSongId(null); }}>
                                        <ListPlus size={16} aria-hidden="true" />{t('Thêm vào playlist')}
                                    </button>}
                                    {canUseSongActions && <button onClick={() => { setDiscussionSong(song); setMenuSongId(null); }}>
                                        <MessageSquareWarning size={16} aria-hidden="true" />{t('Bình luận / Báo cáo')}
                                    </button>}
                                    {currentPlaylist?.type === "playlist" && canUseSongActions && (
                                        <button onClick={() => { onRemoveFromPlaylist?.(song); setMenuSongId(null); onActionComplete?.("Đã xóa bài hát khỏi playlist"); }}>
                                            <ListMinus size={16} aria-hidden="true" />{t('Xóa khỏi playlist')}
                                        </button>
                                    )}
                                </div>,
                                document.body
                            )}
                        </div>
                    </div>
                );
            })}

            {addSong && <AddToPlaylistPopup song={addSong} currentPlaylistId={currentPlaylist?.id} multiSelect onClose={() => setAddSong(null)} onAdded={selected => {
                const titles = selected.map(playlist => playlist.title);
                onActionComplete?.(titles.length ? `Đã cập nhật playlist: ${titles.join(', ')}` : 'Đã cập nhật playlist');
            }} />}
            {discussionSong && <SongDiscussion song={discussionSong} userId={userId} onClose={() => setDiscussionSong(null)} onActionComplete={onActionComplete} />}

            {songs.length > 10 && !showAllSongs && (
                <button type="button" className={styles['view-more']} onClick={() => setShowAllSongs(true)}>
                    <ListChevronsUpDown size={18} />
                    <span>{t('Xem thêm')}</span>
                </button>
            )}
        </div>
    );
};

export default SongList;
