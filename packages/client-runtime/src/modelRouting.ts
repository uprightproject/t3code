import {
  DEFAULT_ROUTING_INSTRUCTIONS,
  DEFAULT_ROUTING_CRITERIA,
  type ModelRoutingSettings,
  type RoutingAssessment,
  type ModelSelection,
  type ServerProvider,
} from "@t3tools/contracts";
import { msg } from "gt-i18n";

export const routingCopy = {
  recommended: msg("Recommended"),
  alternatives: msg("Alternatives"),
  details: msg("Task details"),
  editCriteria: msg("Edit criteria"),
  categories: msg("Task categories · 2–64, one per line"),
  tools: msg("Tools to assess · 1–16, one per line"),
  pickEnvironment: msg("Choose an environment to configure model routing."),
  title: msg("Auto-suggest"),
  purpose: msg(
    "Choose a model for a new chat. The decision provider receives your first prompt, assesses the task, then applies your routing rules.",
  ),
  rules: msg("Routing rules"),
  candidates: msg("Candidate models"),
  search: msg("Search candidate models"),
  count: msg("Select 2–64 candidate models."),
  attributes: msg("Assessment questions"),
  enterPrompt: msg("Enter a first prompt to suggest a model."),
  suggested: (model: string) => msg`Suggested ${{ model }}. Send when ready.`,
  armed: msg("Auto-suggest selected"),
  pending: msg("Choosing a model…"),
  failed: msg("Could not suggest a model. Try again or choose one manually."),
  category: msg("Task category"),
  difficulty: msg("Difficulty"),
  stakes: msg("Stakes"),
  needs_tools: msg("Tool requirements"),
  needs_long_context: msg("Long context"),
  personal_data: msg("Personal data"),
};
export function routingDraft(saved: ModelRoutingSettings | null | undefined) {
  return {
    provider: saved?.provider ?? ("off" as const),
    model: saved?.model ?? "",
    rules: saved?.rules ?? "",
    candidates: saved?.candidates ?? [],
    categories: (saved?.categories ?? DEFAULT_ROUTING_CRITERIA.categories).join("\n"),
    tools: (saved?.tools ?? DEFAULT_ROUTING_CRITERIA.tools).join("\n"),
    instructions: { ...DEFAULT_ROUTING_INSTRUCTIONS, ...saved?.instructions },
  };
}
export function routingValue(
  draft: ReturnType<typeof routingDraft>,
): ModelRoutingSettings | null | undefined {
  if (draft.provider === "off") return null;
  if (!draft.rules.trim() || draft.candidates.length < 2 || draft.candidates.length > 64)
    return undefined;
  const parse = (text: string) =>
    text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  const categories = parse(draft.categories),
    tools = parse(draft.tools);
  if (
    categories.length < 2 ||
    categories.length > 64 ||
    tools.length < 1 ||
    tools.length > 16 ||
    new Set(categories).size !== categories.length ||
    new Set(tools).size !== tools.length
  )
    return undefined;
  const instructions = Object.fromEntries(
    Object.entries(draft.instructions)
      .filter(
        ([key, text]) =>
          text.trim() &&
          text.trim() !==
            DEFAULT_ROUTING_INSTRUCTIONS[key as keyof typeof DEFAULT_ROUTING_INSTRUCTIONS],
      )
      .map(([key, text]) => [key, text.trim()]),
  );
  return {
    provider: draft.provider,
    ...(draft.model.trim() ? { model: draft.model.trim() } : {}),
    rules: draft.rules.trim(),
    candidates: draft.candidates,
    ...(categories.join("\n") !== DEFAULT_ROUTING_CRITERIA.categories.join("\n")
      ? { categories }
      : {}),
    ...(tools.join("\n") !== DEFAULT_ROUTING_CRITERIA.tools.join("\n") ? { tools } : {}),
    ...(Object.keys(instructions).length ? { instructions } : {}),
  };
}
export function modelKey(model: ModelSelection) {
  return JSON.stringify([model.instanceId, model.model]);
}
export function candidateOptions(
  providers: readonly ServerProvider[],
  selected: readonly ModelSelection[],
  search: string,
) {
  const options = new Map(selected.map((s) => [modelKey(s), s]));
  for (const p of providers)
    if (p.enabled)
      for (const model of p.models) {
        const selection = { instanceId: p.instanceId, model: model.slug };
        options.set(modelKey(selection), selection);
      }
  return Array.from(options.values())
    .filter((s) =>
      `${s.instanceId} / ${s.model}`.toLowerCase().includes(search.trim().toLowerCase()),
    )
    .slice(0, Math.max(30, selected.length));
}
export function toggleCandidate(selected: readonly ModelSelection[], target: ModelSelection) {
  const key = modelKey(target);
  return selected.some((s) => modelKey(s) === key)
    ? selected.filter((s) => modelKey(s) !== key)
    : [...selected, target];
}

