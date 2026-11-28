import React from "react";
import styles from "./SongInfo.module.css";
import { Star, Music } from "lucide-react";
import MarqueeText from "../../MarqueeText/MarqueeText";
import { usePreferences } from "../../../../context/PreferencesContext";
import SongCover from "../../SongCover/SongCover";
import Tooltip from "../../Tooltip/Tooltip";

const SongInfo = ({ songDetail, isLiked = false, onToggleLike, hideMetadata = false, titleMaxWidth = 170, onOpenPlayer }) => {
    const { t } = usePreferences();

    const coverUrl = songDetail ? (songDetail.coverImg || songDetail.cover) : null;
    const canFavorite = !(songDetail?.provider === 'youtube' && String(songDetail.id).startsWith('youtube:'));

    if (!songDetail) {
        return (
            <div className={styles['container']}>
                <div className={styles['cover-placeholder']}>
                    <Music size={20} />
                </div>
                <div className={`${styles['info-wrapper']} ${hideMetadata ? styles['metadata-hidden'] : ''}`}>
                    <p className={styles['empty-text']}>{t('Chọn bài hát để phát')}</p>
                </div>
            </div>
        );
    }

    return (
        <div className={styles['container']} style={{ '--song-title-max-width': `${titleMaxWidth}px` }}>
            {/* Ảnh bìa bài hát */}
            <button type="button" className={styles['cover-wrapper']} onClick={onOpenPlayer} disabled={!onOpenPlayer} aria-label={`${t('Mở màn hình phát nhạc')}: ${songDetail.title}`}>
                <SongCover
                    src={coverUrl}
                    alt={songDetail.title}
                    iconSize={22}
                    imageClassName={styles['cover-img']}
                    placeholderClassName={styles['cover-placeholder']}
                />
            </button>

            {/* Thông tin bài hát */}
            <div className={`${styles['info-wrapper']} ${hideMetadata ? styles['metadata-hidden'] : ''}`}>
                <button
                    type="button"
                    className={styles['open-player']}
                    onClick={onOpenPlayer}
                    aria-label={`${t('Mở màn hình phát nhạc')}: ${songDetail.title}`}
                    disabled={!onOpenPlayer}
                >
                    <MarqueeText className={styles['title']} autoPlay>
                        <span className={styles['title-artist-line']}>
                            <strong>{songDetail.title}</strong><span className={styles['title-separator']}>·</span><span className={styles['artist']}>{songDetail.artist || t('Chưa rõ nghệ sĩ')}</span>
                        </span>
                    </MarqueeText>
                </button>
            </div>

            {canFavorite && <Tooltip text={isLiked ? t("Bỏ thích") : t("Thêm vào danh sách Yêu thích")} placement="top"><button
                type="button"
                className={`${styles['fav-btn']} ${isLiked ? styles['liked'] : ''} ${hideMetadata ? styles['favorite-hidden'] : ''}`}
                onClick={() => onToggleLike && songDetail?.id && onToggleLike(songDetail)}
                aria-label={isLiked ? t("Bỏ thích") : t("Thêm vào danh sách Yêu thích")}
                aria-pressed={isLiked}
            >
                <Star 
                    size={18} 
                    fill={isLiked ? "var(--favorite-star-color, #40D2FF)" : "none"}
                    color={isLiked ? "var(--favorite-star-color, #40D2FF)" : "currentColor"}
                />
            </button></Tooltip>}
        </div>
    );
};

export default SongInfo;
