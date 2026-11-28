import React, { useState } from "react";
import styles from "./NavBar.module.css";
import LiquidGlassSurface from "../BottomBar/LiquidGlassSurface";

import { ArrowLeft, Bell, House, Library, Search, Sparkles } from "lucide-react";
import logoImg from "../../../assets/logo/logo-MUSI.svg";
import ButtonHome from "../../UI/ButtonHome/ButtonHome";
import Tooltip from "../../UI/Tooltip/Tooltip";
import UserAvatar from "../../UI/UserAvatar/UserAvatar";
import Icon_Notification from "../../UI/Icon_Notification/Icon_Notification";
import ButtonUpload from "../../Upload_Component/ButtonUpload/ButtonUpload";
import SearchBar from "../../Search_Component/SearchBar/SearchBar";
import { usePreferences } from '../../../context/PreferencesContext';
import ToggleSwitchMode from '../../UI/ToggleSwitchMode/ToggleSwitchMode';

const NavBar = ({ onSelectLibraryItem, onPlaySong, onSelectArtist, onSelectUser, onExplore, onCenterBack, canGoCenterBack, onToggleLibrary, isLibraryOpen, mobileSection = 'discover', isMobileViewport = false, isPlayerScreenOpen = false, showLibrary, isProfilePage = false, onSearch, onSearchBack, onNotifications, onAdmin, onProfile, onAccount, userRole, userAvatar, isUploadOpen, onUploadOpenChange, onUploadComplete }) => {
    const { t, themeMode, setThemeMode } = usePreferences();

    const handleThemeToggle = async () => {
        try {
            await setThemeMode(themeMode === 'dark' ? 'light' : 'dark');
        } catch (error) {
            console.error('Could not save appearance preference:', error);
        }
    };

    const mobileGlassStyle = isPlayerScreenOpen ? {
        '--bg-dark-theme': '#101719',
        '--surface-raised': '#1d282d',
        '--surface-hover': '#3b494f',
        '--border-default': '#435158',
        '--text-primary': '#f5f8fa',
        '--text-secondary': '#aebbc1',
        '--color-icon-default': '#dce6e9',
        '--color-text-accent': '#006F8B',
        '--color-input-focus': '#006F8B',
    } : undefined;
    const mobilePlayerTheme = isPlayerScreenOpen ? 'dark' : undefined;
    const mobileActiveIndex = mobileSection === 'library' && showLibrary
        ? 1
        : mobileSection === 'notifications'
            ? (showLibrary ? 2 : 1)
            : 0;
    const isMobileSearchActive = mobileSection === 'search' && !isProfilePage;

    return (
        <div className={`${styles['nav-container']} ${isMobileViewport && isPlayerScreenOpen ? styles.mobilePlayerDock : ''}`}>
            {/* LEFT */}
            <button
                type="button"
                className={styles.logoButton}
                aria-label={t('MUSI · Khám phá')}
                onClick={onExplore}
            >
                <img
                    src={logoImg}
                    alt="MUSI"
                    className={styles['logo-img']}
                    draggable={false}
                    onDragStart={event => event.preventDefault()}
                />
            </button>

            {/* CENTER */}
            <div className={styles['menu-container']}>
                {showLibrary && <button type="button" className={styles['library-toggle']} onClick={onToggleLibrary} aria-expanded={isLibraryOpen} aria-label={t('My Library')}><Library size={21} /></button>}
                <Tooltip text={t("Quay lại")}>
                    <ButtonHome className={styles['btn-home']} icon={<ArrowLeft size={22} />} onClick={onCenterBack} disabled={!canGoCenterBack} />
                </Tooltip>
                <Tooltip text={t("Khám phá")}>
                    <ButtonHome 
                        className={`${styles['btn-home']} ${styles.discoverButton}`} 
                        icon={<Sparkles className={styles['icon-house']} size={28} strokeWidth={2.1} />}
                        onClick={onExplore}
                    />
                </Tooltip>

                <SearchBar 
                    onSelectLibraryItem={onSelectLibraryItem}
                    onPlaySong={onPlaySong}
                    onSelectArtist={onSelectArtist}
                    onSelectUser={onSelectUser}
                />
            </div>

            {/* RIGHT */}
            <div className={styles['other-right']}>
                <div className={styles['theme-control']}>
                    <Tooltip text={t(themeMode === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối')}>
                        <ToggleSwitchMode isDarkMode={themeMode === 'dark'} toggleTheme={handleThemeToggle} />
                    </Tooltip>
                </div>
                {!isMobileViewport && <ButtonUpload className={styles.mobileUpload} isOpen={isUploadOpen} onOpenChange={onUploadOpenChange} onUploadComplete={onUploadComplete} />}
                {!isMobileViewport && <Icon_Notification role={userRole} />}
                <UserAvatar avtUrl={userAvatar} role={userRole} onModeration={userRole === 'moderator' ? onAdmin : undefined} onProfile={onProfile} />
            </div>

            {isMobileViewport && <>
                <div className={`${styles.mobileDockItem} ${styles.mobileSearchItem}`}>
                    <LiquidGlassSurface className={`${styles.mobileDockSurface} ${styles.mobileSearchGlass}`} type="circle" borderRadius={999} playerTheme={mobilePlayerTheme} style={mobileGlassStyle}>
                        <button type="button" className={`${styles.mobileDockButton} ${styles.mobileSearchButton} ${isMobileSearchActive ? styles.mobileDockActive : ''}`} aria-label={t(isMobileSearchActive ? 'Quay lại' : 'Tìm kiếm')} aria-current={isMobileSearchActive ? 'page' : undefined} onClick={isMobileSearchActive ? onSearchBack : onSearch}>
                            {isMobileSearchActive ? <ArrowLeft size={28} strokeWidth={1.8} /> : <Search size={28} strokeWidth={1.8} />}
                        </button>
                    </LiquidGlassSurface>
                </div>

                <div className={`${styles.mobileDockItem} ${styles.mobileCenterItem}`}>
                    <LiquidGlassSurface className={`${styles.mobileDockSurface} ${styles.mobileNavGlass}`} type="pill" borderRadius={999} playerTheme={mobilePlayerTheme} style={mobileGlassStyle}>
                        <nav
                            className={`${styles.mobileNav} ${isProfilePage || mobileSection === 'account' ? styles.mobileNavProfile : ''} ${isMobileSearchActive ? styles.mobileNavSearch : ''}`}
                            aria-label={t('Điều hướng chính')}
                            style={{
                                '--mobile-nav-item-count': showLibrary ? 3 : 2,
                                '--mobile-active-index': mobileActiveIndex,
                            }}
                        >
                            <button type="button" aria-label={t('Khám phá')} aria-current={!isProfilePage && mobileSection === 'discover' ? 'page' : undefined} className={!isProfilePage && mobileSection === 'discover' ? styles.mobileNavActive : ''} onClick={onExplore}><House size={28} strokeWidth={1.8} /></button>
                            {showLibrary && <button type="button" aria-label={t('My Library')} aria-current={mobileSection === 'library' ? 'page' : undefined} className={isLibraryOpen ? styles.mobileNavActive : ''} onClick={onToggleLibrary}><Library size={28} strokeWidth={1.8} /></button>}
                            <button type="button" aria-label={t('Thông báo')} aria-current={mobileSection === 'notifications' ? 'page' : undefined} className={mobileSection === 'notifications' ? styles.mobileNavActive : ''} onClick={onNotifications}><Bell size={28} strokeWidth={1.8} /></button>
                        </nav>
                    </LiquidGlassSurface>
                </div>

                <div className={`${styles.mobileDockItem} ${styles.mobileProfileItem} ${isProfilePage || mobileSection === 'account' ? styles.mobileProfileActive : ''}`}>
                    <LiquidGlassSurface className={`${styles.mobileDockSurface} ${styles.mobileProfileGlass}`} type="circle" borderRadius={999} playerTheme={mobilePlayerTheme} style={mobileGlassStyle}>
                        <UserAvatar className={styles.mobileAvatar} isMobileNav onOpenPage={onAccount} avtUrl={userAvatar} role={userRole} onModeration={userRole === 'moderator' ? onAdmin : undefined} onProfile={onProfile} />
                    </LiquidGlassSurface>
                </div>
            </>}
        </div>
    );
};

export default NavBar;
