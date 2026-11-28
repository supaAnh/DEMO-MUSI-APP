import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import styles from "./VolumnSetting.module.css";
import { Volume2, Volume1, VolumeX, ListMusic } from "lucide-react"; 
import Tooltip from '../../Tooltip/Tooltip';

const VolumnSetting = ({ audioRef, youtubePlayerRef, onToggleRightSideBar, isRightSideBar, onVolumeOpenChange, onVolumeChange }) => {
    const [volume, setVolume] = useState(100);
    const [isVolumeOpen, setIsVolumeOpen] = useState(false);
    const [isVolumeDragging, setIsVolumeDragging] = useState(false);
    const volumeWrapperRef = useRef(null);
    const volumeSliderRef = useRef(null);
    const volumeValueRef = useRef(null);
    const [volumeThumbX, setVolumeThumbX] = useState(6);

    useEffect(() => {
        if (audioRef && audioRef.current) {
            audioRef.current.volume = volume / 100;
        }
        youtubePlayerRef?.current?.setVolume?.(volume);
    }, [volume, audioRef, youtubePlayerRef]);

    useLayoutEffect(() => {
        if (!isVolumeOpen) return undefined;

        const updateThumbPosition = () => {
            const slider = volumeSliderRef.current;
            const wrapper = volumeWrapperRef.current;
            if (!slider || !wrapper) return;

            const sliderRect = slider.getBoundingClientRect();
            const wrapperRect = wrapper.getBoundingClientRect();
            const thumbRadius = 6;
            const usableTrackWidth = Math.max(0, sliderRect.width - thumbRadius * 2);
            const thumbCenter = sliderRect.left - wrapperRect.left + thumbRadius + usableTrackWidth * (volume / 100);
            const labelHalfWidth = (volumeValueRef.current?.getBoundingClientRect().width || 28) / 2;
            setVolumeThumbX(Math.min(
                Math.max(thumbCenter, labelHalfWidth + 2),
                wrapperRect.width - labelHalfWidth - 2,
            ));
        };

        updateThumbPosition();
        const resizeObserver = new ResizeObserver(updateThumbPosition);
        if (volumeWrapperRef.current) resizeObserver.observe(volumeWrapperRef.current);
        window.addEventListener('resize', updateThumbPosition);

        return () => {
            resizeObserver.disconnect();
            window.removeEventListener('resize', updateThumbPosition);
        };
    }, [volume, isVolumeOpen]);

    const handleVolumeChange = (e) => {
        const nextVolume = Number(e.target.value);
        setVolume(nextVolume);
        onVolumeChange?.(nextVolume);
    };

    const toggleVolumeSlider = () => {
        const nextIsOpen = !isVolumeOpen;
        setIsVolumeOpen(nextIsOpen);
        onVolumeOpenChange?.(nextIsOpen);
    };

    let VolumeIcon = Volume2;
    if (volume === 0) {
        VolumeIcon = VolumeX;
    } else if (volume < 50) {
        VolumeIcon = Volume1;
    }

    return (
        <div className={styles['volumn-container']}>
            <div className={styles['volume-control']}>
                {/* Icon Âm lượng */}
                <Tooltip text="Điều chỉnh âm lượng" placement="top"><button
                    type="button"
                    className={`${styles['icon-btn']} ${isVolumeOpen ? styles['active'] : ''}`}
                    onClick={toggleVolumeSlider}
                    aria-label="Điều chỉnh âm lượng"
                    aria-expanded={isVolumeOpen}
                >
                    <VolumeIcon size={24} />
                </button></Tooltip>

                <div ref={volumeWrapperRef} className={`${styles['slider-wrapper']} ${isVolumeOpen ? styles['slider-open'] : ''}`} aria-hidden={!isVolumeOpen}>
                    <input 
                        ref={volumeSliderRef}
                        type="range" 
                        min="0" 
                        max="100" 
                        value={volume}
                        onChange={handleVolumeChange}
                        className={styles['volume-slider']}
                        style={{ '--volume': `${volume}%` }}
                        tabIndex={isVolumeOpen ? 0 : -1}
                        aria-label="Mức âm lượng"
                        onPointerDown={() => setIsVolumeDragging(true)}
                        onPointerUp={() => setIsVolumeDragging(false)}
                        onPointerCancel={() => setIsVolumeDragging(false)}
                        onBlur={() => setIsVolumeDragging(false)}
                    />
                    <output ref={volumeValueRef} className={`${styles['volume-value']} ${isVolumeDragging ? styles['volume-value-visible'] : ''}`} style={{ left: `${volumeThumbX}px` }} aria-live="polite">{volume}%</output>
                </div>
            </div>

            {/* Nút danh sách chờ */}
            <Tooltip text="Danh sách phát" placement="top"><button
                type="button"
                className={`${styles['icon-btn']} ${isRightSideBar ? `${styles['active']} ${styles['queue-active']}` : ''}`}
                onClick={onToggleRightSideBar}
                aria-label="Danh sách phát"
            >
                <ListMusic size={24} />
            </button></Tooltip>

        </div>
    );
};

export default VolumnSetting;
