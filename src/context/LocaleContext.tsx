import React, { createContext, useContext, useEffect, useState } from 'react';

export type AppLanguage = 'en-IN' | 'hi';

interface Translations {
  navOverview: string;
  navMyFiles: string;
  navRecent: string;
  navStarred: string;
  navShared: string;
  navTrash: string;
  navSettings: string;
  storageLabel: string;
  uploadBtn: string;
  searchPlaceholder: string;
  greetingMorning: string;
  greetingAfternoon: string;
  greetingEvening: string;
  openAllFiles: string;
  totalFiles: string;
  storageConsumed: string;
  availableSpace: string;
  sharedAndStarred: string;
  fileTypeDistribution: string;
  recentImages: string;
  recentFiles: string;
  newFolder: string;
  emptyTrash: string;
  foldersLabel: string;
  settingsTitle: string;
  settingsSubtitle: string;
  languageRegionTitle: string;
  languageRegionSubtitle: string;
  timezoneLabel: string;
  appearanceTitle: string;
  appearanceSubtitle: string;
  lightLabel: string;
  darkLabel: string;
  signOut: string;
}

const DICTIONARY: Record<AppLanguage, Translations> = {
  'en-IN': {
    navOverview: 'Overview',
    navMyFiles: 'My Files',
    navRecent: 'Recent',
    navStarred: 'Starred',
    navShared: 'Shared',
    navTrash: 'Trash',
    navSettings: 'Settings',
    storageLabel: 'Storage',
    uploadBtn: 'Upload',
    searchPlaceholder: 'Search files and folders...',
    greetingMorning: 'Namaste',
    greetingAfternoon: 'Namaste',
    greetingEvening: 'Namaste',
    openAllFiles: 'Open all files',
    totalFiles: 'Total files',
    storageConsumed: 'Storage consumed',
    availableSpace: 'Available space',
    sharedAndStarred: 'Shared & starred',
    fileTypeDistribution: 'File type distribution',
    recentImages: 'Recent images',
    recentFiles: 'Recent files',
    newFolder: 'New folder',
    emptyTrash: 'Empty Trash',
    foldersLabel: 'Folders',
    settingsTitle: 'Settings',
    settingsSubtitle: 'Manage your profile, language, appearance, security, and storage allocation.',
    languageRegionTitle: 'Language & regional time',
    languageRegionSubtitle: 'Choose English (India) or हिन्दी with Indian Standard Time (IST).',
    timezoneLabel: 'Indian Standard Time (IST)',
    appearanceTitle: 'Appearance',
    appearanceSubtitle: 'Choose between crisp light mode and low-glare dark mode.',
    lightLabel: 'Light',
    darkLabel: 'Dark',
    signOut: 'Sign out',
  },
  hi: {
    navOverview: 'अवलोकन',
    navMyFiles: 'मेरी फ़ाइलें',
    navRecent: 'हाल की',
    navStarred: 'स्टार की गई',
    navShared: 'साझा लिंक',
    navTrash: 'ट्रैश',
    navSettings: 'सेटिंग्स',
    storageLabel: 'स्टोरेज',
    uploadBtn: 'अपलोड',
    searchPlaceholder: 'फ़ाइलें और फ़ोल्डर खोजें...',
    greetingMorning: 'नमस्ते',
    greetingAfternoon: 'नमस्ते',
    greetingEvening: 'नमस्ते',
    openAllFiles: 'सभी फ़ाइलें खोलें',
    totalFiles: 'कुल फ़ाइलें',
    storageConsumed: 'उपयोग किया गया स्टोरेज',
    availableSpace: 'उपलब्ध स्थान',
    sharedAndStarred: 'साझा और स्टार की गई',
    fileTypeDistribution: 'फ़ाइल प्रकार वितरण',
    recentImages: 'हाल की छवियाँ',
    recentFiles: 'हाल की फ़ाइलें',
    newFolder: 'नया फ़ोल्डर',
    emptyTrash: 'ट्रैश खाली करें',
    foldersLabel: 'फ़ोल्डर',
    settingsTitle: 'सेटिंग्स',
    settingsSubtitle: 'अपनी प्रोफ़ाइल, भाषा, थीम, सुरक्षा और स्टोरेज कोटा प्रबंधित करें।',
    languageRegionTitle: 'भाषा और भारतीय समय',
    languageRegionSubtitle: 'English (India) या हिन्दी और भारतीय मानक समय (IST) चुनें।',
    timezoneLabel: 'भारतीय मानक समय (IST)',
    appearanceTitle: 'थीम',
    appearanceSubtitle: 'लाइट मोड या डार्क मोड चुनें।',
    lightLabel: 'लाइट',
    darkLabel: 'डार्क',
    signOut: 'साइन आउट',
  },
};

interface LocaleContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  useIst: boolean;
  setUseIst: (val: boolean) => void;
  t: Translations;
}

const LocaleContext = createContext<LocaleContextValue | undefined>(undefined);

const LANG_KEY = 'cloudvault_lang';
const IST_KEY = 'cloudvault_ist';

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_KEY);
      if (saved === 'hi' || saved === 'en-IN') return saved;
    } catch {
      // ignore
    }
    return 'en-IN';
  });

  const [useIst, setUseIstState] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(IST_KEY);
      if (saved === 'false') return false;
    } catch {
      // ignore
    }
    return true;
  });

  useEffect(() => {
    document.documentElement.lang = language === 'hi' ? 'hi' : 'en-IN';
    try {
      window.localStorage.setItem(LANG_KEY, language);
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    try {
      window.localStorage.setItem(IST_KEY, String(useIst));
    } catch {
      // ignore
    }
  }, [useIst]);

  return (
    <LocaleContext.Provider
      value={{
        language,
        setLanguage: setLanguageState,
        useIst,
        setUseIst: setUseIstState,
        t: DICTIONARY[language],
      }}
    >
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useLocale must be used within LocaleProvider');
  return ctx;
}
