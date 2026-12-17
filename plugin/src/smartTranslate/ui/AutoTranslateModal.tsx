/*
 * SmartTranslate — quick auto-translation options modal.
 * GPL-3.0-or-later.
 */

import { Switch } from "@components/Switch";
import type { RenderModalProps } from "@vencord/discord-types";
import { Modal, openModal, Select, useState } from "@webpack/common";

import { clampHistoryLimit, HISTORY_LIMIT_OPTIONS } from "../core/autoTranslate";
import { resolveLocale, t } from "../core/i18n";
import { settings } from "../settings";
import { cl, saveAutoTranslatePreferences } from "../utils";

export function openAutoTranslateModal(): void {
    openModal(modalProps => <AutoTranslateModal modalProps={modalProps} />);
}

function AutoTranslateModal({ modalProps }: { modalProps: RenderModalProps; }) {
    const { uiLanguage, autoTranslate, autoTranslateIncoming, incomingHistoryLimit } = settings.use([
        "uiLanguage",
        "autoTranslate",
        "autoTranslateIncoming",
        "incomingHistoryLimit"
    ]);
    const locale = resolveLocale(uiLanguage);

    const [outgoing, setOutgoing] = useState(Boolean(autoTranslate));
    const [incoming, setIncoming] = useState(Boolean(autoTranslateIncoming));
    const [limit, setLimit] = useState(clampHistoryLimit(incomingHistoryLimit));

    const historyOptions = HISTORY_LIMIT_OPTIONS.map(value => ({
        label: value === 0
            ? t(locale, "modal.history.none")
            : t(locale, "modal.history.count", { count: value }),
        value: String(value),
        default: value === limit
    }));

    return (
        <Modal
            {...modalProps}
            title={t(locale, "modal.title")}
            subtitle={t(locale, "modal.subtitle")}
            actions={[
                {
                    text: t(locale, "modal.cancel"),
                    variant: "secondary",
                    onClick: modalProps.onClose
                },
                {
                    text: t(locale, "modal.save"),
                    variant: "primary",
                    onClick: () => {
                        saveAutoTranslatePreferences({
                            autoTranslate: outgoing,
                            autoTranslateIncoming: incoming,
                            incomingHistoryLimit: limit
                        });
                        modalProps.onClose();
                    }
                }
            ]}
        >
            <div className={cl("auto-modal")}>
                <label className={cl("auto-row")}>
                    <span className={cl("auto-copy")}>
                        <span className={cl("auto-label")}>
                            {t(locale, "settings.autoTranslate.displayName")}
                        </span>
                        <span className={cl("auto-description")}>
                            {t(locale, "modal.outgoing.description")}
                        </span>
                    </span>
                    <Switch checked={outgoing} onChange={setOutgoing} />
                </label>

                <label className={cl("auto-row")}>
                    <span className={cl("auto-copy")}>
                        <span className={cl("auto-label")}>
                            {t(locale, "settings.autoTranslateIncoming.displayName")}
                        </span>
                        <span className={cl("auto-description")}>
                            {t(locale, "modal.incoming.description")}
                        </span>
                    </span>
                    <Switch checked={incoming} onChange={setIncoming} />
                </label>

                {incoming
                    ? (
                        <div className={cl("auto-history")}>
                            <span className={cl("auto-label")}>
                                {t(locale, "modal.history.displayName")}
                            </span>
                            <span className={cl("auto-description")}>
                                {t(locale, "modal.history.description")}
                            </span>
                            <Select
                                placeholder={t(locale, "modal.history.displayName")}
                                options={historyOptions}
                                closeOnSelect={true}
                                select={value => setLimit(clampHistoryLimit(Number(value)))}
                                isSelected={value => Number(value) === limit}
                                serialize={value => value}
                            />
                        </div>
                    )
                    : null}
            </div>
        </Modal>
    );
}
