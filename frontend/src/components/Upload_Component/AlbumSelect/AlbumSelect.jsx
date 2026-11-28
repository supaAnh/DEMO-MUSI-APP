import React from "react";
import styles from "./AlbumSelect.module.css";
import { Plus, X } from "lucide-react";
import Tooltip from "../../UI/Tooltip/Tooltip";

const AlbumSelect = ({
    albums = [],
    albumsLoading = false,
    selectedAlbumId = "",
    onSelectAlbum,
    showCreateAlbum = false,
    setShowCreateAlbum,
    newAlbumName = "",
    setNewAlbumName,
    onConfirmCreateAlbum,
    creatingAlbum = false,
    disabled = false,
}) => {
    return (
        <>
            <div className={styles['form-group']}>
                <label>Album:</label>
                {albumsLoading ? (
                    <span className={styles['albums-loading']}>Đang tải album...</span>
                ) : (
                    <select
                        className={styles['album-select']}
                        value={showCreateAlbum ? "__new__" : selectedAlbumId}
                        onChange={(e) => {
                            if (e.target.value === "__new__") {
                                setShowCreateAlbum(true);
                                onSelectAlbum("");
                            } else {
                                onSelectAlbum(e.target.value);
                                setShowCreateAlbum(false);
                                setNewAlbumName("");
                            }
                        }}
                        disabled={disabled}
                    >
                        <option value="">-- Không thuộc album nào --</option>
                        <option value="__new__">+ Tạo album mới...</option>
                        {albums.map((album) => (
                            <option key={album.id} value={album.id}>
                                {album.title}
                            </option>
                        ))}
                    </select>
                )}
            </div>

            {!showCreateAlbum ? (
                <button
                    type="button"
                    className={styles['btn-create-album']}
                    onClick={() => {
                        setShowCreateAlbum(true);
                        onSelectAlbum("");
                    }}
                    disabled={disabled}
                >
                    <Plus size={15} />
                    Tạo Album mới
                </button>
            ) : (
                <div className={styles['create-album-inline']}>
                    <input
                        type="text"
                        maxLength={200}
                        placeholder="Nhập tên album mới..."
                        value={newAlbumName}
                        onChange={(e) => setNewAlbumName(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                onConfirmCreateAlbum();
                            }
                        }}
                        autoFocus
                        disabled={disabled}
                    />
                    <Tooltip text="Hủy">
                    <button
                        type="button"
                        className={styles['btn-confirm-album']}
                        onClick={onConfirmCreateAlbum}
                        disabled={creatingAlbum || !newAlbumName.trim() || disabled}
                    >
                        {creatingAlbum ? "..." : "Tạo"}
                    </button>
                    <button
                        type="button"
                        className={styles['btn-cancel-album']}
                        onClick={() => {
                            setShowCreateAlbum(false);
                            setNewAlbumName("");
                        }}
                        disabled={disabled}
                        aria-label="Hủy"
                    >
                        <X size={14} />
                    </button>
                    </Tooltip>
                </div>
            )}
        </>
    );
};

export default AlbumSelect;
