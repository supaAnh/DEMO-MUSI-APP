import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownAZ, Check, Clock3, ChevronDown, Disc3, Flame, Headphones, Mic2, Play, UserRoundCheck, UserRoundPlus } from 'lucide-react';
import styles from './ArtistPage.module.css';
import { followArtist, getArtist, unfollowArtist } from '../../../api/artist';
import { usePreferences } from '../../../context/PreferencesContext';

const ArtistPage = ({ artistName, onPlaySong, onSelectLibraryItem }) => {
    const { t } = usePreferences();
    const [profile, setProfile] = useState(null);
    const [sortBy, setSortBy] = useState('popular');
    const [sortOpen, setSortOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const sortRef = useRef(null);

    useEffect(() => {
        let active = true;
        setLoading(true);
        getArtist(artistName)
            .then(data => { if (active) setProfile(data); })
            .catch(error => console.error('Could not load artist:', error))
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [artistName]);

    useEffect(() => {
        if (!sortOpen) return undefined;
        const closeOnOutsideClick = event => {
            if (!sortRef.current?.contains(event.target)) setSortOpen(false);
        };
        const closeOnEscape = event => {
            if (event.key === 'Escape') setSortOpen(false);
        };
        document.addEventListener('mousedown', closeOnOutsideClick);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('mousedown', closeOnOutsideClick);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [sortOpen]);

    const songs = useMemo(() => {
        const result = [...(profile?.songs || [])];
        if (sortBy === 'recent') result.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        else if (sortBy === 'title') result.sort((a, b) => a.title.localeCompare(b.title));
        else result.sort((a, b) => Number(b.total_views || 0) - Number(a.total_views || 0));
        return result;
    }, [profile?.songs, sortBy]);

    const toggleFollow = async () => {
        if (!profile || busy) return;
        setBusy(true);
        try {
            if (profile.isFollowing) {
                await unfollowArtist(artistName);
                setProfile(current => ({ ...current, isFollowing: false, followers: Math.max(0, current.followers - 1) }));
            } else {
                await followArtist(artistName);
                setProfile(current => ({ ...current, isFollowing: true, followers: current.followers + 1 }));
            }
        } catch (error) {
            console.error('Could not update artist follow:', error);
        } finally {
            setBusy(false);
        }
    };

    if (loading) return <main className={`${styles.page} ${styles.artistSkeleton}`} aria-busy="true" aria-label={t('Đang tải dữ liệu...')}>
        <header className={styles.heroSkeleton}><i /><span><b /><b /><b /></span></header>
        <section className={styles.sectionSkeleton}><i /><b /><div>{[0, 1, 2].map(index => <span key={index}><i /><b /><b /></span>)}</div></section>
        <section className={styles.sectionSkeleton}><i /><b /><div className={styles.songSkeletonList}>{[0, 1, 2, 3].map(index => <span className={styles.songSkeleton} key={index}><i /><b /><b /></span>)}</div></section>
    </main>;
    if (!profile) return <div className={styles.empty}>{t('Không thể tải trang nghệ sĩ.')}</div>;

    const artistArtwork = profile.songs?.find(song => song.cover)?.cover || profile.albums?.find(album => album.cover)?.cover;
    const sortOptions = [
        { value: 'popular', label: 'Phổ biến', Icon: Flame },
        { value: 'recent', label: 'Mới nhất', Icon: Clock3 },
        { value: 'title', label: 'Tên bài hát', Icon: ArrowDownAZ }
    ];
    const selectedSort = sortOptions.find(option => option.value === sortBy) || sortOptions[0];

    return <main className={styles.page}>
        <header className={styles.hero}>
            {artistArtwork && <img className={styles.heroBackdrop} src={artistArtwork} alt="" />}
            <div className={styles.heroScrim} />
            <div className={styles.artistArt}>
                {artistArtwork ? <img src={artistArtwork} alt="" /> : <Mic2 size={38} />}
            </div>
            <div className={styles.heroCopy}>
                <span className={styles.eyebrow}>{t('HỒ SƠ NGHỆ SĨ')}</span>
                <h1>{profile.name}</h1>
                <p><span>{Number(profile.followers || 0).toLocaleString()} {t('người theo dõi')}</span><i /> <span>{Number(profile.totalViews || 0).toLocaleString()} {t('lượt nghe')}</span></p>
            </div>
            <button type="button" className={`${styles.followButton} ${profile.isFollowing ? styles.following : ''}`} onClick={toggleFollow} disabled={busy} aria-pressed={Boolean(profile.isFollowing)}>
                {profile.isFollowing ? <UserRoundCheck size={17} /> : <UserRoundPlus size={17} />}
                {t(profile.isFollowing ? 'Đang theo dõi' : 'Theo dõi')}
            </button>
        </header>

        {profile.albums?.length > 0 && <section className={styles.section}>
            <div className={styles.heading}><h2>{t('Album')}</h2><Disc3 size={19} /></div>
            <div className={styles.albumGrid}>{profile.albums.map(album => <button type="button" className={styles.album} key={album.id} onClick={() => onSelectLibraryItem?.({ ...album, type: 'album' })}>
                <span className={styles.albumCover}>{album.cover ? <img src={album.cover} alt="" /> : <Disc3 size={30} />}{profile.avatar && <img className={styles.albumArtistAvatar} src={profile.avatar} alt="" />}</span>
                <strong>{album.title}</strong>
                <small>{t('Album')} · {profile.name}</small>
            </button>)}</div>
        </section>}

        <section className={styles.section}>
            <div className={styles.heading}><div><span className={styles.eyebrow}>{t('Danh mục')}</span><h2>{t('Bài hát')}</h2></div>
                <div className={styles.sortControl} ref={sortRef}>
                    <button type="button" className={styles.sortButton} aria-haspopup="listbox" aria-expanded={sortOpen} onClick={() => setSortOpen(open => !open)}>
                        {t(selectedSort.label)}<ChevronDown size={16} className={sortOpen ? styles.sortChevronOpen : ''} />
                    </button>
                    {sortOpen && <div className={`${styles.sortMenu} liquid-glass-panel`} role="listbox" aria-label={t('Sắp xếp')}>
                        {sortOptions.map(option => <button type="button" role="option" aria-selected={sortBy === option.value} key={option.value} onClick={() => { setSortBy(option.value); setSortOpen(false); }}>
                            <option.Icon size={15} aria-hidden="true" /><span>{t(option.label)}</span>{sortBy === option.value && <Check size={15} aria-hidden="true" />}
                        </button>)}
                    </div>}
                </div>
            </div>
            {songs.length === 0 ? <div className={styles.empty}><Headphones size={22} />{t('Chưa có bài hát công khai để hiển thị.')}</div> : <div className={styles.songList}>
                {songs.map((song, index) => <button type="button" className={styles.song} key={song.id} onClick={() => onPlaySong?.(song, 'search')}>
                    <span className={styles.rank}>{String(index + 1).padStart(2, '0')}</span>
                    <span className={styles.cover}>{song.cover ? <img src={song.cover} alt="" /> : <Headphones size={18} />}<span className={styles.play}><Play size={15} fill="currentColor" /></span></span>
                    <span className={styles.songCopy}><strong>{song.title}</strong><small>{song.artist || profile.name}<i aria-hidden="true">·</i>{Number(song.total_views || 0).toLocaleString()} {t('lượt nghe')}</small></span>
                    <span className={styles.albumName}>{song.album?.title || '—'}</span>
                </button>)}
            </div>}
        </section>
    </main>;
};

export default ArtistPage;
