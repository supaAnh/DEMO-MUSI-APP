import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeft, ChevronDown, Disc3, GripVertical, Mic2, Pause, Play, Plus, Repeat, Shuffle, SkipBack, SkipForward, Upload } from 'lucide-react';
import { usePreferences } from '../../../context/PreferencesContext';
import { getSongDetails, uploadSongLyrics } from '../../../api/song';
import { getActiveQueueIndex } from '../../../utils/queueEntries';
import { animateQueueRowsToNewPositions, captureQueuePositions, findScrollableAncestor, freezeQueueRows } from '../../../utils/queueReorderAnimation';
import SongCover from '../../UI/SongCover/SongCover';
import QueueSongActions from '../../UI/NextUpSong/QueueSongActions';
import styles from './PlayerPage.module.css';

const RING_SIZE = 520;
const RING_CENTER = RING_SIZE / 2;
const RING_RADIUS = 264;
const RING_START_ANGLE = -35.4;
const RING_SWEEP_ANGLE = 70.8;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS * RING_SWEEP_ANGLE / 360;
const arcPoint = angle => ({
    x: RING_CENTER + RING_RADIUS * Math.cos(angle * Math.PI / 180),
    y: RING_CENTER + RING_RADIUS * Math.sin(angle * Math.PI / 180),
});
const RING_START = arcPoint(RING_START_ANGLE);
const RING_END = arcPoint(RING_START_ANGLE + RING_SWEEP_ANGLE);
const RING_PATH = `M ${RING_START.x} ${RING_START.y} A ${RING_RADIUS} ${RING_RADIUS} 0 0 1 ${RING_END.x} ${RING_END.y}`;

const formatTime = value => {
    const seconds = Math.max(0, Math.floor(Number(value) || 0));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

const MobileProgress = React.memo(function MobileProgress({ currentTime, duration, isPlaying, onPausePlayback, onResumePlayback, onSeek, t }) {
    const [previewTime, setPreviewTime] = useState(null);
    const previewTimeRef = useRef(null);
    const draggingRef = useRef(false);
    const resumeAfterDragRef = useRef(false);
    const maxDuration = Math.max(Number(duration) || 0, 0);
    const actualTime = Math.min(Math.max(Number(currentTime) || 0, 0), maxDuration);
    const displayTime = previewTime ?? actualTime;
    const progress = maxDuration ? Math.min(1, Math.max(0, displayTime / maxDuration)) : 0;

    const startDrag = event => {
        if (draggingRef.current || !maxDuration) return;
        draggingRef.current = true;
        resumeAfterDragRef.current = Boolean(isPlaying);
        previewTimeRef.current = actualTime;
        setPreviewTime(actualTime);
        if (resumeAfterDragRef.current) onPausePlayback?.();
        if (event.pointerId != null) event.currentTarget.setPointerCapture?.(event.pointerId);
    };

    const updatePreview = event => {
        const nextTime = Math.min(maxDuration, Math.max(0, Number(event.currentTarget.value) || 0));
        if (!draggingRef.current) {
            onSeek?.(nextTime);
            return;
        }
        previewTimeRef.current = nextTime;
        setPreviewTime(nextTime);
    };

    const finishDrag = () => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        const nextTime = previewTimeRef.current;
        previewTimeRef.current = null;
        setPreviewTime(null);
        if (nextTime != null) onSeek?.(nextTime);
        if (resumeAfterDragRef.current) onResumePlayback?.();
        resumeAfterDragRef.current = false;
    };

    const startKeyboardSeek = event => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) return;
        startDrag(event);
    };

    return (
        <div className={styles.mobileProgress}>
            <span>{formatTime(displayTime)}</span>
            <input
                type="range"
                min="0"
                max={maxDuration || 0}
                step="any"
                value={displayTime}
                aria-label={t('Tiến trình bài hát')}
                aria-valuenow={Math.floor(displayTime)}
                onPointerDown={startDrag}
                onPointerUp={finishDrag}
                onPointerCancel={finishDrag}
                onLostPointerCapture={finishDrag}
                onBlur={finishDrag}
                onKeyDown={startKeyboardSeek}
                onKeyUp={finishDrag}
                onChange={updatePreview}
                style={{ '--progress': `${progress * 100}%` }}
            />
            <span>{formatTime(duration)}</span>
        </div>
    );
});

