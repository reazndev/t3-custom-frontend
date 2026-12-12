import { useGT } from "gt-react";

import { useLocalStorage } from "~/hooks/useLocalStorage";
import { EMPTY_KOMODO_CONFIG, KOMODO_STORAGE_KEY, KomodoConfig } from "~/lib/komodo";
import { DraftInput } from "../ui/draft-input";
import { Switch } from "../ui/switch";
import { SecretInput } from "./SecretInput";
import { SettingsRow, SettingsSection } from "./settingsLayout";

/** The Komodo server the repository page reads stacks from, saved on this device only. */
export function KomodoSettings() {
  const gt = useGT();
  const [config, setConfig] = useLocalStorage(
    KOMODO_STORAGE_KEY,
    EMPTY_KOMODO_CONFIG,
    KomodoConfig,
  );
  const save = (patch: Partial<KomodoConfig>) => setConfig((current) => ({ ...current, ...patch }));

  return (
    <SettingsSection
      id="komodo"
      title={gt`Komodo`}
      description={gt`Shows the stacks each project deploys on its repository page. Saved on this device only; Komodo must allow this app's origin.`}
    >
      <SettingsRow
        title={gt`Address`}
        control={
          <DraftInput
            aria-label={gt`Komodo address`}
            placeholder="https://komodo.example.com"
            autoCapitalize="none"
            spellCheck={false}
            value={config.url}
            onCommit={(url) => save({ url: url.trim() })}
          />
        }
      />
      <SettingsRow
        title={gt`API key`}
        control={
          <SecretInput
            aria-label={gt`Komodo API key`}
            configured={config.apiKey !== ""}
            value=""
            onCommit={(apiKey) => save({ apiKey: apiKey.trim() })}
          />
        }
      />
      <SettingsRow
        title={gt`API secret`}
        control={
          <SecretInput
            aria-label={gt`Komodo API secret`}
            configured={config.apiSecret !== ""}
            value=""
            onCommit={(apiSecret) => save({ apiSecret: apiSecret.trim() })}
          />
        }
      />
      <SettingsRow
        title={gt`Allow redeploy`}
        description={gt`Shows a redeploy button on each stack. The key then needs execute access.`}
        control={
          <Switch
            checked={config.allowRedeploy}
            onCheckedChange={(checked) => save({ allowRedeploy: Boolean(checked) })}
            aria-label={gt`Allow redeploy`}
          />
        }
      />
    </SettingsSection>
  );
}
