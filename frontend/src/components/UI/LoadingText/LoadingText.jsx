import React from 'react';
import styles from './LoadingText.module.css';

const LoadingText = () => {
    return (
        <div className={styles.loadingWrapper}>
            <div className={styles.dotWave}>
                <div className={styles.dot}></div>
                <div className={styles.dot}></div>
                <div className={styles.dot}></div>
                <div className={styles.dot}></div>
            </div>
        </div>
    );
};

export default LoadingText;