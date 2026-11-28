import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./Toast.module.css";
import { CheckCircle2, XCircle, Info } from "lucide-react";
import { usePreferences } from '../../../context/PreferencesContext';
import LiquidGlassSurface from '../../Home_Component/BottomBar/LiquidGlassSurface';

const Toast = ({ toast, onClose }) => {
    const { t } = usePreferences();
    const toastRef = useRef(null);
    const messageRef = useRef(null);
    const [toastWidth, setToastWidth] = useState(240);

    useEffect(() => {
        if (!toast) return undefined;
        const timeoutId = setTimeout(onClose, 2500);
        return () => clearTimeout(timeoutId);
    }, [toast, onClose]);

    useLayoutEffect(() => {
        if (!toast) return undefined;
        const measureToast = () => {
            const toastElement = toastRef.current;
            const messageElement = messageRef.current;
            if (!toastElement || !messageElement) return;

            const styles = getComputedStyle(toastElement);
            const horizontalPadding = parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight);
            const gap = parseFloat(styles.columnGap || styles.gap) || 0;
            const iconWidth = toastElement.querySelector('svg')?.getBoundingClientRect().width || 24;
            const naturalWidth = Math.ceil(messageElement.scrollWidth + iconWidth + gap + horizontalPadding);
            setToastWidth(Math.min(720, Math.max(152, Math.min(window.innerWidth - 24, naturalWidth))));
        };

        measureToast();
        window.addEventListener('resize', measureToast);
        return () => window.removeEventListener('resize', measureToast);
    }, [toast?.id]);

    if (!toast) return null;

    const Icon = toast.type === "error" ? XCircle : toast.type === "info" ? Info : CheckCircle2;
    const message = t(toast.message);

    return (
        <LiquidGlassSurface className={styles.glassHost} style={{ width: `${toastWidth}px` }}>
            <div ref={toastRef} className={`${styles.toast} ${styles[toast.type || "success"]}`} role="status" aria-live="polite">
                <Icon className={styles.icon} size={24} strokeWidth={2.2} />
                <span ref={messageRef}>{message}</span>
            </div>
        </LiquidGlassSurface>
    );
};

export default Toast;
