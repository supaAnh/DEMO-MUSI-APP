import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./CreatePlaylist.module.css";
import { CirclePlus, Image as ImageIcon, LoaderCircle, Music2, Search, X } from "lucide-react";
import { createPlaylist, matchSoundCloudTracks } from "../../../api/LibraryItem";
import { uploadImageWithSignature } from "../../../api/cloudinaryService";
import { usePreferences } from "../../../context/PreferencesContext";
import Tooltip from "../Tooltip/Tooltip";

let soundCloudApiPromise;
const loadSoundCloudWidgetApi = () => {
    if (window.SC?.Widget) return Promise.resolve(window.SC);
    if (!soundCloudApiPromise) {
        soundCloudApiPromise = new Promise((resolve, reject) => {
            const existing = document.querySelector('script[data-musirist-soundcloud-widget]');
            const script = existing || document.createElement('script');
            const timeout = window.setTimeout(() => {
                soundCloudApiPromise = null;
                reject(new Error('Không thể tải SoundCloud Player.'));
            }, 12000);
            script.onload = () => {
                window.clearTimeout(timeout);
                if (window.SC?.Widget) resolve(window.SC);
                else {
                    soundCloudApiPromise = null;
                    reject(new Error('SoundCloud Player chưa sẵn sàng.'));
                }
            };
            script.onerror = () => {
                window.clearTimeout(timeout);
                soundCloudApiPromise = null;
                reject(new Error('Không thể tải SoundCloud Player.'));
            };
            if (!existing) {
                script.src = 'https://w.soundcloud.com/player/api.js';
                script.async = true;
                script.dataset.musiristSoundcloudWidget = 'true';
                document.head.appendChild(script);
            }
        });
    }
    return soundCloudApiPromise;
};

const getSafeSoundCloudUrl = (value) => {
    try {
        const url = new URL(value.trim());
        const host = url.hostname.toLowerCase().replace(/^www\./, '');
        return url.protocol === 'https:' && ['soundcloud.com', 'on.soundcloud.com'].includes(host) ? url.href : null;
    } catch {
        return null;
    }
};

