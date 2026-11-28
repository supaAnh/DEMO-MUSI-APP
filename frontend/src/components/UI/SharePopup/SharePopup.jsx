import React, { useMemo, useState } from "react";
import styles from "./SharePopup.module.css";
import { Copy, X, Check } from "lucide-react";
import { usePreferences } from "../../../context/PreferencesContext";

const getShareCode = (playlist) => playlist.shareCode || String(playlist.id || "").replace(/-/g, "").slice(0, 8).toUpperCase();

const SharePopup = ({ playlist, onClose }) => {
    const [copied, setCopied] = useState(null);
    const { t } = usePreferences();
    const shareCode = getShareCode(playlist);
    const shareLink = useMemo(() => {
        const url = new URL(window.location.origin);
        url.searchParams.set(playlist.type === "album" ? "album" : "playlist", playlist.id);
        return url.toString();
    }, [playlist.id, playlist.type]);

    const copy = async (value, key) => {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(key);
            window.setTimeout(() => setCopied(current => current === key ? null : current), 1800);
        } catch (error) {
            console.error("Không thể sao chép:", error);
        }
    };

    const CopyButton = ({ value, id }) => (
        <button type="button" className={styles.copyButton} onClick={() => copy(value, id)}>
            {copied === id ? <Check size={16} /> : <Copy size={16} />}
            <span>{copied === id ? t("Đã sao chép") : t("Sao chép")}</span>
        </button>
    );

    return (
        <div className={styles.backdrop} onMouseDown={onClose}>
            <section className={`${styles.popup} liquid-glass-panel`} onMouseDown={event => event.stopPropagation()}>
                <div className={styles.header}>
                    <div>
                        <p className={styles.eyebrow}>{t("Chia sẻ")} {t(playlist.type === "album" ? "Album" : "Playlist")}</p>
                        <h3>{playlist.title}</h3>
                    </div>
                    <button type="button" className={styles.closeButton} onClick={onClose} aria-label={t("Đóng")}>
                        <X size={18} />
                    </button>
                </div>

                <div className={styles.shareRow}>
                    <div className={styles.valueBlock}>
                        <span className={styles.label}>{t("Mã chia sẻ")}</span>
                        <strong className={styles.code}>{shareCode}</strong>
                    </div>
                    <CopyButton value={shareCode} id="code" />
                </div>

                <div className={styles.shareRow}>
                    <div className={styles.valueBlock}>
                        <span className={styles.label}>{t("Link truy cập")}</span>
                        <span className={styles.link}>{shareLink}</span>
                    </div>
                    <CopyButton value={shareLink} id="link" />
                </div>
            </section>
        </div>
    );
};

export default SharePopup;
