import React, { useEffect, useRef, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { getAdminOverview } from '../../../api/admin';
import { getFollowingArtists } from '../../../api/artist';
import { getExploreContent } from '../../../api/explore';
import { getListeningHistory, getPlaybackState } from '../../../api/listening';
import { getLikedSongIdsApi } from '../../../api/song';
import { getCachedVerifiedSession, verifyToken } from '../../../pages/Auth/handleAuth';
import VerificationScreen from '../VerificationScreen/VerificationScreen';
import styles from './ApplicationGate.module.css';

const MINIMUM_DISPLAY_MS = 2000;
const EXIT_TRANSITION_MS = 320;

const createHomeBootstrapPromise = () => Promise.allSettled([
    getPlaybackState(),
    getLikedSongIdsApi({ throwOnError: true }),
    getExploreContent(),
    getFollowingArtists(),
    getListeningHistory(),
]).then(([playback, liked, explore, artists, history]) => ({
    playbackState: playback.status === 'fulfilled' ? playback.value : null,
    playbackError: playback.status === 'rejected' ? playback.reason : null,
    likedSongIds: liked.status === 'fulfilled' ? liked.value : null,
    likedSongsError: liked.status === 'rejected' ? liked.reason : null,
    exploreContent: explore.status === 'fulfilled' ? explore.value : null,
    exploreContentError: explore.status === 'rejected' ? explore.reason : null,
    followingArtists: artists.status === 'fulfilled' ? artists.value : null,
    followingArtistsError: artists.status === 'rejected' ? artists.reason : null,
    listeningHistory: history.status === 'fulfilled' ? history.value : null,
    listeningHistoryError: history.status === 'rejected' ? history.reason : null,
}));

const runGateCheck = async checkKey => {
    let data;
    try {
        data = await verifyToken();
    } catch {
        return { status: 'unauthenticated', authResult: null };
    }

    if (checkKey === 'admin') {
        void import('../../../pages/Admin/AdminPage').catch(() => {});
        try {
            await getAdminOverview();
            return { status: 'authenticated', authResult: { ...data, adminAccess: 'allowed' } };
        } catch (error) {
            if (error.response?.status === 401) return { status: 'unauthenticated', authResult: null };
            void import('../../../pages/Home/Home').catch(() => {});
            const homeBootstrapPromise = createHomeBootstrapPromise();
            return { status: 'redirect-home', authResult: { ...data, adminAccess: 'denied', homeBootstrapPromise } };
        }
    }

    // Start the first Home/Discovery requests as soon as authentication succeeds.
    // The pages consume these same results after the transition, so the calls are not repeated.
    void import('../../../pages/Home/Home').catch(() => {});
    const homeBootstrapPromise = createHomeBootstrapPromise();
    return { status: 'authenticated', authResult: { ...data, homeBootstrapPromise } };
};

const ApplicationGate = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const isPublicAuthPage = location.pathname === '/login';
    const checkKey = location.pathname.startsWith('/dashboard') ? 'admin' : 'user';
    const cachedSession = checkKey === 'user' ? getCachedVerifiedSession() : null;
    const checkCacheRef = useRef(new Map());
    const navigateRef = useRef(navigate);
    navigateRef.current = navigate;
    const [gate, setGate] = useState(null);
    const currentGate = gate?.key === checkKey ? gate : null;
    const gateStatus = currentGate?.status === 'unauthenticated' && cachedSession
        ? 'authenticated'
        : currentGate?.status;
    const status = isPublicAuthPage ? 'public' : (gateStatus || (cachedSession ? 'authenticated' : 'checking'));

    useEffect(() => {
        if (isPublicAuthPage) return undefined;

        const verifiedSession = checkKey === 'user' ? getCachedVerifiedSession() : null;
        if (verifiedSession) {
            void import('../../../pages/Home/Home').catch(() => {});
            setGate({
                key: checkKey,
                status: 'authenticated',
                authResult: verifiedSession,
            });
            return undefined;
        }

        let active = true;
        let minimumTimer;
        let transitionTimer;
        const startedAt = performance.now();
        let checkPromise = checkCacheRef.current.get(checkKey);
        if (!checkPromise) {
            checkPromise = runGateCheck(checkKey);
            checkCacheRef.current.set(checkKey, checkPromise);
        }

        checkPromise.then(result => {
            const remaining = Math.max(0, MINIMUM_DISPLAY_MS - (performance.now() - startedAt));
            minimumTimer = window.setTimeout(() => {
                if (!active) return;
                setGate({ key: checkKey, status: 'exiting', authResult: result.authResult, resultStatus: result.status });
                transitionTimer = window.setTimeout(() => {
                    if (!active) return;
                    if (result.status === 'redirect-home') {
                        setGate({ key: 'user', status: 'authenticated', authResult: result.authResult });
                        navigateRef.current('/', { replace: true });
                        return;
                    }
                    setGate({ key: checkKey, status: result.status, authResult: result.authResult });
                }, EXIT_TRANSITION_MS);
            }, remaining);
        }).catch(() => {
            const remaining = Math.max(0, MINIMUM_DISPLAY_MS - (performance.now() - startedAt));
            minimumTimer = window.setTimeout(() => {
                if (!active) return;
                setGate({ key: checkKey, status: 'exiting', authResult: null, resultStatus: 'unauthenticated' });
                transitionTimer = window.setTimeout(() => {
                    if (active) setGate({ key: checkKey, status: 'unauthenticated', authResult: null });
                }, EXIT_TRANSITION_MS);
            }, remaining);
        }).finally(() => {
            if (checkCacheRef.current.get(checkKey) === checkPromise) {
                checkCacheRef.current.delete(checkKey);
            }
        });

        return () => {
            active = false;
            window.clearTimeout(minimumTimer);
            window.clearTimeout(transitionTimer);
        };
    }, [checkKey, isPublicAuthPage]);

    if (status === 'public') return <Outlet />;
    if (status === 'checking') return <VerificationScreen message="Đang kiểm tra tài khoản..." />;
    if (status === 'unauthenticated') return <Navigate to="/login" replace />;

    const routeContent = (
        <div className={status === 'exiting' ? styles.routeReveal : undefined}>
            <Outlet context={currentGate?.authResult || (cachedSession ? { ...cachedSession } : undefined)} />
        </div>
    );

    if (status === 'exiting' && currentGate?.resultStatus !== 'authenticated') {
        return <VerificationScreen message="Đang kiểm tra tài khoản..." exiting />;
    }

    if (status === 'exiting') {
        return <>{routeContent}<VerificationScreen message="Đang kiểm tra tài khoản..." exiting /></>;
    }

    if (currentGate?.status === 'authenticated') return routeContent;
    return <VerificationScreen message="Đang kiểm tra tài khoản..." />;
};

export default ApplicationGate;
