import React from "react";
import styles from "./UploadProgress.module.css";

const UploadProgress = ({ progress = 0 }) => {
    return (
        <div className={styles['progress-container']}>
            <div className={styles['progress-bar']} style={{ width: `${progress}%` }}></div>
            <span className={styles['progress-text']}>{progress}%</span>
        </div>
    );
};

export default UploadProgress;
