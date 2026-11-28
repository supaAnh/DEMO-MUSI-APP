import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, ClipboardPaste, LoaderCircle, Music2, X } from 'lucide-react';
import styles from './ImportYouTubeSong.module.css';
import { importYouTubeSong } from '../../../api/LibraryItem';
import { getMyAlbums } from '../../../api/album';
import { updateCreatorSong } from '../../../api/song';
import { uploadImageWithSignature } from '../../../api/cloudinaryService';
import { usePreferences } from '../../../context/PreferencesContext';

const YouTubeMark = ({ size = 20 }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8Z"/><path fill="var(--yt-play-fill, #fff)" d="m9.6 15.6 6.2-3.6-6.2-3.6z"/></svg>;

const parseVideoLink = value => {
    const input = String(value || '').trim();
    if (input.length > 2048) return null;
    try {
        const url = new URL(input);
        const host = url.hostname.toLowerCase().replace(/^www\./, '');
        if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || !['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'].includes(host)) return null;
        const videoId = host === 'youtu.be' ? url.pathname.split('/').filter(Boolean)[0] : url.pathname === '/watch' ? url.searchParams.get('v') : /^\/(shorts|embed|live)\//.test(url.pathname) ? url.pathname.split('/')[2] : null;
        return /^[A-Za-z0-9_-]{11}$/.test(videoId || '') ? `https://www.youtube.com/watch?v=${videoId}` : null;
    } catch { return null; }
};

const ImportYouTubeSong = ({ onImported }) => {
    const { t } = usePreferences();
    const [url, setUrl] = useState('');
    const [loading, setLoading] = useState(false);
    const loadingRef = useRef(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState(null);
    const [editingSong, setEditingSong] = useState(null);
    const [songForm, setSongForm] = useState({ title: '', artist: '', albumId: '', isPublic: true });
    const [albums, setAlbums] = useState([]);
    const [coverFile, setCoverFile] = useState(null);
    const [saving, setSaving] = useState(false);
    const [editorError, setEditorError] = useState('');

    useEffect(() => {
        if (!editingSong) return undefined;
        let active = true;
        getMyAlbums().then(items => { if (active) setAlbums(Array.isArray(items) ? items : []); }).catch(() => { if (active) setAlbums([]); });
        return () => { active = false; };
    }, [editingSong?.id]);

    const runImport = async value => {
        if (loadingRef.current) return;
        const safeUrl = parseVideoLink(value);
        if (!safeUrl) { setError(t('Dán link video YouTube hợp lệ.')); return; }
        loadingRef.current = true;
        setLoading(true);
        setError('');
        setResult(null);
        try {
            const imported = await importYouTubeSong(safeUrl);
            setResult(imported);
            setUrl('');
            if (!imported.alreadyImported) {
                onImported?.(imported);
                window.dispatchEvent(new Event('musirist:notifications-refresh'));
            }
            if (imported.song?.id) {
                setSongForm({ title: imported.song.title || '', artist: imported.song.artist || '', albumId: imported.song.album_id || '', isPublic: imported.song.is_public !== false });
                setCoverFile(null);
                setEditorError('');
                setEditingSong(imported.song);
            }
        } catch (requestError) {
            setError(requestError.message || t('Không thể thêm bài hát YouTube.'));
        } finally {
            loadingRef.current = false;
            setLoading(false);
        }
    };

    const pasteLink = async () => {
        try {
            const value = (await navigator.clipboard.readText()).trim();
            setUrl(value);
            void runImport(value);
        } catch { setError(t('Không thể đọc clipboard. Hãy dán link thủ công.')); }
    };

    const handlePaste = event => {
        const value = event.clipboardData.getData('text').trim();
        event.preventDefault();
        setUrl(value);
        void runImport(value);
    };

    const submit = event => { event.preventDefault(); void runImport(url); };

    const saveSong = async event => {
        event.preventDefault();
        if (!editingSong || saving) return;
        setSaving(true);
        setEditorError('');
        try {
            const cover = coverFile ? await uploadImageWithSignature(coverFile) : undefined;
            const updated = await updateCreatorSong(editingSong.id, {
                title: songForm.title.trim(),
                artist: songForm.artist.trim(),
                album_id: songForm.albumId || null,
                isPublic: songForm.isPublic,
                ...(cover ? { cover } : {})
            });
            setResult(current => current ? { ...current, song: updated } : current);
            setEditingSong(null);
            onImported?.(updated);
        } catch (saveError) {
            setEditorError(saveError.response?.data?.message || saveError.message || t('Không thể cập nhật bài hát.'));
        } finally { setSaving(false); }
    };

    return <section className={styles.source} aria-label={t('Thêm bài hát từ YouTube')}>
        <div className={styles.heading}><YouTubeMark size={18} /><strong>{t('Từ YouTube')}</strong></div>
        <form className={styles.form} onSubmit={submit}>
            <div className={styles.inputWrap}>
                <input type="url" maxLength={2048} value={url} onChange={event => { setUrl(event.target.value); setError(''); setResult(null); }} onPaste={handlePaste} placeholder={t('Dán link video YouTube')} aria-label={t('Link video YouTube')} disabled={loading} required />
                <button type="button" className={styles.paste} onClick={pasteLink} disabled={loading} aria-label={t('Dán link từ clipboard')} title={t('Dán link từ clipboard')}><ClipboardPaste size={18} /></button>
            </div>
            <button type="submit" className={styles.submit} disabled={!url.trim() || loading}>{loading && <LoaderCircle className={styles.spinner} size={16} />}{loading ? t('Đang thêm...') : t('Xác nhận')}</button>
        </form>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {result && <div className={styles.success} role="status">
            {result.song?.cover ? <img src={result.song.cover} alt="" /> : <span className={styles.coverFallback}><Music2 size={18} /></span>}
            <span className={styles.songInfo}><strong>{result.song?.title}</strong><small>{t(result.alreadyImported ? 'Bài hát đã có trong thư viện.' : 'Đã thêm bài hát vào thư viện.')}</small></span>
            <CheckCircle2 size={19} aria-hidden="true" />
        </div>}
        {editingSong && createPortal(<div className={styles.editorOverlay} onMouseDown={() => !saving && setEditingSong(null)}>
            <form className={styles.editorDialog} role="dialog" aria-modal="true" aria-labelledby="youtube-song-editor-title" onSubmit={saveSong} onMouseDown={event => event.stopPropagation()}>
                <header><div><span>MUSI · YOUTUBE</span><h2 id="youtube-song-editor-title">{t('Thông tin bài hát')}</h2></div><button type="button" aria-label={t('Đóng')} onClick={() => setEditingSong(null)} disabled={saving}><X size={20} /></button></header>
                <div className={styles.editorIntro}>{editingSong.cover ? <img src={editingSong.cover} alt="" /> : <Music2 size={28} />}<p>{t('Kiểm tra và chỉnh sửa thông tin bài hát.')}</p></div>
                <label>{t('Tên bài hát')}<input required maxLength={200} value={songForm.title} onChange={event => setSongForm(current => ({ ...current, title: event.target.value }))} /></label>
                <label>{t('Nghệ sĩ')}<input maxLength={200} value={songForm.artist} onChange={event => setSongForm(current => ({ ...current, artist: event.target.value }))} /></label>
                <label>{t('Album')}<select value={songForm.albumId} onChange={event => setSongForm(current => ({ ...current, albumId: event.target.value }))}><option value="">{t('Không thuộc album')}</option>{albums.map(album => <option key={album.id} value={album.id}>{album.title}</option>)}</select></label>
                <label className={styles.coverInput}>{t('Ảnh bìa')}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setCoverFile(event.target.files?.[0] || null)} /><small>{coverFile?.name || t('Giữ ảnh hiện tại nếu bỏ trống')}</small></label>
                <label className={styles.visibilityInput}><input type="checkbox" checked={songForm.isPublic} onChange={event => setSongForm(current => ({ ...current, isPublic: event.target.checked }))} />{t('Công khai bài hát')}</label>
                {editorError && <p className={styles.error} role="alert">{editorError}</p>}
                <footer><button type="button" onClick={() => setEditingSong(null)} disabled={saving}>{t('Để sau')}</button><button type="submit" disabled={saving || !songForm.title.trim()}>{saving ? t('Đang lưu...') : t('Lưu thông tin')}</button></footer>
            </form>
        </div>, document.body)}
    </section>;
};

export default ImportYouTubeSong;
