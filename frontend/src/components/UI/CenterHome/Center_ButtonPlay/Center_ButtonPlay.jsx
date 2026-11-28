import React from "react";
import styles from "./Center_ButtonPlay.module.css";
import { Play, Pause } from "lucide-react";
import { usePreferences } from "../../../../context/PreferencesContext";
import Tooltip from "../../Tooltip/Tooltip";

const Center_ButtonPlay = ({ isPlaying = false, onPlayAll }) => {
    const { t } = usePreferences();
    return (
        <div className={styles['container']}>
            <Tooltip text={isPlaying ? t("Tạm dừng") : t("Phát tất cả")} placement="top">
            <button
                type="button"
                className={styles['icon-container']} 
                onClick={onPlayAll}
                aria-label={isPlaying ? t("Tạm dừng") : t("Phát tất cả")}
            >
                {isPlaying ? (
                    <Pause fill="currentColor" className={styles['icon']} />
                ) : (
                    <Play fill="currentColor" className={styles['icon']} />
                )}
            </button>
            </Tooltip>

            <p className={styles['play-text']} onClick={onPlayAll} style={{ cursor: 'pointer' }}>
                {isPlaying ? t("Tạm dừng") : t("Phát tất cả")}
            </p>
        </div>
    );
};

export default Center_ButtonPlay;
