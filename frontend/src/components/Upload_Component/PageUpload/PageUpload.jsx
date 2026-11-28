import React, { useState, useEffect } from "react";
import styles from "./PageUpload.module.css";
import { CheckCircle } from "lucide-react";
import { uploadSong } from "../../../api/uploadSong";
import { uploadSongCover } from "../../../api/cloudinaryService";
import { getMyAlbums, createAlbum } from "../../../api/album";

import UploadDropzone from "../UploadDropzone/UploadDropzone";
import UploadFileList from "../UploadFileList/UploadFileList";
import AlbumSelect from "../AlbumSelect/AlbumSelect";
import CoverUpload from "../CoverUpload/CoverUpload";
import UploadProgress from "../UploadProgress/UploadProgress";
import ImportYouTubeSong from "../../UI/ImportYouTubeSong/ImportYouTubeSong";

const PageUpload = ({ onClose, onUploadComplete }) => {
    const [step, setStep] = useState(1);

    // State Bước 1: Danh sách file âm thanh
    const [files, setFiles] = useState([]);

    // State Bước 2: Thông tin bài hát
    const [songTitle, setSongTitle] = useState("");
    const [artist, setArtist] = useState("");

    // State Album
    const [albums, setAlbums] = useState([]);
    const [albumsLoading, setAlbumsLoading] = useState(false);
    const [selectedAlbumId, setSelectedAlbumId] = useState("");
    const [showCreateAlbum, setShowCreateAlbum] = useState(false);
    const [newAlbumName, setNewAlbumName] = useState("");
    const [creatingAlbum, setCreatingAlbum] = useState(false);

    // State Cover Image
    const [coverImage, setCoverImage] = useState(null);
    const [coverPreview, setCoverPreview] = useState("");

    // State Upload
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadError, setUploadError] = useState("");
    const [uploadSuccess, setUploadSuccess] = useState(false);

    // ==========================================
    // Load danh sách Album khi vào Bước 2
    // ==========================================
    useEffect(() => {
        if (step === 2) {
            const fetchAlbums = async () => {
                setAlbumsLoading(true);
                try {
                    const data = await getMyAlbums();
                    setAlbums(data || []);
                } catch (error) {
                    console.error("Lỗi khi tải albums:", error);
                } finally {
                    setAlbumsLoading(false);
                }
            };
            fetchAlbums();

            // Tự động điền tên bài hát từ file đầu tiên
            if (files.length === 1) {
                setSongTitle(files[0].name.replace(/\.[^/.]+$/, ""));
            }
        }
    }, [step]);

    // ==========================================
    // XỬ LÝ BƯỚC 1: Thêm / Xóa file
    // ==========================================
    const handleFilesSelected = (newFiles) => {
        setFiles((prev) => [...prev, ...newFiles]);
    };

    const handleRemoveFile = (indexToRemove) => {
        setFiles(files.filter((_, index) => index !== indexToRemove));
    };

    // ==========================================
    // XỬ LÝ BƯỚC 2: Cover image
    // ==========================================
    const handleCoverChange = (e) => {
        const file = e.target.files[0];
        if (file && file.type.startsWith("image/")) {
            setCoverImage(file);
            setCoverPreview(URL.createObjectURL(file));
        } else {
            alert("Vui lòng chọn file hình ảnh hợp lệ!");
        }
    };

    // ==========================================
    // XỬ LÝ TẠO ALBUM MỚI
    // ==========================================
    const handleConfirmCreateAlbum = async () => {
        if (!newAlbumName.trim()) return;
        setCreatingAlbum(true);
        try {
            const newAlbum = await createAlbum({ title: newAlbumName.trim() });
            if (newAlbum && newAlbum.id) {
                setAlbums((prev) => {
                    const exists = prev.some((a) => a.id === newAlbum.id);
                    return exists ? prev : [newAlbum, ...prev];
                });
                setSelectedAlbumId(newAlbum.id);
                setNewAlbumName("");
                setShowCreateAlbum(false);
            }
        } catch (error) {
            alert(error.message || "Tạo album thất bại!");
        } finally {
            setCreatingAlbum(false);
        }
    };

    // ==========================================
    // XỬ LÝ UPLOAD
    // ==========================================
    const handleFinalUpload = async () => {
        if (!songTitle.trim()) return alert("Vui lòng nhập tên bài hát!");

        setIsUploading(true);
        setUploadProgress(0);
        setUploadError("");

        try {
            let currentAlbumId = selectedAlbumId;
            const trimmedNewAlbum = newAlbumName.trim();

            // Nếu người dùng nhập tên album mới (kể cả chưa bấm nút "Tạo")
            if (!currentAlbumId && trimmedNewAlbum) {
                try {
                    const createdAlbum = await createAlbum({ title: trimmedNewAlbum });
                    if (createdAlbum && createdAlbum.id) {
                        currentAlbumId = createdAlbum.id;
                        setSelectedAlbumId(createdAlbum.id);
                        setAlbums((prev) => {
                            const exists = prev.some((a) => a.id === createdAlbum.id);
                            return exists ? prev : [createdAlbum, ...prev];
                        });
                        setNewAlbumName("");
                        setShowCreateAlbum(false);
                    }
                } catch (err) {
                    console.warn("Không thể tạo album qua API trước, sẽ tạo trong lúc upload bài hát:", err);
                }
            }

            // Tải cover đúng một lần rồi dùng lại asset đó cho toàn bộ batch.
            const coverAsset = coverImage
                ? await uploadSongCover(coverImage, percent => setUploadProgress(Math.round(percent * 0.05)))
                : null;

            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                const title = files.length === 1
                    ? songTitle.trim()
                    : file.name.replace(/\.[^/.]+$/, "");

                const result = await uploadSong({
                    audioFile: file,
                    title,
                    artist: artist.trim() || undefined,
                    album_id: currentAlbumId || undefined,
                    album_name: (!currentAlbumId && trimmedNewAlbum) ? trimmedNewAlbum : undefined,
                    coverAsset: coverAsset || undefined,
                    coverShared: i > 0,
                    onUploadProgress: (percent) => {
                        const overall = Math.round(5 + ((i / files.length) + (percent / 100 / files.length)) * 95);
                        setUploadProgress(overall);
                    },
                });

                // Cập nhật album_id cho các bài hát tiếp theo nếu backend vừa tạo album
                if (result && result.album_id && !currentAlbumId) {
                    currentAlbumId = result.album_id;
                }
            }

            setUploadProgress(100);
            setUploadSuccess(true);
            onUploadComplete?.();
            window.dispatchEvent(new Event('musirist:notifications-refresh'));
        } catch (error) {
            console.error("Lỗi upload:", error);
            setUploadError(error.message || "Đã xảy ra lỗi trong quá trình tải lên!");
        } finally {
            setIsUploading(false);
        }
    };

    return (
        <div className={styles['upload-container']}>
            {/* Thanh tiêu đề */}
            <div className={styles['header']}>
                <div className={styles['header-copy']}>
                    <span className={styles['header-kicker']}>MUSI · UPLOAD</span>
                    <h2>{step === 1 ? "Thêm nhạc vào thư viện" : "Thông tin bài hát"}</h2>
                </div>
                <div className={styles['header-actions']}>
                    <span className={styles['step-indicator']}>Bước {step} <span>/ 2</span></span>
                </div>
            </div>

            {/* BƯỚC 1: Kéo thả / chọn file */}
            {step === 1 && <ImportYouTubeSong onImported={onUploadComplete} />}
            {step === 1 && (
                <div className={`${styles['step1-container']} ${files.length > 0 ? styles['has-files'] : ''}`}>
                    <UploadDropzone onFilesSelected={handleFilesSelected} compact={files.length > 0} />

                    <UploadFileList files={files} onRemoveFile={handleRemoveFile} />

                    {files.length > 0 && (
                        <button
                            type="button"
                            className={styles['btn-next']}
                            onClick={() => setStep(2)}
                        >
                            Tiếp tục
                        </button>
                    )}
                </div>
            )}
            {/* BƯỚC 2: Thông tin bài hát & Album (2 CỘT) */}
            {step === 2 && (
                <div className={styles['step2-container']}>
                    <div className={styles['step2-body']}>
                        {/* Cột bên trái: Ảnh bìa cover */}
                        <div className={styles['step2-left']}>
                            <CoverUpload
                                coverPreview={coverPreview}
                                onCoverChange={handleCoverChange}
                                disabled={isUploading}
                            />
                        </div>

                        {/* Cột bên phải: Nhập thông tin */}
                        <div className={styles['step2-right']}>
                            {/* 1. Chọn Album / Tạo Album mới */}
                            <AlbumSelect
                                albums={albums}
                                albumsLoading={albumsLoading}
                                selectedAlbumId={selectedAlbumId}
                                onSelectAlbum={setSelectedAlbumId}
                                showCreateAlbum={showCreateAlbum}
                                setShowCreateAlbum={setShowCreateAlbum}
                                newAlbumName={newAlbumName}
                                setNewAlbumName={setNewAlbumName}
                                onConfirmCreateAlbum={handleConfirmCreateAlbum}
                                creatingAlbum={creatingAlbum}
                                disabled={isUploading}
                            />

                            {/* 2. Tên bài hát */}
                            <div className={styles['form-group']}>
                                <label>
                                    Tên bài hát {files.length > 1 && <span style={{ color: '#888' }}>(áp dụng cho file đầu tiên)</span>}:
                                </label>
                                <input
                                    type="text"
                                    maxLength={200}
                                    placeholder="Nhập tên bài hát..."
                                    value={songTitle}
                                    onChange={(e) => setSongTitle(e.target.value)}
                                    disabled={isUploading}
                                />
                            </div>

                            {/* 3. Nghệ sĩ */}
                            <div className={styles['form-group']}>
                                <label>Nghệ sĩ:</label>
                                <input
                                    type="text"
                                    maxLength={200}
                                    placeholder="Nhập tên nghệ sĩ..."
                                    value={artist}
                                    onChange={(e) => setArtist(e.target.value)}
                                    disabled={isUploading}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Phần dưới: Progress, Error, Nút Upload, Nút Quay lại */}
                    <div className={styles['step2-footer']}>
                        {isUploading && <UploadProgress progress={uploadProgress} />}

                        {uploadError && <span className={styles['error-text']}>{uploadError}</span>}

                        {uploadSuccess ? (
                            <button
                                type="button"
                                className={styles['btn-success']}
                                onClick={onClose}
                            >
                                <CheckCircle size={20} />
                                Tải lên thành công
                            </button>
                        ) : (
                            <button
                                type="button"
                                className={styles['btn-submit']}
                                onClick={handleFinalUpload}
                                disabled={isUploading}
                            >
                                {isUploading ? `Đang tải lên... ${uploadProgress}%` : "Tải lên"}
                            </button>
                        )}

                        {!isUploading && !uploadSuccess && (
                            <button
                                type="button"
                                className={styles['btn-back-bottom']}
                                onClick={() => setStep(1)}
                            >
                                Quay lại
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default PageUpload;
