import React, { useState, useEffect, useRef } from "react";
import styles from "./LeftSideBar.module.css";
import { ArrowDownAZ, ArrowLeft, ArrowUpAZ, ListFilter, LoaderCircle, Search } from "lucide-react";

import FilterTag from "../../UI/FilterTag/FilterTag";
import ToggleExtend from "../../UI/ToggleExtend/ToggleExtend";
import CreatePlaylist from "../../UI/CreatePlaylist/CreatePlaylist";
import LibraryItem from "../../UI/LibraryItem/LibraryItem";

import { getLibraryItem, getLibraryItemDetails, togglePinLibraryItem } from "../../../api/LibraryItem"; 
import { usePreferences } from '../../../context/PreferencesContext';

const LIBRARY_SORT_MODES = [
    { value: 'default', label: 'Sắp xếp mặc định', Icon: ListFilter },
    { value: 'az', label: 'Tên A–Z', Icon: ArrowDownAZ },
    { value: 'za', label: 'Tên Z–A', Icon: ArrowUpAZ }
];

const LeftSideBar = ({ selectedItem, onSelectItem, sharedTarget, refreshKey = 0, onPlaylistCreated, onActionComplete, onRemoveFromLibrary, onUpdateLibraryItem, onDeleteLibraryItem, favoriteCount, isMobilePage = false, onMobileBack, onCreatePlaylistOpenChange }) => {
    const { t } = usePreferences();
    const [isExtend, setIsExtend] = useState(true);
    const [activeTag, setActiveTag] = useState("All");
    const [libraryQuery, setLibraryQuery] = useState('');
    const [librarySort, setLibrarySort] = useState('default');
    
    const [items, setItems] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [pullDistance, setPullDistance] = useState(0);
    const [pullRefreshVersion, setPullRefreshVersion] = useState(0);
    const pullStartYRef = useRef(null);
    const pullDistanceRef = useRef(0);
    const selectedSort = LIBRARY_SORT_MODES.find(mode => mode.value === librarySort) || LIBRARY_SORT_MODES[0];

    const cycleLibrarySort = () => {
        const currentIndex = LIBRARY_SORT_MODES.findIndex(mode => mode.value === librarySort);
        setLibrarySort(LIBRARY_SORT_MODES[(currentIndex + 1) % LIBRARY_SORT_MODES.length].value);
    };

    const getPointerY = (event) => event.touches?.[0]?.clientY ?? event.clientY;

    const sortLibraryItems = (list) => {
        return [...list].sort((a, b) => {
            if (a.isPinned && b.isPinned) {
                return new Date(b.pinnedAt || b.createdAt) - new Date(a.pinnedAt || a.createdAt);
            }
            if (a.isPinned) return -1;
            if (b.isPinned) return 1;
            return new Date(b.createdAt) - new Date(a.createdAt);
        });
    };

    useEffect(() => {
        const fetchLibraryData = async () => {
            try {
                setIsLoading(true);
                // Gọi API lấy dữ liệu thực tế từ Database
                const data = await getLibraryItem();

                const sortedData = sortLibraryItems(data || []);
                setItems(sortedData);

                // Tự động chọn mục đầu tiên nếu chưa có mục nào được chọn
                const sharedItem = sharedTarget
                    ? sortedData.find(item => item.id === sharedTarget.id && item.type === sharedTarget.type)
                    : null;

                if (sharedItem && onSelectItem) {
                    onSelectItem(sharedItem);
                } else if (sharedTarget?.type === 'artist' && onSelectItem) {
                    onSelectItem({ id: sharedTarget.id, title: sharedTarget.id, type: 'artist' });
                } else if (sharedTarget && onSelectItem) {
                    const sharedDetails = await getLibraryItemDetails(sharedTarget.id, sharedTarget.type);
                    onSelectItem({ ...sharedDetails, type: sharedTarget.type, owner: sharedDetails.owner || t('Người dùng') });
                } else if (selectedItem && onSelectItem) {
                    const refreshedSelectedItem = sortedData.find(item => item.id === selectedItem.id && item.type === selectedItem.type);
                    if (refreshedSelectedItem) onSelectItem({
                        ...selectedItem,
                        ...refreshedSelectedItem,
                        songs: selectedItem.songs || refreshedSelectedItem.songs,
                        sourceProvider: selectedItem.sourceProvider || refreshedSelectedItem.sourceProvider,
                        sourcePlaylistId: selectedItem.sourcePlaylistId || refreshedSelectedItem.sourcePlaylistId
                    });
                }
            } catch (error) {
                console.error("Lỗi tải Library:", error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchLibraryData();
    }, [refreshKey, pullRefreshVersion]);

    useEffect(() => {
        if (!Number.isFinite(favoriteCount)) return;
        setItems(current => current.map(item => item.title === 'Yêu thích'
            ? { ...item, trackCount: favoriteCount }
            : item));
    }, [favoriteCount]);

    const handlePullStart = (event) => {
        if (event.type === 'mousedown' && event.button !== 0) return;
        if (event.currentTarget.scrollTop <= 0) pullStartYRef.current = getPointerY(event);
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
        if (pullDistanceRef.current >= 35) setPullRefreshVersion(version => version + 1);
        setPullDistance(0);
        pullDistanceRef.current = 0;
        pullStartYRef.current = null;
    };

    // Xử lý Ghim / Bỏ ghim và lưu vào Database ở Backend
    const handleTogglePin = async (id, type) => {
        const targetItem = items.find(it => it.id === id);
        if (!targetItem) return;

        const nextPinned = !targetItem.isPinned;
        const nextPinnedAt = nextPinned ? new Date().toISOString() : null;

        // Cập nhật UI ngay lập tức (Optimistic UI)
        setItems(prevItems => {
            const updated = prevItems.map(item => {
                if (item.id === id) {
                    return {
                        ...item,
                        isPinned: nextPinned,
                        pinnedAt: nextPinnedAt
                    };
                }
                return item;
            });
            return sortLibraryItems(updated);
        });

        // Gửi request về BE để lưu DB
        try {
            await togglePinLibraryItem(id, type || targetItem.type);
        } catch (error) {
            console.error("Lỗi khi ghim item:", error);
            // Rollback nếu gọi API thất bại
            setItems(prevItems => {
                const rolledBack = prevItems.map(item => {
                    if (item.id === id) {
                        return {
                            ...item,
                            isPinned: targetItem.isPinned,
                            pinnedAt: targetItem.pinnedAt
                        };
                    }
                    return item;
                });
                return sortLibraryItems(rolledBack);
            });
        }
    };

    const handleToggle = () => {
        setIsExtend(!isExtend);
    };

    const handleCreatePlaylist = (playlist) => {
        onPlaylistCreated?.({
            ...playlist,
            type: 'playlist',
            owner: 'Bạn',
            trackCount: playlist.trackCount ?? 0,
            songs: playlist.songs || []
        });
    };

    // Responsive Sidebar
    useEffect(() => {
        const handleResize = () => {
            setIsExtend(isMobilePage || window.innerWidth >= 900);
        };
        handleResize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, [isMobilePage]);

    // Lọc nội dung hiển thị theo FilterTag (All / Playlist / Album)
    const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi');
    const filteredItems = items.filter((item) => {
        if (activeTag === "All") return true;
        if (activeTag === "Playlist") return item.type === "playlist";
        if (activeTag === "Album") return item.type === "album";
        return true;
    }).filter(item => normalize(item.title).includes(normalize(libraryQuery)));
    filteredItems.sort((a, b) => {
        if (a.isPinned && b.isPinned) return new Date(b.pinnedAt || b.createdAt || 0) - new Date(a.pinnedAt || a.createdAt || 0);
        if (a.isPinned) return -1;
        if (b.isPinned) return 1;
        if (librarySort === 'az') return String(a.title || '').localeCompare(String(b.title || ''), 'vi');
        if (librarySort === 'za') return String(b.title || '').localeCompare(String(a.title || ''), 'vi');
        return new Date(b.lastAccessed || b.createdAt || 0) - new Date(a.lastAccessed || a.createdAt || 0);
    });

    return (
        <div className={`${styles['container']} ${isExtend ? styles['extend'] : styles['collapsed']} ${isMobilePage ? styles['mobilePage'] : ''}`}>
            <div className={`${styles['toggle-extend']} ${isMobilePage ? styles['mobilePageHeader'] : ''}`}>
                {isMobilePage && <button type="button" className={styles.mobileBackButton} onClick={onMobileBack} aria-label={t('Quay lại')}><ArrowLeft size={20} /></button>}
                <p className={styles['text-MyLibrary']}>{t('My Library')}</p>
                <div className={styles['button-container']}>
                    <CreatePlaylist isExtend={isExtend} onCreated={handleCreatePlaylist} onError={(error) => onActionComplete?.(t(error.message || 'Không thể tạo playlist'), 'error')} onOpenChange={onCreatePlaylistOpenChange} />
                    {!isMobilePage && <ToggleExtend isExtend={isExtend} onToggle={handleToggle} />}
                </div>
            </div>
            
            <FilterTag 
                isExtend={isExtend} 
                activeTag={activeTag} 
                onSelectTag={setActiveTag} 
            />

            {isExtend && <div className={styles.libraryTools}>
                <label className={styles.librarySearch}>
                    <Search className={styles.librarySearchIcon} size={16} aria-hidden="true" />
                    <input className={styles.librarySearchInput} value={libraryQuery} onChange={event => setLibraryQuery(event.target.value)} placeholder={t('Tìm trong thư viện')} aria-label={t('Tìm trong thư viện')} />
                </label>
                <div className={styles.librarySort}>
                    <button
                        type="button"
                        className={styles.librarySortButton}
                        data-sort={librarySort}
                        aria-label={`${t('Sắp xếp thư viện')}: ${t(selectedSort.label)}`}
                        onClick={cycleLibrarySort}
                    >
                        <selectedSort.Icon size={17} aria-hidden="true" />
                    </button>
                </div>
            </div>}

            <div className={styles['library-list']} onTouchStart={handlePullStart} onTouchMove={handlePullMove} onTouchEnd={handlePullEnd} onTouchCancel={handlePullEnd} onMouseDown={handlePullStart} onMouseMove={handlePullMove} onMouseUp={handlePullEnd} onMouseLeave={handlePullEnd}>
                {(pullDistance > 0 || (isLoading && items.length > 0)) && (
                    <div className={styles['pull-indicator']} style={{ height: `${Math.max(pullDistance, isLoading ? 36 : 0)}px` }}>
                        <LoaderCircle className={`${styles['pull-icon']} ${isLoading ? styles['spinning'] : ''}`} size={18} />
                    </div>
                )}
                {isLoading && items.length === 0 ? (
                    <div className={styles['library-skeleton']} role="status" aria-label={t('Đang tải thư viện...')} aria-busy="true">
                        {[0, 1, 2, 3, 4].map(index => (
                            <div className={styles['skeleton-row']} key={index}>
                                <span className={styles['skeleton-cover']} />
                                {isExtend && <span className={styles['skeleton-copy']}>
                                    <span className={styles['skeleton-line']} />
                                    <span className={styles['skeleton-line-short']} />
                                </span>}
                            </div>
                        ))}
                    </div>
                ) : filteredItems.length === 0 ? (
                    <p style={{ color: 'var(--text-secondary)', padding: '16px', fontSize: '14px' }}>
                        {t(activeTag === 'Album' 
                            ? 'Chưa có album nào.' 
                            : activeTag === 'Playlist' 
                            ? 'Chưa có playlist nào.' 
                            : 'Chưa có mục nào trong thư viện.')}
                    </p>
                ) : (
                    filteredItems.map((item) => (
                        <LibraryItem 
                            key={`${item.type}-${item.id}`}
                            isExtend={isExtend}
                            isGrid={isMobilePage}
                            item={item}
                            isSelected={selectedItem?.id === item.id}
                            onSelect={onSelectItem}
                            onTogglePin={handleTogglePin}
                            onActionComplete={onActionComplete}
                            onRemoveFromLibrary={onRemoveFromLibrary}
                            onUpdateItem={onUpdateLibraryItem}
                            onDeleteItem={onDeleteLibraryItem}
                        />
                    ))
                )}
            </div>
        </div>
    );
};

export default LeftSideBar;
