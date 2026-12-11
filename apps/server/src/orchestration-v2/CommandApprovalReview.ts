import {
  repositoryGroupingKeyOf,
  CommandId,
  linkOriginIsFenced,
  type OrchestrationV2DomainEvent,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Equal from "effect/Equal";
import * as Option from "effect/Option";
import * as ProjectStore from "./ProjectStore.ts";
import { RepositoryIdentityResolver } from "../project/RepositoryIdentityResolver.ts";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";

import { forkParked } from "../serverActivation.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as DecisionModel from "./DecisionModel.ts";
import * as Orchestrator from "./Orchestrator.ts";
import * as ProjectionStore from "./ProjectionStore.ts";

type RequestEvent = Extract<OrchestrationV2DomainEvent, { type: "runtime-request.updated" }> & {
  readonly payload: { readonly reviewableCommand: string };
};
const isPendingCommand = (event: OrchestrationV2DomainEvent): event is RequestEvent =>
  event.type === "runtime-request.updated" &&
  event.payload.status === "pending" &&
  event.payload.kind === "command" &&
  event.payload.responseCapability.type === "live" &&
  event.payload.reviewableCommand !== undefined;

export const review = Effect.fn("CommandApprovalReview.review")(function* (event: RequestEvent) {
  const engine = yield* Orchestrator.OrchestratorV2;
  const projections = yield* ProjectionStore.ProjectionStoreV2;
  const settings = yield* ServerSettings.ServerSettingsService;
  const decisionModel = yield* DecisionModel.DecisionModel;
  const { reviewableCommand, id } = event.payload;
  const before = yield* settings.getSettings;
  const policy = before.commandApprovalReview;
  if (
    !policy?.rules.length ||
    settings.managedPolicy?.limits?.providers?.allowedDrivers !== undefined
  )
    return;
  const thread = yield* projections.getThread(event.threadId);
  if (
    thread.runtimeMode !== "auto" ||
    thread.interactionMode === "plan" ||
    (thread.linkOrigin && linkOriginIsFenced(thread.linkOrigin))
  )
    return;
  const request = yield* projections.getRuntimeRequest(event.threadId, id);
  if (request?.status !== "pending" || request.reviewableCommand !== reviewableCommand) return;
  if (request.responseCapability.type !== "live") return;
  const sessionId = request.responseCapability.providerSessionId;
  if (
    event.payload.responseCapability.type !== "live" ||
    event.payload.responseCapability.providerSessionId !== sessionId
  )
    return;
  const projects = yield* ProjectStore.ProjectStoreV2;
  const identities = yield* RepositoryIdentityResolver;
  const repoKey = Effect.gen(function* () {
    const workspace =
      thread.worktreePath ??
      Option.getOrUndefined(yield* projects.get(thread.projectId))?.workspaceRoot;
    if (!workspace) return null;
    const identity = yield* identities.resolve(workspace, { refresh: true });
    return identity ? repositoryGroupingKeyOf(identity) : null;
  }).pipe(Effect.orElseSucceed(() => null));
  const repository = policy.rules.some(
    (rule) =>
      typeof rule !== "string" &&
      rule.enabled &&
      rule.scope.kind === "repo" &&
      "repository" in rule.scope,
  )
    ? yield* repoKey
    : null;
  let usesRepository = false;
  const rules = policy.rules.flatMap((rule) => {
    if (typeof rule === "string") return [rule];
    if (!rule.enabled) return [];
    switch (rule.scope.kind) {
      case "global":
        return [rule.text];
      case "session":
        return rule.scope.threadId === event.threadId && rule.scope.sessionId === sessionId
          ? [rule.text]
          : [];
      case "repo":
        if ("projectId" in rule.scope)
          return rule.scope.projectId === thread.projectId
            ? [`Only for the repository in the current workspace: ${rule.text}`]
            : [];
        if (rule.scope.repository !== repository) return [];
        usesRepository = true;
        return [`Only for repository ${rule.scope.repository}: ${rule.text}`];
    }
  });
  if (
    !rules.length ||
    !(yield* decisionModel.reviewCommand({ ...policy, rules }, reviewableCommand))
  )
    return;
  const stillConfigured = Effect.gen(function* () {
    if (!Equal.equals(policy, (yield* settings.getSettings).commandApprovalReview)) return false;
    return !usesRepository || (yield* repoKey) === repository;
  }).pipe(Effect.orElseSucceed(() => false));
  yield* engine
    .dispatch({
      type: "runtime-request.respond",
      commandId: CommandId.make(`server:command-review:${event.threadId}:${event.id}`),
      threadId: event.threadId,
      requestId: id,
      decision: "accept",
    })
    .pipe(
      Effect.provideService(Orchestrator.CommandReviewDecision, {
        command: reviewableCommand,
        sessionId,
        projectId: thread.projectId,
        worktreePath: thread.worktreePath,
        stillConfigured,
      }),
    );
});

export const layer = Layer.effectDiscard(
  Effect.gen(function* () {
    const engine = yield* Orchestrator.OrchestratorV2;
    yield* forkParked(
      engine.streamDomainEvents.pipe(
        Stream.filter(isPendingCommand),
        Stream.mapEffect((event) => review(event).pipe(Effect.ignoreCause), {
          concurrency: 4,
        }),
        Stream.runDrain,
      ),
    );
  }),
).pipe(Layer.provide(ProjectionStore.layer), Layer.provide(DecisionModel.layer));
