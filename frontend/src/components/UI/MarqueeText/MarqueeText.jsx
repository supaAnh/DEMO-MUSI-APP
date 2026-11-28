import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import styles from "./MarqueeText.module.css";
import Tooltip from "../Tooltip/Tooltip";

const MarqueeText = ({ children, className = "", title, autoPlay = false, tooltipPlacement = "bottom" }) => {
    const viewportRef = useRef(null);
    const textRef = useRef(null);
    const [overflowDistance, setOverflowDistance] = useState(0);

    const measure = useCallback(() => {
        const viewport = viewportRef.current;
        const text = textRef.current;
        if (!viewport || !text) return;

        setOverflowDistance(Math.max(0, text.scrollWidth - viewport.clientWidth));
    }, []);

    useLayoutEffect(() => {
        measure();
        window.addEventListener("resize", measure);
        return () => window.removeEventListener("resize", measure);
    }, [measure, children]);

    const isOverflowing = overflowDistance > 1;

    const text = (
        <span
            ref={viewportRef}
            className={`${styles.viewport} ${className}`}
            onMouseEnter={measure}
        >
            <span
                ref={textRef}
                className={`${styles.text} ${isOverflowing ? styles.marquee : ""} ${isOverflowing && autoPlay ? styles.autoMarquee : ""}`}
                style={{ "--marquee-distance": `${overflowDistance}px` }}
            >
                {children}
            </span>
        </span>
    );

    return title
        ? <Tooltip text={title} wrapperClassName={styles.tooltipWrapper} placement={tooltipPlacement}>{text}</Tooltip>
        : text;
};

export default MarqueeText;
