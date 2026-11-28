import React from "react";
import styles from "./ButtonCenter.module.css";

const ButtonCenter = ({children, variant = 'primary', type = 'button', icon, iconRight, onClick, className =''}) => {
    return(
        <button 
            type={type}
            className={`${styles.btn} ${styles[`btn-${variant}`]} ${className}`}
            onClick={onClick}
        >
            {icon && <span className={styles['btn-icon-wrapper']}>{icon}</span>}
            
            {children && (
                <span className={styles['btn-text']}>
                    {children}
                </span>
            )}

            {iconRight && <span className={styles['btn-icon-right-wrapper']}>{iconRight}</span>}
        </button>
    );
};

export default ButtonCenter;