import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Clock3, EllipsisVertical, Globe2, ListFilter, ListChevronsUpDown, LockKeyhole, Music2, Plus, Trash2, X } from 'lucide-react';
import { getMyAlbums } from '../../../api/album';
import { deleteCreatorSong, getCreatorSongs, updateCreatorSong } from '../../../api/song';
import { uploadImageWithSignature } from '../../../api/cloudinaryService';
import { usePreferences } from '../../../context/PreferencesContext';
import styles from './CreatorContentManager.module.css';

const errorMessage = (error, fallback) => error.response?.data?.message || error.message || fallback;
const formatDuration = value => {
    const duration = Number(value);
    if (!Number.isFinite(duration) || duration <= 0) return '—';
    const totalSeconds = Math.floor(duration);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = String(totalSeconds % 60).padStart(2, '0');
    return minutes >= 60
        ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${seconds}`
        : `${minutes}:${seconds}`;
};

const CreatorContentManager = ({ onUpload, onPlaySong, onActionComplete, onContentChanged, refreshKey = 0, isMobileLayout = false }) => {
    const { t } = usePreferences();
    const [songs, setSongs] = useState([]);
    const [albums, setAlbums] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [busyId, setBusyId] = useState('');
    const [songMenuId, setSongMenuId] = useState(null);
    const [editingSong, setEditingSong] = useState(null);
    const [deleteSong, setDeleteSong] = useState(null);
    const [songCoverFile, setSongCoverFile] = useState(null);
    const [songForm, setSongForm] = useState({ title: '', artist: '', albumId: '', isPublic: true });
    const [visibleSongCount, setVisibleSongCount] = useState(4);
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [visibilityFilter, setVisibilityFilter] = useState('all');
    const [visibilityFilterOpen, setVisibilityFilterOpen] = useState(false);

    const loadContent = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [nextSongs, nextAlbums] = await Promise.all([getCreatorSongs(), getMyAlbums()]);
            setSongs(Array.isArray(nextSongs) ? nextSongs : []);
            setAlbums(Array.isArray(nextAlbums) ? nextAlbums : []);
        } catch (loadError) {
            setError(errorMessage(loadError, t('Không thể tải nội dung của bạn.')));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => { loadContent(); }, [loadContent, refreshKey]);

    useEffect(() => {
        if (!songMenuId) return undefined;
        const closeMenu = event => {
            if (!event.target.closest?.('[data-song-quick-actions]')) setSongMenuId(null);
        };
        document.addEventListener('pointerdown', closeMenu);
        return () => document.removeEventListener('pointerdown', closeMenu);
    }, [songMenuId]);

    useEffect(() => {
        if (!visibilityFilterOpen) return undefined;
        const closeFilter = event => {
            if (event.type === 'keydown' && event.key === 'Escape') setVisibilityFilterOpen(false);
            if (event.type === 'pointerdown' && !event.target.closest?.('[data-visibility-filter]')) setVisibilityFilterOpen(false);
        };
        document.addEventListener('pointerdown', closeFilter);
        document.addEventListener('keydown', closeFilter);
        return () => {
            document.removeEventListener('pointerdown', closeFilter);
            document.removeEventListener('keydown', closeFilter);
        };
    }, [visibilityFilterOpen]);

    const openEditor = song => {
        setEditingSong(song);
        setSongCoverFile(null);
        setSongForm({
            title: song.title || '',
            artist: song.artist || '',
            albumId: song.album_id || '',
            isPublic: song.isPublic ?? (song.is_public !== false)
        });
        setError('');
    };

    const saveSong = async event => {
        event.preventDefault();
        if (!editingSong) return;
        setSaving(true);
        setError('');
        try {
            const cover = songCoverFile ? await uploadImageWithSignature(songCoverFile) : editingSong.cover;
            const updated = await updateCreatorSong(editingSong.id, {
                title: songForm.title.trim(),
                artist: songForm.artist.trim(),
                album_id: songForm.albumId || null,
                isPublic: songForm.isPublic,
                ...(songCoverFile ? { cover } : {})
            });
            setSongs(current => current.map(song => song.id === updated.id ? {
                ...song,
                ...updated,
                album: albums.find(album => album.id === updated.album_id) || null
            } : song));
            setEditingSong(null);
            setSongCoverFile(null);
            onActionComplete?.(t('Đã cập nhật bài hát.'));
            onContentChanged?.();
        } catch (saveError) {
            setError(errorMessage(saveError, t('Không thể cập nhật bài hát.')));
        } finally {
            setSaving(false);
        }
    };

    const toggleVisibility = async song => {
        setBusyId(song.id);
        setError('');
        try {
            const isPublic = song.isPublic ?? (song.is_public !== false);
            const updated = await updateCreatorSong(song.id, { isPublic: !isPublic });
            setSongs(current => current.map(item => item.id === song.id ? { ...item, ...updated } : item));
            onActionComplete?.(t('Đã cập nhật quyền riêng tư.'));
            onContentChanged?.();
        } catch (updateError) {
            setError(errorMessage(updateError, t('Không thể cập nhật quyền riêng tư.')));
        } finally {
            setBusyId('');
        }
    };

    const confirmDelete = async () => {
        if (!deleteSong) return;
        setBusyId(deleteSong.id);
        setError('');
        try {
            await deleteCreatorSong(deleteSong.id);
            setSongs(current => current.filter(song => song.id !== deleteSong.id));
            setDeleteSong(null);
            onActionComplete?.(t('Đã xóa bài hát.'));
            onContentChanged?.();
        } catch (deleteError) {
            setError(errorMessage(deleteError, t('Không thể xóa bài hát.')));
        } finally {
            setBusyId('');
        }
    };

    const albumTitle = song => song.album?.title || albums.find(album => album.id === song.album_id)?.title || t('Chưa xếp album');
    const sortedSongs = useMemo(() => {
        if (!sortConfig.key) return songs;
        const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
        const valueFor = (song, key) => {
            if (key === 'title') return song.title || '';
            if (key === 'album') return albumTitle(song);
            const duration = Number(song.duration_seconds ?? song.durationSeconds);
            return Number.isFinite(duration) && duration > 0 ? duration : null;
        };
        const direction = sortConfig.direction === 'desc' ? -1 : 1;
        return [...songs].sort((left, right) => {
            const leftValue = valueFor(left, sortConfig.key);
            const rightValue = valueFor(right, sortConfig.key);
            if (leftValue === null) return rightValue === null ? 0 : 1;
            if (rightValue === null) return -1;
            const comparison = typeof leftValue === 'number' && typeof rightValue === 'number'
                ? leftValue - rightValue
                : collator.compare(String(leftValue), String(rightValue));
            return comparison * direction;
        });
    }, [albums, songs, sortConfig, t]);
    const filteredSongs = useMemo(() => visibilityFilter === 'all'
        ? sortedSongs
        : sortedSongs.filter(song => {
            const isPublic = song.isPublic ?? (song.is_public !== false);
            return visibilityFilter === 'public' ? isPublic : !isPublic;
        }), [sortedSongs, visibilityFilter]);

    const toggleSort = key => setSortConfig(current => current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' });

    const sortIndicator = key => sortConfig.key !== key
        ? null
        : sortConfig.direction === 'asc'
            ? <ChevronUp size={14} aria-hidden="true" />
            : <ChevronDown size={14} aria-hidden="true" />;

    const sortableHeader = (key, label, accessibleLabel, iconOnly = false) => <div className={styles.headerCell} role="columnheader" aria-sort={sortConfig.key === key ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button type="button" className={styles.sortHeader} data-active={sortConfig.key === key} aria-label={accessibleLabel} title={accessibleLabel} onClick={() => toggleSort(key)}>
            {iconOnly ? label : <span>{label}</span>}{sortIndicator(key)}
        </button>
    </div>;

    return <section className={styles.manager} aria-labelledby="creator-content-title">
        <header className={styles.header}>
            <div><span>{t('NỘI DUNG CỦA BẠN')}</span><h2 id="creator-content-title">{t('Bài hát đã đăng tải')}</h2></div>
            <button type="button" className={styles.primaryButton} onClick={onUpload} disabled={!onUpload}><Plus size={17} aria-hidden="true" />{t('Tải bài hát')}</button>
        </header>

        {error && <p className={styles.error} role="alert">{error}</p>}
        {loading ? <p className={styles.emptyState} role="status">{t('Đang tải nội dung...')}</p> : songs.length ? <div className={styles.list} role="table" aria-label={t('Bài hát đã đăng tải')}>
            <div className={styles.columnHeader} role="row">
                <span className={styles.indexCell} role="columnheader">#</span>
                {sortableHeader('title', t('Tiêu đề'), t('Sắp xếp theo tiêu đề'))}
                {sortableHeader('album', t('Album'), t('Sắp xếp theo album'))}
                <div className={`${styles.headerCell} ${styles.filterHeaderCell}`} role="columnheader" data-visibility-filter>
                    <button type="button" className={styles.filterTrigger} data-active={visibilityFilter !== 'all'} aria-label={t('Lọc theo trạng thái')} title={t('Lọc theo trạng thái')} aria-haspopup="menu" aria-expanded={visibilityFilterOpen} onClick={() => setVisibilityFilterOpen(open => !open)}>
                        <ListFilter size={14} aria-hidden="true" /><span>{t('Trạng thái')}</span><ChevronDown size={13} aria-hidden="true" />
                    </button>
                    {visibilityFilterOpen && <div className={styles.visibilityFilterMenu} role="menu" aria-label={t('Lọc theo trạng thái')} data-visibility-filter>
                        {[
                            { value: 'all', label: t('Tất cả') },
                            { value: 'public', label: t('Công khai') },
                            { value: 'private', label: t('Riêng tư') }
                        ].map(option => <button key={option.value} type="button" role="menuitemradio" aria-checked={visibilityFilter === option.value} onClick={() => { setVisibilityFilter(option.value); setVisibilityFilterOpen(false); }}>
                            <span>{option.label}</span>{visibilityFilter === option.value && <Check size={15} aria-hidden="true" />}
                        </button>)}
                    </div>}
                </div>
                {sortableHeader('duration', <Clock3 size={16} aria-hidden="true" />, t('Sắp xếp theo thời lượng'), true)}
                <span className={styles.emptyHeader} role="columnheader" aria-hidden="true" />
            </div>
            {filteredSongs.length ? (isMobileLayout ? filteredSongs.slice(0, visibleSongCount) : filteredSongs).map((song, index) => {
            const isPublic = song.isPublic ?? (song.is_public !== false);
            return <article className={styles.row} role="row" key={song.id}>
                <span className={styles.indexCell} role="cell">{String(index + 1).padStart(2, '0')}</span>
                <div className={styles.trackCell} role="cell">
                    <button type="button" className={styles.coverButton} aria-label={`${t('Phát')}: ${song.title || t('Chưa đặt tên')}`} onClick={() => onPlaySong?.(song, 'creator-content', filteredSongs, index)}>
                        {song.cover ? <img className={styles.cover} src={song.cover} alt="" loading="lazy" /> : <span className={styles.coverPlaceholder}><Music2 size={20} aria-hidden="true" /></span>}
                    </button>
                    <button type="button" className={styles.itemCopy} onClick={() => onPlaySong?.(song, 'creator-content', filteredSongs, index)}>
                    <strong>{song.title}</strong><small>{song.artist || t('Chưa rõ nghệ sĩ')}<i aria-hidden="true">·</i>{albumTitle(song)}</small>
                    </button>
                </div>
                <span className={styles.albumCell} role="cell">{albumTitle(song)}</span>
                <span className={styles.visibility} role="cell">{isPublic ? <Globe2 size={14} aria-hidden="true" /> : <LockKeyhole size={14} aria-hidden="true" />}{isPublic ? t('Công khai') : t('Riêng tư')}</span>
                <span className={styles.durationCell} role="cell">{formatDuration(song.duration_seconds ?? song.durationSeconds)}</span>
                <div className={styles.rowActions} role="cell" data-song-quick-actions>
                    <button type="button" aria-label={t('Tùy chỉnh bài hát')} title={t('Tùy chỉnh')} aria-haspopup="menu" aria-expanded={songMenuId === song.id} onClick={() => setSongMenuId(current => current === song.id ? null : song.id)}><EllipsisVertical size={18} aria-hidden="true" /></button>
                    {songMenuId === song.id && <div className={styles.songQuickMenu} role="menu" data-song-quick-actions>
                        <button type="button" role="menuitem" onClick={() => { setSongMenuId(null); openEditor(song); }}><Music2 size={16} aria-hidden="true" />{t('Chỉnh sửa')}</button>
                        <button type="button" role="menuitem" disabled={busyId === song.id} onClick={() => { setSongMenuId(null); toggleVisibility(song); }}>{isPublic ? <LockKeyhole size={16} aria-hidden="true" /> : <Globe2 size={16} aria-hidden="true" />}{isPublic ? t('Chuyển sang riêng tư') : t('Chuyển sang công khai')}</button>
                        <button type="button" role="menuitem" className={styles.deleteButton} onClick={() => { setSongMenuId(null); setDeleteSong(song); }}><Trash2 size={16} aria-hidden="true" />{t('Xóa bài hát')}</button>
                    </div>}
                </div>
            </article>;
        }) : <div className={styles.filterEmptyRow} role="row"><span className={styles.filterEmptyCell} role="cell">{t('Không có bài hát phù hợp với bộ lọc.')}</span></div>}</div> : <p className={styles.emptyState}>{t('Bạn chưa tải bài hát nào.')}</p>}

        {!loading && isMobileLayout && filteredSongs.length > 4 && <div className={styles.sectionToggles}>
            {visibleSongCount > 4 && <button type="button" className={styles.showMoreButton} onClick={() => setVisibleSongCount(4)} aria-expanded="false"><ChevronUp size={18} aria-hidden="true" />{t('Thu gọn')}</button>}
            {visibleSongCount < filteredSongs.length && <button type="button" className={styles.showMoreButton} onClick={() => setVisibleSongCount(count => Math.min(count + 10, filteredSongs.length))} aria-expanded={visibleSongCount > 4}><ListChevronsUpDown size={18} aria-hidden="true" />{t('Xem thêm')}</button>}
        </div>}

        {editingSong && <div className={styles.overlay} onMouseDown={() => !saving && setEditingSong(null)}>
            <form className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="creator-song-edit-title" onSubmit={saveSong} onMouseDown={event => event.stopPropagation()}>
                <header><h3 id="creator-song-edit-title">{t('Chỉnh sửa bài hát')}</h3><button type="button" aria-label={t('Đóng')} onClick={() => setEditingSong(null)}><X size={19} aria-hidden="true" /></button></header>
                <label>{t('Tên bài hát')}<input autoFocus required maxLength={200} value={songForm.title} onChange={event => setSongForm(current => ({ ...current, title: event.target.value }))} /></label>
                <label>{t('Nghệ sĩ')}<input maxLength={200} value={songForm.artist} onChange={event => setSongForm(current => ({ ...current, artist: event.target.value }))} /></label>
                <label>{t('Album')}<select value={songForm.albumId} onChange={event => setSongForm(current => ({ ...current, albumId: event.target.value }))}><option value="">{t('Không thuộc album')}</option>{albums.map(album => <option key={album.id} value={album.id}>{album.title}</option>)}</select></label>
                <label className={styles.imageInput}><span>{t('Ảnh bìa')}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setSongCoverFile(event.target.files?.[0] || null)} /><small>{songCoverFile?.name || t('Giữ ảnh hiện tại nếu bỏ trống')}</small></label>
                <label className={styles.visibilityInput}><input type="checkbox" checked={songForm.isPublic} onChange={event => setSongForm(current => ({ ...current, isPublic: event.target.checked }))} />{t('Công khai bài hát')}</label>
                {error && <p className={styles.error} role="alert">{error}</p>}
                <footer><button type="button" className={styles.cancelButton} onClick={() => setEditingSong(null)}>{t('Hủy')}</button><button type="submit" className={styles.primaryButton} disabled={saving}>{saving ? t('Đang lưu...') : t('Lưu thay đổi')}</button></footer>
            </form>
        </div>}

        {deleteSong && <div className={styles.overlay} onMouseDown={() => !busyId && setDeleteSong(null)}>
            <section className={styles.dialog} role="alertdialog" aria-modal="true" aria-labelledby="creator-delete-title" onMouseDown={event => event.stopPropagation()}>
                <header><h3 id="creator-delete-title">{t('Xóa bài hát?')}</h3><button type="button" aria-label={t('Đóng')} onClick={() => setDeleteSong(null)}><X size={19} aria-hidden="true" /></button></header>
                <p>{t('Bài hát sẽ bị xóa khỏi playlist và danh sách yêu thích.')}</p>
                {error && <p className={styles.error} role="alert">{error}</p>}
                <footer><button type="button" className={styles.cancelButton} onClick={() => setDeleteSong(null)}>{t('Hủy')}</button><button type="button" className={styles.dangerButton} disabled={busyId === deleteSong.id} onClick={confirmDelete}><Trash2 size={16} aria-hidden="true" />{busyId === deleteSong.id ? t('Đang xóa...') : t('Xóa')}</button></footer>
            </section>
        </div>}
    </section>;
};

export default CreatorContentManager;
