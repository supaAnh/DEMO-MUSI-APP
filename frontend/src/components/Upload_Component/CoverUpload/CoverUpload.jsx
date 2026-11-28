import React from "react";
import styles from "./CoverUpload.module.css";
import { ImagePlus } from "lucide-react";

const CoverUpload = ({ coverPreview, onCoverChange, disabled = false }) => {
    return (
        <div className={styles['form-group']}>
            <label>Ảnh bìa bài hát / Album:</label>
            <label className={styles['cover-upload-zone']}>
                {coverPreview ? (
                    <img src={coverPreview} alt="Cover Preview" className={styles['cover-preview']} />
                ) : (
                    <div className={styles['cover-placeholder']}>
                        <ImagePlus size={32} />
                        <span>Chọn ảnh</span>
                    </div>
                )}
                <input
                    type="file"
                    accept="image/*"
                    onChange={onCoverChange}
                    hidden
                    disabled={disabled}
                />
            </label>
        </div>
    );
};

export default CoverUpload;
