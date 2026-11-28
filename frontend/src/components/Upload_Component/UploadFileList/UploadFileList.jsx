import React from "react";
import styles from "./UploadFileList.module.css";
import { Music, X } from "lucide-react";
import Tooltip from "../../UI/Tooltip/Tooltip";

const UploadFileList = ({ files, onRemoveFile }) => {
    if (!files || files.length === 0) return null;

    return (
        <div className={`${styles['file-list']} ${files.length > 2 ? styles['scrollable'] : ''}`}>
            {files.map((file, index) => (
                <div key={index} className={styles['file-item']}>
                    <Music size={18} className={styles['file-icon']} />
                    <span className={styles['file-name']}>{file.name}</span>
                    <Tooltip text="Xóa file này">
                    <button
                        type="button"
                        className={styles['btn-remove']}
                        onClick={() => onRemoveFile(index)}
                        aria-label="Xóa file này"
                    >
                        <X size={16} />
                    </button>
                    </Tooltip>
                </div>
            ))}
        </div>
    );
};

export default UploadFileList;
