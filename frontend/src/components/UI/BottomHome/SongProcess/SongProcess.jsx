import React from "react";
import styles from "./SongProcess.module.css";
import ButtonProcess from "./ButtonProcess/ButtonProcess";

const SongProcess = ({
    isPlaying = false,
    onTogglePlay,
    onNext,
    onPrev,
    isShuffle = false,
    onToggleShuffle,
    isRepeat = false,
    onToggleRepeat
}) => {
    return (
        <div className={styles['wrapper']}>
            <ButtonProcess 
                isPlaying={isPlaying}
                onTogglePlay={onTogglePlay}
                onNext={onNext}
                onPrev={onPrev}
                isShuffle={isShuffle}
                onToggleShuffle={onToggleShuffle}
                isRepeat={isRepeat}
                onToggleRepeat={onToggleRepeat}
            />

        </div>
    );
};

export default SongProcess;
