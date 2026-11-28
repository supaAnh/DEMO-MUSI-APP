import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getPreferences, updatePreferences } from '../api/preferences';
import { translate } from './messages';

const PreferencesContext = createContext(null);
const DEFAULT_PREFERENCES = { themeMode: 'dark', language: 'vi' };

export const PreferencesProvider = ({ children }) => {
    const location = useLocation();
    const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
    const [userId, setUserId] = useState(null);
    const [isLoaded, setIsLoaded] = useState(false);

    useEffect(() => {
        document.documentElement.dataset.theme = preferences.themeMode;
        document.documentElement.lang = preferences.language;
    }, [preferences]);

    useEffect(() => {
        if (location.pathname === '/login') {
            setUserId(null);
            setPreferences(DEFAULT_PREFERENCES);
            setIsLoaded(true);
            return;
        }
        let active = true;
        getPreferences().then(remote => {
            if (!active) return;
            setUserId(remote.userId);
            setPreferences({ themeMode: remote.themeMode || 'dark', language: remote.language || 'vi' });
        }).catch(() => {
            if (active) setPreferences(DEFAULT_PREFERENCES);
        }).finally(() => { if (active) setIsLoaded(true); });
        return () => { active = false; };
    }, [location.pathname]);

    const updatePreference = useCallback(async (key, value) => {
        const field = key === 'themeMode' ? 'themeMode' : 'language';
        const allowed = field === 'themeMode' ? ['dark', 'light'] : ['vi', 'en'];
        if (!allowed.includes(value)) return;
        const previous = preferences;
        setPreferences(current => ({ ...current, [field]: value }));
        try {
            const saved = await updatePreferences({ [field]: value });
            setUserId(saved.userId);
            setPreferences({ themeMode: saved.themeMode, language: saved.language });
        } catch (error) {
            setPreferences(previous);
            throw error;
        }
    }, [preferences]);

    const value = useMemo(() => ({
        ...preferences,
        userId,
        isLoaded,
        t: (text) => translate(text, preferences.language),
        setThemeMode: (value) => updatePreference('themeMode', value),
        setLanguage: (value) => updatePreference('language', value),
    }), [preferences, userId, isLoaded, updatePreference]);

    return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
};

export const usePreferences = () => {
    const context = useContext(PreferencesContext);
    if (!context) throw new Error('usePreferences must be used inside PreferencesProvider');
    return context;
};
