import React from "react";
import styles from "./SearchDropdown.module.css";
import { Search } from "lucide-react";
import RecentSearches from "../RecentSearches/RecentSearches";
import SearchResults from "../SearchResults/SearchResults";
import { usePreferences } from '../../../context/PreferencesContext';

const SearchDropdown = ({
    query = "",
    recentList = [],
    onSelectRecent,
    onRemoveRecent,
    onClearAllRecent,
    results,
    isLoading = false,
    onSelectItem,
    isPage = false
}) => {
    const { t } = usePreferences();
    const isQueryEmpty = !query.trim();

    return (
        <div className={isPage ? styles.pageDropdown : `${styles['dropdown-container']} liquid-glass-panel`} onMouseDown={(e) => e.stopPropagation()}>
            {isQueryEmpty ? (
                <>
                    <div className={styles['hint-bar']}>
                        <Search size={16} className={styles['hint-icon']} />
                        <span className={styles['hint-text']}>{t('Nhập vào ô tìm kiếm')}</span>
                    </div>

                    <RecentSearches
                        isPage={isPage}
                        recentList={recentList}
                        onSelectRecent={onSelectRecent}
                        onRemoveRecent={onRemoveRecent}
                        onClearAll={onClearAllRecent}
                    />
                </>
            ) : (
                <SearchResults
                    isPage={isPage}
                    results={results}
                    isLoading={isLoading}
                    onSelectItem={onSelectItem}
                />
            )}
        </div>
    );
};

export default SearchDropdown;
