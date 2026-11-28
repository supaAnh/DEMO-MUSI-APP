import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import styles from "./LibraryItem.module.css";

import { Pin, Edit3, Share2, Trash2, PinOff, Disc, ListMusic, EllipsisVertical, Globe2, LockKeyhole, X, Check } from "lucide-react";
import ManageLibraryPopup from '../LibraryActions/ManageLibraryPopup';

const LibraryItem = ({ item, isExtend, isGrid = false, onTogglePin, isSelected, onSelect, onActionComplete, onRemoveFromLibrary, onUpdateItem, onDeleteItem }) => {
    // State quản lý Context Menu
    const [menuVisible, setMenuVisible] = useState(false);
    const [menuPosition, setMenuPosition] = useState({ x: 0, y: 0 });
    const [imgError, setImgError] = useState(false);
    const [manageOpen, setManageOpen] = useState(false);
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const [actionBusy, setActionBusy] = useState(false);

    const timerRef = useRef(null);
    const menuRef = useRef(null);
    const isLongPressRef = useRef(false);
    const canManage = item.title !== 'Yêu thích' && (item.isOwner || item.owner === 'Bạn');
    const isPublic = item.isPublic ?? item.is_public !== false;

    useEffect(() => {
        setImgError(false);
    }, [item.cover, item.avatar]);

    // Xử lý Click chuột phải
    const handleContextMenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setMenuVisible(true);
        setMenuPosition({ x: e.clientX, y: e.clientY });
    };

    const handleOpenMenu = (e) => {
        e.stopPropagation();
        const rect = e.currentTarget.getBoundingClientRect();
        setMenuPosition({ x: rect.right, y: rect.bottom });
        setMenuVisible(true);
    };

    // Xử lý NHẤN GIỮ 2s
    const handlePressStart = (e) => {
        isLongPressRef.current = false;
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;

        timerRef.current = setTimeout(() => {
            isLongPressRef.current = true;
            setMenuVisible(true);
            setMenuPosition({ x: clientX, y: clientY });
        }, 1200); // 1.2s nhấn giữ mở context menu
    };

    // Hủy nhấn giữ nếu thả chuột hoặc di chuyển đi chỗ khác
    const handlePressEnd = () => {
        clearTimeout(timerRef.current);
    };

    // Click chọn item
    const handleClick = (e) => {
        if (isLongPressRef.current) {
            isLongPressRef.current = false;
            return;
        }
        if (onSelect) {
            onSelect(item);
        }
    };

    // Tắt menu khi click ra ngoài
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) {
                setMenuVisible(false);
            }
        };

        if (menuVisible) {
            document.addEventListener("click", handleClickOutside);
            document.addEventListener("contextmenu", handleClickOutside);
            document.addEventListener("mousedown", handleClickOutside);
            document.addEventListener("touchstart", handleClickOutside);
        }

        return () => {
            document.removeEventListener("click", handleClickOutside);
            document.removeEventListener("contextmenu", handleClickOutside);
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("touchstart", handleClickOutside);
        };
    }, [menuVisible]);

    useLayoutEffect(() => {
        if (!menuVisible || !menuRef.current) return;
        const rect = menuRef.current.getBoundingClientRect();
        const left = Math.max(8, Math.min(menuPosition.x, window.innerWidth - rect.width - 8));
        const top = Math.max(8, Math.min(menuPosition.y, window.innerHeight - rect.height - 8));
        if (left !== menuPosition.x || top !== menuPosition.y) setMenuPosition({ x: left, y: top });
    }, [menuVisible, menuPosition.x, menuPosition.y]);

    // Các hàm chức năng của Menu
    const togglePin = (e) => {
        e.stopPropagation();
        if (onTogglePin) {
            onTogglePin(item.id, item.type);
        }
        setMenuVisible(false);
    };

    const handleRename = (e) => {
        e.stopPropagation();
        setMenuVisible(false);
        setManageOpen(true);
    };

    const handleToggleVisibility = async e => {
        e.stopPropagation();
        setActionBusy(true);
        try {
            const updated = await onUpdateItem?.(item, { isPublic: !isPublic });
            if (updated !== false) setMenuVisible(false);
        } finally {
            setActionBusy(false);
        }
    };

    const handleShare = async (e) => {
        e.stopPropagation();
        const shareUrl = new URL(window.location.href);
        shareUrl.searchParams.delete('playlist');
        shareUrl.searchParams.delete('album');
        shareUrl.searchParams.set(item.type === 'album' ? 'album' : 'playlist', item.id);

        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(shareUrl.toString());
            } else {
                const input = document.createElement('textarea');
                input.value = shareUrl.toString();
                input.style.position = 'fixed';
                input.style.opacity = '0';
                document.body.appendChild(input);
                input.select();
                document.execCommand('copy');
                input.remove();
            }
            onActionComplete?.('Đã sao chép liên kết');
        } catch (error) {
            onActionComplete?.('Không thể sao chép liên kết', 'error');
        } finally {
            setMenuVisible(false);
        }
    };

    const handleDelete = (e) => {
        e.stopPropagation();
        if (canManage) setDeleteConfirmOpen(true);
        else onRemoveFromLibrary?.(item);
        setMenuVisible(false);
    };

    const confirmDelete = async () => {
        setActionBusy(true);
        try {
            const deleted = canManage
                ? await onDeleteItem?.(item)
                : await onRemoveFromLibrary?.(item);
            if (deleted !== false) setDeleteConfirmOpen(false);
        } finally {
            setActionBusy(false);
        }
    };

    return (
        <div 
            className={`${styles['library-item']} ${item.isPinned ? styles['pinned'] : ''} ${isSelected ? styles['selected'] : ''} ${!isExtend ? styles['collapsed'] : ''} ${isGrid ? styles.gridItem : ''}`}
            style={isGrid ? { '--item-accent': item.accentColor || item.coverColor || 'var(--surface-raised)' } : undefined}
            onClick={handleClick}
            onContextMenu={handleContextMenu}
            onMouseDown={handlePressStart}
            onMouseUp={handlePressEnd}
            onMouseLeave={handlePressEnd}
            onTouchStart={handlePressStart}
            onTouchEnd={handlePressEnd}
        >
            <div className={`${styles['cover-wrapper']} ${isGrid ? styles.gridCover : ''}`}>
                {(item.avatar || item.cover) && !imgError ? (
                    <img 
                        src={item.avatar || item.cover} 
                        alt={item.title} 
                        className={styles['cover-img']} 
                        onError={() => setImgError(true)}
                    />
                ) : (
                    <div className={styles['cover-placeholder']}>
                        {item.type === 'album' ? (
                            <Disc size={22} className={styles['placeholder-icon']} />
                        ) : (
                            <ListMusic size={22} className={styles['placeholder-icon']} />
                        )}
                    </div>
                )}
                {isGrid && (item.owner?.avatar || item.ownerAvatar || item.artist?.avatar || item.artistAvatar) && <img className={styles.creatorAvatar} src={item.owner?.avatar || item.ownerAvatar || item.artist?.avatar || item.artistAvatar} alt="" />}
            </div>

            {/* Chỉ hiện chữ khi Sidebar được mở rộng (isExtend = true) */}
            {isExtend && (
                <div className={`${styles['item-info']} ${isGrid ? styles.gridItemInfo : ''}`}>
                    <div className={styles['left']}>
                        <p className={styles['item-title']}>{item.title}</p>
                        <p className={styles['item-subtitle']}> 
                            {isGrid
                                ? `${item.type === 'album' ? 'Album' : 'Playlist'} · ${item.owner?.username || (typeof item.owner === 'string' ? item.owner : '') || item.artist?.name || item.artistName || 'Bạn'}`
                                : item.type === 'album' ? (item.owner || 'Album') : `${item.trackCount || 0} bài hát`}
                        </p>
                    </div>
                    
                    <div className={styles['item-actions']}>
                        {item.isPinned && <Pin size={16} className={styles['pin-icon']} />}
                        <button
                            type="button"
                            className={styles['context-trigger']}
                            aria-label={`Tùy chọn ${item.title}`}
                            onClick={handleOpenMenu}
                            onMouseDown={e => e.stopPropagation()}
                            onTouchStart={e => e.stopPropagation()}
                        >
                            <EllipsisVertical size={19} />
                        </button>
                    </div>
                </div>
            )}

            {/* Hiển thị Context Menu */}
            {menuVisible && createPortal((
                <div 
                    ref={menuRef}
                    className={`${styles['context-menu']} liquid-glass-panel`}
                    style={{ top: menuPosition.y, left: menuPosition.x }}
                    onClick={(e) => e.stopPropagation()}
                    onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                >
                    <div className={styles['menu-item']} onClick={togglePin}>
                        {item.isPinned ? <PinOff size={16} /> : <Pin size={16} />}
                        <span>{item.isPinned ? "Bỏ ghim" : "Ghim"}</span>
                    </div>
                    {item.title !== 'Yêu thích' && (
                        <>
                            {canManage && <div className={styles['menu-item']} onClick={handleRename}>
                                <Edit3 size={16} /> <span>Chỉnh sửa</span>
                            </div>}
                            {canManage && <div className={`${styles['menu-item']} ${actionBusy ? styles.disabledItem : ''}`} onClick={actionBusy ? undefined : handleToggleVisibility}>
                                {isPublic ? <LockKeyhole size={16} /> : <Globe2 size={16} />} <span>{isPublic ? 'Chuyển sang riêng tư' : 'Chuyển sang công khai'}</span>
                            </div>}
                            <div className={styles['menu-item']} onClick={handleShare}>
                                <Share2 size={16} /> <span>Sao chép liên kết</span>
                            </div>
                            <div className={`${styles['menu-item']} ${styles['delete']}`} onClick={handleDelete}>
                                <Trash2 size={16} /> <span>{canManage ? 'Xóa nội dung' : 'Xóa khỏi thư viện'}</span>
                            </div>
                        </>
                    )}
                </div>
            ), document.body)}
            {manageOpen && canManage && <ManageLibraryPopup item={item} onClose={() => setManageOpen(false)} onSave={async payload => { const updated = await onUpdateItem?.(item, payload); if (updated !== false) setManageOpen(false); }} />}
            {deleteConfirmOpen && createPortal(<div className={styles.confirmOverlay} onMouseDown={() => !actionBusy && setDeleteConfirmOpen(false)}>
                <section className={`${styles.confirmDialog} liquid-glass-panel`} role="alertdialog" aria-modal="true" aria-labelledby={`delete-library-${item.id}`} onMouseDown={event => event.stopPropagation()}>
                    <h3 id={`delete-library-${item.id}`}>{canManage ? `Xóa ${item.type === 'album' ? 'album' : 'playlist'}?` : 'Xóa khỏi thư viện?'}</h3>
                    <p>{canManage && item.type === 'album' ? 'Bài hát trong album sẽ được giữ lại và chuyển sang chưa xếp album.' : 'Thao tác này không thể hoàn tác.'}</p>
                    <div><button type="button" onClick={() => setDeleteConfirmOpen(false)} disabled={actionBusy}><X size={15} />Hủy</button><button type="button" className={styles.confirmDeleteButton} onClick={confirmDelete} disabled={actionBusy}><Check size={15} />{actionBusy ? 'Đang xóa...' : 'Xác nhận xóa'}</button></div>
                </section>
            </div>, document.body)}
        </div>
    );
};

export default LibraryItem;
