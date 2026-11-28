import React, { useState } from "react";
import styles from "./FilterTag.module.css";
import mobileSegmented from './MobileSegmented.module.css';
import { usePreferences } from '../../../context/PreferencesContext';

const FilterTag = ({ isExtend, activeTag: controlledActiveTag, onSelectTag }) => {
    const { t } = usePreferences();
    const [internalActiveTag, setInternalActiveTag] = useState("All");

    const activeTag = controlledActiveTag !== undefined ? controlledActiveTag : internalActiveTag;
    const tags = ["All", "Playlist", "Album"];

    const handleSelect = (tag) => {
        if (onSelectTag) {
            onSelectTag(tag);
        } else {
            setInternalActiveTag(tag);
        }
    };

    return (
        <div 
            className={styles['tag-container']}
            style={{ display: isExtend ? '' : 'none' }} 
        >
            <ul className={`${styles['menu-list']} ${mobileSegmented.control}`}>
                {tags.map((tag) => (
                    <li 
                        key={tag}
                        className={`${styles['menu-item']} ${activeTag === tag ? styles['selected'] : styles['unselected']}`}
                        onClick={() => handleSelect(tag)}
                    >
                        {t(tag === 'All' ? 'Tất cả' : tag)}
                    </li>
                ))}
            </ul>
        </div>
    );
};

export default FilterTag;
