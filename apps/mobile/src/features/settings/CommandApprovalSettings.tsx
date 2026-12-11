import type { EnvironmentId } from "@t3tools/contracts";
import { Menu } from "../../components/ui/Menu";
import { Pressable } from "react-native";
import { SettingsSwitchRow } from "./components/SettingsSwitchRow";
import { useProjects, useVisibleThreadShells } from "../../state/entities";
import { useReducer } from "react";
import {
  approvalChange,
  approvalScopeOptions,
  ruleScopeLabel,
  scopeKey,
  approvalCopy,
  approvalDraft,
  editApprovalDraft,
  reviewerChoices,
  reviewerDefaults,
  reviewerNames,
  type ApprovalSettings,
} from "@t3tools/client-runtime/command-approval-settings";
import { useMessages } from "gt-react-native";
import { View } from "react-native";
import { AppTextInput, AppText } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { SettingsSection } from "./components/SettingsSection";
import { ListChoiceRow } from "../../components/ui/ListChoiceRow";
export function CommandApprovalSettings({
  environmentId,
  saved,
  disabled,
  onSave,
}: {
  environmentId: EnvironmentId;
  saved: ApprovalSettings;
  disabled: boolean;
  onSave: (value: NonNullable<ApprovalSettings> | null) => void;
}) {
  const m = useMessages();
  const [draft, edit] = useReducer(editApprovalDraft, saved, approvalDraft);
  const projects = useProjects();
  const threads = useVisibleThreadShells();
  const options = approvalScopeOptions(environmentId, projects, threads, m);
  const change = approvalChange(draft, saved);
  const defaults = draft.provider === "off" ? null : reviewerDefaults[draft.provider];
  return (
    <SettingsSection title={m(approvalCopy.title)} footer={m(approvalCopy.description)}>
      {reviewerChoices.map((provider) => (
        <ListChoiceRow
          key={provider}
          label={m(reviewerNames[provider])}
          selected={draft.provider === provider}
          disabled={disabled}
          onPress={() => edit({ provider })}
        />
      ))}
      {(defaults || saved) && (
        <View className="gap-3 px-4 py-3">
          {defaults ? (
            <>
              <AppText>{m(approvalCopy.credential(defaults.key))}</AppText>
              <AppText>{m(approvalCopy.model)}</AppText>
              <AppTextInput
                className="min-h-12 rounded-xl bg-subtle px-3 py-2 text-base text-foreground"
                value={draft.model}
                accessibilityLabel={m(approvalCopy.model)}
                placeholder={defaults.model}
                editable={!disabled}
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={(text) => edit({ model: text })}
              />
              {draft.rules.map((rule) => (
                <View key={rule.id}>
                  {disabled ? (
                    <AppText>{ruleScopeLabel(rule.scope, options, m)}</AppText>
                  ) : (
                    <Menu
                      actions={Array.from(options, ([id, item]) => ({
                        id,
                        title: item.label,
                        state: id === scopeKey(rule.scope) ? "on" : "off",
                      }))}
                      onPressAction={({ nativeEvent }) => {
                        const target = options.get(nativeEvent.event);
                        if (target) edit({ id: rule.id, scope: target.scope });
                      }}
                    >
                      <Pressable accessibilityRole="button" className="min-h-12 justify-center">
                        <AppText>{ruleScopeLabel(rule.scope, options, m)}</AppText>
                      </Pressable>
                    </Menu>
                  )}
                  <SettingsSwitchRow
                    label={m(approvalCopy.enabled)}
                    value={rule.enabled}
                    disabled={disabled}
                    onValueChange={(enabled) => edit({ id: rule.id, enabled })}
                  />
                  <AppText>{m(approvalCopy.rule)}</AppText>
                  <AppTextInput
                    className="min-h-12 rounded-xl bg-subtle px-3 py-2 text-base text-foreground"
                    value={rule.text}
                    accessibilityLabel={m(approvalCopy.rule)}
                    placeholder={m(approvalCopy.rule)}
                    editable={!disabled}
                    multiline
                    onChangeText={(text) => edit({ id: rule.id, text })}
                  />
                  <Button
                    tone="text"
                    label={m(approvalCopy.remove)}
                    disabled={disabled}
                    onPress={() => edit({ remove: rule.id })}
                  />
                </View>
              ))}
              <Button
                label={m(approvalCopy.add)}
                disabled={disabled}
                onPress={() => edit({ add: true })}
              />
            </>
          ) : (
            <AppText>{m(approvalCopy.disable)}</AppText>
          )}
          <Button
            tone="primary"
            label={m(approvalCopy.save)}
            disabled={disabled || change === undefined}
            onPress={() => {
              if (change !== undefined) onSave(change);
            }}
          />
        </View>
      )}
    </SettingsSection>
  );
}
