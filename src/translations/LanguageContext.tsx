import React, { createContext, useContext, useEffect, useState, PropsWithChildren } from "react";
import { storage } from "@/src/utils/storage";
import { translations } from "./translations";

type Language = "en" | "hi";

type LanguageContextType = {
    language: Language;
    setLanguage: (lang: Language) => void;
    t: typeof translations.en;
};

const LANGUAGE_KEY = "app_language";

const LanguageContext = createContext<LanguageContextType | null>(null);

export function LanguageProvider(
    props: PropsWithChildren
) {
    const { children } = props;
    const [language, setLanguage] = useState<Language>("en");
    const [loaded, setLoaded] = useState(false);

    useEffect(() => {
        (async () => {
            const saved = await storage.getItem<Language>(
                LANGUAGE_KEY,
                "en"
            );

            if (saved === "en" || saved === "hi") {
                setLanguage(saved);
            }

            setLoaded(true);
        })();
    }, []);

    useEffect(() => {
        if (!loaded) return;
        storage.setItem(LANGUAGE_KEY, language);
    }, [language, loaded]);

    return (
        <LanguageContext.Provider
            value={{
                language,
                setLanguage,
                t: translations[language],
            }}
        >
            {children}
        </LanguageContext.Provider>
    );
}

export function useLanguage() {
    const ctx = useContext(LanguageContext);

    if (!ctx) {
        throw new Error("useLanguage must be used inside LanguageProvider");
    }

    return ctx;
}