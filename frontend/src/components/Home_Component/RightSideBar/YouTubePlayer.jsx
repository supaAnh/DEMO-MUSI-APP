import React, { useEffect, useRef } from 'react';
import styles from './YouTubePlayer.module.css';

let youtubeApiPromise;
const loadYouTubeApi = () => {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (!youtubeApiPromise) {
        youtubeApiPromise = new Promise((resolve, reject) => {
            const previousReady = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = () => {
                previousReady?.();
                resolve(window.YT);
            };
            const existing = document.querySelector('script[data-musirist-youtube-api="true"]');
            if (!existing) {
                const script = document.createElement('script');
                script.src = 'https://www.youtube.com/iframe_api';
                script.async = true;
                script.dataset.musiristYoutubeApi = 'true';
                script.onerror = () => reject(new Error('YouTube Player API failed to load'));
                document.head.appendChild(script);
            }
            window.setTimeout(() => reject(new Error('YouTube Player API timed out')), 15000);
        }).catch(error => {
            youtubeApiPromise = null;
            throw error;
        });
    }
    return youtubeApiPromise;
};

const YouTubePlayer = ({ song, playerRef, isPlaying, onPlayingChange, onEnded, onDuration, onError, onReady, volume = 100 }) => {
    const mountRef = useRef(null);
    const instanceRef = useRef(null);
    const loadedVideoIdRef = useRef(song.videoId);
    const latestSongRef = useRef(song);
    const desiredPlayingRef = useRef(isPlaying);
    const playerReadyRef = useRef(false);
    latestSongRef.current = song;
    desiredPlayingRef.current = isPlaying;
    const callbacksRef = useRef({ onPlayingChange, onEnded, onDuration, onError, onReady });
    callbacksRef.current = { onPlayingChange, onEnded, onDuration, onError, onReady };

    useEffect(() => {
        let disposed = false;
        loadYouTubeApi().then(YT => {
            if (disposed || !mountRef.current || instanceRef.current) return;
            const startVideoId = latestSongRef.current.videoId;
            loadedVideoIdRef.current = startVideoId;
            instanceRef.current = new YT.Player(mountRef.current, {
                width: '100%', height: '260', videoId: startVideoId,
                playerVars: { autoplay: 1, playsinline: 1, rel: 0, enablejsapi: 1, origin: window.location.origin },
                events: {
                    onReady: event => {
                        if (disposed) return;
                        playerReadyRef.current = true;
                        playerRef.current = event.target;
                        event.target.setVolume(volume);
                        const latestVideoId = latestSongRef.current.videoId;
                        if (latestVideoId && latestVideoId !== loadedVideoIdRef.current) {
                            loadedVideoIdRef.current = latestVideoId;
                            event.target.loadVideoById(latestVideoId);
                        }
                        if (desiredPlayingRef.current) event.target.playVideo();
                        else event.target.pauseVideo();
                        callbacksRef.current.onDuration?.(event.target.getDuration() || 0);
                        callbacksRef.current.onReady?.();
                    },
                    onStateChange: event => {
                        if (disposed) return;
                        const state = event.data;
                        if (state === YT.PlayerState.PLAYING) callbacksRef.current.onPlayingChange?.(true);
                        // Ignore a delayed PAUSED event from the previous video while the next one is loading.
                        if (state === YT.PlayerState.PAUSED && !desiredPlayingRef.current) callbacksRef.current.onPlayingChange?.(false);
                        if (state === YT.PlayerState.ENDED) {
                            const endedVideoId = event.target.getVideoData?.().video_id;
                            if (endedVideoId && endedVideoId !== latestSongRef.current.videoId) return;
                            callbacksRef.current.onPlayingChange?.(false);
                            callbacksRef.current.onEnded?.();
                        }
                        if (state === YT.PlayerState.CUED || state === YT.PlayerState.PLAYING) callbacksRef.current.onDuration?.(event.target.getDuration() || 0);
                    },
                    onError: event => { if (!disposed) callbacksRef.current.onError?.(event.data); }
                }
            });
        }).catch(() => { if (!disposed) callbacksRef.current.onError?.('player_api_unavailable'); });

        return () => {
            disposed = true;
            const player = instanceRef.current;
            playerReadyRef.current = false;
            // destroy() stops playback and removes the iframe. Calling stop or
            // pause during React cleanup can target an iframe that has already
            // been detached, which makes the IFrame API emit a warning.
            if (playerRef.current === player) playerRef.current = null;
            try { player?.destroy?.(); }
            catch { /* The iframe may already be detached. */ }
            instanceRef.current = null;
        };
    }, []);

    useEffect(() => {
        const player = instanceRef.current;
        if (!playerReadyRef.current || !player || !song.videoId || song.videoId === loadedVideoIdRef.current) return;
        loadedVideoIdRef.current = song.videoId;
        player.pauseVideo();
        player.loadVideoById(song.videoId);
    }, [song.videoId]);

    useEffect(() => {
        const player = instanceRef.current;
        if (!playerReadyRef.current || !player || !playerRef.current) return;
        if (isPlaying) player.playVideo();
        else player.pauseVideo();
    }, [isPlaying, song.videoId]);

    useEffect(() => {
        if (playerReadyRef.current) playerRef.current?.setVolume?.(Number(volume));
    }, [volume, playerRef]);

    return <div className={styles.playerFrame} aria-label={`YouTube player: ${song.title}`}><div ref={mountRef} /></div>;
};

export default YouTubePlayer;
