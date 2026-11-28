import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./Tooltip.module.css";
import { usePreferences } from '../../../context/PreferencesContext';

const Tooltip = ({ text, children, wrapperClassName = "", placement = "bottom", wrapperStyle }) => {
    const { t } = usePreferences();
    const [isVisible, setIsVisible] = useState(false);
    const [position, setPosition] = useState(null);
    const wrapperRef = useRef(null);
    const tooltipRef = useRef(null);
    const showTimerRef = useRef(null);

    const scheduleShow = () => {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = window.setTimeout(() => setIsVisible(true), 1000);
    };

    const hideTooltip = () => {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
        setIsVisible(false);
    };

    useEffect(() => () => window.clearTimeout(showTimerRef.current), []);

    useLayoutEffect(() => {
        if (!isVisible) return undefined;

        const updatePosition = () => {
            const anchor = wrapperRef.current?.getBoundingClientRect();
            const tooltip = tooltipRef.current?.getBoundingClientRect();
            if (!anchor || !tooltip) return;

            const edgePadding = 12;
            const halfWidth = tooltip.width / 2;
            const left = Math.min(
                Math.max(anchor.left + anchor.width / 2, edgePadding + halfWidth),
                window.innerWidth - edgePadding - halfWidth
            );
            let resolvedPlacement = placement;
            if (placement === 'bottom' && window.innerHeight - anchor.bottom < tooltip.height + 14 && anchor.top > tooltip.height + 14) {
                resolvedPlacement = 'top';
            } else if (placement === 'top' && anchor.top < tooltip.height + 14 && window.innerHeight - anchor.bottom > tooltip.height + 14) {
                resolvedPlacement = 'bottom';
            }

            const top = resolvedPlacement === 'top'
                ? anchor.top - tooltip.height - 9
                : anchor.bottom + 9;
            setPosition({ left, top, placement: resolvedPlacement });
        };

        updatePosition();
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);
        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
        };
    }, [isVisible, placement, text]);

    if (!text) return children;

    return (
        <span
            ref={wrapperRef}
            className={`${styles['tooltip-wrapper']} ${wrapperClassName}`}
            data-placement={placement}
            style={wrapperStyle}
            onPointerEnter={scheduleShow}
            onPointerLeave={hideTooltip}
            onFocusCapture={scheduleShow}
            onBlurCapture={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) hideTooltip();
            }}
        >
            {children}
            {isVisible && typeof document !== 'undefined' && createPortal(
                <span
                    ref={tooltipRef}
                    className={`${styles['tooltip-text']} ${styles['tooltip-visible']} liquid-glass-panel`}
                    role="tooltip"
                    data-placement={position?.placement || placement}
                    style={position ? { left: position.left, top: position.top } : undefined}
                >
                    {t(text)}
                </span>,
                document.body
            )}
        </span>
    );
};

export default Tooltip;
