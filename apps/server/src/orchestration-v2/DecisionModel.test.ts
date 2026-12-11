import { ServerProvider } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { it } from "@effect/vitest";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { expect, vi } from "vite-plus/test";

import * as DecisionModel from "./DecisionModel.ts";

const decodeProvider = Schema.decodeEffect(ServerProvider);

it.effect.each([
  ["eevo", "https://eevo.io/api/v1/systemone", "eevo-1"],
  ["jev", "https://api.typesafe.ai/v1/systemone", "jev-latest"],
] as const)("%s evaluates the full command as a SystemOne choice", ([provider, url, model]) =>
  Effect.gen(function* () {
    const reviewer = yield* DecisionModel.DecisionModel;
    const rules = ["Allow image uploads to acme/demo"];
    const action = '{"command":"hf upload acme/demo dist/images"}';
    const upstream = vi.fn<typeof fetch>();
    for (const [choice, approve, ask, allowed] of [
      ["approve", 0.9, 0.1, true],
      ["approve", 0.6, 0.4, false],
      ["ask", 0.99, 0.01, false],
      ["approve", 1, 1, false],
    ] as const) {
      upstream.mockResolvedValueOnce(
        Response.json({
          answers: { approval: { type: "choice", choice, probabilities: { approve, ask } } },
        }),
      );
      expect(
        yield* reviewer
          .reviewCommand({ provider, rules }, action)
          .pipe(Effect.provideService(FetchHttpClient.Fetch, upstream)),
      ).toBe(allowed);
    }
    const [target, init] = upstream.mock.calls[0]!;
    expect(String(target)).toBe(url);
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer " + provider);
    expect(init?.redirect).toBe("error");
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe(model);
    expect(body.state).toBe(action);
    expect(body.questions.approval.type).toBe("choice");
    expect(body.questions.approval.instructions).toContain(rules[0]);
    expect(Object.keys(body.questions.approval.criteria)).toEqual(["approve", "ask"]);
  }).pipe(
    Effect.provide(DecisionModel.layer),
    Effect.provideService(HostProcess.Environment, {
      EEVO_API_KEY: "eevo",
      TYPESAFE_API_KEY: "jev",
    }),
  ),
);

it.effect.each(["eevo", "jev"] as const)(
  "%s returns the assessment used to choose a model",
  (provider) =>
    Effect.gen(function* () {
      const reviewer = yield* DecisionModel.DecisionModel;
      const prompt = "Review a payments export";
      const catalog = yield* decodeProvider({
        instanceId: "codex",
        driver: "codex",
        enabled: true,
        installed: true,
        version: null,
        status: "ready",
        auth: { status: "authenticated" },
        checkedAt: "2026-04-10T00:00:00.000Z",
        models: ["small", "large", "medium", "fast", "other"].map((slug) => ({
          slug,
          name: slug,
          isCustom: false,
          capabilities: null,
        })),
      });
      const candidates = catalog.models.map((model) => ({
        instanceId: catalog.instanceId,
        model: model.slug,
      }));
      const config = {
        provider,
        categories: ["Implementation", "Planning"],
        tools: ["Shell", "Database"],
        rules: "Use large for high-stakes tasks",
        candidates,
      };
      const answers = {
        category: { type: "choice", choice: "category_1" },
        difficulty: { type: "score", score: 2.4 },
        stakes: { type: "score", score: 2.8 },
        tool_1: { type: "noul", noul: 0.65 },
        tool_2: { type: "noul", noul: 0.4 },
        needs_long_context: { type: "noul", noul: 0.1 },
        personal_data: { type: "noul", noul: 0.9 },
      };
      const upstream = vi.fn<typeof fetch>();
      const suggest = reviewer
        .suggestModel(config, prompt, [catalog])
        .pipe(Effect.provideService(FetchHttpClient.Fetch, upstream));
      upstream.mockResolvedValueOnce(Response.json({ answers })).mockResolvedValueOnce(
        Response.json({
          answers: {
            route: {
              type: "choice",
              choice: "model_2",
              probabilities: {
                model_1: 0.03,
                model_2: 0.5,
                model_3: 0.08,
                model_4: 0.21,
                model_5: 0.18,
              },
            },
          },
        }),
      );
      expect(yield* suggest).toEqual({
        status: "suggested",
        selection: candidates[1],
        alternatives: [candidates[3], candidates[4], candidates[2]],
        attributes: {
          category: "Implementation",
          tools: [
            { name: "Shell", probability: 0.65 },
            { name: "Database", probability: 0.4 },
          ],
          difficulty: 2.4,
          stakes: 2.8,
          needs_tools: 0.65,
          needs_long_context: 0.1,
          personal_data: 0.9,
        },
      });
      const [assessment, route] = upstream.mock.calls.map(([, init]) =>
        JSON.parse(String(init?.body)),
      );
      expect(assessment.state.conversation[0].content).toBe(prompt);
      expect(Object.keys(assessment.questions).sort()).toEqual(Object.keys(answers).sort());
      expect(assessment.questions.category.criteria).toEqual({
        category_1: "Implementation",
        category_2: "Planning",
      });
      expect(assessment.questions.tool_2.instructions).toContain("Database");
      expect(assessment.questions.personal_data.instructions).toContain("completing the task");
      expect(route.state).toMatchObject({
        prompt,
        attributes: {
          category: { choice: "Implementation" },
          tools: [
            { name: "Shell", probability: 0.65 },
            { name: "Database", probability: 0.4 },
          ],
        },
      });
      expect(route.questions.route.instructions).toContain(config.rules);
      expect(Object.values(route.questions.route.criteria)).toEqual([
        "codex / small",
        "codex / large",
        "codex / medium",
        "codex / fast",
        "codex / other",
      ]);
      upstream.mockResolvedValueOnce(
        Response.json({ answers: { ...answers, tool_1: { type: "noul", noul: 2 } } }),
      );
      expect((yield* suggest).status).toBe("unavailable");
      expect(upstream).toHaveBeenCalledTimes(3);
      upstream
        .mockResolvedValueOnce(Response.json({ answers }))
        .mockResolvedValueOnce(
          Response.json({ answers: { route: { type: "choice", choice: "unlisted" } } }),
        );
      expect((yield* suggest).status).toBe("unavailable");
      expect(
        (yield* reviewer
          .suggestModel(config, prompt, [{ ...catalog, availability: "unavailable" }])
          .pipe(Effect.provideService(FetchHttpClient.Fetch, upstream))).status,
      ).toBe("unavailable");
      expect(upstream).toHaveBeenCalledTimes(5);
    }).pipe(
      Effect.provide(DecisionModel.layer),
      Effect.provideService(HostProcess.Environment, {
        EEVO_API_KEY: "test",
        TYPESAFE_API_KEY: "test",
      }),
    ),
);
