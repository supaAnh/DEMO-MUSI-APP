import { useCallback, useEffect, useState } from 'react';
import { ChevronUp, EllipsisVertical, Globe2, ImagePlus, ListChevronsUpDown, LockKeyhole, Music2, Plus, Trash2, X } from 'lucide-react';
import { getMyAlbums } from '../../../api/album';
import { deleteCreatorSong, getCreatorSongs, updateCreatorSong } from '../../../api/song';
import { uploadImageWithSignature } from '../../../api/cloudinaryService';
import { usePreferences } from '../../../context/PreferencesContext';
import styles from './CreatorContentManager.module.css';

const errorMessage = (error, fallback) => error.response?.data?.message || error.message || fallback;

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

    return <section className={styles.manager} aria-labelledby="creator-content-title">
        <header className={styles.header}>
            <div><span>{t('NỘI DUNG CỦA BẠN')}</span><h2 id="creator-content-title">{t('Bài hát đã đăng tải')}</h2></div>
            <button type="button" className={styles.primaryButton} onClick={onUpload} disabled={!onUpload}><Plus size={17} aria-hidden="true" />{t('Tải bài hát')}</button>
        </header>

        {error && <p className={styles.error} role="alert">{error}</p>}
        {loading ? <p className={styles.emptyState} role="status">{t('Đang tải nội dung...')}</p> : songs.length ? <div className={styles.list}>{(isMobileLayout ? songs.slice(0, visibleSongCount) : songs).map((song, index) => {
            const isPublic = song.isPublic ?? (song.is_public !== false);
            return <article className={styles.row} key={song.id}>
                {song.cover ? <img className={styles.cover} src={song.cover} alt="" loading="lazy" /> : <span className={styles.coverPlaceholder}><Music2 size={20} aria-hidden="true" /></span>}
                <button type="button" className={styles.itemCopy} onClick={() => onPlaySong?.(song, 'creator-content', songs, index)}>
                    <strong>{song.title}</strong><small>{song.artist || t('Chưa rõ nghệ sĩ')}<i aria-hidden="true">·</i>{albumTitle(song)}</small>
                </button>
                <span className={styles.visibility}>{isPublic ? <Globe2 size={14} aria-hidden="true" /> : <LockKeyhole size={14} aria-hidden="true" />}{isPublic ? t('Công khai') : t('Riêng tư')}</span>
                <div className={styles.rowActions} data-song-quick-actions>
                    <button type="button" aria-label={t('Tùy chỉnh bài hát')} title={t('Tùy chỉnh')} aria-haspopup="menu" aria-expanded={songMenuId === song.id} onClick={() => setSongMenuId(current => current === song.id ? null : song.id)}><EllipsisVertical size={18} aria-hidden="true" /></button>
                    {songMenuId === song.id && <div className={styles.songQuickMenu} role="menu" data-song-quick-actions>
                        <button type="button" role="menuitem" onClick={() => { setSongMenuId(null); openEditor(song); }}><Music2 size={16} aria-hidden="true" />{t('Chỉnh sửa')}</button>
                        <button type="button" role="menuitem" disabled={busyId === song.id} onClick={() => { setSongMenuId(null); toggleVisibility(song); }}>{isPublic ? <LockKeyhole size={16} aria-hidden="true" /> : <Globe2 size={16} aria-hidden="true" />}{isPublic ? t('Chuyển sang riêng tư') : t('Chuyển sang công khai')}</button>
                        <button type="button" role="menuitem" className={styles.deleteButton} onClick={() => { setSongMenuId(null); setDeleteSong(song); }}><Trash2 size={16} aria-hidden="true" />{t('Xóa bài hát')}</button>
                    </div>}
                </div>
            </article>;
        })}</div> : <p className={styles.emptyState}>{t('Bạn chưa tải bài hát nào.')}</p>}

        {!loading && isMobileLayout && songs.length > 4 && <div className={styles.sectionToggles}>
            {visibleSongCount > 4 && <button type="button" className={styles.showMoreButton} onClick={() => setVisibleSongCount(4)} aria-expanded="false"><ChevronUp size={18} aria-hidden="true" />{t('Thu gọn')}</button>}
            {visibleSongCount < songs.length && <button type="button" className={styles.showMoreButton} onClick={() => setVisibleSongCount(count => Math.min(count + 10, songs.length))} aria-expanded={visibleSongCount > 4}><ListChevronsUpDown size={18} aria-hidden="true" />{t('Xem thêm')}</button>}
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
