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
import { useMessages } from "gt-react-native";
import { useAtomValue } from "@effect/atom-react";
import { environmentPresentations } from "../../state/presentation";
import { View } from "react-native";
import { AppText, AppTextInput } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { ListChoiceRow } from "../../components/ui/ListChoiceRow";
import { SettingsSection } from "./components/SettingsSection";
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
  return (
    <SettingsSection title={m(routingCopy.title)} footer={m(routingCopy.purpose)}>
      <View className="gap-3 px-4 py-3">
        {reviewerChoices.map((p) => (
          <ListChoiceRow
            key={p}
            label={m(reviewerNames[p])}
            selected={p === draft.provider}
            disabled={disabled}
            onPress={() => pick(p)}
          />
        ))}
        {defaults && (
          <>
            <AppText>{m(approvalCopy.credential(defaults.key))}</AppText>
            <View>
              <AppText>{m(approvalCopy.model)}</AppText>
              <AppTextInput
                className="min-h-12 rounded-xl bg-subtle px-3 py-2 text-base text-foreground"
                accessibilityLabel={m(approvalCopy.model)}
                value={draft.model}
                editable={!disabled}
                placeholder={defaults.model}
                onChangeText={(text) => {
                  setDraft({ ...draft, model: text });
                }}
              />
            </View>
            <View>
              <AppText>{m(routingCopy.rules)}</AppText>
              <AppTextInput
                className="min-h-12 rounded-xl bg-subtle px-3 py-2 text-base text-foreground"
                accessibilityLabel={m(routingCopy.rules)}
                value={draft.rules}
                editable={!disabled}

                multiline
                onChangeText={(text) => {
                  setDraft({ ...draft, rules: text });
                }}
              />
            </View>
            <View>
              <AppText>{m(routingCopy.candidates)}</AppText>
              <AppTextInput
                className="min-h-12 rounded-xl bg-subtle px-3 py-2 text-base text-foreground"
                accessibilityLabel={m(routingCopy.candidates)}
                value={search}
                editable={!disabled}
                placeholder={m(routingCopy.search)}
                onChangeText={(text) => {
                  setSearch(text);
                }}
              />
            </View>
            <AppText>{m(routingCopy.count)}</AppText>
            {choices.map((c) => (
              <ListChoiceRow
                key={modelKey(c)}
                label={`${c.instanceId} / ${c.model}`}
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
                <View key={attribute}>
                  <AppText>{m(routingCopy[attribute])}</AppText>
                  <AppTextInput
                    className="min-h-12 rounded-xl bg-subtle px-3 py-2 text-base text-foreground"
                    accessibilityLabel={m(routingCopy[attribute])}
                    value={draft[attribute]}
                    editable={!disabled}

                    multiline
                    onChangeText={(text) => {
                      setDraft({
                        ...draft,
                        [attribute]: text,
                      });
                    }}
                  />
                </View>
              ))}
            {questions &&
              RoutingAttributes.map((attribute) => (
                <View key={attribute}>
                  <AppText>{m(routingCopy[attribute])}</AppText>
                  <AppTextInput
                    className="min-h-12 rounded-xl bg-subtle px-3 py-2 text-base text-foreground"
                    accessibilityLabel={m(routingCopy[attribute])}
                    value={draft.instructions[attribute]}
                    editable={!disabled}

                    multiline
                    onChangeText={(text) => {
                      setDraft({
                        ...draft,
                        instructions: { ...draft.instructions, [attribute]: text },
                      });
                    }}
                  />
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
    </SettingsSection>
  );
}
