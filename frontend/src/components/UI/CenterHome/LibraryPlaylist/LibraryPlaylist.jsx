import React, { useState, useEffect } from "react";
import styles from "./LibraryPlaylist.module.css";

import ButtonCenter from "../../ButtonCenter/ButtonCenter";
import { Share2, ListPlus, EllipsisVertical, Disc, ListMusic, Pencil, UsersRound, Globe2, LockKeyhole, Trash2, X, Check } from "lucide-react";
import Center_ButtonPlay from "../Center_ButtonPlay/Center_ButtonPlay";
import SongList from "../../SongList/SongList";
import SharePopup from "../../SharePopup/SharePopup";
import ManageLibraryPopup from "../../LibraryActions/ManageLibraryPopup";
import CollaboratorsPopup from "../../LibraryActions/CollaboratorsPopup";

const LibraryPlaylist = ({ 
    playlist, 
    onPlaySong, 
    onToggleLike,
    likedSongIds = [],
    currentSongId, 
    isPlayingCurrentPlaylist = false,
    onPlayAll,
    onAppendToQueue,
    onUpdate,
    onDelete,
    onRemoveFromPlaylist,
    onActionComplete,
    onStartRadio,
    userId
}) => {
    const [imgError, setImgError] = useState(false);
    const [isShareOpen, setIsShareOpen] = useState(false);
    const [isManageOpen, setIsManageOpen] = useState(false);
    const [isMoreOpen, setIsMoreOpen] = useState(false);
    const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
    const [isCollaboratorsOpen, setIsCollaboratorsOpen] = useState(false);

    useEffect(() => {
        setImgError(false);
    }, [playlist?.id, playlist?.cover, playlist?.avatar]);

    useEffect(() => {
        if (!isMoreOpen) return undefined;
        const closeOnOutsideClick = (event) => {
            if (!event.target.closest(`.${styles['more-wrapper']}`)) setIsMoreOpen(false);
        };
        document.addEventListener('mousedown', closeOnOutsideClick);
        return () => document.removeEventListener('mousedown', closeOnOutsideClick);
    }, [isMoreOpen]);

    if (!playlist) {
        return (
            <div className={styles['empty-state']}>
                <ListMusic size={48} className={styles['empty-icon']} />
                <p className={styles['empty-text']}>Chọn một Album hoặc Danh sách phát từ thư viện để thưởng thức âm nhạc</p>
            </div>
        );
    }

    const getDynamicFontSize = (text) => {
        const length = text?.length || 0; 
        if (length < 15) return 'clamp(28px, 3vw, 44px)';
        if (length < 25) return 'clamp(24px, 2.5vw, 38px)';
        if (length < 40) return 'clamp(20px, 2vw, 32px)';
        return 'clamp(18px, 1.5vw, 24px)';
    };

    const count = playlist.trackCount ?? (playlist.songs ? playlist.songs.length : 0);
    const canManage = playlist.title !== 'Yêu thích' && (playlist.isOwner || playlist.owner === 'Bạn');
    const headerStyle = playlist.cover
        ? { backgroundImage: `url(${playlist.cover})` }
        : undefined;

    const handlePlayAllClick = () => {
        if (onPlayAll) {
            onPlayAll(playlist);
        } else if (playlist.songs && playlist.songs.length > 0 && onPlaySong) {
            onPlaySong(playlist.songs[0], 0, playlist.songs);
        }
    };

    return (
        <div className={styles['container']} data-pull-refresh-scroll="playlist">
            <div className={styles['header-container']} style={headerStyle}>
                <div className={styles['playlist-info']}>
                    {(playlist.avatar || playlist.cover) && !imgError ? (
                        <img 
                            src={playlist.avatar || playlist.cover}
                            alt={playlist.title}
                            className={styles['cover-img']}
                            onError={() => setImgError(true)}
                            draggable="false"
                        />
                    ) : (
                        <div className={styles['cover-placeholder']}>
                            {playlist.type === 'album' ? (
                                <Disc size={36} />
                            ) : (
                                <ListMusic size={36} />
                            )}
                        </div>
                    )}

                    <div className={styles['header-text']}>
                        <span className={styles['type-label']}>
                            {playlist.type === 'album' ? 'ALBUM' : 'DANH SÁCH PHÁT'} • {playlist.owner || 'Bạn'}
                        </span>
                        <p 
                            className={styles['playlist-title']} 
                            style={{ fontSize: getDynamicFontSize(playlist.title) }} 
                        >
                            {playlist.title}
                        </p>
                    </div>
                </div>

                <div className={styles['track-count-container']}>
                    <p className={styles['track-count']}>{count}</p>
                    <p className={styles['track-count-label']}>bài hát</p>
                </div>
            </div>

            <div className={styles['body-container']}>
                <div className={styles['btn-area']}>
                    <ButtonCenter 
                        className={styles['btn']}
                        icon={<Share2 size={18} />}
                        onClick={() => setIsShareOpen(true)}
                    >
                        Chia sẻ
                    </ButtonCenter>

                    <ButtonCenter 
                        className={styles['btn']}
                        icon={<ListPlus size={18} />}
                        onClick={() => onAppendToQueue && onAppendToQueue(playlist.songs || [])}
                    >
                        Thêm vào danh sách phát
                    </ButtonCenter>

                    {canManage && <div className={styles['more-wrapper']}>
                        <ButtonCenter 
                            className={styles['btn']}
                            icon={<EllipsisVertical size={18} />}
                            onClick={() => setIsMoreOpen(previous => !previous)}
                        >
                            Thêm
                        </ButtonCenter>
                        {isMoreOpen && (
                            <div className={`${styles['more-menu']} liquid-glass-panel`}>
                                <button onClick={() => { setIsManageOpen(true); setIsMoreOpen(false); }}><Pencil size={16} aria-hidden="true" />Chỉnh sửa</button>
                                {playlist.type === 'playlist' && <button onClick={() => { setIsCollaboratorsOpen(true); setIsMoreOpen(false); }}><UsersRound size={16} aria-hidden="true" />{t('Cộng tác viên')}</button>}
                                <button onClick={async () => { await onUpdate?.(playlist, { isPublic: playlist.isPublic === false }); setIsMoreOpen(false); }}>
                                    {playlist.isPublic === false ? <LockKeyhole size={16} aria-hidden="true" /> : <Globe2 size={16} aria-hidden="true" />}
                                    Trạng thái: {playlist.isPublic === false ? 'riêng tư' : 'công khai'}
                                </button>
                                {playlist.type === 'playlist' && <button className={styles['delete-option']} onClick={() => { setIsDeleteConfirmOpen(true); setIsMoreOpen(false); }}><Trash2 size={16} aria-hidden="true" />Xóa Playlist</button>}
                            </div>
                        )}
                    </div>}
                </div>
                {isShareOpen && <SharePopup playlist={playlist} onClose={() => setIsShareOpen(false)} />}

                <div className={styles['btn-play-container']}>
                    <Center_ButtonPlay 
                        isPlaying={isPlayingCurrentPlaylist}
                        onPlayAll={handlePlayAllClick}
                    />
                </div>

                <div className={styles['song-list']} data-pull-refresh-scroll="songs">
                    <SongList 
                        songs={playlist.songs || []} 
                        onPlaySong={onPlaySong}
                        onToggleLike={onToggleLike}
                        likedSongIds={likedSongIds}
                        currentSongId={currentSongId}
                        currentPlaylist={playlist}
                        onAddToQueue={song => onAppendToQueue?.([song])}
                        onRemoveFromPlaylist={onRemoveFromPlaylist}
                        onActionComplete={onActionComplete}
                        onStartRadio={onStartRadio}
                        userId={userId}
                    />
                </div>
            </div>
            {isManageOpen && <ManageLibraryPopup item={playlist} onClose={() => setIsManageOpen(false)} onSave={async payload => { await onUpdate?.(playlist, payload); setIsManageOpen(false); }} onDelete={async item => { await onDelete?.(item); setIsManageOpen(false); }} />}
            {isCollaboratorsOpen && <CollaboratorsPopup playlist={playlist} onClose={() => setIsCollaboratorsOpen(false)} />}
            {isDeleteConfirmOpen && (
                <div className={styles['confirm-overlay']} onMouseDown={() => setIsDeleteConfirmOpen(false)}>
                    <div className={`${styles['confirm-box']} liquid-glass-panel`} onMouseDown={event => event.stopPropagation()}>
                        <h3>Xóa Playlist?</h3>
                        <p>Playlist sẽ bị xóa khỏi thư viện và không thể khôi phục.</p>
                        <div className={styles['confirm-actions']}>
                            <button onClick={() => setIsDeleteConfirmOpen(false)}><X size={15} aria-hidden="true" />Hủy</button>
                            <button className={styles['delete-option']} onClick={async () => { await onDelete?.(playlist); setIsDeleteConfirmOpen(false); }}><Check size={15} aria-hidden="true" />Xác nhận xóa</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default LibraryPlaylist;
