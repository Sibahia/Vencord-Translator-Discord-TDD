/*
 * SmartTranslate — API key field with an in-field visibility toggle.
 * GPL-3.0-or-later.
 */

import { EyeIcon } from "@components/Icons";
import { SettingsSection } from "@components/settings/tabs/plugins/components/Common";
import { TextInput, Tooltip, useState } from "@webpack/common";

import { t, type Locale } from "../core/i18n";
import { cl } from "../utils";

interface ApiKeyFieldProps {
    id: string;
    label: string;
    description: string;
    value: string;
    locale: Locale;
    onChange(value: string): void;
}

function EyeOffIcon({ className }: { className?: string; }) {
    return (
        <svg
            className={className}
            viewBox="0 0 24 24"
            width={20}
            height={20}
            aria-hidden="true"
        >
            <path
                fill="currentColor"
                d="M12 6.5c2.76 0 5 2.24 5 5 0 .51-.1 1-.24 1.46l3.06 3.06c1.39-1.23 2.49-2.77 3.18-4.53C21.27 7.11 17 4 12 4c-1.27 0-2.49.2-3.64.57l2.17 2.17c.47-.14.96-.24 1.47-.24ZM2.71 3.16c-.39.39-.39 1.02 0 1.41l1.97 1.97C3.06 7.83 1.77 9.53 1 11.5 2.73 15.89 7 19 12 19c1.52 0 2.97-.3 4.31-.82l2.72 2.72c.39.39 1.02.39 1.41 0 .39-.39.39-1.02 0-1.41L4.13 3.16c-.39-.39-1.03-.39-1.42 0ZM12 16.5c-2.76 0-5-2.24-5-5 0-.77.18-1.5.49-2.14l1.57 1.57c-.03.18-.06.37-.06.57 0 1.66 1.34 3 3 3 .2 0 .38-.03.57-.07L14.14 16c-.65.32-1.37.5-2.14.5Zm2.97-5.33c-.15-1.4-1.25-2.49-2.64-2.64l2.64 2.64Z"
            />
        </svg>
    );
}

export function ApiKeyField({ id, label, description, value, locale, onChange }: ApiKeyFieldProps) {
    const [showApiKey, setShowApiKey] = useState(false);
    const toggleLabel = t(locale, showApiKey ? "settings.apiKey.hide" : "settings.apiKey.show");

    return (
        <SettingsSection name={label} id={id} description={description}>
            <div className={cl("apikey-field")}>
                <TextInput
                    type={showApiKey ? "text" : "password"}
                    value={value}
                    onChange={onChange}
                    maxLength={null}
                />
                <Tooltip text={toggleLabel}>
                    {tooltipProps => (
                        <button
                            {...tooltipProps}
                            type="button"
                            className={cl("apikey-toggle")}
                            aria-label={toggleLabel}
                            onClick={() => setShowApiKey(visible => !visible)}
                        >
                            {showApiKey
                                ? <EyeOffIcon className={cl("apikey-eye")} />
                                : <EyeIcon className={cl("apikey-eye")} />}
                        </button>
                    )}
                </Tooltip>
            </div>
        </SettingsSection>
    );
}