const PlayerPage = ({ currentSong, preparedCover, preparedCoverReady = false, isPlaying, isShuffle = false, isRepeat = false, queue = [], recommendedSongs = [], recommendationsLoading = false, currentTime = 0, duration = 0, closeSignal = 0, onBack, onPlaySong, onAppendToQueue, onTogglePlay, onNext, onPrev, onToggleShuffle, onToggleRepeat, onPausePlayback, onResumePlayback, onSeek, onReorderQueue, onRemoveSong, onToggleLike, likedSongIds = [], userId, onActionComplete, isMobileCenterPage = false, dragOpened = false }) => {
    const { t } = usePreferences();
    const closeButtonRef = useRef(null);
    const onBackRef = useRef(onBack);
    const closingRef = useRef(false);
    const previousCloseSignalRef = useRef(closeSignal);
    const closeTimerRef = useRef(null);
    const ringRef = useRef(null);
    const ringProgressRef = useRef(null);
    const ringThumbRef = useRef(null);
    const ringElapsedRef = useRef(null);
    const ringPendingTimeRef = useRef(null);
    const ringFrameRef = useRef(null);
    const mobileSwipeStartRef = useRef(null);
    const mobileSwipeFrameRef = useRef(null);
    const mobileSwipePendingRef = useRef(null);
    const mobileCarouselViewportRef = useRef(null);
    const mobileCarouselTrackRef = useRef(null);
    const mobilePageIndexRef = useRef(0);
    const suppressSwipeClickRef = useRef(false);
    const suppressSwipeClickTimerRef = useRef(null);
    const queueRowRefs = useRef([]);
    const dragItemRef = useRef(null);
    const targetIndexRef = useRef(null);
    const dragRowsRef = useRef([]);
    const pointerStartRef = useRef(null);
    const pendingPointerYRef = useRef(null);
    const moveFrameRef = useRef(null);
    const grabOffsetRef = useRef(0);
    const hasDraggedRef = useRef(false);
    const settleTimerRef = useRef(null);
    const queueScrollParentRef = useRef(null);
    const queueScrollStartRef = useRef(0);
    const draggingRingRef = useRef(false);
    const resumeAfterRingDragRef = useRef(false);
    const [isClosing, setIsClosing] = useState(false);
    const [activePanel, setActivePanel] = useState('queue');
    const [mobilePageIndex, setMobilePageIndex] = useState(0);
    const [draggingIndex, setDraggingIndex] = useState(null);
    const [recommendationDropActive, setRecommendationDropActive] = useState(false);
    const [settling, setSettling] = useState(false);
    const [songDetails, setSongDetails] = useState(null);
    const [uploadingLyrics, setUploadingLyrics] = useState(false);
    onBackRef.current = onBack;

    const cover = currentSong?.coverImg || currentSong?.cover || currentSong?.thumbnail;
    // For YouTube tracks, wait for the refreshed high-resolution thumbnail
    // instead of briefly enlarging the smaller list-card cover.
    // Start the track transition with the cover already available. YouTube's
    // refreshed high-resolution image can crossfade in once it has loaded.
    const isYouTubeTrack = currentSong?.provider === 'youtube';
    // On YouTube tracks, never stretch the small list thumbnail across the
    // PlayerPage. Keep the previous artwork while the 720p+ image is prepared.
    const backgroundCover = isYouTubeTrack ? preparedCover : cover;
    const isWaitingForHighResCover = isMobileCenterPage && isYouTubeTrack && !preparedCover && !preparedCoverReady;
    const trackTransitionKey = currentSong?.queueEntryId || currentSong?.id || currentSong?.title || 'empty-track';
    const [coverTransition, setCoverTransition] = useState(() => ({ current: backgroundCover || null, next: null, active: false }));
    const coverTransitionRef = useRef(coverTransition);
    coverTransitionRef.current = coverTransition;
    useLayoutEffect(() => {
        if (!backgroundCover) return undefined;
        const current = coverTransitionRef.current;
        if (backgroundCover === current.current || backgroundCover === current.next) return undefined;

        setCoverTransition({ current: current.next || current.current, next: backgroundCover, active: false });
        const animationFrame = window.requestAnimationFrame(() => {
            setCoverTransition(previous => previous.next === backgroundCover ? { ...previous, active: true } : previous);
        });
        const finishTimer = window.setTimeout(() => {
            setCoverTransition(previous => previous.next === backgroundCover
                ? { current: backgroundCover, next: null, active: false }
                : previous);
        }, 520);

        return () => {
            window.cancelAnimationFrame(animationFrame);
            window.clearTimeout(finishTimer);
        };
    }, [backgroundCover]);
    const maxDuration = Math.max(Number(duration) || 0, 0);
    const progress = maxDuration ? Math.min(1, Math.max(0, (Number(currentTime) || 0) / maxDuration)) : 0;
    const coverBackground = image => image ? `url("${String(image).replace(/["\\]/g, '\\$&')}")` : 'none';
    const dashOffset = RING_CIRCUMFERENCE * (1 - progress);
    const { x: thumbX, y: thumbY } = arcPoint(RING_START_ANGLE + progress * RING_SWEEP_ANGLE);
    const upcomingQueue = useMemo(() => queue || [], [queue]);
    const activeQueueIndex = getActiveQueueIndex(upcomingQueue, currentSong);
    const availableRecommendations = useMemo(() => {
        const queuedIds = new Set(upcomingQueue.map(song => String(song?.id || '')));
        const currentId = String(currentSong?.id || '');
        const seenIds = new Set();
        return (recommendedSongs || []).filter(song => {
            const id = String(song?.id || '');
            if (!id || id === currentId || queuedIds.has(id) || seenIds.has(id)) return false;
            seenIds.add(id);
            return true;
        });
    }, [currentSong?.id, recommendedSongs, upcomingQueue]);

    useEffect(() => {
        let active = true;
        setSongDetails(null);
        if (!currentSong?.id || String(currentSong.id).startsWith('youtube:')) return undefined;
        getSongDetails(currentSong.id).then(details => { if (active) setSongDetails(details); }).catch(() => {});
        return () => { active = false; };
    }, [currentSong?.id]);

    const handleLyricsFile = async event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file || !currentSong?.id) return;
        const format = file.name.split('.').pop()?.toLowerCase();
        if (!['srt', 'vtt'].includes(format)) {
            onActionComplete?.(t('Chỉ hỗ trợ tệp phụ đề SRT hoặc VTT.'), 'error');
            return;
        }
        if (file.size > 1024 * 1024) {
            onActionComplete?.(t('Phụ đề không được vượt quá 1 MB.'), 'error');
            return;
        }
        setUploadingLyrics(true);
        try {
            const subtitle = await file.text();
            const saved = await uploadSongLyrics(currentSong.id, subtitle, format);
            setSongDetails(previous => ({ ...(previous || currentSong), lyrics: saved.lyrics }));
            onActionComplete?.(t('Đã cập nhật lời bài hát.'));
        } catch (error) {
            onActionComplete?.(error.response?.data?.message || t('Không thể lưu phụ đề cho bài hát.'), 'error');
        } finally {
            setUploadingLyrics(false);
        }
    };

    const requestClose = useCallback(() => {
        if (closingRef.current) return;
        closingRef.current = true;
        setIsClosing(true);
        closeTimerRef.current = window.setTimeout(() => onBackRef.current?.(), 360);
    }, []);

    useEffect(() => {
        closeButtonRef.current?.focus({ preventScroll: true });
        const handleKeyDown = event => {
            if (event.key === 'Escape') requestClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.clearTimeout(closeTimerRef.current);
            window.clearTimeout(suppressSwipeClickTimerRef.current);
            window.clearTimeout(settleTimerRef.current);
            if (moveFrameRef.current !== null) cancelAnimationFrame(moveFrameRef.current);
            if (mobileSwipeFrameRef.current !== null) cancelAnimationFrame(mobileSwipeFrameRef.current);
            if (ringFrameRef.current !== null) cancelAnimationFrame(ringFrameRef.current);
        };
    }, [requestClose]);

    useEffect(() => {
        if (closeSignal !== previousCloseSignalRef.current) {
            previousCloseSignalRef.current = closeSignal;
            requestClose();
        }
    }, [closeSignal, requestClose]);

    const getSeekTimeFromPointer = event => {
        if (!ringRef.current || !maxDuration) return;
        const rect = ringRef.current.getBoundingClientRect();
        const dx = event.clientX - (rect.left + rect.width / 2);
        const dy = event.clientY - (rect.top + rect.height / 2);
        const angle = Math.atan2(dy, dx) * 180 / Math.PI;
        const arcProgress = (Math.min(RING_START_ANGLE + RING_SWEEP_ANGLE, Math.max(RING_START_ANGLE, angle)) - RING_START_ANGLE) / RING_SWEEP_ANGLE;
        return arcProgress * maxDuration;
    };

    const renderRingPreview = seconds => {
        const previewProgress = maxDuration ? Math.min(1, Math.max(0, seconds / maxDuration)) : 0;
        const previewOffset = RING_CIRCUMFERENCE * (1 - previewProgress);
        const point = arcPoint(RING_START_ANGLE + previewProgress * RING_SWEEP_ANGLE);
        ringProgressRef.current?.style.setProperty('stroke-dashoffset', String(previewOffset));
        ringThumbRef.current?.setAttribute('cx', String(point.x));
        ringThumbRef.current?.setAttribute('cy', String(point.y));
        if (ringElapsedRef.current) ringElapsedRef.current.textContent = formatTime(seconds);
        ringRef.current?.setAttribute('aria-valuenow', String(Math.floor(seconds)));
        ringRef.current?.setAttribute('aria-valuetext', `${formatTime(seconds)} / ${formatTime(duration)}`);
    };

    const handleRingPointerMove = event => {
        if (!draggingRingRef.current) return;
        const nextTime = getSeekTimeFromPointer(event);
        if (!Number.isFinite(nextTime)) return;
        ringPendingTimeRef.current = nextTime;
        if (ringFrameRef.current !== null) return;
        ringFrameRef.current = requestAnimationFrame(() => {
            ringFrameRef.current = null;
            if (draggingRingRef.current && Number.isFinite(ringPendingTimeRef.current)) {
                renderRingPreview(ringPendingTimeRef.current);
            }
        });
    };

    const startRingDrag = event => {
        if (draggingRingRef.current || !maxDuration) return;
        draggingRingRef.current = true;
        resumeAfterRingDragRef.current = Boolean(isPlaying);
        if (resumeAfterRingDragRef.current) onPausePlayback?.();
        event.currentTarget.setPointerCapture(event.pointerId);
        ringPendingTimeRef.current = getSeekTimeFromPointer(event);
        if (Number.isFinite(ringPendingTimeRef.current)) renderRingPreview(ringPendingTimeRef.current);
    };

    const finishRingDrag = event => {
        if (!draggingRingRef.current) return;
        if (ringFrameRef.current !== null) {
            cancelAnimationFrame(ringFrameRef.current);
            ringFrameRef.current = null;
        }
        const pointerTime = Number.isFinite(event?.clientX) ? getSeekTimeFromPointer(event) : null;
        const finalTime = pointerTime ?? ringPendingTimeRef.current;
        if (Number.isFinite(finalTime)) {
            renderRingPreview(finalTime);
            onSeek?.(finalTime);
        }
        ringPendingTimeRef.current = null;
        draggingRingRef.current = false;
        if (resumeAfterRingDragRef.current) onResumePlayback?.();
        resumeAfterRingDragRef.current = false;
    };

    const handleRingKeyDown = event => {
        const step = event.shiftKey ? 10 : 5;
        if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
            event.preventDefault();
            onSeek?.(Math.min(maxDuration, Number(currentTime) + step));
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            event.preventDefault();
            onSeek?.(Math.max(0, Number(currentTime) - step));
        } else if (event.key === 'Home') {
            event.preventDefault();
            onSeek?.(0);
        } else if (event.key === 'End') {
            event.preventDefault();
            onSeek?.(maxDuration);
        }
    };

    const updateDraggedPosition = () => {
        moveFrameRef.current = null;
        const from = dragItemRef.current;
        const pointerY = pendingPointerYRef.current;
        if (from === null || pointerY === null) return;
        const scrollDelta = (queueScrollParentRef.current?.scrollTop ?? 0) - queueScrollStartRef.current;
        const deltaY = pointerY - pointerStartRef.current + scrollDelta;
        if (!hasDraggedRef.current && Math.abs(deltaY) < 5) return;
        hasDraggedRef.current = true;
        const draggedRow = queueRowRefs.current[from];
        if (!draggedRow) return;
        draggedRow.style.transform = `translate3d(0, ${deltaY}px, 0)`;

        const draggedCenter = pointerY - grabOffsetRef.current + draggedRow.offsetHeight / 2;
        const rows = dragRowsRef.current;
        let nextIndex = 0;
        const previousIndex = targetIndexRef.current ?? from;
        rows.forEach(({ index, center }) => {
            if (index === from) return;
            const currentCenter = center - scrollDelta;
            const crossed = previousIndex > from
                ? draggedCenter > currentCenter + 7
                : previousIndex < from
                    ? draggedCenter > currentCenter - 7
                    : draggedCenter > currentCenter + 7;
            if (crossed) nextIndex += 1;
        });
        nextIndex = Math.max(0, Math.min(rows.length - 1, nextIndex));
        if (nextIndex === previousIndex) return;
        targetIndexRef.current = nextIndex;

        rows.forEach(({ index, node }) => {
            if (!node || index === from) return;
            const shift = from < nextIndex && index > from && index <= nextIndex
                ? -draggedRow.offsetHeight
                : from > nextIndex && index >= nextIndex && index < from
                    ? draggedRow.offsetHeight
                    : 0;
            const transform = shift ? `translate3d(0, ${shift}px, 0)` : '';
            if (node.style.transform !== transform) node.style.transform = transform;
        });
    };

    const handleQueuePointerMove = event => {
        if (dragItemRef.current === null) return;
        if (!hasDraggedRef.current && Math.abs(event.clientY - pointerStartRef.current) < 5) return;
        event.preventDefault();
        pendingPointerYRef.current = event.clientY;
        if (moveFrameRef.current === null) moveFrameRef.current = requestAnimationFrame(updateDraggedPosition);
    };

    const handleQueueScroll = () => {
        if (dragItemRef.current === null || moveFrameRef.current !== null) return;
        moveFrameRef.current = requestAnimationFrame(updateDraggedPosition);
    };

    const clearQueueDrag = () => {
        dragItemRef.current = null;
        dragRowsRef.current = [];
        targetIndexRef.current = null;
        pointerStartRef.current = null;
        pendingPointerYRef.current = null;
        if (moveFrameRef.current !== null) cancelAnimationFrame(moveFrameRef.current);
        moveFrameRef.current = null;
        setDraggingIndex(null);
        window.removeEventListener('pointermove', handleQueuePointerMove);
        window.removeEventListener('pointerup', finishQueuePointer);
        window.removeEventListener('pointercancel', finishQueuePointer);
        window.removeEventListener('scroll', handleQueueScroll, true);
        queueScrollParentRef.current = null;
    };

    const finishQueuePointer = event => {
        const from = dragItemRef.current;
        if (from === null) return;
        if (event?.clientY != null && hasDraggedRef.current) {
            pendingPointerYRef.current = event.clientY;
            if (moveFrameRef.current !== null) cancelAnimationFrame(moveFrameRef.current);
            moveFrameRef.current = null;
            updateDraggedPosition();
        }
        if (hasDraggedRef.current) {
            const next = [...upcomingQueue];
            const [moved] = next.splice(from, 1);
            const destination = targetIndexRef.current ?? from;
            const previousPositions = captureQueuePositions(queueRowRefs.current);
            freezeQueueRows(queueRowRefs.current);
            if (moved && destination !== from) {
                next.splice(destination, 0, moved);
            }
            flushSync(() => {
                if (moved && destination !== from) onReorderQueue?.(next);
                setSettling(true);
                setDraggingIndex(null);
            });
            animateQueueRowsToNewPositions(queueRowRefs.current, previousPositions);
            settleTimerRef.current = window.setTimeout(() => setSettling(false), 210);
        } else {
            queueRowRefs.current.forEach(node => { if (node) node.style.transform = ''; });
        }
        clearQueueDrag();
    };

    const startQueueDrag = (event, index) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        dragItemRef.current = index;
        targetIndexRef.current = index;
        pointerStartRef.current = event.clientY;
        pendingPointerYRef.current = event.clientY;
        const row = queueRowRefs.current[index];
        if (!row) return;
        queueScrollParentRef.current = findScrollableAncestor(row);
        queueScrollStartRef.current = queueScrollParentRef.current?.scrollTop ?? 0;
        grabOffsetRef.current = event.clientY - row.getBoundingClientRect().top;
        dragRowsRef.current = queueRowRefs.current.map((node, rowIndex) => {
            const rect = node?.getBoundingClientRect();
            return node && rect ? { node, index: rowIndex, center: rect.top + rect.height / 2 } : null;
        }).filter(Boolean);
        hasDraggedRef.current = false;
        setDraggingIndex(index);
        event.currentTarget.setPointerCapture?.(event.pointerId);
        window.addEventListener('pointermove', handleQueuePointerMove, { passive: false });
        window.addEventListener('pointerup', finishQueuePointer, { once: true });
        window.addEventListener('pointercancel', finishQueuePointer, { once: true });
        window.addEventListener('scroll', handleQueueScroll, true);
    };

    const reorderQueueByKeyboard = (index, direction) => {
        const destination = index + direction;
        if (destination < 0 || destination >= upcomingQueue.length) return;
        const next = [...upcomingQueue];
        const [moved] = next.splice(index, 1);
        next.splice(destination, 0, moved);
        onReorderQueue?.(next);
        requestAnimationFrame(() => queueRowRefs.current[destination]?.querySelector('button')?.focus());
    };

    const handleRecommendationDragStart = (event, song) => {
        event.dataTransfer.setData('application/x-musi-recommendation-id', String(song.id));
        event.dataTransfer.effectAllowed = 'copy';
    };

    const handleRecommendationDragOver = event => {
        if (!Array.from(event.dataTransfer.types || []).includes('application/x-musi-recommendation-id')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setRecommendationDropActive(true);
    };

    const handleRecommendationDragLeave = event => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setRecommendationDropActive(false);
    };

    const handleRecommendationDrop = event => {
        const recommendationId = event.dataTransfer.getData('application/x-musi-recommendation-id');
        setRecommendationDropActive(false);
        const song = availableRecommendations.find(item => String(item.id) === recommendationId);
        if (!song) return;
        event.preventDefault();
        onAppendToQueue?.([song]);
    };

    const renderQueueContent = mobile => {
        const currentHeadingId = mobile ? 'mobile-player-current-heading' : 'player-current-heading';
        const upcomingHeadingId = mobile ? 'mobile-player-upcoming-heading' : 'player-upcoming-heading';
        return (
            <div className={`${styles.panelBody} ${mobile ? styles.mobilePanelBody : ''}`} role="tabpanel" key={mobile ? 'mobile-queue' : 'desktop-queue'}>
                <section className={styles.queueSection} aria-labelledby={currentHeadingId}>
                    <div className={styles.queueSectionHeader}>
                        <h2 id={currentHeadingId}>{t('Đang phát')}</h2>
                    </div>
                    <button type="button" className={`${styles.queueRow} ${styles.currentRow}`} onClick={onTogglePlay} aria-current="true">
                        <span
                            key={`${mobile ? 'mobile' : 'desktop'}-current-cover-${trackTransitionKey}`}
                            className={`${styles.queueCoverFrame} ${!mobile ? styles.trackCoverIncoming : ''}`}
                        ><SongCover src={currentSong.coverImg || currentSong.cover || currentSong.thumbnail} alt="" iconSize={18} /></span>
                        <span
                            key={`${mobile ? 'mobile' : 'desktop'}-current-info-${trackTransitionKey}`}
                            className={`${styles.queueSongText} ${!mobile ? styles.trackInfoIncoming : ''}`}
                        ><strong>{currentSong.title || t('Chưa đặt tên')}</strong><span>{currentSong.artist || t('Chưa rõ nghệ sĩ')}</span></span>
                        <span className={styles.nowPlaying}>{t('Đang phát')}</span>
                    </button>
                </section>

                <section className={styles.queueSection} aria-labelledby={upcomingHeadingId}>
                    <div className={styles.queueSectionHeader}>
                        <h2 id={upcomingHeadingId}>{t('Bài hát tiếp theo')}</h2>
                    </div>
                    <div
                        className={`${styles.queueDropTarget} ${recommendationDropActive ? styles.queueDropTargetActive : ''}`}
                        onDragOver={handleRecommendationDragOver}
                        onDragLeave={handleRecommendationDragLeave}
                        onDrop={handleRecommendationDrop}
                    >
                        {upcomingQueue.length ? (
                            <div className={`${styles.queueList} ${draggingIndex !== null || settling ? styles.reordering : ''}`}>
                                {upcomingQueue.map((song, index) => {
                                    const isCurrentEntry = index === activeQueueIndex;
                                    return (
                                        <div
                                            key={song.queueEntryId || `${song.id ?? 'song'}-${index}`}
                                            data-reorder-key={song.queueEntryId || `${song.id ?? 'song'}-${index}`}
                                            ref={node => { queueRowRefs.current[index] = node; }}
                                            className={`${styles.queueRow} ${styles.upcomingRow} ${isCurrentEntry ? styles.currentRow : styles.flatQueueRow} ${draggingIndex === index ? styles.draggingRow : ''}`}
                                            onClick={() => {
                                                if (hasDraggedRef.current) { hasDraggedRef.current = false; return; }
                                                onPlaySong?.(song, 'queue', queue, index);
                                            }}
                                            onKeyDown={event => {
                                                if (event.target !== event.currentTarget) return;
                                                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPlaySong?.(song, 'queue', queue, index); }
                                            }}
                                            role="button"
                                            tabIndex={0}
                                            aria-current={isCurrentEntry ? 'true' : undefined}
                                            aria-label={`${t('Phát bài hát')}: ${song.title || t('Chưa đặt tên')}`}
                                        >
                                            <button
                                                type="button"
                                                className={styles.dragHandle}
                                                aria-label={`${t('Kéo để sắp xếp')}: ${song.title || t('Chưa đặt tên')}`}
                                                onPointerDown={event => startQueueDrag(event, index)}
                                                onKeyDown={event => {
                                                    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                                                        event.preventDefault();
                                                        event.stopPropagation();
                                                        reorderQueueByKeyboard(index, event.key === 'ArrowUp' ? -1 : 1);
                                                    }
                                                }}
                                                onClick={event => event.stopPropagation()}
                                            ><GripVertical size={18} /></button>
                                            <span className={styles.queueCoverFrame}><SongCover src={song.coverImg || song.cover || song.thumbnail} alt="" iconSize={18} /></span>
                                            <span className={styles.queueSongText}><strong>{song.title || t('Chưa đặt tên')}</strong><span>{song.artist || t('Chưa rõ nghệ sĩ')}</span></span>
                                            {isCurrentEntry && <span className={styles.nowPlaying}>{t('Đang phát')}</span>}
                                            <QueueSongActions song={song} onRemoveSong={onRemoveSong} onToggleLike={onToggleLike} isLiked={likedSongIds.some(id => String(id) === String(song.id))} userId={userId} onActionComplete={onActionComplete} />
                                        </div>
                                    );
                                })}
                            </div>
                        ) : <p className={styles.emptyQueue}>{t('Không có bài hát tiếp theo.')}</p>}
                        {recommendationDropActive && <span className={styles.recommendationDropPrompt}>{t('Thả để thêm vào danh sách phát')}</span>}
                    </div>
                </section>

                <section className={`${styles.queueSection} ${styles.recommendationSection}`} aria-labelledby={`${upcomingHeadingId}-recommendations`}>
                    <div className={styles.queueSectionHeader}>
                        <h2 id={`${upcomingHeadingId}-recommendations`}>{t('Bài hát đề xuất')}</h2>
                    </div>
                    {availableRecommendations.length ? (
                        <div className={styles.recommendationList}>
                            {availableRecommendations.map(song => (
                                <div className={`${styles.queueRow} ${styles.flatQueueRow} ${styles.recommendationRow}`} key={song.id} draggable onDragStart={event => handleRecommendationDragStart(event, song)}>
                                    <span className={`${styles.dragHandle} ${styles.recommendationDragHandle}`} aria-hidden="true"><GripVertical size={18} /></span>
                                    <button type="button" className={styles.recommendationPlay} onClick={() => onPlaySong?.(song, 'recommendation')}>
                                        <span className={styles.queueCoverFrame}><SongCover src={song.coverImg || song.cover || song.thumbnail} alt="" iconSize={18} /></span>
                                        <span className={styles.queueSongText}><strong>{song.title || t('Chưa đặt tên')}</strong><span>{song.artist || t('Chưa rõ nghệ sĩ')}</span></span>
                                    </button>
                                    <button type="button" className={styles.recommendationAdd} aria-label={`${t('Thêm vào danh sách phát')}: ${song.title || t('Chưa đặt tên')}`} title={t('Thêm vào danh sách phát')} onClick={() => onAppendToQueue?.([song])}>
                                        <Plus size={17} aria-hidden="true" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    ) : null}
                    {recommendationsLoading && <p className={styles.emptyQueue}>{t('Đang tải bài hát đề xuất...')}</p>}
                    {!recommendationsLoading && !availableRecommendations.length && <p className={styles.emptyQueue}>{t('Chưa có bài hát đề xuất.')}</p>}
                </section>
            </div>
        );
    };

    const renderLyricsContent = mobile => (
        <div className={`${styles.panelBody} ${styles.lyricsPanel} ${mobile ? styles.mobilePanelBody : ''}`} role="tabpanel" key={mobile ? 'mobile-lyrics' : 'desktop-lyrics'}>
            {(songDetails?.uploader_id || currentSong.uploader_id) && String(songDetails?.uploader_id || currentSong.uploader_id) === String(userId) && (
                <label className={styles.lyricsUpload}>
                    <input type="file" accept=".srt,.vtt,application/x-subrip,text/vtt" onChange={handleLyricsFile} disabled={uploadingLyrics} />
                    <Upload size={16} />{uploadingLyrics ? t('Đang tải lên...') : (songDetails?.lyrics || currentSong.lyrics) ? t('Tải phụ đề mới (thay Lyric cũ)') : t('Tải phụ đề SRT/VTT')}
                </label>
            )}
            {(songDetails?.lyrics || currentSong.lyrics) ? <p className={styles.lyricsText}>{songDetails?.lyrics || currentSong.lyrics}</p> : <div className={styles.lyricsEmpty}><Mic2 size={30} /><p>{t('Chưa có lời bài hát cho bản nhạc này.')}</p></div>}
        </div>
    );

    const applyMobileCarouselPosition = (page, offset = 0) => {
        const track = mobileCarouselTrackRef.current;
        const width = mobileCarouselViewportRef.current?.clientWidth;
        if (!track || !width) return;
        track.style.transform = `translate3d(${-page * width + offset}px, 0, 0)`;
    };

    const transitionMobileCarouselToPage = (nextPage, fromPage = mobilePageIndexRef.current, fromOffset = 0, duration = 360) => {
        const track = mobileCarouselTrackRef.current;
        const transitionDuration = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 1 : duration;
        track?.style.setProperty('transition', 'none');
        applyMobileCarouselPosition(fromPage, fromOffset);
        if (track) void track.offsetWidth;
        track?.style.setProperty('transition', `transform ${transitionDuration}ms cubic-bezier(.22, .75, .2, 1)`);
        applyMobileCarouselPosition(nextPage, 0);
        mobilePageIndexRef.current = nextPage;
        setMobilePageIndex(nextPage);
        if (nextPage === 1) setActivePanel('queue');
        if (nextPage === 2) setActivePanel('lyrics');
    };

    const handleMobileSwipeStart = event => {
        if (!isMobileCenterPage || event.touches.length !== 1) {
            mobileSwipeStartRef.current = null;
            return;
        }
        window.clearTimeout(suppressSwipeClickTimerRef.current);
        suppressSwipeClickRef.current = false;
        const target = event.target;
        if (target.closest?.('button, input, select, textarea, a, label, [role="slider"], [contenteditable="true"], [data-no-swipe]')) {
            mobileSwipeStartRef.current = null;
            return;
        }
        if (mobileSwipeFrameRef.current !== null) cancelAnimationFrame(mobileSwipeFrameRef.current);
        mobileSwipeFrameRef.current = null;
        mobileSwipePendingRef.current = null;
        const { clientX, clientY } = event.touches[0];
        const width = mobileCarouselViewportRef.current?.getBoundingClientRect().width || 1;
        const page = mobilePageIndexRef.current;
        const track = mobileCarouselTrackRef.current;
        track?.style.setProperty('transition', 'none');
        applyMobileCarouselPosition(page, 0);
        mobileSwipeStartRef.current = { x: clientX, y: clientY, width, page, axis: null };
    };

    const handleMobileSwipeMove = event => {
        const start = mobileSwipeStartRef.current;
        if (!start || event.touches.length !== 1 || start.axis === 'vertical') return;
        const { clientX, clientY } = event.touches[0];
        const deltaX = clientX - start.x;
        const deltaY = clientY - start.y;
        if (!start.axis) {
            if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < 8) return;
            if (Math.abs(deltaX) <= Math.abs(deltaY) * 1.12) {
                start.axis = 'vertical';
                return;
            }
            start.axis = 'horizontal';
        }

        const minOffset = start.page === 2 ? -start.width * .18 : -start.width * .96;
        const maxOffset = start.page === 0 ? start.width * .18 : start.width * .96;
        let offset = deltaX;
        if ((start.page === 0 && deltaX > 0) || (start.page === 2 && deltaX < 0)) offset *= .22;
        offset = Math.max(minOffset, Math.min(maxOffset, offset));
        mobileSwipePendingRef.current = { page: start.page, offset };
        if (mobileSwipeFrameRef.current === null) {
            mobileSwipeFrameRef.current = requestAnimationFrame(() => {
                mobileSwipeFrameRef.current = null;
                const pending = mobileSwipePendingRef.current;
                if (pending) applyMobileCarouselPosition(pending.page, pending.offset);
            });
        }
    };

    const finishMobileSwipe = event => {
        const start = mobileSwipeStartRef.current;
        mobileSwipeStartRef.current = null;
        if (mobileSwipeFrameRef.current !== null) cancelAnimationFrame(mobileSwipeFrameRef.current);
        mobileSwipeFrameRef.current = null;
        mobileSwipePendingRef.current = null;
        if (!start || start.axis !== 'horizontal' || event.changedTouches?.length !== 1) {
            if (start?.axis === 'horizontal') transitionMobileCarouselToPage(start.page, start.page, 0, 260);
            return;
        }

        const deltaX = event.changedTouches[0].clientX - start.x;
        const threshold = Math.max(56, start.width * .18);
        const direction = Math.abs(deltaX) >= threshold ? (deltaX < 0 ? 1 : -1) : 0;
        const nextPage = Math.max(0, Math.min(2, start.page + direction));
        const minOffset = start.page === 2 ? -start.width * .18 : -start.width * .96;
        const maxOffset = start.page === 0 ? start.width * .18 : start.width * .96;
        let finalOffset = deltaX;
        if ((start.page === 0 && deltaX > 0) || (start.page === 2 && deltaX < 0)) finalOffset *= .22;
        finalOffset = Math.max(minOffset, Math.min(maxOffset, finalOffset));
        transitionMobileCarouselToPage(nextPage, start.page, finalOffset, nextPage === start.page ? 280 : 380);
        if (nextPage !== start.page) {
            suppressSwipeClickRef.current = true;
            window.clearTimeout(suppressSwipeClickTimerRef.current);
            suppressSwipeClickTimerRef.current = window.setTimeout(() => { suppressSwipeClickRef.current = false; }, 450);
        }
    };

    const handleMobileSwipeCancel = () => {
        const start = mobileSwipeStartRef.current;
        mobileSwipeStartRef.current = null;
        if (mobileSwipeFrameRef.current !== null) cancelAnimationFrame(mobileSwipeFrameRef.current);
        mobileSwipeFrameRef.current = null;
        mobileSwipePendingRef.current = null;
        if (start?.axis === 'horizontal') transitionMobileCarouselToPage(start.page, start.page, 0, 260);
    };

    const handleMobilePageSelect = index => {
        if (index === mobilePageIndexRef.current) return;
        transitionMobileCarouselToPage(index);
    };

    useEffect(() => {
        if (!isMobileCenterPage || !mobileCarouselViewportRef.current || typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(() => {
            if (mobileSwipeStartRef.current?.axis === 'horizontal') return;
            const track = mobileCarouselTrackRef.current;
            if (!track) return;
            track.style.setProperty('transition', 'none');
            applyMobileCarouselPosition(mobilePageIndexRef.current, 0);
        });
        observer.observe(mobileCarouselViewportRef.current);
        return () => observer.disconnect();
    }, [isMobileCenterPage]);

    const pageClassName = `${styles.page} ${isMobileCenterPage ? styles.mobileCenterPage : ''} ${isMobileCenterPage && dragOpened ? styles.dragOpened : ''} ${isClosing ? styles.closing : ''}`;
    return (
        <main className={pageClassName} role={isMobileCenterPage ? 'region' : 'dialog'} aria-modal={isMobileCenterPage ? undefined : 'true'} aria-label={t('Đang phát')}>
            <div className={`${styles.backdrop} ${styles.backdropStatic} ${isWaitingForHighResCover ? styles.backdropWaiting : ''}`} style={{ '--player-cover-image': coverBackground(coverTransition.current) }} aria-hidden="true" />
            {coverTransition.next && <div
                className={`${styles.backdrop} ${styles.backdropIncoming} ${coverTransition.active ? styles.backdropIncomingVisible : ''}`}
                style={{ '--player-cover-image': coverBackground(coverTransition.next) }}
                aria-hidden="true"
            />}
            <header className={styles.header}>
                {currentSong && isMobileCenterPage && <nav className={styles.mobilePageIndicator} role="tablist" aria-label={t('Các trang trình phát')}>
                    {[t('Đang phát'), t('Danh sách phát'), t('Lời bài hát')].map((label, index) => (
                        <button
                            key={label}
                            type="button"
                            role="tab"
                            aria-selected={mobilePageIndex === index}
                            aria-controls={`player-mobile-page-${index + 1}`}
                            aria-label={`${label} (${index + 1}/3)`}
                            title={`${label} (${index + 1}/3)`}
                            className={mobilePageIndex === index ? styles.mobilePageDotActive : styles.mobilePageDot}
                            onClick={() => handleMobilePageSelect(index)}
                            onKeyDown={event => {
                                if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                                    event.preventDefault();
                                    const nextIndex = Math.max(0, Math.min(2, index + (event.key === 'ArrowRight' ? 1 : -1)));
                                    handleMobilePageSelect(nextIndex);
                                    event.currentTarget.parentElement?.children[nextIndex]?.focus();
                                }
                            }}
                        ><span aria-hidden="true" /></button>
                    ))}
                </nav>}
                <button ref={closeButtonRef} className={styles.closeButton} type="button" onClick={requestClose} aria-label={t('Đóng')}><ChevronDown size={22} /></button>
            </header>

            {!currentSong ? (
                <div className={styles.emptyState}><Disc3 size={42} /><h1>{t('Chọn bài hát để phát')}</h1><p>{t('Chưa có bài hát đề xuất.')}</p></div>
            ) : isMobileCenterPage ? (
                <div
                    ref={mobileCarouselViewportRef}
                    className={styles.mobileCarouselViewport}
                    onTouchStart={handleMobileSwipeStart}
                    onTouchMove={handleMobileSwipeMove}
                    onTouchEnd={finishMobileSwipe}
                    onTouchCancel={handleMobileSwipeCancel}
                    onClickCapture={event => {
                        if (!suppressSwipeClickRef.current) return;
                        event.preventDefault();
                        event.stopPropagation();
                        suppressSwipeClickRef.current = false;
                        window.clearTimeout(suppressSwipeClickTimerRef.current);
                    }}
                >
                    <div ref={mobileCarouselTrackRef} className={styles.mobileCarouselTrack}>
                        <section id="player-mobile-page-1" className={`${styles.mobileCarouselSlide} ${mobilePageIndex === 0 ? styles.mobileSlideActive : ''}`} role="tabpanel" aria-label={t('Đang phát')} aria-hidden={mobilePageIndex !== 0}>
                            <section className={styles.mobilePlayer} aria-label={t('Điều khiển phát nhạc')}>
                                <div className={styles.mobileTrackInfo} key={`mobile-track-${trackTransitionKey}`}>
                                    <h1>{currentSong.title || t('Chưa đặt tên')}</h1>
                                    <p>{currentSong.artist || t('Chưa rõ nghệ sĩ')}</p>
                                </div>
                                <div className={styles.mobileActions}>
                                    <button type="button" aria-label={t('Trộn bài')} aria-pressed={isShuffle} className={isShuffle ? styles.mobileActionActive : ''} onClick={onToggleShuffle}><Shuffle size={22} /></button>
                                    <button type="button" aria-label={t('Bài trước')} onClick={onPrev}><SkipBack size={24} /></button>
                                    <button type="button" aria-label={isPlaying ? t('Tạm dừng') : t('Phát')} onClick={onTogglePlay} className={styles.mobilePlayButton}>{isPlaying ? <Pause size={25} fill="currentColor" /> : <Play size={25} fill="currentColor" />}</button>
                                    <button type="button" aria-label={t('Bài tiếp theo')} onClick={onNext}><SkipForward size={24} /></button>
                                    <button type="button" aria-label={t('Lặp lại bài hát')} aria-pressed={isRepeat} className={isRepeat ? styles.mobileActionActive : ''} onClick={onToggleRepeat}><Repeat size={22} /></button>
                                </div>
                                <MobileProgress currentTime={currentTime} duration={duration} isPlaying={isPlaying} onPausePlayback={onPausePlayback} onResumePlayback={onResumePlayback} onSeek={onSeek} t={t} />
                            </section>
                        </section>
                        <section id="player-mobile-page-2" className={`${styles.mobileCarouselSlide} ${styles.mobileQueuePage} ${mobilePageIndex === 1 ? styles.mobileSlideActive : ''}`} role="tabpanel" aria-label={t('Danh sách phát')} aria-hidden={mobilePageIndex !== 1}>
                            {renderQueueContent(true)}
                        </section>
                        <section id="player-mobile-page-3" className={`${styles.mobileCarouselSlide} ${styles.mobileLyricsPage} ${mobilePageIndex === 2 ? styles.mobileSlideActive : ''}`} role="tabpanel" aria-label={t('Lời bài hát')} aria-hidden={mobilePageIndex !== 2}>
                            {renderLyricsContent(true)}
                        </section>
                    </div>
                </div>
            ) : (
                <div className={styles.content}>
                    <section className={styles.player} aria-label={t('Đang phát')}>
                        <div className={styles.discStage}>
                            <div
                                ref={ringRef}
                                className={styles.progressDial}
                                role="slider"
                                tabIndex={0}
                                aria-label={t('Tiến trình bài hát')}
                                aria-valuemin={0}
                                aria-valuemax={maxDuration}
                                aria-valuenow={Math.floor(Number(currentTime) || 0)}
                                aria-valuetext={`${formatTime(currentTime)} / ${formatTime(duration)}`}
                                onKeyDown={handleRingKeyDown}
                                onPointerDown={startRingDrag}
                                onPointerMove={handleRingPointerMove}
                                onPointerUp={finishRingDrag}
                                onPointerCancel={finishRingDrag}
                                onLostPointerCapture={finishRingDrag}
                            >
                                <svg className={styles.progressSvg} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`} aria-hidden="true">
                                    <path className={styles.progressTrack} d={RING_PATH} />
                                    <path ref={ringProgressRef} className={styles.progressValue} d={RING_PATH} style={{ strokeDasharray: RING_CIRCUMFERENCE, strokeDashoffset: dashOffset }} />
                                    <circle ref={ringThumbRef} className={styles.progressThumb} cx={thumbX} cy={thumbY} r="6.5" />
                                </svg>
                                <span
                                    ref={ringElapsedRef}
                                    className={`${styles.arcTime} ${styles.elapsedTime}`}
                                    style={{ left: `${RING_START.x / RING_SIZE * 100}%`, top: `${RING_START.y / RING_SIZE * 100}%` }}
                                >{formatTime(currentTime)}</span>
                                <span
                                    className={`${styles.arcTime} ${styles.durationTime}`}
                                    style={{ left: `${RING_END.x / RING_SIZE * 100}%`, top: `${RING_END.y / RING_SIZE * 100}%` }}
                                >{formatTime(duration)}</span>
                                <div className={`${styles.record} ${isPlaying ? styles.recordPlaying : ''}`}>
                                    <span className={styles.recordArtwork}>
                                        <SongCover key={`cover-current-${trackTransitionKey}`} src={coverTransition.current} alt={currentSong.title || ''} iconSize={64} imageClassName={styles.recordCover} placeholderClassName={styles.recordCover} />
                                        {coverTransition.next && <SongCover
                                            key={`cover-next-${trackTransitionKey}`}
                                            src={coverTransition.next}
                                            alt={currentSong.title || ''}
                                            iconSize={64}
                                            imageClassName={`${styles.recordCover} ${styles.recordCoverIncoming} ${coverTransition.active ? styles.recordCoverVisible : ''}`}
                                            placeholderClassName={`${styles.recordCover} ${styles.recordCoverIncoming} ${coverTransition.active ? styles.recordCoverVisible : ''}`}
                                        />}
                                    </span>
                                    <span className={styles.recordGrooves} aria-hidden="true" />
                                    <span className={styles.recordCenter} aria-hidden="true" />
                                </div>
                            </div>
                        </div>

                    </section>
                    <div className={styles.layoutDivider} aria-hidden="true" />

                    <section className={styles.sidePanel} aria-label={activePanel === 'queue' ? t('Danh sách phát') : t('Lời bài hát')}>
                        <nav className={styles.panelHeader} role="tablist" aria-label={t('Thông tin bài hát')}>
                            <button type="button" role="tab" aria-selected={activePanel === 'queue'} className={`${styles.panelTab} ${activePanel === 'queue' ? styles.panelTabActive : ''}`} onClick={() => setActivePanel('queue')}>{t('Danh sách phát')}</button>
                            <span className={styles.tabSeparator} aria-hidden="true">|</span>
                            <button type="button" role="tab" aria-selected={activePanel === 'lyrics'} className={`${styles.panelTab} ${activePanel === 'lyrics' ? styles.panelTabActive : ''}`} onClick={() => setActivePanel('lyrics')}>{t('Lời bài hát')}</button>
                        </nav>
                        {activePanel === 'queue' ? renderQueueContent(false) : renderLyricsContent(false)}
                    </section>
                </div>
            )}
        </main>
    );
};

export default PlayerPage;
