import {
  repositoryGroupingKeyOf,
  type CommandApprovalRuleScope,
  type EnvironmentId,
  type ServerSettings,
} from "@t3tools/contracts";
import type { EnvironmentProject, EnvironmentThreadShell } from "./state/models.ts";
import { msg, type M } from "gt-i18n";

export type ApprovalSettings = ServerSettings["commandApprovalReview"];
export const reviewerChoices = ["off", "eevo", "jev"] as const;
export const reviewerNames = { off: msg("Off"), eevo: "Eevo", jev: "Jev" };
export const approvalCopy = {
  appliesTo: msg("Applies to"),
  choose: msg("Choose a scope"),
  enabled: msg("Enabled"),
  title: msg("Command approval rules"),
  description: msg(
    "In Auto mode, the selected provider receives pending commands, workspace paths, and your allow rules.",
  ),
  scope: msg("Choose one environment to configure its command approval rules."),
  disable: msg("Saving Off removes the rules for this environment."),
  provider: msg("Decision provider"),
  model: msg("Model (optional)"),
  add: msg("Add allow rule"),
  remove: msg("Remove rule"),
  rule: msg("Allow rule"),
  save: msg("Save"),
  credential: (key: string) => msg`Set ${{ key }} in the server environment.`,
};
export const reviewerDefaults = {
  eevo: { model: "eevo-1", key: "EEVO_API_KEY" },
  jev: { model: "jev-latest", key: "TYPESAFE_API_KEY" },
};

type RuleDraft = {
  id: number;
  text: string;
  scope: CommandApprovalRuleScope | null;
  enabled: boolean;
};

export function scopeKey(scope: CommandApprovalRuleScope | null) {
  if (!scope) return "";
  switch (scope.kind) {
    case "global":
      return "global";
    case "repo":
      return "repository" in scope
        ? JSON.stringify(["repo", scope.repository])
        : JSON.stringify(["project", scope.projectId]);
    case "session":
      return JSON.stringify(["session", scope.threadId, scope.sessionId]);
  }
}

export function approvalScopeOptions(
  environmentId: EnvironmentId,
  projects: readonly EnvironmentProject[],
  threads: readonly EnvironmentThreadShell[],
  resolve: M,
) {
  const options = new Map<string, { scope: CommandApprovalRuleScope; label: string }>();
  const add = (scope: CommandApprovalRuleScope, label: string) =>
    options.set(scopeKey(scope), { scope, label });
  add({ kind: "global" }, resolve(msg("Global (this environment)")));
  const names = new Map(
    projects.filter((p) => p.environmentId === environmentId).map((p) => [p.id, p.title]),
  );
  for (const project of projects) {
    if (project.environmentId !== environmentId || project.isScratch) continue;
    if (!project.repositoryIdentity) {
      add(
        { kind: "repo", projectId: project.id },
        resolve(msg`Repository · ${{ repository: project.workspaceRoot }}`),
      );
      continue;
    }
    const repository = repositoryGroupingKeyOf(project.repositoryIdentity);
    add({ kind: "repo", repository }, resolve(msg`Repository · ${{ repository }}`));
  }
  for (const thread of threads) {
    if (
      thread.environmentId !== environmentId ||
      !thread.activeProviderSessionId ||
      thread.archivedAt
    )
      continue;
    const name = [
      names.get(thread.projectId),
      thread.title,
      thread.activeProviderSessionId.slice(-8),
    ]
      .filter(Boolean)
      .join(" / ");
    add(
      { kind: "session", threadId: thread.id, sessionId: thread.activeProviderSessionId },
      resolve(msg`Session · ${{ name }}`),
    );
  }
  return options;
}

export function ruleScopeLabel(
  scope: CommandApprovalRuleScope | null,
  options: ReturnType<typeof approvalScopeOptions>,
  resolve: M,
) {
  const option = options.get(scopeKey(scope));
  if (option) return option.label;
  if (scope?.kind === "repo")
    return resolve(
      msg`Repository · ${{ repository: "repository" in scope ? scope.repository : scope.projectId }}`,
    );
  if (scope?.kind === "session") return resolve(msg`Session · ${{ name: scope.sessionId }}`);
  return resolve(approvalCopy.choose);
}

export function approvalDraft(saved: ApprovalSettings) {
  return {
    provider: saved?.provider ?? ("off" as const),
    model: saved?.model ?? "",
    rules: (saved?.rules ?? []).map((rule, id): RuleDraft =>
      typeof rule === "string"
        ? { id, text: rule, scope: { kind: "global" }, enabled: true }
        : { id, ...rule },
    ),
    nextId: saved?.rules.length ?? 0,
  };
}
type Draft = ReturnType<typeof approvalDraft>;
type Edit =
  | { provider: Draft["provider"] }
  | { model: string }
  | { add: true }
  | { remove: number }
  | { id: number; text: string }
  | { id: number; scope: CommandApprovalRuleScope }
  | { id: number; enabled: boolean };

export function editApprovalDraft(draft: Draft, edit: Edit): Draft {
  if ("provider" in edit)
    return {
      ...draft,
      provider: edit.provider,
      model: edit.provider === draft.provider ? draft.model : "",
    };
  if ("model" in edit) return { ...draft, model: edit.model };
  if ("add" in edit)
    return {
      ...draft,
      nextId: draft.nextId + 1,
      rules: [...draft.rules, { id: draft.nextId, text: "", scope: null, enabled: true }],
    };
  if ("remove" in edit)
    return { ...draft, rules: draft.rules.filter((rule) => rule.id !== edit.remove) };
  return {
    ...draft,
    rules: draft.rules.map((rule) => (rule.id === edit.id ? { ...rule, ...edit } : rule)),
  };
}

export function approvalChange(
  draft: Draft,
  saved: ApprovalSettings,
): ApprovalSettings | undefined {
  if (draft.provider === "off") return saved ? null : undefined;
  const rules: Array<NonNullable<ApprovalSettings>["rules"][number]> = [];
  for (const { text, scope, enabled } of draft.rules) {
    if (!scope || !text.trim()) return undefined;
    rules.push(
      scope.kind === "global" && enabled ? text.trim() : { text: text.trim(), scope, enabled },
    );
  }
  const model = draft.model.trim() || undefined;
  if (
    saved?.provider === draft.provider &&
    saved.model === model &&
    saved.rules.length === rules.length &&
    rules.every((rule, i) => {
      const prior = saved.rules[i];
      return typeof rule === "string"
        ? prior === rule
        : typeof prior === "object" &&
            prior.text === rule.text &&
            prior.enabled === rule.enabled &&
            scopeKey(prior.scope) === scopeKey(rule.scope);
    })
  )
    return undefined;
  return { provider: draft.provider, ...(model ? { model } : {}), rules };
}
