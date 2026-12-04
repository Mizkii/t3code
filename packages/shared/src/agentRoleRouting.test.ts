import { describe, expect, it } from "@effect/vitest";

import { ProviderInstanceId, type AgentRoleRoutings } from "@t3tools/contracts";
import {
  mergeProviderOptionSelections,
  resolveAgentRoleModelSelection,
} from "./agentRoleRouting.ts";

const codex = ProviderInstanceId.make("codex");
const claude = ProviderInstanceId.make("claude");

const routings: AgentRoleRoutings = {
  review: {
    enabled: true,
    modelSelection: {
      instanceId: codex,
      model: "gpt-6.2-sol",
      options: [{ id: "reasoningEffort", value: "high" }],
    },
  },
  test: {
    enabled: false,
    modelSelection: { instanceId: claude, model: "claude-opus-5" },
  },
};

const noExplicitTarget = {
  explicitProviderInstanceId: undefined,
  explicitDriverKind: undefined,
  explicitModel: undefined,
  explicitOptions: undefined,
};

describe("resolveAgentRoleModelSelection", () => {
  it("uses the role's configured model when the caller names none", () => {
    expect(
      resolveAgentRoleModelSelection({ ...noExplicitTarget, routings, role: "review" }),
    ).toEqual({
      instanceId: codex,
      model: "gpt-6.2-sol",
      options: [{ id: "reasoningEffort", value: "high" }],
    });
  });

  it("keeps an explicit provider or model over the role's", () => {
    for (const explicit of [
      {
        explicitProviderInstanceId: claude,
        explicitDriverKind: undefined,
        explicitModel: undefined,
      },
      {
        explicitProviderInstanceId: undefined,
        explicitDriverKind: undefined,
        explicitModel: "other",
      },
    ]) {
      expect(
        resolveAgentRoleModelSelection({
          ...noExplicitTarget,
          routings,
          role: "review",
          ...explicit,
        }),
      ).toBeUndefined();
    }
  });

  it("leaves a disabled, unconfigured, or role-less call to inherit", () => {
    expect(
      resolveAgentRoleModelSelection({ ...noExplicitTarget, routings, role: "test" }),
    ).toBeUndefined();
    expect(
      resolveAgentRoleModelSelection({ ...noExplicitTarget, routings, role: "research" }),
    ).toBeUndefined();
    expect(
      resolveAgentRoleModelSelection({ ...noExplicitTarget, routings, role: undefined }),
    ).toBeUndefined();
  });

  it("overrides one option without dropping the role's other options", () => {
    expect(
      resolveAgentRoleModelSelection({
        ...noExplicitTarget,
        routings,
        role: "review",
        explicitOptions: [
          { id: "reasoningEffort", value: "low" },
          { id: "agent", value: "plan" },
        ],
      }),
    ).toEqual({
      instanceId: codex,
      model: "gpt-6.2-sol",
      options: [
        { id: "reasoningEffort", value: "low" },
        { id: "agent", value: "plan" },
      ],
    });
  });
});

describe("mergeProviderOptionSelections", () => {
  it("returns the side that exists, or nothing when neither does", () => {
    expect(mergeProviderOptionSelections(undefined, undefined)).toBeUndefined();
    expect(mergeProviderOptionSelections(undefined, [{ id: "a", value: "b" }])).toEqual([
      { id: "a", value: "b" },
    ]);
  });
});
