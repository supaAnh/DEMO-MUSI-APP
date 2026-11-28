import React from "react";
import styles from "./RightSideBar.module.css";
import NextUpSong from "../../UI/NextUpSong/NextUpSong";
import MarqueeText from "../../UI/MarqueeText/MarqueeText";
import SongCover from '../../UI/SongCover/SongCover';
import YouTubePlayer from './YouTubePlayer';
import { usePreferences } from '../../../context/PreferencesContext';
import { GripVertical, Plus, Timer, X } from 'lucide-react';
import { getActiveQueueIndex } from '../../../utils/queueEntries';

const RightSideBar = ({ 
    isOpen, 
    currSong, 
    queue = [], 
    recommendedSongs = [],
    recommendationsLoading = false,
    onPlaySong, 
    onAppendToQueue,
    onReorderQueue,
    onRemoveFromQueue,
    onToggleLike,
    likedSongIds = [],
    youtubePlayerRef,
    isPlaying = false,
    onPausePlayback,
    onYouTubePlayingChange,
    onYouTubeEnded,
    onYouTubeDuration,
    onYouTubeError,
    onYouTubeReady,
    playerVolume = 100,
    userId,
    onActionComplete
}) => {
    const { t } = usePreferences();
    const [sleepMenuOpen, setSleepMenuOpen] = React.useState(false);
    const [sleepDeadline, setSleepDeadline] = React.useState(null);
    const [sleepRemaining, setSleepRemaining] = React.useState(0);
    const [recommendationDropActive, setRecommendationDropActive] = React.useState(false);
    const coverUrl = currSong ? (currSong.coverImg || currSong.cover) : null;
    const visibleRecommendations = React.useMemo(() => {
        const excludedIds = new Set([String(currSong?.id || ''), ...queue.map(song => String(song?.id || ''))]);
        const seenIds = new Set();
        return recommendedSongs.filter(song => {
            const id = String(song?.id || '');
            if (!id || excludedIds.has(id) || seenIds.has(id)) return false;
            seenIds.add(id);
            return true;
        }).slice(0, 8);
    }, [currSong?.id, queue, recommendedSongs]);

    const handleRecommendationDragStart = (event, song) => {
        event.dataTransfer.setData('application/x-musi-recommendation-id', String(song.id));
        event.dataTransfer.effectAllowed = 'copy';
    };
    const handleQueueDragOver = event => {
        if (!Array.from(event.dataTransfer.types || []).includes('application/x-musi-recommendation-id')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setRecommendationDropActive(true);
    };
    const handleQueueDragLeave = event => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setRecommendationDropActive(false);
    };
    const handleQueueDrop = event => {
        const recommendationId = event.dataTransfer.getData('application/x-musi-recommendation-id');
        setRecommendationDropActive(false);
        const song = visibleRecommendations.find(item => String(item.id) === recommendationId);
        if (!song) return;
        event.preventDefault();
        onAppendToQueue?.([song]);
    };

    const renderRecommendations = () => (
        <section className={styles.recommendations} aria-label={t('Bài hát đề xuất')}>
            <h3 className={styles.recommendationTitle}>{t('Bài hát đề xuất')}</h3>
            {visibleRecommendations.map(song => (
                <div className={styles.recommendationItem} key={song.id} draggable onDragStart={event => handleRecommendationDragStart(event, song)}>
                    <button type="button" className={styles.recommendationRow} onClick={() => onPlaySong?.(song, 'recommendation')}>
                        <span className={styles.recommendationDragHandle} aria-hidden="true"><GripVertical size={18} /></span>
                        <SongCover src={song.coverImg || song.cover} alt="" iconSize={18} imageClassName={styles.recommendationCover} placeholderClassName={styles.recommendationCover} />
                        <span className={styles.recommendationCopy}><strong>{song.title}</strong><small>{song.artist || t('Chưa rõ nghệ sĩ')}</small></span>
                    </button>
                    <button type="button" className={styles.recommendationAdd} aria-label={`${t('Thêm vào danh sách phát')}: ${song.title || t('Chưa đặt tên')}`} title={t('Thêm vào danh sách phát')} onClick={() => onAppendToQueue?.([song])}>
                        <Plus size={16} aria-hidden="true" />
                    </button>
                </div>
            ))}
            {recommendationsLoading && <p className={styles.recommendationEmpty}>{t('Đang tải bài hát đề xuất...')}</p>}
            {!recommendationsLoading && !visibleRecommendations.length && <p className={styles.recommendationEmpty}>{t('Chưa có bài hát đề xuất.')}</p>}
        </section>
    );

    React.useEffect(() => {
        if (!sleepDeadline) return undefined;
        const update = () => {
            const remaining = Math.max(0, Math.ceil((sleepDeadline - Date.now()) / 1000));
            setSleepRemaining(remaining);
            if (remaining === 0) {
                setSleepDeadline(null);
                if (isPlaying) onPausePlayback?.();
            }
        };
        update();
        const timer = window.setInterval(update, 1000);
        return () => window.clearInterval(timer);
    }, [sleepDeadline, isPlaying, onPausePlayback]);

    const startSleepTimer = minutes => {
        setSleepDeadline(Date.now() + minutes * 60_000);
        setSleepMenuOpen(false);
    };

    return (
        <aside className={`${styles['container']} ${isOpen ? styles['open'] : styles['close']}`}>
            {currSong ? (
                <div className={styles['current-song']}>
                    {currSong.provider === 'youtube' && currSong.videoId ? (
                        <div className={styles.youtubeCoverFrame}>
                            <YouTubePlayer
                                song={currSong}
                                playerRef={youtubePlayerRef}
                                isPlaying={isPlaying}
                                volume={playerVolume}
                                onPlayingChange={onYouTubePlayingChange}
                                onEnded={onYouTubeEnded}
                                onDuration={onYouTubeDuration}
                                onError={onYouTubeError}
                                onReady={onYouTubeReady}
                            />
                            <SongCover
                                src={coverUrl}
                                alt={currSong.title}
                                iconSize={38}
                                imageClassName={styles.youtubeCoverArt}
                                placeholderClassName={styles.youtubeCoverPlaceholder}
                            />
                        </div>
                    ) : <SongCover
                        src={coverUrl}
                        alt={currSong.title}
                        iconSize={38}
                        imageClassName={styles['cover-img']}
                        placeholderClassName={styles['cover-placeholder']}
                    />}

                    <div className={styles['song-detail']}>
                        <MarqueeText className={styles['song-title']} title={currSong.title}>
                            {currSong.title}
                        </MarqueeText>

                        <p className={styles['song-artist']}>
                            {currSong.artist || t('Chưa rõ nghệ sĩ')}
                        </p>
                    </div>

                    <div
                        className={`${styles['queue-section']} ${recommendationDropActive ? styles.queueDropActive : ''}`}
                        onDragOver={handleQueueDragOver}
                        onDragLeave={handleQueueDragLeave}
                        onDrop={handleQueueDrop}
                    >
                        <div className={styles.queueHeading}>
                            <h4 className={styles['queue-title']}>{t('Danh sách phát')}</h4>
                            <div className={styles.sleepTimer}>
                                <button type="button" className={`${styles.sleepButton} ${sleepDeadline ? styles.sleepActive : ''}`} aria-label={t('Hẹn giờ tắt nhạc')} aria-expanded={sleepMenuOpen} onClick={() => setSleepMenuOpen(value => !value)}><Timer size={16} />{sleepDeadline ? <small>{Math.floor(sleepRemaining / 60)}:{String(sleepRemaining % 60).padStart(2, '0')}</small> : null}</button>
                                {sleepMenuOpen && <div className={`${styles.sleepMenu} liquid-glass-panel`}>
                                    <strong><Timer size={14} aria-hidden="true" />{t('Hẹn giờ tắt nhạc')}</strong>
                                    {[15, 30, 45, 60].map(minutes => <button type="button" key={minutes} onClick={() => startSleepTimer(minutes)}><Timer size={14} aria-hidden="true" />{minutes} {t('phút')}</button>)}
                                    {sleepDeadline && <button type="button" onClick={() => { setSleepDeadline(null); setSleepRemaining(0); setSleepMenuOpen(false); }}><X size={14} />{t('Hủy hẹn giờ')}</button>}
                                </div>}
                            </div>
                        </div>
                        <NextUpSong 
                            songs={queue} 
                            onPlaySong={onPlaySong}
                            onReorder={onReorderQueue}
                            onRemoveSong={onRemoveFromQueue}
                            onToggleLike={onToggleLike}
                            likedSongIds={likedSongIds}
                            activeQueueIndex={getActiveQueueIndex(queue, currSong)}
                            userId={userId}
                            onActionComplete={onActionComplete}
                        />
                        {recommendationDropActive && <span className={styles.queueDropPrompt}>{t('Thả để thêm vào danh sách phát')}</span>}
                    </div>
                    {renderRecommendations()}
                </div>
            ) : recommendationsLoading ? (
                <div className={styles['sidebar-skeleton']} aria-label={t('Đang tải dữ liệu...')}>
                    <div className={styles['skeleton-queue']}>
                        {[1, 2, 3, 4].map(index => (
                            <div className={styles['skeleton-row']} key={index}>
                                <div className={`${styles['skeleton-block']} ${styles['skeleton-thumb']}`} />
                                <div className={`${styles['skeleton-block']} ${styles['skeleton-row-line']}`} />
                            </div>
                        ))}
                    </div>
                </div>
            ) : (
                renderRecommendations()
            )}
        </aside>
    );
};

export default RightSideBar;
