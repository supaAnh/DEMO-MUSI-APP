import React, { useCallback, useEffect, useState } from "react";
import styles from "./BottomBar.module.css";
import LiquidGlassSurface from "./LiquidGlassSurface";
import SongInfo from "../../UI/BottomHome/SongInfo/SongInfo";
import SongProcess from "../../UI/BottomHome/SongProcess/SongProcess";
import VolumnSetting from "../../UI/BottomHome/VolumeSetting/VolumnSetting";
import SongCover from '../../UI/SongCover/SongCover';
import { Pause, Play, Repeat, Shuffle, SkipBack, SkipForward, Star, X } from 'lucide-react';

const BottomBar = ({ 
    onToggleRightSideBar, 
    currSong, 
    isRightSideBar,
    isPlaying = false,
    onTogglePlay,
    onNext,
    onPrev,
    audioRef,
    isLiked = false,
    onToggleLike,
    isShuffle = false,
    onToggleShuffle,
    isRepeat = false,
    onToggleRepeat,
    youtubePlayerRef,
    onPlayerVolumeChange,
    onOpenPlayer,
    isPlayerScreenOpen = false,
    isMobilePlayerDragging = false,
    isDismissed = false,
    onDismiss,
    onPlayerDragStart,
    onPlayerDragProgress,
    onPlayerDragEnd
}) => {
    const [isVolumeOpen, setIsVolumeOpen] = useState(false);
    const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
    const [controlWidths, setControlWidths] = useState({ process: 0, volume: 0 });
    const [controlsReady, setControlsReady] = useState(false);
    const processRef = React.useRef(null);
    const volumeRef = React.useRef(null);
    const dragRef = React.useRef(null);
    const dragFrameRef = React.useRef(null);
    const suppressClickRef = React.useRef(false);
    const suppressClickTimerRef = React.useRef(null);

    const clearPlayerDrag = useCallback(() => {
        const drag = dragRef.current;
        if (!drag) return;
        window.removeEventListener('pointermove', drag.move);
        window.removeEventListener('pointerup', drag.end);
        window.removeEventListener('pointercancel', drag.cancel);
        if (dragFrameRef.current !== null) cancelAnimationFrame(dragFrameRef.current);
        dragFrameRef.current = null;
        dragRef.current = null;
    }, []);

    const handlePlayerDragStart = useCallback(event => {
        if (isPlayerScreenOpen || event.button !== 0 || !window.matchMedia('(max-width: 760px)').matches) return;
        clearPlayerDrag();
        const startY = event.clientY;
        const playerBar = event.currentTarget.closest('[data-mobile-player-bar]');
        const barTop = playerBar?.getBoundingClientRect().top ?? startY;
        const availableTravel = Math.max(barTop, 1);
        const drag = { pointerId: event.pointerId, startX: event.clientX, startY, barTop, lastY: startY, lastTime: performance.now(), velocity: 0, progress: 0, revealTop: barTop, started: false };
        const finish = (commit) => {
            if (dragRef.current !== drag) return;
            clearPlayerDrag();
            if (drag.started) {
                suppressClickRef.current = true;
                window.clearTimeout(suppressClickTimerRef.current);
                suppressClickTimerRef.current = window.setTimeout(() => { suppressClickRef.current = false; }, 450);
                onPlayerDragEnd?.(commit);
            }
        };
        drag.move = moveEvent => {
            if (moveEvent.pointerId !== drag.pointerId) return;
            const delta = drag.startY - moveEvent.clientY;
            if (!drag.started && delta > 8 && delta > Math.abs(moveEvent.clientX - drag.startX) * 1.15) {
                drag.started = true;
                onPlayerDragStart?.({ barTop, startY, viewportHeight: window.innerHeight });
            }
            if (!drag.started) return;
            const now = performance.now();
            const elapsed = Math.max(1, now - drag.lastTime);
            drag.velocity = (drag.lastY - moveEvent.clientY) / elapsed;
            drag.revealTop = Math.max(0, Math.min(barTop, barTop - delta));
            drag.progress = Math.max(0, Math.min(1, (barTop - drag.revealTop) / availableTravel));
            drag.lastY = moveEvent.clientY;
            drag.lastTime = now;
            if (dragFrameRef.current !== null) cancelAnimationFrame(dragFrameRef.current);
            dragFrameRef.current = requestAnimationFrame(() => {
                dragFrameRef.current = null;
                onPlayerDragProgress?.({ top: drag.revealTop, progress: drag.progress });
            });
        };
        drag.end = endEvent => {
            if (endEvent.pointerId !== drag.pointerId) return;
            const shouldOpen = drag.progress >= .24 || (drag.progress >= .1 && drag.velocity > .55);
            finish(shouldOpen);
        };
        drag.cancel = cancelEvent => {
            if (cancelEvent.pointerId === drag.pointerId) finish(false);
        };
        dragRef.current = drag;
        window.addEventListener('pointermove', drag.move, { passive: true });
        window.addEventListener('pointerup', drag.end);
        window.addEventListener('pointercancel', drag.cancel);
    }, [clearPlayerDrag, isPlayerScreenOpen, onPlayerDragEnd, onPlayerDragProgress, onPlayerDragStart]);

    useEffect(() => () => {
        clearPlayerDrag();
        window.clearTimeout(suppressClickTimerRef.current);
    }, [clearPlayerDrag]);

    const measureControls = useCallback(() => {
        const process = processRef.current?.getBoundingClientRect().width || 0;
        const volume = volumeRef.current?.getBoundingClientRect().width || 0;
        setControlWidths(previous => (
            Math.abs(previous.process - process) < 1 && Math.abs(previous.volume - volume) < 1
                ? previous
                : { process, volume }
        ));
    }, []);

    const attachProcessRef = useCallback(node => {
        processRef.current = node;
        if (node) {
            setControlsReady(true);
            requestAnimationFrame(measureControls);
        }
    }, [measureControls]);

    const attachVolumeRef = useCallback(node => {
        volumeRef.current = node;
        if (node) {
            setControlsReady(true);
            requestAnimationFrame(measureControls);
        }
    }, [measureControls]);

    useEffect(() => {
        const updateViewport = () => {
            setViewportWidth(window.innerWidth);
            measureControls();
        };
        window.addEventListener('resize', updateViewport);
        let observer;
        if (controlsReady && typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(measureControls);
            if (processRef.current) observer.observe(processRef.current);
            if (volumeRef.current) observer.observe(volumeRef.current);
        }
        measureControls();
        return () => {
            window.removeEventListener('resize', updateViewport);
            observer?.disconnect();
        };
    }, [controlsReady, isVolumeOpen, measureControls]);

    const compact = viewportWidth <= 640;
    const horizontalPadding = compact ? 20 : 32;
    const groupGap = viewportWidth <= 420 ? 8 : compact ? 12 : 20;
    const songInfoChrome = compact ? 54 : 68;
    const titleMaxWidth = Math.min(
        compact ? (viewportWidth <= 420 ? 110 : 150) : 170,
        Math.max(64, viewportWidth - 20 - horizontalPadding - groupGap - controlWidths.process - controlWidths.volume - songInfoChrome)
    );
    const titleWidth = titleMaxWidth;
    const songInfoWidth = isVolumeOpen ? 32 : currSong ? titleWidth + songInfoChrome : (compact ? 140 : 160);
    const measuredPlayerWidth = songInfoWidth + controlWidths.process + controlWidths.volume + horizontalPadding + groupGap;
    const playerWidth = Math.min(Math.max(measuredPlayerWidth, 250), Math.max(250, viewportWidth - 20));

    if (isDismissed) return null;

    return (
        <div
            className={`${styles['container']} ${isVolumeOpen ? styles['volume-open'] : ''}`}
            data-player-theme={isPlayerScreenOpen ? 'dark' : undefined}
            data-mobile-player-bar
            data-player-dragging={isMobilePlayerDragging ? 'true' : undefined}
            style={{ '--player-width': `${playerWidth}px`, '--song-info-width': `${songInfoWidth}px` }}
        >
            <LiquidGlassSurface className={styles['glass-surface']} type="rounded" borderRadius={27}>
                <div className={styles['glass-content']}>
                    <div className={styles['song-info']}>
                        <SongInfo
                            songDetail={currSong}
                            isLiked={isLiked}
                            onToggleLike={onToggleLike}
                            hideMetadata={isVolumeOpen}
                            titleMaxWidth={titleMaxWidth}
                            onOpenPlayer={onOpenPlayer}
                        />
                    </div>

                    <div ref={attachProcessRef} className={styles['song-process']}>
                        <SongProcess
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

                    <div ref={attachVolumeRef} className={`${styles['volumn-setting']} ${isVolumeOpen ? styles['volume-expanded'] : ''}`}>
                        <VolumnSetting
                            audioRef={audioRef}
                            youtubePlayerRef={youtubePlayerRef}
                            onVolumeChange={onPlayerVolumeChange}
                            onToggleRightSideBar={onToggleRightSideBar}
                            isRightSideBar={isRightSideBar}
                            onVolumeOpenChange={setIsVolumeOpen}
                        />
                    </div>
                </div>
                <div
                    className={styles.mobilePlayerContent}
                    onPointerDown={handlePlayerDragStart}
                    onClickCapture={event => {
                        if (!suppressClickRef.current) return;
                        suppressClickRef.current = false;
                        window.clearTimeout(suppressClickTimerRef.current);
                        event.preventDefault();
                        event.stopPropagation();
                    }}
                >
                    <div className={styles.mobileTopRow}>
                        <button type="button" className={styles.mobileSong} onClick={onOpenPlayer} aria-label={currSong?.title || 'Mở PlayerPage'}>
                            <span className={styles.mobileCover}><SongCover src={currSong?.coverImg || currSong?.cover || currSong?.thumbnail} alt="" iconSize={18} /></span>
                            <span className={styles.mobileSongText}><strong>{currSong?.title || 'Chưa chọn bài hát'}</strong><small>{currSong?.artist || 'MUSI'}</small></span>
                        </button>
                        <button type="button" aria-label={isLiked ? 'Bỏ yêu thích' : 'Yêu thích'} aria-pressed={isLiked} disabled={!currSong?.id || String(currSong.id).startsWith('youtube:')} className={`${styles.mobileLike} ${isLiked ? styles.mobileLiked : ''}`} onClick={() => onToggleLike?.(currSong)}><Star size={22} fill={isLiked ? 'currentColor' : 'none'} /></button>
                        <button type="button" aria-label={isPlaying ? 'Tạm dừng' : 'Phát'} onClick={onTogglePlay} className={styles.mobilePlay}>{isPlaying ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}</button>
                    </div>
                    <div className={styles.mobileControls}>
                        <button type="button" aria-label={isShuffle ? 'Tắt phát ngẫu nhiên' : 'Bật phát ngẫu nhiên'} aria-pressed={isShuffle} className={isShuffle ? styles.mobileControlActive : ''} onClick={onToggleShuffle}><Shuffle size={19} /></button>
                        <button type="button" aria-label="Bài trước" onClick={onPrev}><SkipBack size={19} /></button>
                        <button type="button" aria-label="Bài tiếp theo" onClick={onNext}><SkipForward size={19} /></button>
                        <button type="button" aria-label={isRepeat ? 'Tắt lặp lại' : 'Bật lặp lại'} aria-pressed={isRepeat} className={isRepeat ? styles.mobileControlActive : ''} onClick={onToggleRepeat}><Repeat size={19} /></button>
                        <button type="button" aria-label="Đóng thanh phát" onClick={onDismiss} className={styles.mobileClose}><X size={19} /></button>
                    </div>
                </div>
            </LiquidGlassSurface>
        </div>
    );
};

export default BottomBar;