export function routingPicks(
  preview: { selection: ModelSelection; alternatives: readonly ModelSelection[] },
  providers: readonly ServerProvider[],
) {
  const picks = [preview.selection, ...preview.alternatives].map((selection) => {
    const provider = providers.find((p) => p.instanceId === selection.instanceId);
    const name = provider?.models.find((m) => m.slug === selection.model)?.name ?? selection.model;
    return { selection, name, provider: provider?.displayName ?? selection.instanceId };
  });
  return picks.map((p) => ({
    ...p,
    label: picks.some((other) => other !== p && other.name === p.name)
      ? p.provider + " / " + p.name
      : p.name,
  }));
}

export function routingAttributeRows(attributes: RoutingAssessment) {
  const percent = (value: number) => Math.round(value * 100) + "%";
  return [
    { label: routingCopy.category, value: attributes.category.replaceAll("_", " ") },
    { label: routingCopy.difficulty, value: attributes.difficulty.toFixed(1) + " / 4" },
    { label: routingCopy.stakes, value: attributes.stakes.toFixed(1) + " / 3" },
    {
      label: routingCopy.needs_tools,
      value: attributes.tools
        ? [...attributes.tools]
            .sort((a, b) => b.probability - a.probability)
            .map((tool) => tool.name + " " + percent(tool.probability))
            .join(" · ")
        : percent(attributes.needs_tools),
    },
    { label: routingCopy.needs_long_context, value: percent(attributes.needs_long_context) },
    { label: routingCopy.personal_data, value: percent(attributes.personal_data) },
  ];
}

// A draft owns its request. Switching drafts or cancelling a suggestion invalidates late replies.
export function createRoutingRequest(owner: string | null) {
  type Phase = "manual" | "armed" | "pending";
  let preview:
    | {
        prompt: string;
        selection: ModelSelection;
        alternatives: readonly ModelSelection[];
        attributes: RoutingAssessment;
      }
    | undefined;
  let phase: Phase = "manual";
  let selectedModel: string | null | undefined;
  let pending: AbortController | undefined;
  const listeners = new Set<() => void>();
  function set(next: Phase) {
    phase = next;
    for (const listener of listeners) listener();
  }
  function reset() {
    pending?.abort();
    pending = undefined;
    set("manual");
  }
  return {
    owner,
    preview: () => preview,
    accept: (
      prompt: string,
      selection: ModelSelection,
      attributes: RoutingAssessment,
      alternatives: readonly ModelSelection[] = [],
    ) => {
      preview = { prompt, selection, attributes, alternatives };
    },
    reset,
    setSelectedModel: (next: string | null) => {
      if (pending && selectedModel !== next) reset();
      selectedModel = next;
    },
    read: () => phase,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    toggle: () => {
      preview = undefined;
      if (phase === "manual") set("armed");
      else reset();
    },
    request: async (run: (signal: AbortSignal) => Promise<void>) => {
      if (phase !== "armed") return;
      const controller = new AbortController();
      pending = controller;
      set("pending");
      try {
        await run(controller.signal);
      } finally {
        if (pending === controller) {
          pending = undefined;
          set(preview ? "manual" : "armed");
        }
      }
    },
  };
}
