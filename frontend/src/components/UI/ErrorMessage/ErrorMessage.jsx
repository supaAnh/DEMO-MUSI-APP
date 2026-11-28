import React from "react";
import styles from './ErrorMessage.module.css'; 

const ErrorMessage = ({ message }) => {
    if (!message) return null; 

    return(
        <div className={styles['error-message']}>
            {message}
        </div>
    );
};

export default ErrorMessage;