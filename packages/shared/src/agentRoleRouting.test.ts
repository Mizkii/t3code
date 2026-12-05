import { describe, expect, it } from "@effect/vitest";

import { ProviderInstanceId, type AgentRoleRoutings } from "@t3tools/contracts";
import { resolveAgentRoleModelSelection } from "./agentRoleRouting.ts";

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

describe("resolveAgentRoleModelSelection", () => {
  it("returns the role's configured selection exactly", () => {
    expect(resolveAgentRoleModelSelection({ routings, role: "review" })).toEqual({
      instanceId: codex,
      model: "gpt-6.2-sol",
      options: [{ id: "reasoningEffort", value: "high" }],
    });
  });

  it("leaves a disabled, unconfigured, or role-less call to inherit", () => {
    expect(resolveAgentRoleModelSelection({ routings, role: "test" })).toBeUndefined();
    expect(resolveAgentRoleModelSelection({ routings, role: "research" })).toBeUndefined();
    expect(resolveAgentRoleModelSelection({ routings, role: undefined })).toBeUndefined();
  });
});
