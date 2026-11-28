import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import styles from "./UserAvatar.module.css";
import { ArrowLeft, BarChart3, ChevronDown, CircleUserRound, Languages, LogOut, ShieldCheck, ShieldAlert, Settings2, Check, SunMoon, Upload } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { logout } from "../../Auth_Component/api/logout";
import ToggleSwitchMode from '../ToggleSwitchMode/ToggleSwitchMode';
import { usePreferences } from '../../../context/PreferencesContext';
import { getCreatorStats } from '../../../api/song';
import SongCover from '../SongCover/SongCover';

const UserAvatar = ({ avtUrl, role = 'user', onModeration, onProfile, onOpenPage, onOpenCreatorStats, onUpload, className = '', isMobileNav = false, isPage = false }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isLanguageOpen, setIsLanguageOpen] = useState(false);
    const [showSettings, setShowSettings] = useState(false);
    const [showCreatorStats, setShowCreatorStats] = useState(false);
    const [creatorStats, setCreatorStats] = useState(null);
    const [selectedStatsDay, setSelectedStatsDay] = useState(null);
    const [creatorStatsLoading, setCreatorStatsLoading] = useState(false);
    const [creatorStatsError, setCreatorStatsError] = useState('');
    const [settingError, setSettingError] = useState('');
    const menuRef = useRef(null);
    const languageTriggerRef = useRef(null);
    const languageOptionsRef = useRef(null);
    const [languagePopupPosition, setLanguagePopupPosition] = useState(null);

    const defaultAvt = import.meta.env.VITE_DEFAULT_AVATAR;

    const displayAvt = avtUrl || defaultAvt;

    const navigate = useNavigate();
    const canManage = ['admin', 'super_admin'].includes(role);
    const { themeMode, language, setThemeMode, setLanguage, t } = usePreferences();
    const renderOverlay = content => isPage ? content : createPortal(content, document.body);

    const creatorChartDays = Array.from({ length: 7 }, (_, index) => {
        const date = new Date();
        date.setUTCHours(0, 0, 0, 0);
        date.setUTCDate(date.getUTCDate() - (6 - index));
        const dateKey = date.toISOString().slice(0, 10);
        const point = creatorStats?.daily?.find(item => String(item.date).slice(0, 10) === dateKey);
        const weekday = date.getUTCDay();
        return {
            dateKey,
            label: language === 'en'
                ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekday]
                : ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][weekday],
            views: Number(point?.views || 0),
        };
    });

    const changeTheme = async () => {
        setSettingError('');
        try { await setThemeMode(themeMode === 'dark' ? 'light' : 'dark'); }
        catch { setSettingError(t('Không thể lưu tùy chọn. Hãy thử lại.')); }
    };

    const changeLanguage = async (nextLanguage) => {
        setSettingError('');
        try {
            await setLanguage(nextLanguage);
            setIsLanguageOpen(false);
        }
        catch { setSettingError(t('Không thể lưu tùy chọn. Hãy thử lại.')); }
    };

    const openCreatorStats = async () => {
        setIsOpen(false);
        if (isPage && onOpenCreatorStats) {
            onOpenCreatorStats();
            return;
        }
        setShowCreatorStats(true);
        setCreatorStatsLoading(true);
        setCreatorStatsError('');
        try { setCreatorStats(await getCreatorStats()); }
        catch (error) { setCreatorStatsError(error.response?.data?.message || t('Không thể tải thống kê nhà sáng tạo.')); }
        finally { setCreatorStatsLoading(false); }
    };

    const toggleLanguagePopup = () => {
        if (isPage) {
            setIsLanguageOpen(previous => !previous);
            return;
        }
        if (isLanguageOpen) {
            setIsLanguageOpen(false);
            return;
        }

        const menuRect = menuRef.current?.querySelector(`.${styles['dropdown-menu']}`)?.getBoundingClientRect();
        const triggerRect = languageTriggerRef.current?.getBoundingClientRect();
        if (menuRect && triggerRect) {
            const popupWidth = 176;
            const gap = 8;
            let left = menuRect.left - popupWidth - gap;
            if (left < gap) left = menuRect.right + gap;
            left = Math.min(left, window.innerWidth - popupWidth - gap);
            const top = Math.max(gap, Math.min(triggerRect.top, window.innerHeight - 92));
            setLanguagePopupPosition({ left, top });
        }
        setIsLanguageOpen(true);
    };

    const handleLogOut = async() => {
        try {
            const data = await logout();

            console.log("---------Logout success", data);
            navigate('/login')
        } catch (error) {
            console.error("Lỗi LogOut:", error);
        }
    }

    useEffect(() => {
        if (isPage) {
            if (!isLanguageOpen) return undefined;
            const closeAccountLanguage = event => {
                if (languageOptionsRef.current?.contains(event.target) || languageTriggerRef.current?.contains(event.target)) return;
                setIsLanguageOpen(false);
            };
            document.addEventListener('pointerdown', closeAccountLanguage);
            return () => document.removeEventListener('pointerdown', closeAccountLanguage);
        }
        const handleClickOutside = (event) => {
            const clickedLanguagePopup = languageOptionsRef.current?.contains(event.target);
            if (clickedLanguagePopup) return;
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setIsOpen(false);
                setIsLanguageOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [isPage, isLanguageOpen]);

    return (
        <div className={`${isPage ? styles.accountPage : styles['avatar-container']} ${isMobileNav ? styles.mobileNavAvatar : ''} ${className}`.trim()} ref={menuRef}>
            {/* Ảnh Avatar */}
            {isPage && !showCreatorStats ? <header className={styles.accountHeader}><h1>{t('Tài khoản')}</h1><img src={displayAvt} alt={t('Ảnh đại diện')} /></header> : !isPage ? <button type="button" className={styles.avatarButton} aria-label={t('Tài khoản')} onClick={() => onOpenPage ? onOpenPage() : setIsOpen(!isOpen)}><img
                src={displayAvt} 
                alt="User Avatar" 
                className={styles['avatar-img']}
            /></button> : null}

            {/* Popup Menu */}
            {(isPage ? !showCreatorStats : isOpen) && (
                <div className={isPage ? styles.accountContent : `${styles['dropdown-menu']} liquid-glass-panel`}>
                    {showSettings ? <section className={styles.settingsPanel}>
                        <header className={styles.settingsHeader}>
                            <button type="button" className={styles.settingsBack} aria-label={t('Quay lại')} onClick={() => setShowSettings(false)}>
                                <ArrowLeft size={18} aria-hidden="true" />
                            </button>
                            <h2 className={styles.settingsTitle}>{t('Cài đặt')}</h2>
                        </header>
                        <div className={styles.preferenceRow}>
                            <SunMoon size={16} aria-hidden="true" />
                            <span>{t('Giao diện')}<small>{t(themeMode === 'dark' ? 'Tối' : 'Sáng')}</small></span>
                            <ToggleSwitchMode isDarkMode={themeMode === 'dark'} toggleTheme={changeTheme} />
                        </div>
                        {settingError && <p className={styles.settingError} role="alert">{settingError}</p>}
                    </section> : <ul className={styles['menu-list']}>
                        <li className={styles['menu-item']} onClick={() => { setIsOpen(false); onProfile?.(); }}><CircleUserRound size={16} aria-hidden="true" />{t('Hồ sơ của tôi')}</li>
                        {isPage && onUpload && <li className={styles['menu-item']} onClick={() => { setIsOpen(false); onUpload(); }}><Upload size={16} aria-hidden="true" />{t('Tải nhạc lên')}</li>}
                        <li className={styles['menu-item']} onClick={() => setShowSettings(true)}><Settings2 size={16} aria-hidden="true" />{t('Cài đặt')}</li>
                        <li className={styles['menu-item']} onClick={openCreatorStats}><BarChart3 size={16} />{t('Thống kê nhà sáng tạo')}</li>
                        <li className={styles.languageItem}>
                            <button
                                type="button"
                                className={styles.languageTrigger}
                                ref={languageTriggerRef}
                                aria-haspopup="listbox"
                                aria-expanded={isLanguageOpen}
                                onClick={toggleLanguagePopup}
                            >
                                <Languages size={16} aria-hidden="true" />
                                <span>{t('Ngôn ngữ')}: {language === 'en' ? 'English' : 'Tiếng Việt'}</span>
                                <ChevronDown size={15} aria-hidden="true" />
                            </button>
                        </li>
                        {canManage && <li className={styles['menu-item']} onClick={() => { setIsOpen(false); navigate('/dashboard'); }}><ShieldCheck size={16} aria-hidden="true" />{t('Trang quản trị')}</li>}
                        {role === 'moderator' && onModeration && <li className={styles['menu-item']} onClick={() => { setIsOpen(false); onModeration(); }}><ShieldAlert size={16} aria-hidden="true" />{t('Kiểm duyệt')}</li>}
                        <li className={styles['menu-divider']}></li>
                        <li onClick={handleLogOut} className={`${styles['menu-item']} ${styles['logout']}`}><LogOut size={16} aria-hidden="true" />{t('Đăng xuất')}</li>
                    </ul>}
                </div>
            )}
            {(isOpen || isPage) && isLanguageOpen && (isPage || languagePopupPosition) && !showSettings && !showCreatorStats && createPortal(
                <div
                    ref={languageOptionsRef}
                    className={`${styles.languageOptions} ${isPage ? styles.accountLanguagePopup : 'liquid-glass-panel'}`}
                    role="listbox"
                    aria-label={t('Ngôn ngữ')}
                    style={isPage ? undefined : { left: `${languagePopupPosition.left}px`, top: `${languagePopupPosition.top}px` }}
                >
                    {[{ value: 'vi', label: 'Tiếng Việt' }, { value: 'en', label: 'English' }].map(option => (
                        <button
                            type="button"
                            key={option.value}
                            role="option"
                            aria-selected={language === option.value}
                            className={`${styles.languageOption} ${language === option.value ? styles.languageOptionSelected : ''}`}
                            onClick={() => { setIsLanguageOpen(false); changeLanguage(option.value); }}
                        >
                            <span>{option.label}</span>
                            {language === option.value && <span className={styles.selectedLanguageDot} aria-label={t('Đang chọn')} />}
                        </button>
                    ))}
                </div>, document.body
            )}
            {showCreatorStats && renderOverlay(
                <div className={isPage ? styles.inlineStats : styles.statsBackdrop} onMouseDown={isPage ? undefined : () => setShowCreatorStats(false)}>
                    <section className={`${styles.statsDialog} ${isPage ? styles.statsPage : 'liquid-glass-panel'}`} role={isPage ? 'region' : 'dialog'} aria-modal={isPage ? undefined : true} aria-labelledby="creator-stats-title" onMouseDown={event => event.stopPropagation()}>
                        <header><div>{isPage && <button type="button" className={styles.statsBack} aria-label={t('Quay lại')} onClick={() => setShowCreatorStats(false)}><ArrowLeft size={21} aria-hidden="true" /></button>}<span>{t('DÀNH CHO NHÀ SÁNG TẠO')}</span><h2 id="creator-stats-title">{t('Thống kê lượt nghe')}</h2></div>{!isPage && <button type="button" aria-label={t('Đóng')} onClick={() => setShowCreatorStats(false)}>×</button>}</header>
                        <div className={styles.statsContent}>
                        {creatorStatsLoading ? <div className={styles.statsSkeleton} role="status" aria-busy="true" aria-label={t('Đang tải dữ liệu...')}>
                            <div className={styles.statsSkeletonTotals}>
                                {[0, 1].map(item => <article key={item}><span className={styles.statsSkeletonBlock} /><span className={`${styles.statsSkeletonBlock} ${styles.statsSkeletonValue}`} /></article>)}
                            </div>
                            <section className={styles.statsSkeletonPanel}>
                                <span className={`${styles.statsSkeletonBlock} ${styles.statsSkeletonHeading}`} />
                                <div className={styles.statsSkeletonChart}>{[34, 57, 43, 72, 48, 86, 62].map((height, index) => <span key={index}><i className={styles.statsSkeletonBlock} style={{ height: `${height}%` }} /><b className={styles.statsSkeletonBlock} /></span>)}</div>
                            </section>
                            <section className={styles.statsSkeletonPanel}>
                                <span className={`${styles.statsSkeletonBlock} ${styles.statsSkeletonHeading}`} />
                                {[0, 1, 2, 3, 4].map(item => <div className={styles.statsSkeletonRow} key={item}><span><i className={styles.statsSkeletonBlock} /><i className={styles.statsSkeletonBlock} /></span><b className={styles.statsSkeletonBlock} /></div>)}
                            </section>
                        </div> : creatorStatsError ? <p className={styles.statsError}>{creatorStatsError}</p> : creatorStats && <>
                            <div className={styles.statsTotals}><article><small>{t('Bài hát đã tải lên')}</small><strong>{Number(creatorStats.totalSongs || 0).toLocaleString()}</strong></article><article><small>{t('Tổng lượt nghe')}</small><strong>{Number(creatorStats.totalViews || 0).toLocaleString()}</strong></article></div>
                            <section className={styles.statsChart}>
                                <div className={styles.statsChartHeader}>
                                    <h3>{t('Lượt nghe 7 ngày gần nhất')}</h3>
                                    {selectedStatsDay && (() => {
                                        const selectedDay = creatorChartDays.find(day => day.dateKey === selectedStatsDay);
                                        return selectedDay && <span className={styles.statsBarValue} role="tooltip" aria-live="polite">{selectedDay.label} · {Number(selectedDay.views).toLocaleString()} {t('lượt nghe')}</span>;
                                    })()}
                                </div>
                                <div className={`${styles.statsBars} ${creatorChartDays.every(day => day.views === 0) ? styles.statsBarsEmpty : ''}`} aria-label={t('Lượt nghe 7 ngày gần nhất')}>
                                    {creatorChartDays.map(day => <button type="button" key={day.dateKey} title={`${day.dateKey}: ${day.views}`} aria-label={`${day.label}: ${day.views} ${t('lượt nghe')}`} aria-pressed={selectedStatsDay === day.dateKey} className={selectedStatsDay === day.dateKey ? styles.statsBarSelected : ''} onClick={() => setSelectedStatsDay(previous => previous === day.dateKey ? null : day.dateKey)}>
                                        <i style={{ height: `${Math.max(5, (day.views / Math.max(1, ...creatorChartDays.map(item => item.views))) * 100)}%` }} />
                                        <small>{day.label}</small>
                                    </button>)}
                                </div>
                                {creatorChartDays.every(day => day.views === 0) && <p className={styles.statsChartEmpty}>{t('Chưa có lượt nghe trong 7 ngày qua.')}</p>}
                            </section>
                            <section className={styles.statsTop}><h3>{t('Bài hát nổi bật')}</h3>{creatorStats.topSongs?.length ? creatorStats.topSongs.slice(0, 5).map(song => <div className={styles.statsTopSongRow} key={song.id}><SongCover src={song.cover} alt="" iconSize={16} imageClassName={styles.statsTopSongCover} placeholderClassName={styles.statsTopSongCover} /><span className={styles.statsTopSongCopy}><strong>{song.title}</strong><small>{song.artist || t('Chưa rõ nghệ sĩ')}<i aria-hidden="true">·</i>{Number(song.total_views || 0).toLocaleString()} {t('lượt nghe')}</small></span></div>) : <p>{t('Bạn chưa tải bài hát nào.')}</p>}</section>
                        </>}
                        </div>
                    </section>
                </div>
            )}
        </div>
    );
};

export default UserAvatar;
