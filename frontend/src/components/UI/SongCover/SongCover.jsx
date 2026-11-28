import React, { useEffect, useState } from 'react';
import { Music } from 'lucide-react';
import styles from './SongCover.module.css';

const SongCover = ({ src, alt = '', iconSize = 22, imageClassName, placeholderClassName }) => {
    const [hasError, setHasError] = useState(false);

    useEffect(() => setHasError(false), [src]);

    if (!src || hasError) {
        return (
            <div className={`${styles.placeholder} ${placeholderClassName || ''}`} aria-hidden="true">
                <Music size={iconSize} />
            </div>
        );
    }

    return (
        <img
            src={src}
            alt={alt}
            className={`${styles.image} ${imageClassName || ''}`}
            onError={() => setHasError(true)}
            draggable="false"
        />
    );
};

export default SongCover;
