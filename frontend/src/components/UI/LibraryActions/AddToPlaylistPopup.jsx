import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ListMusic, Music2, Search, X } from "lucide-react";
import { FastAverageColor } from "fast-average-color";
import styles from "./LibraryActions.module.css";
import { getLibraryItem, getLibraryItemDetails, addSongToPlaylist, removeSongFromPlaylist } from "../../../api/LibraryItem";
import { usePreferences } from "../../../context/PreferencesContext";

const AddToPlaylistPopup = ({ song, currentPlaylistId, onClose, onAdded, multiSelect = false }) => {
    const [playlists, setPlaylists] = useState([]);
    const [query, setQuery] = useState("");
    const [loading, setLoading] = useState(true);
    const [selectedIds, setSelectedIds] = useState([]);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const { t } = usePreferences();
    const [playlistColors, setPlaylistColors] = useState({});
    const colorExtractor = useMemo(() => new FastAverageColor(), []);

    useEffect(() => {
        let active = true;
        const load = async () => {
            try {
                const items = (await getLibraryItem() || []).filter(item => item.type === "playlist" && item.owner === "Bạn");
                if (!multiSelect) {
                    if (active) setPlaylists(items);
                    return;
                }
                const details = await Promise.all(items.map(item => getLibraryItemDetails(item.id, "playlist")));
                if (!active) return;
                setPlaylists(items);
                setSelectedIds(items.filter((_, index) => (details[index]?.songs || []).some(track => String(track.id) === String(song.id))).map(item => String(item.id)));
            } catch {
                if (active) setError(t("Không thể tải danh sách phát. Vui lòng thử lại."));
            } finally {
                if (active) setLoading(false);
            }
        };
        load();
        return () => { active = false; };
    }, [multiSelect, song.id, t]);

    useEffect(() => {
        let active = true;
        const colorTargets = playlists
            .map(playlist => [String(playlist.id), playlist.cover || playlist.avatar])
            .filter(([, cover]) => cover);

        Promise.all(colorTargets.map(async ([id, cover]) => {
            try {
                const image = new Image();
                image.crossOrigin = "anonymous";
                image.src = cover;
                await image.decode();
                const width = Math.max(1, Math.round(image.naturalWidth * 0.6));
                const height = Math.max(1, Math.round(image.naturalHeight * 0.76));
                const result = colorExtractor.getColor(image, {
                    algorithm: "dominant",
                    mode: "speed",
                    left: Math.round((image.naturalWidth - width) / 2),
                    top: Math.round((image.naturalHeight - height) / 2),
                    width,
                    height,
                    step: 4,
                    ignoredColor: [0, 0, 0, 255, 72],
                    defaultColor: [110, 120, 128, 255],
                });
                if (result.error) throw result.error;
                return [id, result.rgb];
            } catch {
                return [id, null];
            }
        })).then(entries => {
            if (active) setPlaylistColors(Object.fromEntries(entries.filter(([, color]) => color)));
        });

        return () => { active = false; };
    }, [colorExtractor, playlists]);

    useEffect(() => () => colorExtractor.destroy(), [colorExtractor]);

    const filtered = playlists.filter(item => item.title.toLowerCase().includes(query.toLowerCase()));

    const add = async playlist => {
        if (playlist.id === currentPlaylistId) return;
        try {
            await addSongToPlaylist(playlist.id, song.id);
            onAdded?.(playlist);
            onClose();
        } catch (addError) {
            setError(addError.message || t("Không thể thêm bài hát vào playlist."));
        }
    };

    const saveSelection = async () => {
        if (saving) return;
        setSaving(true);
        setError("");
        try {
            const details = await Promise.all(playlists.map(item => getLibraryItemDetails(item.id, "playlist")));
            const changes = [];
            for (let index = 0; index < playlists.length; index += 1) {
                const playlist = playlists[index];
                const hasSong = (details[index]?.songs || []).some(track => String(track.id) === String(song.id));
                const shouldHaveSong = selectedIds.includes(String(playlist.id));
                if (shouldHaveSong && !hasSong) changes.push(addSongToPlaylist(playlist.id, song.id));
                else if (!shouldHaveSong && hasSong) changes.push(removeSongFromPlaylist(playlist.id, song.id));
            }
            await Promise.all(changes);
            onAdded?.(playlists.filter(item => selectedIds.includes(String(item.id))));
            onClose();
        } catch (saveError) {
            setError(saveError.message || t("Không thể cập nhật playlist. Vui lòng thử lại."));
        } finally {
            setSaving(false);
        }
    };

    return createPortal(
        <div className={styles.backdrop} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
            <section className={`${styles.popup} liquid-glass-panel`} role="dialog" aria-modal="true" aria-labelledby="add-to-playlist-title" onMouseDown={event => event.stopPropagation()}>
                <div className={styles.header}>
                    <div className={styles.popupHeading}>
                        <span className={styles.popupEyebrow}><ListMusic size={14} />{t("THƯ VIỆN")}</span>
                        <h3 id="add-to-playlist-title">{t("Thêm vào playlist")}</h3>
                    </div>
                    <button type="button" className={styles.close} onClick={onClose} aria-label={t("Đóng")}><X size={20} /></button>
                </div>
                <label className={styles.playlistSearch}>
                    <Search size={18} aria-hidden="true" />
                    <input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder={t("Tìm playlist...")} aria-label={t("Tìm playlist...")} />
                </label>
                <div className={`${styles.playlistResults} ${multiSelect ? styles.selectionResults : ""}`}>
                    {loading ? <p>{t("Đang tải playlist...")}</p> : filtered.map(playlist => multiSelect ? (
                        <label key={playlist.id} className={`${styles.selectionRow} ${selectedIds.includes(String(playlist.id)) ? styles.selectionSelected : ""}`} style={{ "--playlist-accent": playlistColors[String(playlist.id)] || "var(--surface-raised)" }}>
                            <span className={styles.selectionCover}>
                                {playlist.cover || playlist.avatar ? <img src={playlist.cover || playlist.avatar} alt="" /> : <Music2 size={21} aria-hidden="true" />}
                            </span>
                            <span className={styles.selectionCopy}><strong>{playlist.title}</strong><small>{playlist.trackCount || 0} {t("bài hát")}</small></span>
                            <input className={styles.selectionCheckbox} type="checkbox" checked={selectedIds.includes(String(playlist.id))} onChange={() => setSelectedIds(ids => ids.includes(String(playlist.id)) ? ids.filter(id => id !== String(playlist.id)) : [...ids, String(playlist.id)])} aria-label={`${t("Chọn playlist")} ${playlist.title}`} />
                        </label>
                    ) : (
                        <button type="button" key={playlist.id} disabled={playlist.id === currentPlaylistId} onClick={() => add(playlist)} style={{ "--playlist-accent": playlistColors[String(playlist.id)] || "var(--surface-raised)" }}>
                            <span className={styles.selectionCover}>{playlist.cover || playlist.avatar ? <img src={playlist.cover || playlist.avatar} alt="" /> : <Music2 size={21} aria-hidden="true" />}</span>
                            <span className={styles.selectionCopy}><strong>{playlist.title}</strong><small>{playlist.trackCount || 0} {t("bài hát")}</small></span>
                        </button>
                    ))}
                    {!loading && filtered.length === 0 && <p>{t("Không tìm thấy playlist.")}</p>}
                </div>
                {error && <p className={styles.selectionError} role="alert">{error}</p>}
                {multiSelect && <button type="button" className={`${styles.primary} ${styles.continueButton}`} disabled={loading || saving || Boolean(error)} onClick={saveSelection}>{saving ? t("Đang lưu...") : t("Tiếp tục")}</button>}
            </section>
        </div>,
        document.body
    );
};

export default AddToPlaylistPopup;
