import { useEffect, useMemo, useState } from 'react';
import { getCreatorStats } from '../../../api/song';
import { usePreferences } from '../../../context/PreferencesContext';
import SongCover from '../../UI/SongCover/SongCover';
import styles from './CreatorStatsPage.module.css';

const CreatorStatsPage = ({ onPlaySong, onUpload, onActionComplete, onContentChanged, refreshKey = 0 }) => {
    const { language, t } = usePreferences();
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selectedDay, setSelectedDay] = useState(null);

    useEffect(() => {
        let active = true;
        getCreatorStats()
            .then(data => { if (active) setStats(data); })
            .catch(err => { if (active) setError(err.response?.data?.message || t('Không thể tải thống kê nhà sáng tạo.')); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [t, refreshKey]);

    const days = useMemo(() => Array.from({ length: 7 }, (_, index) => {
        const date = new Date();
        date.setUTCHours(0, 0, 0, 0);
        date.setUTCDate(date.getUTCDate() - (6 - index));
        const dateKey = date.toISOString().slice(0, 10);
        const point = stats?.daily?.find(item => String(item.date).slice(0, 10) === dateKey);
        const weekday = date.getUTCDay();
        return {
            dateKey,
            label: language === 'en'
                ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekday]
                : ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][weekday],
            views: Number(point?.views || 0),
        };
    }), [language, stats]);
    const maxViews = Math.max(1, ...days.map(day => day.views));
    const selected = days.find(day => day.dateKey === selectedDay);

    return <div className={styles.centerStats}>
        <section className={`${styles.statsDialog} ${styles.statsPage} ${styles.statsCenterPage}`} aria-labelledby="creator-stats-title">
            <header><div><span>{t('DÀNH CHO NHÀ SÁNG TẠO')}</span><h1 id="creator-stats-title">{t('Thống kê lượt nghe')}</h1></div></header>
            <div className={styles.statsContent}>
                {loading ? <div className={styles.statsSkeleton} role="status" aria-busy="true" aria-label={t('Đang tải dữ liệu...')}>
                    <div className={styles.statsSkeletonTotals}>{[0, 1].map(item => <article key={item}><span className={styles.statsSkeletonBlock} /><span className={`${styles.statsSkeletonBlock} ${styles.statsSkeletonValue}`} /></article>)}</div>
                    <section className={styles.statsSkeletonPanel}><span className={`${styles.statsSkeletonBlock} ${styles.statsSkeletonHeading}`} /><div className={styles.statsSkeletonChart}>{[34, 57, 43, 72, 48, 86, 62].map((height, index) => <span key={index}><i className={styles.statsSkeletonBlock} style={{ height: `${height}%` }} /><b className={styles.statsSkeletonBlock} /></span>)}</div></section>
                    <section className={styles.statsSkeletonPanel}><span className={`${styles.statsSkeletonBlock} ${styles.statsSkeletonHeading}`} />{[0, 1, 2, 3, 4].map(item => <div className={styles.statsSkeletonRow} key={item}><span><i className={styles.statsSkeletonBlock} /><i className={styles.statsSkeletonBlock} /></span><b className={styles.statsSkeletonBlock} /></div>)}</section>
                </div> : error ? <p className={styles.statsError} role="alert">{error}</p> : stats && <>
                    <div className={styles.statsTotals}>
                        <article><small>{t('Bài hát đã tải lên')}</small><strong>{Number(stats.totalSongs || 0).toLocaleString()}</strong></article>
                        <article><small>{t('Tổng lượt nghe')}</small><strong>{Number(stats.totalViews || 0).toLocaleString()}</strong></article>
                    </div>
                    <section className={styles.statsChart}>
                        <div className={styles.statsChartHeader}>
                            <h2>{t('Lượt nghe 7 ngày gần nhất')}</h2>
                            {selected && <span className={styles.statsBarValue} role="status">{selected.label} · {selected.views.toLocaleString()} {t('lượt nghe')}</span>}
                        </div>
                        <div className={`${styles.statsBars} ${days.every(day => day.views === 0) ? styles.statsBarsEmpty : ''}`} aria-label={t('Lượt nghe 7 ngày gần nhất')}>
                            {days.map(day => <button type="button" key={day.dateKey} title={`${day.dateKey}: ${day.views}`} aria-label={`${day.label}: ${day.views} ${t('lượt nghe')}`} aria-pressed={selectedDay === day.dateKey} className={selectedDay === day.dateKey ? styles.statsBarSelected : ''} onClick={() => setSelectedDay(previous => previous === day.dateKey ? null : day.dateKey)}>
                                <i style={{ height: `${Math.max(5, (day.views / maxViews) * 100)}%` }} /><small>{day.label}</small>
                            </button>)}
                        </div>
                        {days.every(day => day.views === 0) && <p className={styles.statsChartEmpty}>{t('Chưa có lượt nghe trong 7 ngày qua.')}</p>}
                    </section>
                    <section className={styles.statsTop}>
                        <h2>{t('Bài hát nổi bật')}</h2>
                        {stats.topSongs?.length ? <div className={styles.statsSongList}>{stats.topSongs.slice(0, 5).map((song, index) => <button type="button" className={styles.statsSongRow} key={song.id} onClick={() => onPlaySong?.(song, 'creator-stats', stats.topSongs, index)}>
                            <span className={styles.statsSongRank}>{String(index + 1).padStart(2, '0')}</span>
                            <SongCover src={song.cover} alt={song.title} iconSize={18} imageClassName={styles.statsSongCover} placeholderClassName={styles.statsSongCover} />
                            <span className={styles.statsSongCopy}><strong>{song.title}</strong><small>{song.artist || t('Chưa rõ nghệ sĩ')}<i aria-hidden="true">·</i>{Number(song.total_views || 0).toLocaleString()} {t('lượt nghe')}</small></span>
                        </button>)}</div> : <p>{t('Bạn chưa tải bài hát nào.')}</p>}
                    </section>
                </>}
            </div>
        </section>
    </div>;
};

export default CreatorStatsPage;
