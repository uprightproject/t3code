import { useAtomValue } from "@effect/atom-react";
import { environmentProjects, environmentThreadShells } from "../../state/threads.ts";
import { MenuOverlay } from "../../ui/MenuButton.tsx";
import { ToggleRow } from "./controls.tsx";
import type { EnvironmentId } from "@t3tools/contracts";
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
import { useMessages } from "../../i18n/messages.ts";
import { TextInput, View } from "nitro-ui-renderer";
import { Button } from "../../ui/Button.tsx";
import { GroupedSection } from "../../ui/Grouped.tsx";
import { ChoiceRow, Note } from "./controls.tsx";
import { useTheme } from "../../ui/theme.ts";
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
  const projects = useAtomValue(environmentProjects.projectsAtom);
  const threads = useAtomValue(environmentThreadShells.visibleThreadShellsAtom);
  const options = approvalScopeOptions(environmentId, projects, threads, m);
  const change = approvalChange(draft, saved);
  const defaults = draft.provider === "off" ? null : reviewerDefaults[draft.provider];
  const theme = useTheme();
  return (
    <GroupedSection title={m(approvalCopy.title)} footer={m(approvalCopy.description)}>
      {reviewerChoices.map((provider) => (
        <ChoiceRow
          key={provider}
          title={m(reviewerNames[provider])}
          selected={draft.provider === provider}
          disabled={disabled}
          onPress={() => edit({ provider })}
        />
      ))}
      {(defaults || saved) && (
        <View
          layout={{ gap: 10, paddingLeft: 18, paddingRight: 18, paddingTop: 10, paddingBottom: 14 }}
        >
          {defaults ? (
            <>
              <Note>{m(approvalCopy.credential(defaults.key))}</Note>
              <Note>{m(approvalCopy.model)}</Note>
              <View
                layout={{ paddingLeft: 10, paddingRight: 10 }}
                style={{ background: theme.inputBackground, cornerRadius: 10 }}
              >
                <TextInput
                  key={draft.provider}
                  defaultValue={draft.model}
                  placeholder={defaults.model}
                  layout={{ minHeight: 44 }}
                  onBeforeTextChange={(e) => (disabled ? e.text : e.proposedText)}
                  onTextChanged={({ text }) => edit({ model: text })}
                />
              </View>
              {draft.rules.map((rule) => (
                <View key={rule.id}>
                  <View layout={{ minHeight: 44, justifyContent: "center" }}>
                    <Note>{ruleScopeLabel(rule.scope, options, m)}</Note>
                    {!disabled && (
                      <MenuOverlay
                        accessibilityTitle={m(approvalCopy.appliesTo)}
                        items={Array.from(options, ([key, item]) => ({
                          id: key,
                          title: item.label,
                          on: key === scopeKey(rule.scope),
                          group: "scope",
                        }))}
                        onSelect={(key) => {
                          const target = options.get(key);
                          if (target) edit({ id: rule.id, scope: target.scope });
                        }}
                      />
                    )}
                  </View>
                  <ToggleRow
                    title={m(approvalCopy.enabled)}
                    disabled={disabled}
                    value={rule.enabled}
                    onChange={(enabled) => edit({ id: rule.id, enabled })}
                  />
                  <Note>{m(approvalCopy.rule)}</Note>
                  <View
                    layout={{ paddingLeft: 10, paddingRight: 10 }}
                    style={{ background: theme.inputBackground, cornerRadius: 10 }}
                  >
                    <TextInput
                      key={rule.id}
                      defaultValue={rule.text}
                      placeholder={m(approvalCopy.rule)}
                      multiline
                      layout={{ minHeight: 68 }}
                      onBeforeTextChange={(e) => (disabled ? e.text : e.proposedText)}
                      onTextChanged={({ text }) => edit({ id: rule.id, text })}
                    />
                  </View>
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
            <Note>{m(approvalCopy.disable)}</Note>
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
    </GroupedSection>
  );
}
