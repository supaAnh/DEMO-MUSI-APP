import React from "react";
import styles from "./SearchResults.module.css";
import { Music, Disc, ListMusic, Mic, UserRound } from "lucide-react";
import { usePreferences } from '../../../context/PreferencesContext';

const SearchResults = ({
    isPage = false,
    results = { songs: [], albums: [], playlists: [], artists: [], users: [] },
    isLoading = false,
    onSelectItem
}) => {
    const { t } = usePreferences();
    if (isLoading) {
        return <div className={styles.searchSkeleton} role="status" aria-busy="true" aria-label={t('Đang tìm kiếm...')}>
            {[0, 1, 2, 3].map(index => <div className={styles.searchSkeletonRow} key={index}><i /><span><b /><b /></span></div>)}
        </div>;
    }

    const { songs = [], albums = [], playlists = [], artists = [], users = [] } = results;
    const hasAnyResults =
        songs.length > 0 || albums.length > 0 || playlists.length > 0 || artists.length > 0 || users.length > 0;

    if (!hasAnyResults) {
        return <p className={styles['no-results']}>{t('Không tìm thấy kết quả phù hợp')}</p>;
    }

    return (
        <div className={`${styles['results-container']} ${isPage ? styles.pageResultsContainer : ''}`}>
            {/* 1. BÀI HÁT */}
            {songs.length > 0 && (
                <div className={styles['section']}>
                    <p className={styles['section-title']}>
                        <span>{t('Bài hát')}</span>
                    </p>
                    <div className={styles['item-list']}>
                        {songs.map((song) => (
                            <div
                                key={song.id}
                                className={`${styles['result-item']} ${styles['song-result-item']}`}
                                onClick={() => onSelectItem(song, 'song')}
                            >
                                {song.cover ? (
                                    <img src={song.cover} alt={song.title} className={styles['item-cover']} />
                                ) : (
                                    <div className={styles['item-icon-placeholder']}>
                                        <Music size={20} />
                                    </div>
                                )}
                                <div className={styles['item-info']}>
                                    <p className={styles['item-title']}>{song.title}</p>
                                    <p className={styles['item-subtitle']}>
                                        {song.artist || t('Chưa rõ nghệ sĩ')}<span className={styles['song-result-views']}>{Number(song.total_views || 0).toLocaleString()} {t('lượt nghe')}</span>
                                    </p>
                                </div>
                                <span className={styles['badge']}>{t('Bài hát')}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* 2. ALBUM */}
            {albums.length > 0 && (
                <div className={styles['section']}>
                    <p className={styles['section-title']}>
                        <span>Album</span>
                    </p>
                    <div className={styles['item-list']}>
                        {albums.map((album) => (
                            <button
                                type="button"
                                key={album.id}
                                className={`${styles['result-item']} ${styles['clickable-result-item']}`}
                                onClick={() => onSelectItem(album, 'album')}
                                aria-label={`${t('Mở album')} ${album.title}`}
                            >
                                {(album.avatar || album.cover) ? (
                                    <img src={album.avatar || album.cover} alt={album.title} className={styles['item-cover']} />
                                ) : (
                                    <div className={styles['item-icon-placeholder']}>
                                        <Disc size={20} />
                                    </div>
                                )}
                                <div className={styles['item-info']}>
                                    <p className={styles['item-title']}>{album.title}</p>
                                    <p className={styles['item-subtitle']}>
                                        {t('Album')} • {album.owner ? album.owner.username : t('Người dùng')}
                                    </p>
                                </div>
                                <span className={styles['badge']}>Album</span>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* 3. PLAYLIST */}
            {playlists.length > 0 && (
                <div className={styles['section']}>
                    <p className={styles['section-title']}>
                        <span>{t('Danh sách phát')}</span>
                    </p>
                    <div className={styles['item-list']}>
                        {playlists.map((playlist) => (
                            <button
                                type="button"
                                key={playlist.id}
                                className={`${styles['result-item']} ${styles['clickable-result-item']}`}
                                onClick={() => onSelectItem(playlist, 'playlist')}
                                aria-label={`${t('Mở danh sách phát')} ${playlist.title}`}
                            >
                                {(playlist.avatar || playlist.cover) ? (
                                    <img src={playlist.avatar || playlist.cover} alt={playlist.title} className={styles['item-cover']} />
                                ) : (
                                    <div className={styles['item-icon-placeholder']}>
                                        <ListMusic size={20} />
                                    </div>
                                )}
                                <div className={styles['item-info']}>
                                    <p className={styles['item-title']}>{playlist.title}</p>
                                    <p className={styles['item-subtitle']}>
                                        Playlist • {playlist.owner ? playlist.owner.username : t('Công khai')}
                                    </p>
                                </div>
                                <span className={styles['badge']}>Playlist</span>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* 4. NGHỆ SĨ */}
            {artists.length > 0 && (
                <div className={styles['section']}>
                    <p className={styles['section-title']}>
                        <span>{t('Nghệ sĩ')}</span>
                    </p>
                    <div className={styles['item-list']}>
                        {artists.map((artistName, idx) => (
                            <div
                                key={idx}
                                className={styles['result-item']}
                                onClick={() => onSelectItem({ title: artistName }, 'artist')}
                            >
                                <div className={styles['item-artist-avatar']}>
                                    <Mic size={18} />
                                </div>
                                <div className={styles['item-info']}>
                                    <p className={styles['item-title']}>{artistName}</p>
                                    <p className={styles['item-subtitle']}>{t('Nghệ sĩ')}</p>
                                </div>
                                <span className={styles['badge']}>{t('Nghệ sĩ')}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* 5. NGƯỜI DÙNG */}
            {users.length > 0 && (
                <div className={styles['section']}>
                    <p className={styles['section-title']}>
                        <span>{t('Người dùng')}</span>
                    </p>
                    <div className={styles['item-list']}>
                        {users.map((user) => (
                            <button type="button" key={user.id} className={`${styles['result-item']} ${styles['user-result-item']}`} onClick={() => onSelectItem(user, 'user')} aria-label={`${t('Mở hồ sơ')} ${user.displayName || user.username}`}>
                                {user.avatar ? (
                                    <img src={user.avatar} alt="" className={`${styles['item-cover']} ${styles['user-cover']}`} />
                                ) : (
                                    <div className={`${styles['item-icon-placeholder']} ${styles['user-cover']}`}>
                                        <UserRound size={20} />
                                    </div>
                                )}
                                <div className={styles['item-info']}>
                                    <p className={styles['item-title']}>{user.displayName || user.username}</p>
                                    <p className={styles['item-subtitle']}>@{user.username || ''}</p>
                                </div>
                                <span className={styles['badge']}>{t('Người dùng')}</span>
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default SearchResults;
