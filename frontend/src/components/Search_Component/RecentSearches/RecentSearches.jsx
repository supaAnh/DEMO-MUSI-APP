import React from "react";
import styles from "./RecentSearches.module.css";
import { History, Trash2, X } from "lucide-react";
import { usePreferences } from '../../../context/PreferencesContext';
import Tooltip from "../../UI/Tooltip/Tooltip";

const RecentSearches = ({
    isPage = false,
    recentList = [],
    onSelectRecent,
    onRemoveRecent,
    onClearAll
}) => {
    const { t } = usePreferences();
    return (
        <div className={styles['recent-container']}>
            <div className={styles['recent-header']}>
                <span className={styles['recent-title']}>{t('Đã tìm kiếm gần đây')}</span>
                {recentList.length > 0 && (
                    <button
                        type="button"
                        className={styles['btn-clear-all']}
                        onClick={(e) => {
                            e.stopPropagation();
                            onClearAll();
                        }}
                    >
                        <Trash2 size={14} aria-hidden="true" />
                        {t('Xóa tất cả')}
                    </button>
                )}
            </div>

            {recentList.length === 0 ? (
                <p className={styles['empty-text']}>{t('Chưa có lịch sử tìm kiếm gần đây')}</p>
            ) : (
                <div className={`${styles['recent-list']} ${isPage ? styles.pageRecentList : ''}`}>
                    {recentList.map((term, index) => (
                        <div
                            key={index}
                            className={styles['recent-item']}
                            onClick={() => onSelectRecent(term)}
                        >
                            <div className={styles['recent-item-left']}>
                                <History size={16} className={styles['recent-icon']} />
                                <span className={styles['recent-text']}>{term}</span>
                            </div>
                            <Tooltip text={t('Xóa từ khóa này')}>
                            <button
                                type="button"
                                className={styles['btn-delete-recent']}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onRemoveRecent(term);
                                }}
                                aria-label={t('Xóa từ khóa này')}
                            >
                                <X size={15} />
                            </button>
                            </Tooltip>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default RecentSearches;
