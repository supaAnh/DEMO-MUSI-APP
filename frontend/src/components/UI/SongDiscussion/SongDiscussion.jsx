import React, { useEffect, useState } from 'react';
import { MessageCircle, Flag, X, Send, Trash2 } from 'lucide-react';
import { createSongComment, deleteSongComment, getSongComments, reportContent } from '../../../api/moderation';
import { usePreferences } from '../../../context/PreferencesContext';
import styles from './SongDiscussion.module.css';
import Tooltip from '../Tooltip/Tooltip';

const SongDiscussion = ({ song, onClose, onActionComplete, userId }) => {
    const { t } = usePreferences();
    const [mode, setMode] = useState('comments');
    const [comments, setComments] = useState([]);
    const [body, setBody] = useState('');
    const [category, setCategory] = useState('inappropriate');
    const [description, setDescription] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;
        getSongComments(song.id).then(rows => { if (active) setComments(rows || []); }).catch(() => { if (active) setError(t('Không thể tải bình luận.')); });
        return () => { active = false; };
    }, [song.id, t]);

    const submitComment = async event => {
        event.preventDefault();
        if (!body.trim() || busy) return;
        setBusy(true); setError('');
        try { const comment = await createSongComment(song.id, body.trim()); setComments(rows => [...rows, comment]); setBody(''); }
        catch (e) { setError(t(e.response?.data?.message || 'Không thể gửi bình luận.')); }
        finally { setBusy(false); }
    };

    const submitReport = async event => {
        event.preventDefault();
        setBusy(true); setError('');
        try { await reportContent('song', song.id, { category, description }); onActionComplete?.(t('Đã gửi báo cáo để xem xét')); onClose(); }
        catch (e) { setError(t(e.response?.data?.message || 'Không thể gửi báo cáo.')); }
        finally { setBusy(false); }
    };

    const removeComment = async id => {
        try { await deleteSongComment(id); setComments(rows => rows.map(row => row.id === id ? { ...row, body: '[Bình luận đã bị xóa]', deleted_at: new Date().toISOString() } : row)); }
        catch (e) { setError(t(e.response?.data?.message || 'Không thể xóa bình luận.')); }
    };

    return <div className={styles.backdrop} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
        <section className={`${styles.dialog} liquid-glass-panel`} role="dialog" aria-modal="true" aria-label={t('Thảo luận bài hát')}>
            <header className={styles.header}><div><span>{t('BÀI HÁT')}</span><h2>{song.title}</h2><small>{song.artist}</small></div><button aria-label={t('Đóng')} onClick={onClose}><X size={19}/></button></header>
            <nav className={styles.tabs}><button className={mode === 'comments' ? styles.active : ''} onClick={() => setMode('comments')}><MessageCircle size={15}/>{t('Bình luận')} <b>{comments.length}</b></button><button className={mode === 'report' ? styles.active : ''} onClick={() => setMode('report')}><Flag size={15}/>{t('Báo cáo')}</button></nav>
            {error && <p className={styles.error}>{error}</p>}
            {mode === 'comments' ? <>
                <div className={styles.commentList}>{comments.length ? comments.map(comment => <article key={comment.id} className={styles.comment}><div className={styles.avatar}>{(comment.commenter?.username || '?').slice(0,1).toUpperCase()}</div><div><strong>{comment.commenter?.username || t('Người dùng')}</strong><time>{new Date(comment.createdAt).toLocaleString()}</time><p>{comment.body}</p></div>{comment.user_id === userId && !comment.deleted_at && <Tooltip text={t('Xóa bình luận')}><button className={styles.delete} aria-label={t('Xóa bình luận')} onClick={() => removeComment(comment.id)}><Trash2 size={15}/></button></Tooltip>}</article>) : <p className={styles.empty}>{t('Chưa có bình luận. Hãy bắt đầu cuộc trò chuyện.')}</p>}</div>
                <form className={styles.commentForm} onSubmit={submitComment}><textarea maxLength={1200} value={body} onChange={event => setBody(event.target.value)} placeholder={t('Viết bình luận...')} /><button disabled={!body.trim() || busy} aria-label={t('Gửi')}><Send size={16}/></button></form>
            </> : <form className={styles.reportForm} onSubmit={submitReport}><p>{t('Báo cáo bài hát vi phạm hoặc có vấn đề. Nhóm quản trị sẽ xem xét nội dung này.')}</p><label>{t('Lý do')}<select value={category} onChange={event => setCategory(event.target.value)}><option value="inappropriate">{t('Nội dung không phù hợp')}</option><option value="copyright">{t('Vi phạm bản quyền')}</option><option value="spam">Spam</option><option value="other">{t('Khác')}</option></select></label><label>{t('Chi tiết (không bắt buộc)')}<textarea maxLength={1200} value={description} onChange={event => setDescription(event.target.value)} /></label><button className={styles.submit} disabled={busy}>{t('Gửi báo cáo')}</button></form>}
        </section>
    </div>;
};

export default SongDiscussion;
