import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link as LinkIcon, ListPlus, MessageSquareWarning, EllipsisVertical, Star, Trash2 } from 'lucide-react';
import { usePreferences } from '../../../context/PreferencesContext';
import AddToPlaylistPopup from '../LibraryActions/AddToPlaylistPopup';
import SongDiscussion from '../SongDiscussion/SongDiscussion';
import styles from './QueueSongActions.module.css';

const MENU_WIDTH = 250;
const MENU_HEIGHT = 220;

const QueueSongActions = ({ song, onRemoveSong, onToggleLike, isLiked = false, userId, onActionComplete }) => {
    const { t } = usePreferences();
    const triggerRef = useRef(null);
    const menuRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState({ top: 0, left: 0 });
    const [addSong, setAddSong] = useState(null);
    const [discussionSong, setDiscussionSong] = useState(null);
    const canUseSongActions = !(song.provider === 'youtube' && String(song.id).startsWith('youtube:'));

    useEffect(() => {
        if (!open) return undefined;
        const closeOutside = event => {
            if (!menuRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) setOpen(false);
        };
        const closeOnEscape = event => {
            if (event.key === 'Escape') {
                setOpen(false);
                triggerRef.current?.focus();
            }
        };
        document.addEventListener('pointerdown', closeOutside);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('pointerdown', closeOutside);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [open]);

    useLayoutEffect(() => {
        if (!open || !menuRef.current || !triggerRef.current) return;
        const menuRect = menuRef.current.getBoundingClientRect();
        const triggerRect = triggerRef.current.closest('li')?.getBoundingClientRect() || triggerRef.current.getBoundingClientRect();
        const top = Math.max(8, Math.min(
            triggerRect.top + triggerRect.height / 2 - menuRect.height / 2,
            window.innerHeight - menuRect.height - 8,
        ));
        const left = Math.max(8, Math.min(position.left, window.innerWidth - menuRect.width - 8));
        if (top !== position.top || left !== position.left) setPosition({ top, left });
    }, [open, position.left, position.top]);

    const toggleMenu = event => {
        event.stopPropagation();
        if (!open) {
            const rect = triggerRef.current.getBoundingClientRect();
            const rowRect = triggerRef.current.closest('li')?.getBoundingClientRect() || rect;
            setPosition({
                top: Math.max(8, Math.min(rowRect.top + rowRect.height / 2 - MENU_HEIGHT / 2, window.innerHeight - MENU_HEIGHT - 8)),
                left: Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8)),
            });
        }
        setOpen(previous => !previous);
    };

    const handleAction = (event, action) => {
        event.stopPropagation();
        setOpen(false);
        if (action === 'remove') {
            onRemoveSong?.(song);
            onActionComplete?.(t('Đã xóa khỏi danh sách phát'));
        } else if (action === 'favorite') {
            onToggleLike?.(song);
        } else if (action === 'copy') {
            const url = song.provider === 'youtube' && song.videoId
                ? `https://www.youtube.com/watch?v=${encodeURIComponent(song.videoId)}`
                : song.audio_url || window.location.href;
            if (navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(url)
                    .then(() => onActionComplete?.(t('Đã sao chép liên kết')))
                    .catch(() => onActionComplete?.(t('Không thể sao chép liên kết'), 'error'));
            } else {
                onActionComplete?.(t('Không thể sao chép liên kết'), 'error');
            }
        } else if (action === 'add-playlist') {
            setAddSong(song);
        } else if (action === 'discussion') {
            setDiscussionSong(song);
        }
    };

    return (
        <div className={styles.root} data-menu-open={open} onClick={event => event.stopPropagation()}>
            <button
                ref={triggerRef}
                type="button"
                className={styles.trigger}
                data-queue-actions-trigger
                aria-label={`${t('Tùy chọn bài hát')}: ${song.title || t('Chưa đặt tên')}`}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={toggleMenu}
            ><EllipsisVertical size={20} /></button>
            {open && createPortal(
                <div ref={menuRef} className={`${styles.menu} liquid-glass-panel`} style={position} role="menu" aria-label={song.title}>
                    <button type="button" role="menuitem" onClick={event => handleAction(event, 'remove')}><Trash2 size={16} />{t('Xóa khỏi danh sách phát')}</button>
                    {canUseSongActions && <button type="button" role="menuitem" onClick={event => handleAction(event, 'add-playlist')}><ListPlus size={16} />{t('Thêm vào playlist')}</button>}
                    {canUseSongActions && <button type="button" role="menuitem" onClick={event => handleAction(event, 'discussion')}><MessageSquareWarning size={16} />{t('Bình luận / Báo cáo')}</button>}
                    {canUseSongActions && <button type="button" role="menuitem" onClick={event => handleAction(event, 'favorite')}><Star size={16} fill={isLiked ? 'var(--color-input-focus)' : 'none'} color={isLiked ? 'var(--color-input-focus)' : 'currentColor'} />{isLiked ? t('Bỏ yêu thích') : t('Yêu thích')}</button>}
                    <button type="button" role="menuitem" onClick={event => handleAction(event, 'copy')}><LinkIcon size={16} />{t('Sao chép liên kết')}</button>
                </div>, document.body
            )}
            {addSong && <AddToPlaylistPopup song={addSong} multiSelect onClose={() => setAddSong(null)} onAdded={selected => {
                const titles = selected.map(item => item.title);
                onActionComplete?.(titles.length ? `${t('Đã cập nhật playlist')}: ${titles.join(', ')}` : t('Đã cập nhật playlist'));
            }} />}
            {discussionSong && createPortal(<SongDiscussion song={discussionSong} userId={userId} onClose={() => setDiscussionSong(null)} onActionComplete={onActionComplete} />, document.body)}
        </div>
    );
};

export default QueueSongActions;
