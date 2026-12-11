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
import { useMessages } from "gt-react";
import { AuthProvidersManageScope, isManagedSettingPath } from "@t3tools/contracts";
import { useEnvironmentProviders } from "../../state/environments";
import { useEnvironmentScope } from "../../state/session";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { useSettingsScope } from "./SettingsScopeContext";
import {
  SettingsSection,
  useSettingsSearchTargetId,
  useSettingsSearchTarget,
} from "./settingsLayout";
import { SettingsScopeNotice } from "./SettingsScopeNotice";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";
import { Select, SelectItem, SelectTrigger, SelectValue, SelectPopup } from "../ui/select";
export function ModelRoutingSettings() {
  const m = useMessages();
  const { targets, scope, connectedEnvironments } = useSettingsScope();
  const target = targets.length === 1 ? targets[0] : undefined;
  const policy = connectedEnvironments.find((e) => e.environmentId === target?.environmentId)
    ?.serverConfig?.managedPolicy;
  const permitted = useEnvironmentScope(target?.environmentId ?? null, AuthProvidersManageScope);
  const update = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: true });
  const [saving, setSaving] = useState(false);
  if (scope.kind === "project" || scope.kind === "checkout") return null;
  return (
    <SettingsSection
      id="model-routing"
      title={m(routingCopy.title)}
      description={m(routingCopy.purpose)}
    >
      {target ? (
        <RoutingForm
          key={JSON.stringify([target.environmentId, target.settings.modelRouting])}
          environmentId={target.environmentId}
          saved={target.settings.modelRouting}
          disabled={
            saving || !permitted || !!(policy && isManagedSettingPath(policy, "modelRouting"))
          }
          onSave={async (modelRouting) => {
            setSaving(true);
            try {
              await update({
                environmentId: target.environmentId,
                input: { patch: { modelRouting } },
              });
            } finally {
              setSaving(false);
            }
          }}
        />
      ) : (
        <SettingsScopeNotice inline target="environment">
          {m(routingCopy.pickEnvironment)}
        </SettingsScopeNotice>
      )}
    </SettingsSection>
  );
}
function RoutingForm({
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
  const criteriaTarget = useSettingsSearchTargetId() === "model-routing-criteria";
  const criteriaRef = useSettingsSearchTarget<HTMLButtonElement>("model-routing-criteria");
  const [questions, setQuestions] = useState(criteriaTarget);
  const providers = useEnvironmentProviders().get(environmentId) ?? [];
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
    <fieldset disabled={disabled} className="grid gap-3 p-4">
      <div className="flex items-center justify-between">
        <span>{m(approvalCopy.provider)}</span>
        <div className="w-44">
          <Select
            disabled={disabled}
            value={draft.provider}
            onValueChange={(p) => {
              if (p) pick(p);
            }}
          >
            <SelectTrigger aria-label={m(approvalCopy.provider)} size="sm">
              <SelectValue>{m(reviewerNames[draft.provider])}</SelectValue>
            </SelectTrigger>
            <SelectPopup>
              {reviewerChoices.map((p) => (
                <SelectItem key={p} value={p}>
                  {m(reviewerNames[p])}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </div>
      </div>
      {defaults && (
        <>
          <p>{m(approvalCopy.credential(defaults.key))}</p>
          <label className="grid gap-1 text-sm">
            {m(approvalCopy.model)}
            <Input
              value={draft.model}
              placeholder={defaults.model}
              onChange={(event) => {
                const text = event.target.value;
                setDraft({ ...draft, model: text });
              }}
            />
          </label>
          <label className="grid gap-1 text-sm">
            {m(routingCopy.rules)}
            <Textarea
              value={draft.rules}

              onChange={(event) => {
                const text = event.target.value;
                setDraft({ ...draft, rules: text });
              }}
            />
          </label>
          <label className="grid gap-1 text-sm">
            {m(routingCopy.candidates)}
            <Input
              value={search}
              placeholder={m(routingCopy.search)}
              onChange={(event) => {
                const text = event.target.value;
                setSearch(text);
              }}
            />
          </label>
          <p>{m(routingCopy.count)}</p>
          <div className="grid max-h-52 gap-1 overflow-y-auto">
            {choices.map((c) => (
              <label key={modelKey(c)} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={selected.has(modelKey(c))}
                  disabled={disabled || (!selected.has(modelKey(c)) && selected.size >= 64)}
                  onChange={() =>
                    setDraft({ ...draft, candidates: toggleCandidate(draft.candidates, c) })
                  }
                />
                {c.instanceId} / {c.model}
              </label>
            ))}
          </div>
          <Button
            size="sm"
            variant="outline"

            ref={criteriaRef}
            id="model-routing-criteria"
            aria-expanded={questions}
            onClick={() => setQuestions(!questions)}
          >
            {m(routingCopy.editCriteria)}
          </Button>
          {questions &&
            (["categories", "tools"] as const).map((attribute) => (
              <label key={attribute} className="grid gap-1 text-sm">
                {m(routingCopy[attribute])}
                <Textarea
                  value={draft[attribute]}

                  onChange={(event) => {
                    const text = event.target.value;
                    setDraft({
                      ...draft,
                      [attribute]: text,
                    });
                  }}
                />
              </label>
            ))}
          {questions &&
            RoutingAttributes.map((attribute) => (
              <label key={attribute} className="grid gap-1 text-sm">
                {m(routingCopy[attribute])}
                <Textarea
                  value={draft.instructions[attribute]}

                  onChange={(event) => {
                    const text = event.target.value;
                    setDraft({
                      ...draft,
                      instructions: { ...draft.instructions, [attribute]: text },
                    });
                  }}
                />
              </label>
            ))}
        </>
      )}
      {(defaults || saved) && (
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || !changed}
          onClick={() => {
            if (value !== undefined) onSave(value);
          }}
        >
          {m(approvalCopy.save)}
        </Button>
      )}
    </fieldset>
  );
}