const CreatePlaylist = ({ isExtend, onCreated, onError, onOpenChange }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isCreating, setIsCreating] = useState(false);
    const [playlistName, setPlaylistName] = useState("");
    const [youtubeUrl, setYoutubeUrl] = useState("");
    const [soundCloudUrl, setSoundCloudUrl] = useState("");
    const [submittedSoundCloudUrl, setSubmittedSoundCloudUrl] = useState("");
    const [soundCloudMatches, setSoundCloudMatches] = useState([]);
    const [soundCloudTotalCount, setSoundCloudTotalCount] = useState(0);
    const [selectedSoundCloudRows, setSelectedSoundCloudRows] = useState([]);
    const [soundCloudLoading, setSoundCloudLoading] = useState(false);
    const [soundCloudError, setSoundCloudError] = useState("");
    const [soundCloudRequestVersion, setSoundCloudRequestVersion] = useState(0);
    const [avatarFile, setAvatarFile] = useState(null);
    const [avatarPreview, setAvatarPreview] = useState(null);
    const fileInputRef = useRef(null);
    const soundCloudFrameRef = useRef(null);
    const soundCloudRequestRef = useRef(0);
    const soundCloudWidgetRequestRef = useRef(-1);
    const soundCloudWaitRef = useRef(null);
    const onOpenChangeRef = useRef(onOpenChange);
    const { t } = usePreferences();

    useEffect(() => { onOpenChangeRef.current = onOpenChange; }, [onOpenChange]);
    useEffect(() => () => onOpenChangeRef.current?.(false), []);
    useEffect(() => { onOpenChange?.(isOpen || isCreating); }, [isOpen, isCreating, onOpenChange]);

    useEffect(() => () => {
        if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    }, [avatarPreview]);

    const handleImageChange = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (avatarPreview) URL.revokeObjectURL(avatarPreview);
        setAvatarFile(file);
        setAvatarPreview(URL.createObjectURL(file));
    };

    const handleSoundCloudFrameLoad = async () => {
        const requestId = soundCloudRequestRef.current;
        try {
            const SC = await loadSoundCloudWidgetApi();
            if (!soundCloudFrameRef.current || requestId !== soundCloudRequestRef.current) return;
            if (soundCloudWidgetRequestRef.current === requestId) return;
            soundCloudWidgetRequestRef.current = requestId;
            const widget = SC.Widget(soundCloudFrameRef.current);
            widget.bind(SC.Widget.Events.READY, () => {
                widget.getSounds(async (sourceTracks) => {
                    if (requestId !== soundCloudRequestRef.current) return;
                    window.clearTimeout(soundCloudWaitRef.current);
                    const tracks = (Array.isArray(sourceTracks) ? sourceTracks : []).slice(0, 150).map((track) => ({
                        title: String(track?.title || '').trim().slice(0, 300),
                        artist: String(track?.publisher_metadata?.artist || track?.user?.username || '').trim().slice(0, 200)
                    })).filter(track => track.title && track.artist);
                    if (!tracks.length) {
                        setSoundCloudError(t('Không tìm thấy thông tin bài hát trong playlist này.'));
                        setSoundCloudLoading(false);
                        return;
                    }
                    try {
                        const result = await matchSoundCloudTracks(tracks);
                        if (requestId !== soundCloudRequestRef.current) return;
                        setSoundCloudMatches(result.matches || []);
                        setSoundCloudTotalCount(result.totalTracks || tracks.length);
                        setSelectedSoundCloudRows((result.matches || []).map(item => item.sourceIndex));
                        setSoundCloudError('');
                        if (!result.matches?.length) setSoundCloudError(t('Không có bài hát nào trong playlist này đã có trên MUSI.'));
                    } catch (error) {
                        if (requestId === soundCloudRequestRef.current) setSoundCloudError(error.message);
                    } finally {
                        if (requestId === soundCloudRequestRef.current) {
                            setSoundCloudLoading(false);
                            window.clearTimeout(soundCloudWaitRef.current);
                        }
                    }
                });
            });
        } catch {
            if (requestId === soundCloudRequestRef.current) {
                setSoundCloudError(t('Không thể tải SoundCloud Player.'));
                setSoundCloudLoading(false);
                window.clearTimeout(soundCloudWaitRef.current);
            }
        }
    };

    const handleFindSoundCloudSongs = () => {
        if (youtubeUrl.trim()) {
            setSoundCloudError(t('Mỗi playlist chỉ nhập link từ một nền tảng.'));
            return;
        }
        const safeUrl = getSafeSoundCloudUrl(soundCloudUrl);
        if (!safeUrl) {
            setSoundCloudError(t('Hãy nhập link playlist SoundCloud công khai hợp lệ.'));
            return;
        }
        soundCloudRequestRef.current += 1;
        setSoundCloudRequestVersion(soundCloudRequestRef.current);
        setSoundCloudMatches([]);
        setSoundCloudTotalCount(0);
        setSelectedSoundCloudRows([]);
        setSoundCloudError('');
        setSoundCloudLoading(true);
        setSubmittedSoundCloudUrl(safeUrl);
        window.clearTimeout(soundCloudWaitRef.current);
        const requestId = soundCloudRequestRef.current;
        soundCloudWaitRef.current = window.setTimeout(() => {
            if (requestId !== soundCloudRequestRef.current) return;
            setSoundCloudLoading(false);
            setSoundCloudError(t('SoundCloud không phản hồi playlist này. Hãy kiểm tra link công khai rồi thử lại.'));
        }, 18000);
    };

    const handleSoundCloudUrlChange = (value) => {
        soundCloudRequestRef.current += 1;
        setSoundCloudRequestVersion(soundCloudRequestRef.current);
        window.clearTimeout(soundCloudWaitRef.current);
        setSoundCloudUrl(value);
        setSubmittedSoundCloudUrl('');
        setSoundCloudMatches([]);
        setSelectedSoundCloudRows([]);
        setSoundCloudTotalCount(0);
        setSoundCloudLoading(false);
        setSoundCloudError('');
    };

    const toggleSoundCloudRow = (sourceIndex) => {
        setSelectedSoundCloudRows(current => current.includes(sourceIndex)
            ? current.filter(index => index !== sourceIndex)
            : [...current, sourceIndex]);
    };

    const handleCreate = async () => {
        if (isCreating) return;

        if (youtubeUrl.trim() && soundCloudUrl.trim()) {
            onError?.(new Error(t('Mỗi playlist chỉ nhập link từ một nền tảng.')));
            return;
        }
        if (soundCloudUrl.trim() && !submittedSoundCloudUrl) {
            onError?.(new Error(t('Hãy tìm bài hát từ playlist SoundCloud trước khi tạo.')));
            return;
        }
        if (submittedSoundCloudUrl && selectedSoundCloudRows.length === 0) {
            onError?.(new Error(t('Hãy chọn ít nhất một bài hát có sẵn trên MUSI.')));
            return;
        }

        setIsCreating(true);
        try {
            const avatar = avatarFile ? await uploadImageWithSignature(avatarFile) : null;
            const selectedSongIds = [...new Set(soundCloudMatches
                .filter(item => selectedSoundCloudRows.includes(item.sourceIndex))
                .map(item => item.song.id))];
            if (youtubeUrl.trim() && selectedSongIds.length) throw new Error(t('Mỗi playlist chỉ nhập link từ một nền tảng.'));
            const playlist = await createPlaylist(playlistName.trim(), avatar, youtubeUrl.trim(), selectedSongIds);
            onCreated?.(playlist);
            setIsOpen(false);
            setPlaylistName("");
            setYoutubeUrl("");
            setSoundCloudUrl("");
            setSubmittedSoundCloudUrl("");
            setSoundCloudMatches([]);
            setSoundCloudTotalCount(0);
            setSelectedSoundCloudRows([]);
            setAvatarFile(null);
            setAvatarPreview(null);
        } catch (error) {
            onError?.(error);
        } finally {
            setIsCreating(false);
        }
    };

    return (
        <>
            <Tooltip text={t("Tạo Playlist mới")}>
                            <button
                type="button"
                className={styles['icon-add']}
                style={{ display: isExtend ? '' : 'none' }}
                onClick={() => setIsOpen(true)}
                disabled={isCreating}
                aria-label={t("Tạo Playlist mới")}
            >
                <CirclePlus size={28} />
            </button>
            </Tooltip>

            {isOpen && !isCreating && createPortal(
                <div className={styles['modal-overlay']} onMouseDown={() => setIsOpen(false)}>
                    <div className={`${styles['create-popup']} liquid-glass-panel`} onMouseDown={(event) => event.stopPropagation()}>
                        <div className={styles['popup-header']}>
                            <h3>{t("Tạo Playlist mới")}</h3>
                            <button type="button" className={styles['close-button']} onClick={() => setIsOpen(false)} aria-label={t("Đóng")}>
                                <X size={20} />
                            </button>
                        </div>

                        <div className={styles['popup-body']}>
                            <div className={styles['playlist-identity']}>
                                <button type="button" className={styles['avatar-picker']} onClick={() => fileInputRef.current?.click()} aria-label={t('Chọn ảnh bìa')}>
                                    {avatarPreview ? (
                                        <img src={avatarPreview} alt="Ảnh bìa playlist" />
                                    ) : (
                                        <span><ImageIcon size={26} /><small>{t("Ảnh bìa")}</small></span>
                                    )}
                                </button>
                                <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageChange} hidden />
                                <input
                                    className={styles['name-input']}
                                    type="text"
                                    value={playlistName}
                                    onChange={(event) => setPlaylistName(event.target.value)}
                                    placeholder={t("Tên playlist")}
                                    maxLength={100}
                                    aria-label={t('Tên playlist')}
                                />
                            </div>
                            <label className={styles['youtube-label']} htmlFor="create-playlist-youtube-url">{t("YouTube (tùy chọn)")}</label>
                            <input
                                id="create-playlist-youtube-url"
                                className={styles['name-input']}
                                type="url"
                                value={youtubeUrl}
                                onChange={(event) => setYoutubeUrl(event.target.value)}
                                placeholder="Link playlist YouTube"
                                autoComplete="url"
                            />
                            <div className={styles['source-divider']}><span>{t('Hoặc SoundCloud')}</span></div>
                            <label className={styles['youtube-label']} htmlFor="create-playlist-soundcloud-url">{t('SoundCloud')}</label>
                            <div className={styles['soundcloud-search']}>
                                <input
                                    id="create-playlist-soundcloud-url"
                                    className={styles['name-input']}
                                    type="url"
                                    value={soundCloudUrl}
                                    onChange={(event) => handleSoundCloudUrlChange(event.target.value)}
                                    placeholder="Link playlist SoundCloud"
                                    autoComplete="url"
                                />
                                <button type="button" className={styles['search-button']} onClick={handleFindSoundCloudSongs} disabled={soundCloudLoading || !soundCloudUrl.trim()} aria-label={t('Tìm bài hát có sẵn')}>
                                    {soundCloudLoading ? <LoaderCircle className={styles['loading-icon']} size={18} /> : <Search size={18} />}
                                    <span>{t('Tìm')}</span>
                                </button>
                            </div>
                            <p className={styles['youtube-hint']}>{t('Chỉ thêm bài đã có trên MUSI.')}</p>
                            {submittedSoundCloudUrl && (
                                <div className={styles['soundcloud-widget']}>
                                    <iframe
                                        key={`${submittedSoundCloudUrl}-${soundCloudRequestVersion}`}
                                        ref={soundCloudFrameRef}
                                        title={t('Playlist SoundCloud nguồn')}
                                        src={`https://w.soundcloud.com/player/?url=${encodeURIComponent(submittedSoundCloudUrl)}&auto_play=false&show_artwork=false&show_comments=false&visual=false`}
                                        allow="autoplay"
                                        onLoad={handleSoundCloudFrameLoad}
                                    />
                                    <a href={submittedSoundCloudUrl} target="_blank" rel="noreferrer">SoundCloud</a>
                                </div>
                            )}
                            {soundCloudError && <p className={styles['soundcloud-error']} role="status">{soundCloudError}</p>}
                            {soundCloudMatches.length > 0 && (
                                <section className={styles['match-section']} aria-label={t('Bài hát có sẵn trong MUSI')}>
                                    <div className={styles['match-heading']}>
                                        <strong>{t('Tìm thấy')} {soundCloudMatches.length} {t('trên')} {soundCloudTotalCount} {t('bài hát')}</strong>
                                        <button type="button" onClick={() => setSelectedSoundCloudRows(selectedSoundCloudRows.length === soundCloudMatches.length ? [] : soundCloudMatches.map(item => item.sourceIndex))}>
                                            {selectedSoundCloudRows.length === soundCloudMatches.length ? t('Bỏ chọn hết') : t('Chọn hết')}
                                        </button>
                                    </div>
                                    <div className={styles['match-list']}>
                                        {soundCloudMatches.map(({ sourceIndex, song }) => (
                                            <label className={styles['match-row']} key={`${sourceIndex}-${song.id}`}>
                                                <input type="checkbox" checked={selectedSoundCloudRows.includes(sourceIndex)} onChange={() => toggleSoundCloudRow(sourceIndex)} />
                                                {song.cover ? <img src={song.cover} alt="" /> : <span className={styles['match-placeholder']}><Music2 size={18} /></span>}
                                                <span className={styles['match-copy']}><strong>{song.title}</strong><small>{song.artist}</small></span>
                                            </label>
                                        ))}
                                    </div>
                                </section>
                            )}
                        </div>
                        <div className={styles['popup-footer']}>
                            <button type="button" className={styles['submit-button']} disabled={!playlistName.trim() || soundCloudLoading || (!!submittedSoundCloudUrl && selectedSoundCloudRows.length === 0)} onClick={handleCreate}>
                                {t("Tạo playlist")}
                            </button>
                        </div>
                    </div>
                </div>, document.body
            )}

            {isCreating && createPortal(
                <div className={styles['loading-overlay']} role="status" aria-live="polite">
                    <div className={`${styles['loading-popup']} liquid-glass-panel`}>
                        <LoaderCircle className={styles['loading-icon']} size={28} />
                        <span>{t("Đang tạo playlist...")}</span>
                    </div>
                </div>, document.body
            )}
        </>
    );
};

export default CreatePlaylist;
