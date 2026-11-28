import React, { useState, useRef, useEffect } from "react";
import { flushSync } from "react-dom";
import styles from "./NextUpSong.module.css";
import { GripVertical } from "lucide-react";
import MarqueeText from "../MarqueeText/MarqueeText";
import SongCover from "../SongCover/SongCover";
import QueueSongActions from "./QueueSongActions";
import { animateQueueRowsToNewPositions, captureQueuePositions, findScrollableAncestor, freezeQueueRows } from "../../../utils/queueReorderAnimation";

const NextUpSong = ({ songs = [], onPlaySong, onReorder, onRemoveSong, onToggleLike, likedSongIds = [], activeQueueIndex = -1, userId, onActionComplete }) => {
    const [localSongs, setLocalSongs] = useState(songs);
    const [draggableIndex, setDraggableIndex] = useState(null);
    const [settling, setSettling] = useState(false);

    const localSongsRef = useRef(songs);
    const dragItem = useRef(null);
    const targetIndex = useRef(null);
    const itemRefs = useRef([]);
    const hasDragged = useRef(false);
    const pointerStart = useRef(null);
    const pendingPointerY = useRef(null);
    const moveFrame = useRef(null);
    const grabOffset = useRef(0);
    const dragRows = useRef([]);
    const settleTimer = useRef(null);
    const scrollParent = useRef(null);
    const scrollStart = useRef(0);

    useEffect(() => {
        setLocalSongs(songs);
        localSongsRef.current = songs;
    }, [songs]);

    useEffect(() => () => {
        if (settleTimer.current) window.clearTimeout(settleTimer.current);
        if (moveFrame.current !== null) cancelAnimationFrame(moveFrame.current);
    }, []);

    useEffect(() => {
        if (activeQueueIndex !== -1) {
            requestAnimationFrame(() => {
                itemRefs.current[activeQueueIndex]?.scrollIntoView({ behavior: "smooth", block: "start" });
            });
        }
    }, [activeQueueIndex, localSongs]);

    // Keep the source order stable while dragging. Only move the dragged row and
    // make room in the list; commit the actual array change when the pointer lifts.
    const updateDraggedPosition = () => {
        moveFrame.current = null;
        const from = dragItem.current;
        const pointerY = pendingPointerY.current;
        if (from === null || pointerY === null) return;
        const scrollDelta = (scrollParent.current?.scrollTop ?? 0) - scrollStart.current;
        const deltaY = pointerY - pointerStart.current + scrollDelta;
        if (!hasDragged.current && Math.abs(deltaY) < 5) return;
        hasDragged.current = true;
        const draggedRow = itemRefs.current[from];
        if (!draggedRow) return;
        draggedRow.style.transform = `translate3d(0, ${deltaY}px, 0)`;

        const draggedCenter = pointerY - grabOffset.current + draggedRow.offsetHeight / 2;
        const rows = dragRows.current;
        let nextIndex = 0;
        const previousIndex = targetIndex.current ?? from;
        const crossingBuffer = 7;
        rows.forEach(({ index, center }) => {
            if (index === from) return;
            const currentCenter = center - scrollDelta;
            const crossed = previousIndex > from
                ? draggedCenter > currentCenter + crossingBuffer
                : previousIndex < from
                    ? draggedCenter > currentCenter - crossingBuffer
                    : draggedCenter > currentCenter + crossingBuffer;
            if (crossed) nextIndex += 1;
        });
        nextIndex = Math.max(0, Math.min(rows.length - 1, nextIndex));
        if (nextIndex === previousIndex) return;
        targetIndex.current = nextIndex;

        rows.forEach(({ index, node }) => {
            if (!node || index === from) return;
            const shift = from < nextIndex && index > from && index <= nextIndex
                ? -draggedRow.offsetHeight
                : from > nextIndex && index >= nextIndex && index < from
                    ? draggedRow.offsetHeight
                    : 0;
            const nextTransform = shift ? `translate3d(0, ${shift}px, 0)` : "";
            if (node.style.transform !== nextTransform) node.style.transform = nextTransform;
        });
    };

    const handlePointerMove = (e) => {
        if (dragItem.current === null) return;
        if (!hasDragged.current && Math.abs(e.clientY - pointerStart.current) < 5) return;
        e.preventDefault();
        pendingPointerY.current = e.clientY;
        if (moveFrame.current === null) moveFrame.current = requestAnimationFrame(updateDraggedPosition);
    };

    const handleDragScroll = () => {
        if (dragItem.current === null || moveFrame.current !== null) return;
        moveFrame.current = requestAnimationFrame(updateDraggedPosition);
    };

    const handlePointerUp = (e) => {
        if (dragItem.current !== null && e?.clientY != null && hasDragged.current) {
            pendingPointerY.current = e.clientY;
            if (moveFrame.current !== null) cancelAnimationFrame(moveFrame.current);
            moveFrame.current = null;
            updateDraggedPosition();
        }
        if (dragItem.current !== null && hasDragged.current) {
            const next = [...localSongsRef.current];
            const [moved] = next.splice(dragItem.current, 1);
            const destination = targetIndex.current ?? dragItem.current;
            if (destination !== dragItem.current) {
                next.splice(destination, 0, moved);
            }
            const previousPositions = captureQueuePositions(itemRefs.current);
            freezeQueueRows(itemRefs.current);
            flushSync(() => {
                localSongsRef.current = next;
                if (destination !== dragItem.current) {
                    setLocalSongs(next);
                    onReorder?.(next);
                }
                setSettling(true);
                setDraggableIndex(null);
            });
            animateQueueRowsToNewPositions(itemRefs.current, previousPositions);
            settleTimer.current = window.setTimeout(() => setSettling(false), 210);
        }
        dragItem.current = null;
        if (!hasDragged.current) {
            itemRefs.current.forEach(node => {
                if (node) node.style.transform = "";
            });
        }
        dragRows.current = [];
        targetIndex.current = null;
        pointerStart.current = null;
        pendingPointerY.current = null;
        if (moveFrame.current !== null) cancelAnimationFrame(moveFrame.current);
        moveFrame.current = null;
        setDraggableIndex(null);
        hasDragged.current = false;
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);
        window.removeEventListener('scroll', handleDragScroll, true);
        scrollParent.current = null;
    };

    const handleDragStart = (e, index) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        dragItem.current = index;
        targetIndex.current = index;
        pointerStart.current = e.clientY;
        pendingPointerY.current = e.clientY;
        const row = e.currentTarget.closest('li');
        scrollParent.current = findScrollableAncestor(row);
        scrollStart.current = scrollParent.current?.scrollTop ?? 0;
        grabOffset.current = e.clientY - row.getBoundingClientRect().top;
        dragRows.current = itemRefs.current.map((node, rowIndex) => {
            const rect = node?.getBoundingClientRect();
            return node && rect ? { node, index: rowIndex, center: rect.top + rect.height / 2 } : null;
        }).filter(Boolean);
        hasDragged.current = false;
        setDraggableIndex(index);
        e.currentTarget.setPointerCapture?.(e.pointerId);
        window.addEventListener('pointermove', handlePointerMove, { passive: false });
        window.addEventListener('pointerup', handlePointerUp, { once: true });
        window.addEventListener('pointercancel', handlePointerUp, { once: true });
        window.addEventListener('scroll', handleDragScroll, true);
    };

    const handleItemClick = (song, index) => {
        itemRefs.current[index]?.scrollIntoView({ behavior: "smooth", block: "start" });
        if (onPlaySong) onPlaySong(song, 'queue', localSongs, index);
    };

    if (!localSongs || localSongs.length === 0) {
        return (
            <div className={styles['queue-container']}>
                <p style={{ color: '#888', fontSize: '13px', textAlign: 'center', padding: '16px' }}>
                    Không có bài hát tiếp theo trong danh sách chờ
                </p>
            </div>
        );
    }

    return (
        <div className={styles['queue-container']}>
            <ul className={`${styles['song-list']} ${draggableIndex !== null || settling ? styles.reordering : ''}`}>
                {localSongs.map((song, index) => {
                    const isLiked = likedSongIds.some(id => String(id) === String(song.id));
                    const isCurrentSong = index === activeQueueIndex;
                    const coverUrl = song.coverImg || song.cover;
                    return (
                        <li
                            key={song.queueEntryId || `${song.id}-${index}`}
                            data-reorder-key={song.queueEntryId || `${song.id}-${index}`}
                            data-song-id={song.id || String(index)}
                            data-index={index}
                            aria-current={isCurrentSong ? 'true' : undefined}
                            ref={(node) => { itemRefs.current[index] = node; }}
                            className={`${styles['song-item']} ${isCurrentSong ? styles['current-song'] : ''} ${draggableIndex === index ? styles['dragging'] : ''}`}
                            onClick={() => { if (!hasDragged.current) handleItemClick(song, index); hasDragged.current = false; }}
                        >
                            <div
                                className={styles['drag-handle']}
                                onPointerDown={(e) => handleDragStart(e, index)}
                                onClick={e => e.stopPropagation()}
                                aria-label="Drag to reorder"
                            >
                                <GripVertical size={18} color="#b3b3b3" />
                            </div>

                            <span className={styles['cover-frame']}>
                                <SongCover src={coverUrl} alt={song.title} iconSize={19} />
                            </span>

                            <div className={styles['song-info']}>
                                <MarqueeText className={styles['song-title']}>{song.title}</MarqueeText>
                                <p className={styles['song-artist']}>{song.artist || 'Chưa rõ nghệ sĩ'}</p>
                            </div>

                            <div className={styles['action-area']}>
                                <QueueSongActions song={song} onRemoveSong={onRemoveSong} onToggleLike={onToggleLike} isLiked={isLiked} userId={userId} onActionComplete={onActionComplete} />
                            </div>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};

export default NextUpSong;
