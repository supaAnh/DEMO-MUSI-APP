import React from 'react';
import styles from './VerificationScreen.module.css';
import logoImg from '../../../assets/logo/logo-MUSI.svg';

const VerificationScreen = ({ message, exiting = false }) => (
    <main className={styles.screen} data-phase={exiting ? 'exit' : 'enter'} role="status" aria-live="polite" aria-busy="true">
        <section className={styles.content}>
            <div className={styles.brandRow}>
                <img src={logoImg} alt="MUSI" className={styles.brandMark} />
            </div>

            <h1>{message}</h1>
            <div className={styles.progressTrack} role="progressbar" aria-label="Đang xác thực" aria-valuetext="Đang xử lý">
                <span />
            </div>
        </section>
    </main>
);

export default VerificationScreen;
