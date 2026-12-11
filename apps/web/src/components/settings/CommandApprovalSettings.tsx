import { Switch } from "../ui/switch";
import { useProjects, useVisibleThreadShells } from "../../state/entities";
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
import {
  AuthProvidersManageScope,
  isManagedSettingPath,
  type EnvironmentId,
} from "@t3tools/contracts";
import { useMessages } from "gt-react";
import { useReducer, useState } from "react";
import { useEnvironmentScope } from "../../state/session";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SettingsSection } from "./settingsLayout";
import { useSettingsScope } from "./SettingsScopeContext";
import { SettingsScopeNotice } from "./SettingsScopeNotice";

export function CommandApprovalSettings() {
  const m = useMessages();
  const { scope, targets, connectedEnvironments } = useSettingsScope();
  const target = targets.length === 1 ? targets[0] : undefined;
  const policy = connectedEnvironments[0]?.serverConfig?.managedPolicy;
  const allowed = useEnvironmentScope(target?.environmentId ?? null, AuthProvidersManageScope);
  if (scope.kind === "project" || scope.kind === "checkout") return null;
  const saved = target?.settings.commandApprovalReview;
  return (
    <SettingsSection
      id="command-approval-rules"
      title={m(approvalCopy.title)}
      description={m(approvalCopy.description)}
    >
      {target ? (
        <ApprovalForm
          key={JSON.stringify([target.environmentId, saved])}
          environmentId={target.environmentId}
          saved={saved}
          disabled={
            !allowed || Boolean(policy && isManagedSettingPath(policy, "commandApprovalReview"))
          }
        />
      ) : (
        <SettingsScopeNotice inline target="environment">
          {m(approvalCopy.scope)}
        </SettingsScopeNotice>
      )}
    </SettingsSection>
  );
}

function ApprovalForm({
  saved,
  environmentId,
  disabled,
}: {
  saved: ApprovalSettings;
  environmentId: EnvironmentId;
  disabled: boolean;
}) {
  const m = useMessages();
  const [draft, edit] = useReducer(editApprovalDraft, saved, approvalDraft);
  const [saving, setSaving] = useState(false);
  const update = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: true });
  const projects = useProjects();
  const threads = useVisibleThreadShells();
  const options = approvalScopeOptions(environmentId, projects, threads, m);
  const change = approvalChange(draft, saved);
  const defaults = draft.provider === "off" ? null : reviewerDefaults[draft.provider];
  return (
    <fieldset disabled={disabled || saving} className="grid gap-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="shrink-0">{m(approvalCopy.provider)}</span>
        <div className="w-44">
          <Select
            value={draft.provider}
            disabled={disabled || saving}
            onValueChange={(provider) => {
              if (provider) edit({ provider });
            }}
          >
            <SelectTrigger aria-label={m(approvalCopy.provider)} size="sm">
              <SelectValue>{m(reviewerNames[draft.provider])}</SelectValue>
            </SelectTrigger>
            <SelectPopup>
              {reviewerChoices.map((provider) => (
                <SelectItem key={provider} value={provider}>
                  {m(reviewerNames[provider])}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </div>
      </div>
      {defaults ? (
        <>
          <p className="text-sm text-muted-foreground">
            {m(approvalCopy.credential(defaults.key))}
          </p>
          <label className="grid gap-1">
            {m(approvalCopy.model)}
            <Input
              value={draft.model}
              placeholder={defaults.model}
              onChange={(event) => edit({ model: event.target.value })}
            />
          </label>
          {draft.rules.map((rule) => (
            <div key={rule.id} className="grid gap-1">
              <div className="flex items-center justify-between">
                <label htmlFor={`approval-rule-${rule.id}`}>{m(approvalCopy.rule)}</label>
                <Button size="xs" variant="ghost" onClick={() => edit({ remove: rule.id })}>
                  {m(approvalCopy.remove)}
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Select
                  value={scopeKey(rule.scope)}
                  disabled={disabled || saving}
                  onValueChange={(key) => {
                    const target = options.get(key ?? "");
                    if (target) edit({ id: rule.id, scope: target.scope });
                  }}
                >
                  <SelectTrigger aria-label={m(approvalCopy.appliesTo)} size="sm">
                    <SelectValue>{ruleScopeLabel(rule.scope, options, m)}</SelectValue>
                  </SelectTrigger>
                  <SelectPopup>
                    {Array.from(options, ([key, item]) => (
                      <SelectItem key={key} value={key}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
                <label className="inline-flex items-center gap-2 text-sm">
                  <Switch
                    checked={rule.enabled}
                    disabled={disabled || saving}
                    onCheckedChange={(enabled) => edit({ id: rule.id, enabled })}
                  />
                  {m(approvalCopy.enabled)}
                </label>
              </div>
              <Textarea
                id={`approval-rule-${rule.id}`}
                rows={2}
                value={rule.text}
                onChange={(event) => edit({ id: rule.id, text: event.target.value })}
              />
            </div>
          ))}
          <div>
            <Button size="sm" variant="outline" onClick={() => edit({ add: true })}>
              {m(approvalCopy.add)}
            </Button>
          </div>
        </>
      ) : saved ? (
        <p className="text-sm text-muted-foreground">{m(approvalCopy.disable)}</p>
      ) : null}
      {(defaults || saved) && (
        <div className="flex justify-end">
          <Button
            size="sm"
            disabled={change === undefined || disabled || saving}
            onClick={async () => {
              if (change === undefined) return;
              setSaving(true);
              try {
                await update({
                  environmentId,
                  input: { patch: { commandApprovalReview: change } },
                });
              } finally {
                setSaving(false);
              }
            }}
          >
            {m(approvalCopy.save)}
          </Button>
        </div>
      )}
    </fieldset>
  );
}
