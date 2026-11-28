import React from 'react';
import styles from './MobileLibraryScreen.module.css';

const MobileLibraryScreen = ({ isOpen, onHidden, children }) => {
    const handleTransitionEnd = event => {
        if (event.target === event.currentTarget && event.propertyName === 'transform' && !isOpen) {
            onHidden?.();
        }
    };

    return (
        <section
            className={`${styles.screen} ${isOpen ? styles.open : ''}`}
            aria-label="Thư viện"
            aria-hidden={!isOpen}
            onTransitionEnd={handleTransitionEnd}
        >
            {children}
        </section>
    );
};

export default MobileLibraryScreen;
