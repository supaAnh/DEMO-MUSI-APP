import { lazy, Suspense, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./ButtonUpload.module.css";
import { Upload, X } from "lucide-react";
import Tooltip from "../../UI/Tooltip/Tooltip";
import ButtonHome from "../../UI/ButtonHome/ButtonHome";

const PageUpload = lazy(() => import("../PageUpload/PageUpload"));

const ButtonUpload = ({ className = '', isOpen: controlledOpen, onOpenChange, onUploadComplete }) => {
    const [internalOpen, setInternalOpen] = useState(false);
    const isControlled = typeof controlledOpen === 'boolean';
    const isOpen = isControlled ? controlledOpen : internalOpen;
    const setOpen = nextOpen => {
        if (!isControlled) setInternalOpen(nextOpen);
        onOpenChange?.(nextOpen);
    };

    return (
        <>
            <Tooltip text="Upload">
                <ButtonHome
                    className={`${styles['btn-upload']} ${className}`.trim()}
                    icon={<Upload className={styles['icon-house']} />}
                    onClick={() => setOpen(true)}
                >
                    {'Upload'}
                </ButtonHome>
            </Tooltip>

            {isOpen && createPortal(
                <div className={styles['modal-overlay']} onMouseDown={() => setOpen(false)}>
                    <section className={`${styles['modal-content']} liquid-glass-panel`} role="dialog" aria-modal="true" aria-label="Upload" onMouseDown={event => event.stopPropagation()}>
                        <button type="button" className={styles['btn-close']} onClick={() => setOpen(false)} aria-label="Đóng">
                            <X size={24} />
                        </button>
                        <Suspense fallback={<div className={styles['upload-loading']} role="status">Đang tải biểu mẫu...</div>}>
                            <PageUpload onClose={() => setOpen(false)} onUploadComplete={onUploadComplete} />
                        </Suspense>
                    </section>
                </div>, document.body
            )}
        </>
    );
};

export default ButtonUpload;
