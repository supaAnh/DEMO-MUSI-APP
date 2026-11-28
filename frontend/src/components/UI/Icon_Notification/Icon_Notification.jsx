import React, { useState, useRef, useEffect, useCallback } from "react";
import styles from "./Icon_Notification.module.css";
import mobileSegmented from '../FilterTag/MobileSegmented.module.css';
import { Bell, BellRing, CheckCheck, Music2, ServerCog, ShieldAlert, UsersRound } from "lucide-react";
import ButtonHome from "../ButtonHome/ButtonHome";
import axiosInstants from "../AxiosInstance/axiosInstance";
import { usePreferences } from '../../../context/PreferencesContext';

const Icon_Notification = ({ role, isPage = false, onSelectTarget }) => {
    const { t, language } = usePreferences();
    const categories = [['all', 'Tất cả'], ['content', 'Nội dung'], ['moderation', 'Kiểm duyệt'], ['system', 'Hệ thống']];
    const [isOpen, setIsOpen] = useState(false);
    const [category, setCategory] = useState('all');
    const [isLoading, setIsLoading] = useState(true);
    const hasLoadedRef = useRef(false);
    const menuRef = useRef(null);

    const [notifications, setNotifications] = useState([]);
    const unreadCount = notifications.filter(noti => !noti.read_at).length;
    const loadNotifications = useCallback(async () => {
        if (!hasLoadedRef.current) setIsLoading(true);
        try { const { data } = await axiosInstants.get('/api/notifications'); setNotifications(data.data || []); }
        catch { /* retry next poll/open */ }
        finally { hasLoadedRef.current = true; setIsLoading(false); }
    }, []);
    useEffect(() => {
        loadNotifications();
        const timer = window.setInterval(loadNotifications, 60000);
        return () => window.clearInterval(timer);
    }, [loadNotifications]);
    useEffect(() => {
        window.addEventListener('musirist:notifications-refresh', loadNotifications);
        return () => window.removeEventListener('musirist:notifications-refresh', loadNotifications);
    }, [loadNotifications]);
    const handleMarkAllAsRead = async () => {
        try { await axiosInstants.patch('/api/notifications/read-all'); await loadNotifications(); } catch { /* retain current list */ }
    };
    const markRead = async notification => {
        if (notification.read_at) return;
        setNotifications(items => items.map(item => item.id === notification.id ? { ...item, read_at: new Date().toISOString() } : item));
        try { await axiosInstants.patch(`/api/notifications/${notification.id}/read`); } catch { await loadNotifications(); }
    };
    const handleNotificationClick = async notification => {
        await markRead(notification);
        if (typeof notification.url === 'string' && /^\/\?(?:playlist|album|artist)=[^&#]+$/.test(notification.url)) {
            const params = new URLSearchParams(notification.url.slice(2));
            const type = ['playlist', 'album', 'artist'].find(value => params.has(value));
            const id = type ? params.get(type) : null;
            if (type && id && onSelectTarget) onSelectTarget({ id, title: id, type });
            else window.location.assign(notification.url);
        }
    };
    const formatTime = value => {
        if (!value) return '';
        const date = new Date(value);
        const now = new Date();
        const locale = language === 'en' ? 'en-US' : 'vi-VN';
        const isToday = date.getFullYear() === now.getFullYear()
            && date.getMonth() === now.getMonth()
            && date.getDate() === now.getDate();

        return isToday
            ? date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
            : date.toLocaleDateString(locale, {
                day: 'numeric',
                month: 'short',
                ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
            });
    };
    const visibleNotifications = category === 'all' ? notifications : notifications.filter(item => (item.category || 'system') === category);
    const getNotificationIcon = notification => {
        switch (notification.category) {
            case 'content': return Music2;
            case 'moderation': return ShieldAlert;
            case 'community': return UsersRound;
            default: return ServerCog;
        }
    };

    // Logic 2: Click ra ngoài để đóng popup
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        if (!isPage) document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [isPage]);

    return (
        <div className={`${styles['noti-container']} ${isPage ? styles.notificationPage : ''}`} ref={menuRef}>
            {/* NÚT CHUÔNG */}
            {!isPage && <div onClick={() => { setIsOpen(!isOpen); if (!isOpen) loadNotifications(); }}>
                <ButtonHome 
                    className={styles['btn-noti']}
                    icon={unreadCount > 0 ? <BellRing size={24} /> : <Bell size={24} />}
                />
                
                {unreadCount > 0 && (
                    <span className={styles['noti-badge']}>
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </div>}

            {/* POPUP DROPDOWN */}
            {(isOpen || isPage) && (
                <div className={isPage ? styles.notificationPageContent : `${styles['dropdown-menu']} liquid-glass-panel`}>
                    {/* Header của Popup */}
                    <div className={styles['dropdown-header']}>
                        <span className={styles['header-title']}>{t('Thông báo')}</span>
                        {unreadCount > 0 && (
                            <button 
                                className={styles['mark-read-btn']} 
                                onClick={handleMarkAllAsRead}
                                aria-label={t('Đã đọc tất cả')}
                                title={t('Đã đọc tất cả')}
                            >
                                <CheckCheck size={17} />
                            </button>
                        )}
                    </div>

                    <div className={`${styles.categoryFilters} ${isPage ? mobileSegmented.control : ''}`} style={isPage ? { '--filter-index': categories.findIndex(([id]) => id === category), '--segment-count': categories.length } : undefined} role="group" aria-label={t('Lọc thông báo')}>
                        {categories.map(([id, label]) => <button type="button" key={id} className={category === id ? styles.categoryActive : ''} onClick={() => setCategory(id)}>{t(label)}</button>)}
                    </div>

                    {/* Danh sách thông báo */}
                    <div className={styles['noti-list']}>
                        {isLoading ? <div className={styles.notificationSkeleton} role="status" aria-busy="true" aria-label={t('Đang tải dữ liệu...')}>
                            {[0, 1, 2, 3, 4].map(index => <div className={styles.notificationSkeletonRow} key={index}><i /><span><b /><b /><b /></span></div>)}
                        </div> : visibleNotifications.length > 0 ? (
                                visibleNotifications.map((noti) => (
                                <div 
                                    key={noti.id} 
                                        className={`${styles['noti-item']} ${!noti.read_at ? styles['unread'] : ''}`}
                                        onClick={() => handleNotificationClick(noti)}
                                >
                                    <span className={styles['noti-leading']} aria-hidden="true">
                                        {React.createElement(getNotificationIcon(noti), { size: 16, strokeWidth: 1.9 })}
                                        <span className={`${styles['unread-dot']} ${noti.read_at ? styles['read-dot'] : ''}`} />
                                    </span>
                                    
                                    <div className={styles['noti-content']}>
                                        <p className={styles['noti-text']}>{t(noti.title || noti.message)}</p>
                                        {noti.title && <p className={styles['noti-message']}>{t(noti.message)}</p>}
                                        <div className={styles['noti-meta']}>
                                            <span className={styles['noti-time']}>{formatTime(noti.createdAt)}</span>
                                        </div>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className={styles['empty-noti']}>{t('Không có thông báo mới')}</div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default Icon_Notification;
