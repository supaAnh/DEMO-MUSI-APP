import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { LoaderCircle, Music2, X } from 'lucide-react';
import styles from './ImportYouTubePlaylist.module.css';
import { importYouTubePlaylist, previewYouTubePlaylist } from '../../../api/LibraryItem';
import { usePreferences } from '../../../context/PreferencesContext';
import Tooltip from '../Tooltip/Tooltip';

const YouTubeMark = ({ size = 21 }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path fill="#ff0033" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8Z"/><path fill="#fff" d="m9.6 15.6 6.2-3.6-6.2-3.6z"/></svg>;

const ImportYouTubePlaylist = ({ isExtend, onImported, onError }) => {
    const { t } = usePreferences();
    const [open, setOpen] = useState(false);
    const [url, setUrl] = useState('');
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const close = () => {
        if (loading) return;
        setOpen(false);
        setUrl('');
        setPreview(null);
        setError('');
    };

    const previewPlaylist = async () => {
        if (!url.trim() || loading) return;
        setLoading(true);
        setError('');
        try {
            setPreview(await previewYouTubePlaylist(url.trim()));
        } catch (requestError) {
            setError(requestError.response?.data?.message || requestError.message || t('Không thể đọc playlist YouTube.'));
        } finally {
            setLoading(false);
        }
    };

    const importPlaylist = async () => {
        if (!preview || loading) return;
        setLoading(true);
        setError('');
        try {
            const result = await importYouTubePlaylist(url.trim());
            onImported?.({ ...result.playlist, alreadyImported: result.alreadyImported });
            if (result.truncated) onError?.(t('Đã nhập tối đa 150 video từ playlist này.'), 'info');
            setOpen(false);
            setUrl('');
            setPreview(null);
        } catch (requestError) {
            setError(requestError.response?.data?.message || requestError.message || t('Không thể nhập playlist YouTube.'));
        } finally {
            setLoading(false);
        }
    };

    return <>
        {isExtend && <Tooltip text={t('Nhập playlist YouTube')}>
            <button type="button" className={styles.trigger} onClick={() => setOpen(true)} aria-label={t('Nhập playlist YouTube')}>
                <YouTubeMark size={22} />
            </button>
        </Tooltip>}
        {open && createPortal(
            <div className={styles.overlay} onMouseDown={close}>
                <section className={`${styles.dialog} liquid-glass-panel`} role="dialog" aria-modal="true" aria-labelledby="youtube-import-title" onMouseDown={event => event.stopPropagation()}>
                    <header className={styles.header}>
                        <div className={styles.headingIcon}><YouTubeMark size={22} /></div>
                        <div><span className={styles.eyebrow}>MUSI · YOUTUBE</span><h2 id="youtube-import-title">{t('Nhập playlist YouTube')}</h2></div>
                        <button type="button" className={styles.close} onClick={close} aria-label={t('Đóng')}><X size={20} /></button>
                    </header>
                    <p className={styles.description}>{t('Dán link playlist công khai. Video sẽ phát trực tiếp từ YouTube, không tải audio lên MUSI.')}</p>
                    <form className={styles.form} onSubmit={event => { event.preventDefault(); preview ? importPlaylist() : previewPlaylist(); }}>
                        <label htmlFor="youtube-playlist-url">{t('Link playlist')}</label>
                        <input id="youtube-playlist-url" type="url" maxLength={2048} value={url} onChange={event => { setUrl(event.target.value); setPreview(null); setError(''); }} placeholder="https://www.youtube.com/playlist?list=..." autoFocus required />
                        {error && <p className={styles.error} role="alert">{error}</p>}
                        {preview && <div className={styles.preview}>
                            {preview.cover ? <img src={preview.cover} alt="" /> : <div className={styles.previewFallback}><Music2 size={22} /></div>}
                            <div className={styles.previewInfo}><strong>{preview.title}</strong><span>{preview.trackCount} {t('video có thể phát')}{preview.truncated ? ` · ${t('Tối đa 150 video')}` : ''}</span></div>
                        </div>}
                        <div className={styles.actions}>
                            <button type="button" className={styles.secondary} onClick={close} disabled={loading}>{t('Hủy')}</button>
                            <button type="submit" className={styles.primary} disabled={!url.trim() || loading}>
                                {loading ? <LoaderCircle className={styles.spinner} size={17} /> : null}
                                {preview ? t('Thêm vào thư viện') : t('Xem trước')}
                            </button>
                        </div>
                    </form>
                </section>
            </div>, document.body
        )}
    </>;
};

export default ImportYouTubePlaylist;
