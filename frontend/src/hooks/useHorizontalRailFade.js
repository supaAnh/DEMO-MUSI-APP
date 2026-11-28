import { useEffect } from 'react';

/** Fade the trailing edge only while more rail content can be scrolled into view. */
export const useHorizontalRailFade = (railRef, contentVersion) => {
    useEffect(() => {
        const rail = railRef.current;
        if (!rail) return undefined;

        let frame;
        const update = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                rail.dataset.hasNext = String(rail.scrollWidth - rail.clientWidth - rail.scrollLeft > 2);
            });
        };

        update();
        const resizeObserver = new ResizeObserver(update);
        resizeObserver.observe(rail);
        const mutationObserver = new MutationObserver(update);
        mutationObserver.observe(rail, { childList: true });
        rail.addEventListener('scroll', update, { passive: true });

        return () => {
            cancelAnimationFrame(frame);
            resizeObserver.disconnect();
            mutationObserver.disconnect();
            rail.removeEventListener('scroll', update);
        };
    }, [railRef, contentVersion]);
};
