import React from "react";
import styles from "./ToggleExtend.module.css";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

const ToggleExtend = ({ isExtend, onToggle }) => {
    
    const label = isExtend ? 'Thu gọn thư viện' : 'Mở rộng thư viện';
    return (
        <button
            type="button"
            className={`${styles['container']} ${!isExtend ? styles['collapsed'] : ''}`}
            onClick={onToggle}
            aria-label={label}
        >
            {isExtend ? <PanelLeftClose size={30}/> : <PanelLeftOpen size={48}/>}

        </button>
    );
};

export default ToggleExtend;
