import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { usePreferences } from '../../../context/PreferencesContext';
import styles from './MobileBackButton.module.css';

const MobileBackButton = ({ onClick, floating = false, className = '' }) => {
    const { t } = usePreferences();
    return <button type="button" className={`${styles.button} liquid-glass ${floating ? styles.floating : ''} ${className}`.trim()} onClick={onClick} aria-label={t('Quay lại')} title={t('Quay lại')}>
        <ArrowLeft size={21} aria-hidden="true" />
    </button>;
};

export default MobileBackButton;
