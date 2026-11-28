import React, { useState } from "react";
import { AudioLines, CloudUpload, FileAudio, Music2 } from "lucide-react";
import styles from "./UploadDropzone.module.css";

const UploadDropzone = ({ onFilesSelected, compact = false }) => {
    const [isDragging, setIsDragging] = useState(false);

    const handleDragOver = (e) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        setIsDragging(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        const droppedFiles = Array.from(e.dataTransfer.files);
        filterAndAddFiles(droppedFiles);
    };

    const handleFileSelect = (e) => {
        const selectedFiles = Array.from(e.target.files);
        filterAndAddFiles(selectedFiles);
    };

    const filterAndAddFiles = (files) => {
        const audioFiles = files.filter((file) => file.type.startsWith("audio/"));
        if (audioFiles.length !== files.length) {
            alert("Chỉ chấp nhận các định dạng file âm thanh (mp3, wav, v.v...)");
        }
        if (audioFiles.length > 0) {
            onFilesSelected(audioFiles);
        }
    };

    return (
        <form className={styles['file-upload-form']} onSubmit={(e) => e.preventDefault()}>
            <label
                htmlFor="upload-audio-file"
                className={`${styles['file-upload-label']} ${compact ? styles['compact'] : ''} ${isDragging ? styles['drag-active'] : ''}`}
                onDragOver={handleDragOver}
                onDragEnter={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
            >
                <div className={styles['file-upload-design']}>
                    <span className={styles['upload-icon']} aria-hidden="true">
                        {isDragging ? <AudioLines size={30} /> : <CloudUpload size={32} />}
                    </span>
                    <span className={styles['drop-title']}>{isDragging ? 'Thả bài hát vào đây' : 'Thêm nhạc vào thư viện'}</span>
                    <span className={styles['drop-description']}>Kéo thả tệp âm thanh vào đây hoặc chọn từ thiết bị</span>
                    <span className={styles['browse-button']}><FileAudio size={16} /> Chọn bài hát</span>
                    <span className={styles['file-hint']}><Music2 size={13} /> Hỗ trợ MP3, WAV, FLAC và các định dạng âm thanh phổ biến</span>
                </div>

                <input
                    id="upload-audio-file"
                    type="file"
                    multiple
                    accept="audio/*"
                    onChange={handleFileSelect}
                    hidden
                />
            </label>
        </form>
    );
};

export default UploadDropzone;
