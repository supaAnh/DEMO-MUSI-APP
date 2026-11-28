import React from "react";
import styles from "./ButtonProcess.module.css";
import { Shuffle, SkipBack, Play, Pause, SkipForward, Repeat } from "lucide-react";
import { usePreferences } from '../../../../../context/PreferencesContext';
import Tooltip from '../../../Tooltip/Tooltip';

const ButtonProcess = ({
    isPlaying = false,
    onTogglePlay,
    onNext,
    onPrev,
    isShuffle = false,
    onToggleShuffle,
    isRepeat = false,
    onToggleRepeat
}) => {
    const { t } = usePreferences();
    return (
        <div className={styles['button-process']}>
            <Tooltip text={t("Trộn bài")} placement="top"><button 
                type="button"
                className={`${styles['control-btn']} ${isShuffle ? styles['active-btn'] : ''}`}
                onClick={onToggleShuffle}
                aria-label={t("Trộn bài")}
            >
                <Shuffle size={18} />
            </button></Tooltip>
            
            <Tooltip text={`${t("Bài trước đó")} · B`} placement="top"><button 
                type="button"
                className={styles['control-btn']}
                onClick={onPrev}
                aria-label={t("Bài trước đó")}
            >
                <SkipBack size={20} fill="currentColor" />
            </button></Tooltip>

            <Tooltip text={`${t(isPlaying ? "Tạm dừng" : "Phát")} · Space`} placement="top"><button 
                type="button"
                className={styles['play-btn']} 
                onClick={onTogglePlay}
                aria-label={t(isPlaying ? "Tạm dừng" : "Phát")}
            >
                {isPlaying ? (
                    <Pause size={18} fill="currentColor" />
                ) : (
                    <Play size={18} fill="currentColor" className={styles['play-icon']} />
                )}
            </button></Tooltip>

            <Tooltip text={`${t("Bài tiếp theo")} · N`} placement="top"><button 
                type="button"
                className={styles['control-btn']}
                onClick={onNext}
                aria-label={t("Bài tiếp theo")}
            >
                <SkipForward size={20} fill="currentColor" />
            </button></Tooltip>
            
            <Tooltip text={t("Lặp lại bài hát")} placement="top"><button 
                type="button"
                className={`${styles['control-btn']} ${isRepeat ? styles['active-btn'] : ''}`}
                onClick={onToggleRepeat}
                aria-label={t("Lặp lại bài hát")}
            >
                <Repeat size={18} />
            </button></Tooltip>
        </div>
    );
};

export default ButtonProcess;
