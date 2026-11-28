import { useEffect, useRef, useState } from 'react';

const MINIMUM_DISPLAY_MS = 2000;
const EXIT_TRANSITION_MS = 280;

const useVerificationTransition = check => {
    const checkRef = useRef(check);
    checkRef.current = check;
    const [status, setStatus] = useState('checking');

    useEffect(() => {
        let active = true;
        let minimumTimer;
        let exitTimer;
        const startedAt = performance.now();

        const finishCheck = result => {
            const remaining = Math.max(0, MINIMUM_DISPLAY_MS - (performance.now() - startedAt));
            minimumTimer = window.setTimeout(() => {
                if (!active) return;
                setStatus('exiting');
                exitTimer = window.setTimeout(() => {
                    if (active) setStatus(result);
                }, EXIT_TRANSITION_MS);
            }, remaining);
        };

        Promise.resolve()
            .then(() => checkRef.current())
            .then(finishCheck, () => finishCheck('denied'));

        return () => {
            active = false;
            window.clearTimeout(minimumTimer);
            window.clearTimeout(exitTimer);
        };
    }, []);

    return status;
};

export default useVerificationTransition;
