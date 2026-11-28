import { Star } from 'lucide-react';
import { usePreferences } from '../../../context/PreferencesContext';
import styles from './FavoriteSongButton.module.css';

const FavoriteSongButton = ({ song, isLiked, onToggleLike, className = '' }) => {
    const { t } = usePreferences();
    if (!song?.id || !onToggleLike || (song.provider === 'youtube' && String(song.id).startsWith('youtube:'))) return null;

    return <button type="button" className={`${styles.button} ${isLiked ? styles.liked : ''} ${className}`} onClick={event => { event.stopPropagation(); onToggleLike(song); }} aria-label={`${t(isLiked ? 'Bỏ thích' : 'Thêm vào danh sách Yêu thích')}: ${song.title}`} aria-pressed={Boolean(isLiked)} title={t(isLiked ? 'Bỏ thích' : 'Thêm vào danh sách Yêu thích')}>
        <Star size={17} fill={isLiked ? 'currentColor' : 'none'} aria-hidden="true" />
    </button>;
};

export default FavoriteSongButton;
