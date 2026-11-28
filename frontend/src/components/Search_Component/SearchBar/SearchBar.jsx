import React, { useState, useEffect, useRef } from "react";
import styles from "./SearchBar.module.css";
import { Search, X } from "lucide-react";
import { searchMusic } from "../../../api/search";
import SearchDropdown from "../SearchDropdown/SearchDropdown";
import { usePreferences } from '../../../context/PreferencesContext';
import Tooltip from '../../UI/Tooltip/Tooltip';

const RECENT_SEARCHES_KEY = "musirist_recent_searches";

const SearchBar = ({ onSelectLibraryItem, onPlaySong, onSelectArtist, onSelectUser, isPage = false }) => {
    const { t } = usePreferences();
    const [query, setQuery] = useState("");
    const [isOpen, setIsOpen] = useState(isPage);
    const [isLoading, setIsLoading] = useState(false);
    const [results, setResults] = useState({
        songs: [],
        albums: [],
        playlists: [],
        artists: [],
        users: []
    });
    const [recentList, setRecentList] = useState([]);

    const wrapperRef = useRef(null);
    const inputRef = useRef(null);
    const debounceTimeoutRef = useRef(null);
    const shouldShowDropdown = isPage || isOpen;

    useEffect(() => {
        if (!isPage) return undefined;

        const focusFrame = window.requestAnimationFrame(() => {
            inputRef.current?.focus({ preventScroll: true });
        });
        return () => window.cancelAnimationFrame(focusFrame);
    }, [isPage]);

    // 1. Load recent searches từ localStorage
    useEffect(() => {
        try {
            const saved = localStorage.getItem(RECENT_SEARCHES_KEY);
            if (saved) {
                setRecentList(JSON.parse(saved));
            }
        } catch (e) {
            console.error("Lỗi khi đọc recent searches:", e);
        }
    }, []);

    // 2. Lưu recent searches vào localStorage
    const saveRecentSearches = (newList) => {
        setRecentList(newList);
        try {
            localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(newList));
        } catch (e) {
            console.error("Lỗi khi lưu recent searches:", e);
        }
    };

    const addRecentSearch = (term) => {
        if (!term || !term.trim()) return;
        const cleanTerm = term.trim();
        const filtered = recentList.filter((item) => item.toLowerCase() !== cleanTerm.toLowerCase());
        const updated = [cleanTerm, ...filtered].slice(0, 20);
        saveRecentSearches(updated);
    };

    const handleRemoveRecent = (termToRemove) => {
        const updated = recentList.filter((item) => item !== termToRemove);
        saveRecentSearches(updated);
    };

    const handleClearAllRecent = () => {
        saveRecentSearches([]);
    };

    // 3. Xử lý click ra ngoài để đóng dropdown
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    // 4. Debounce tìm kiếm khi query thay đổi
    useEffect(() => {
        if (debounceTimeoutRef.current) {
            clearTimeout(debounceTimeoutRef.current);
        }

        const trimmed = query.trim();
        if (!trimmed) {
            setResults({ songs: [], albums: [], playlists: [], artists: [], users: [] });
            setIsLoading(false);
            return;
        }

        setIsLoading(true);
        debounceTimeoutRef.current = setTimeout(async () => {
            try {
                const data = await searchMusic(trimmed);
                setResults(data || { songs: [], albums: [], playlists: [], artists: [], users: [] });
            } catch (error) {
                console.error("Lỗi tìm kiếm:", error);
            } finally {
                setIsLoading(false);
            }
        }, 400);

        return () => {
            if (debounceTimeoutRef.current) {
                clearTimeout(debounceTimeoutRef.current);
            }
        };
    }, [query]);

    // 5. Handlers
    const handleKeyDown = (e) => {
        if (e.key === "Enter") {
            if (query.trim()) {
                addRecentSearch(query);
            }
        } else if (e.key === "Escape") {
            setIsOpen(false);
        }
    };

    const handleSelectRecent = (term) => {
        setQuery(term);
        addRecentSearch(term);
        setIsOpen(true);
    };

    const handleSelectItem = (item, type) => {
        // Lưu từ khóa tìm kiếm khi click vào kết quả
        if (item.title) {
            addRecentSearch(item.title);
        } else if (query.trim()) {
            addRecentSearch(query);
        }
        setIsOpen(false);

        // Truyền đến Center nếu là Album / Playlist
        if (type === 'album' || type === 'playlist') {
            if (onSelectLibraryItem) {
                onSelectLibraryItem({
                    ...item,
                    type
                });
            }
        } else if (type === 'song') {
            // Phát bài hát nếu là Bài hát
            if (onPlaySong) {
                onPlaySong(item, 'search');
            }
        } else if (type === 'artist') {
            const name = item.title || item.artist || '';
            onSelectArtist?.({ id: name, title: name, type: 'artist' });
            setIsOpen(true);
        } else if (type === 'user') {
            onSelectUser?.(item);
        }
    };

    const handleClearQuery = () => {
        setQuery("");
        setResults({ songs: [], albums: [], playlists: [], artists: [], users: [] });
    };

    return (
        <div className={`${styles['search-bar-wrapper']} ${isPage ? styles.pageSearchBar : ''}`} ref={wrapperRef}>
            <div className={styles['input-container']}>
                <Search className={styles['icon-search']} size={20} />
                <input
                    ref={inputRef}
                    type="text"
                    maxLength={100}
                    className={`${styles['search-input']} ${shouldShowDropdown ? styles['active'] : ''}`}
                    placeholder={t("Tận hưởng giai điệu của bạn")}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onFocus={() => setIsOpen(true)}
                    onKeyDown={handleKeyDown}
                />
                {query && (
                    <Tooltip
                        text={t("Xóa tìm kiếm")}
                        placement="bottom"
                        wrapperStyle={{ position: 'absolute', right: 10, top: '50%', width: 28, height: 28, transform: 'translateY(-50%)' }}
                    >
                    <button
                        type="button"
                        className={styles['btn-clear-query']}
                        onClick={handleClearQuery}
                        aria-label={t("Xóa tìm kiếm")}
                    >
                        <X size={16} />
                    </button>
                    </Tooltip>
                )}
            </div>

            {shouldShowDropdown && (
                <SearchDropdown
                    query={query}
                    recentList={recentList}
                    onSelectRecent={handleSelectRecent}
                    onRemoveRecent={handleRemoveRecent}
                    onClearAllRecent={handleClearAllRecent}
                    results={results}
                    isLoading={isLoading}
                    onSelectItem={handleSelectItem}
                    isPage={isPage}
                />
            )}
        </div>
    );
};

export default SearchBar;
