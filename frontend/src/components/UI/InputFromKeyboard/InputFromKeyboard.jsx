import React, { useId } from "react";
import styles from "./InputFromKeyboard.module.css";
import { usePreferences } from '../../../context/PreferencesContext';
import { checkInputValue } from '../../../utils/inputValidation';

const InputFromKeyboard = ({ label, floatingLabel = false, children, className = '', type = 'text', placeholder, id, onChange, maxLength, ...props }) => {
    const { t } = usePreferences();
    const generatedId = useId();
    const inputId = id || generatedId;
    return (
        <div className={styles['input-wrapper']}>
            {label && <label className={styles['input-label']}>{t(label)}</label>}
            
            <div className={`${styles['input-container']} ${floatingLabel ? styles['floating-input-container'] : ''}`}>
                <input 
                    type={type}
                    id={inputId}
                    className={`${styles['custom-input']} ${floatingLabel ? styles['floating-input'] : ''} ${className}`}
                    placeholder={floatingLabel ? ' ' : placeholder ? t(placeholder) : placeholder}
                    maxLength={maxLength}
                    onChange={event => {
                        if (checkInputValue(event.target.value, { maxLength: maxLength ?? Infinity })) onChange?.(event);
                    }}
                    {...props}
                />
                {floatingLabel && placeholder && <label className={styles['floating-label']} htmlFor={inputId}>{t(placeholder)}</label>}
                
                {children && (
                    <span className={styles['input-addon']}>
                        {children}
                    </span>
                )}
            </div>
        </div>
    );
};



export default InputFromKeyboard;
