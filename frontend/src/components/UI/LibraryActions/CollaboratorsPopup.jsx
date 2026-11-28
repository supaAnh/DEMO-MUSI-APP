import React, { useEffect, useState } from 'react';
import { UserPlus, UserRound, X, Trash2 } from 'lucide-react';
import styles from './CollaboratorsPopup.module.css';
import { getPlaylistCollaborators, invitePlaylistCollaborator, removePlaylistCollaborator } from '../../../api/playlistCollaborators';
import { usePreferences } from '../../../context/PreferencesContext';

const CollaboratorsPopup = ({ playlist, onClose }) => {
    const { t } = usePreferences();
    const [collaborators, setCollaborators] = useState([]);
    const [identifier, setIdentifier] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const load = async () => {
        try { setCollaborators(await getPlaylistCollaborators(playlist.id)); }
        catch { setError(t('Không thể tải cộng tác viên.')); }
        finally { setLoading(false); }
    };

    useEffect(() => { load(); }, [playlist.id]);

    const invite = async event => {
        event.preventDefault();
        if (!identifier.trim() || saving) return;
        setSaving(true);
        setError('');
        try {
            const entry = await invitePlaylistCollaborator(playlist.id, identifier.trim());
            setCollaborators(items => items.some(item => item.user.id === entry.user.id) ? items : [...items, entry]);
            setIdentifier('');
        } catch (requestError) {
            setError(requestError.response?.data?.message || t('Không thể thêm cộng tác viên.'));
        } finally { setSaving(false); }
    };

    const remove = async userId => {
        try {
            await removePlaylistCollaborator(playlist.id, userId);
            setCollaborators(items => items.filter(item => item.user.id !== userId));
        } catch { setError(t('Không thể xóa cộng tác viên.')); }
    };

    return <div className={styles.backdrop} onMouseDown={onClose}>
        <section className={`${styles.popup} liquid-glass-panel`} role="dialog" aria-modal="true" aria-label={t('Cộng tác viên playlist')} onMouseDown={event => event.stopPropagation()}>
            <header className={styles.header}><div><span>{t('Quản lý playlist')}</span><h2>{t('Cộng tác viên')}</h2></div><button type="button" onClick={onClose} aria-label={t('Đóng')}><X size={18} /></button></header>
            <p className={styles.description}>{t('Chỉ chủ sở hữu và người được mời mới có thể thêm bài hát vào playlist này.')}</p>
            <form className={styles.inviteForm} onSubmit={invite}>
                <input value={identifier} onChange={event => setIdentifier(event.target.value)} placeholder={t('Email hoặc tên người dùng')} maxLength={254} />
                <button disabled={!identifier.trim() || saving}><UserPlus size={16} />{t(saving ? 'Đang thêm...' : 'Mời')}</button>
            </form>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.list}>
                {loading ? <p className={styles.empty}>{t('Đang tải dữ liệu...')}</p> : collaborators.length ? collaborators.map(entry => <div className={styles.person} key={entry.id}>
                    <span className={styles.avatar}>{entry.user.avatar ? <img src={entry.user.avatar} alt="" /> : <UserRound size={18} />}</span>
                    <strong>{entry.user.username || t('Người dùng')}</strong>
                    <button type="button" className={styles.remove} onClick={() => remove(entry.user.id)} aria-label={`${t('Xóa')} ${entry.user.username}`}><Trash2 size={16} /></button>
                </div>) : <p className={styles.empty}>{t('Chưa có cộng tác viên nào.')}</p>}
            </div>
        </section>
    </div>;
};

export default CollaboratorsPopup;
