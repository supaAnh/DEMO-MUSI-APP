import React, { useState } from "react";
import styles from "./LibraryActions.module.css";
import { ImagePlus, Upload } from "lucide-react";
import { uploadImageWithSignature } from "../../../api/cloudinaryService";
import { usePreferences } from "../../../context/PreferencesContext";

const ManageLibraryPopup = ({ item, onSave, onDelete, onClose }) => {
    const [form, setForm] = useState({
        title: item.title || "",
        avatar: item.avatar || "",
        cover: item.cover || ""
    });
    const [avatarFile, setAvatarFile] = useState(null);
    const [coverFile, setCoverFile] = useState(null);
    const [coverPreview, setCoverPreview] = useState(item.cover || "");
    const [avatarPreview, setAvatarPreview] = useState(item.avatar || "");
    const [isUploading, setIsUploading] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const { t } = usePreferences();

    const update = (key, value) => setForm(previous => ({ ...previous, [key]: value }));

    const selectImage = (event, type) => {
        const file = event.target.files?.[0];
        if (!file) return;
        const preview = URL.createObjectURL(file);
        if (type === "cover") {
            setCoverFile(file);
            setCoverPreview(preview);
        } else {
            setAvatarFile(file);
            setAvatarPreview(preview);
        }
    };

    const handleSave = async () => {
        try {
            setIsUploading(true);
            const [cover, avatar] = await Promise.all([
                coverFile ? uploadImageWithSignature(coverFile) : Promise.resolve(form.cover),
                avatarFile ? uploadImageWithSignature(avatarFile) : Promise.resolve(form.avatar)
            ]);
            await onSave({ ...form, cover, avatar });
        } finally {
            setIsUploading(false);
        }
    };

    return (
        <div className={styles.backdrop} onMouseDown={onClose}>
            <section className={`${styles.popup} liquid-glass-panel`} onMouseDown={event => event.stopPropagation()}>
                <div className={styles.header}>
                    <h3>{t("Chỉnh sửa")} {t(item.type === "album" ? "Album" : "Playlist")}</h3>
                    <button className={styles.close} onClick={onClose} aria-label={t("Đóng")}>×</button>
                </div>
                <label className={styles.wideUpload}>
                    {coverPreview ? <img src={coverPreview} alt={t("Preview ảnh bìa")} /> : <><ImagePlus size={28} /><span>{t("Đổi ảnh bìa")}</span></>}
                    <input type="file" accept="image/*" hidden onChange={event => selectImage(event, "cover")} />
                </label>
                <div className={styles.editGrid}>
                    <label className={styles.squareUpload}>
                        {avatarPreview ? <img src={avatarPreview} alt={t("Preview cover image")} /> : <><Upload size={24} /><span>{t("Đổi cover-img")}</span></>}
                        <input type="file" accept="image/*" hidden onChange={event => selectImage(event, "avatar")} />
                    </label>
                    <div>
                        <label>{t("Nhập tên")}</label>
                        <input value={form.title} onChange={event => update("title", event.target.value)} />
                    </div>
                </div>
                <button className={styles.primary} disabled={isUploading} onClick={handleSave}>{isUploading ? t("Đang tải ảnh...") : t("Lưu thay đổi")}</button>
            </section>
        </div>
    );
};

export default ManageLibraryPopup;
