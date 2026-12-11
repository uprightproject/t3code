import { useState } from "react";
import { RoutingAttributes, type ServerSettings, type EnvironmentId } from "@t3tools/contracts";
import {
  approvalCopy,
  reviewerChoices,
  reviewerNames,
  reviewerDefaults,
} from "@t3tools/client-runtime/command-approval-settings";
import {
  routingCopy,
  routingDraft,
  routingValue,
  candidateOptions,
  modelKey,
  toggleCandidate,
} from "@t3tools/client-runtime/model-routing";
import { useMessages } from "../../i18n/messages.ts";
import { useAtomValue } from "@effect/atom-react";
import { environmentPresentations } from "../../state/environments.ts";
import { View, TextInput } from "nitro-ui-renderer";
import { GroupedSection } from "../../ui/Grouped.tsx";
import { Button } from "../../ui/Button.tsx";
import { ChoiceRow, Note } from "./controls.tsx";
import { useTheme } from "../../ui/theme.ts";
export function ModelRoutingSettings({
  environmentId,
  saved,
  disabled,
  onSave,
}: {
  environmentId: EnvironmentId;
  saved: ServerSettings["modelRouting"];
  disabled: boolean;
  onSave: (value: NonNullable<ServerSettings["modelRouting"]> | null) => void;
}) {
  const m = useMessages();
  const [draft, setDraft] = useState(() => routingDraft(saved));
  const [search, setSearch] = useState("");
  const [questions, setQuestions] = useState(false);
  const providers =
    useAtomValue(environmentPresentations.providersByEnvironmentAtom).get(environmentId) ?? [];
  const choices = candidateOptions(providers, draft.candidates, search);
  const selected = new Set(draft.candidates.map(modelKey));
  const value = routingValue(draft);
  const changed =
    value !== undefined &&
    JSON.stringify(value) !== JSON.stringify(routingValue(routingDraft(saved)));
  const defaults = draft.provider === "off" ? null : reviewerDefaults[draft.provider];
  const pick = (provider: typeof draft.provider) =>
    setDraft({ ...draft, provider, model: provider === draft.provider ? draft.model : "" });
  const theme = useTheme();
  return (
    <GroupedSection title={m(routingCopy.title)} footer={m(routingCopy.purpose)}>
      <View layout={{ gap: 8, padding: 12 }}>
        {reviewerChoices.map((p) => (
          <ChoiceRow
            key={p}
            title={m(reviewerNames[p])}
            selected={p === draft.provider}
            disabled={disabled}
            onPress={() => pick(p)}
          />
        ))}
        {defaults && (
          <>
            <Note>{m(approvalCopy.credential(defaults.key))}</Note>
            <View layout={{ gap: 4 }}>
              <Note>{m(approvalCopy.model)}</Note>
              <View
                layout={{ paddingLeft: 10, paddingRight: 10 }}
                style={{ background: theme.inputBackground, cornerRadius: 8 }}
              >
                <TextInput
                  key={draft.provider}
                  defaultValue={draft.model}
                  placeholder={defaults.model}
                  layout={{ minHeight: 40 }}
                  onBeforeTextChange={(e) => (disabled ? e.text : e.proposedText)}
                  onTextChanged={({ text }) => {
                    setDraft({ ...draft, model: text });
                  }}
                />
              </View>
            </View>
            <View layout={{ gap: 4 }}>
              <Note>{m(routingCopy.rules)}</Note>
              <View
                layout={{ paddingLeft: 10, paddingRight: 10 }}
                style={{ background: theme.inputBackground, cornerRadius: 8 }}
              >
                <TextInput
                  defaultValue={draft.rules}

                  multiline
                  layout={{ minHeight: 64 }}
                  onBeforeTextChange={(e) => (disabled ? e.text : e.proposedText)}
                  onTextChanged={({ text }) => {
                    setDraft({ ...draft, rules: text });
                  }}
                />
              </View>
            </View>
            <View layout={{ gap: 4 }}>
              <Note>{m(routingCopy.candidates)}</Note>
              <View
                layout={{ paddingLeft: 10, paddingRight: 10 }}
                style={{ background: theme.inputBackground, cornerRadius: 8 }}
              >
                <TextInput
                  defaultValue={search}
                  placeholder={m(routingCopy.search)}
                  layout={{ minHeight: 40 }}
                  onBeforeTextChange={(e) => (disabled ? e.text : e.proposedText)}
                  onTextChanged={({ text }) => {
                    setSearch(text);
                  }}
                />
              </View>
            </View>
            <Note>{m(routingCopy.count)}</Note>
            {choices.map((c) => (
              <ChoiceRow
                key={modelKey(c)}
                title={`${c.instanceId} / ${c.model}`}
                selected={selected.has(modelKey(c))}
                disabled={disabled || (!selected.has(modelKey(c)) && selected.size >= 64)}
                onPress={() =>
                  setDraft({ ...draft, candidates: toggleCandidate(draft.candidates, c) })
                }
              />
            ))}
            <Button
              label={m(routingCopy.editCriteria)}

              onPress={() => setQuestions(!questions)}
            />
            {questions &&
              (["categories", "tools"] as const).map((attribute) => (
                <View key={attribute} layout={{ gap: 4 }}>
                  <Note>{m(routingCopy[attribute])}</Note>
                  <View
                    layout={{ paddingLeft: 10, paddingRight: 10 }}
                    style={{ background: theme.inputBackground, cornerRadius: 8 }}
                  >
                    <TextInput
                      defaultValue={draft[attribute]}

                      multiline
                      layout={{ minHeight: 64 }}
                      onBeforeTextChange={(e) => (disabled ? e.text : e.proposedText)}
                      onTextChanged={({ text }) => {
                        setDraft({
                          ...draft,
                          [attribute]: text,
                        });
                      }}
                    />
                  </View>
                </View>
              ))}
            {questions &&
              RoutingAttributes.map((attribute) => (
                <View key={attribute} layout={{ gap: 4 }}>
                  <Note>{m(routingCopy[attribute])}</Note>
                  <View
                    layout={{ paddingLeft: 10, paddingRight: 10 }}
                    style={{ background: theme.inputBackground, cornerRadius: 8 }}
                  >
                    <TextInput
                      defaultValue={draft.instructions[attribute]}

                      multiline
                      layout={{ minHeight: 64 }}
                      onBeforeTextChange={(e) => (disabled ? e.text : e.proposedText)}
                      onTextChanged={({ text }) => {
                        setDraft({
                          ...draft,
                          instructions: { ...draft.instructions, [attribute]: text },
                        });
                      }}
                    />
                  </View>
                </View>
              ))}
          </>
        )}
        {(defaults || saved) && (
          <Button
            label={m(approvalCopy.save)}
            disabled={disabled || !changed}
            onPress={() => {
              if (value !== undefined) onSave(value);
            }}
          />
        )}
      </View>
    </GroupedSection>
  );
}
