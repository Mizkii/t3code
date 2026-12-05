import { describe, expect, it } from "@effect/vitest";

import {
  ProviderDriverKind,
  ProviderInstanceId,
  type AgentRoleRoutings,
  type ServerProvider,
  type ServerProviderModel,
} from "@t3tools/contracts";
import {
  activeChildAgentRoleCount,
  canResetChildAgentSettings,
  hasChildAgentSettings,
  providerCanRunChildTask,
  reasoningDescriptorForModel,
  reasoningValueForSelection,
  resolveChildAgentSettings,
  withReasoningValue,
} from "./childAgentRouting";

const model = (
  descriptors: NonNullable<ServerProviderModel["capabilities"]>["optionDescriptors"],
) =>
  ({
    slug: "model",
    name: "Model",
    isCustom: false,
    capabilities: { optionDescriptors: descriptors },
  }) as ServerProviderModel;

const provider = (overrides: Partial<ServerProvider> = {}): ServerProvider =>
  ({
    instanceId: ProviderInstanceId.make("codex"),
    driver: ProviderDriverKind.make("codex"),
    enabled: true,
    installed: true,
    version: "1.0.0",
    status: "ready",
    auth: { status: "authenticated" },
    checkedAt: "2026-01-01T00:00:00.000Z",
    models: [{ slug: "model", name: "Model", isCustom: false, capabilities: null }],
    ...overrides,
  }) as ServerProvider;

describe("providerCanRunChildTask", () => {
  it("offers only enabled, configured providers with models", () => {
    expect(providerCanRunChildTask(provider())).toBe(true);
    expect(providerCanRunChildTask(provider({ enabled: false }))).toBe(false);
    expect(providerCanRunChildTask(provider({ status: "disabled" }))).toBe(false);
    expect(providerCanRunChildTask(provider({ status: "error" }))).toBe(false);
    expect(providerCanRunChildTask(provider({ auth: { status: "unauthenticated" } }))).toBe(false);
    expect(providerCanRunChildTask(provider({ availability: "unavailable" }))).toBe(false);
    expect(providerCanRunChildTask(provider({ models: [] }))).toBe(false);
  });
});

describe("activeChildAgentRoleCount", () => {
  it("counts only enabled roles with a saved routing", () => {
    const routings: AgentRoleRoutings = {
      implementation: {
        enabled: true,
        modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "gpt-6.2-sol" },
      },
      review: {
        enabled: false,
        modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "gpt-6.2-sol" },
      },
      test: {
        enabled: true,
        modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "gpt-6.2-sol" },
      },
    };
    expect(activeChildAgentRoleCount(routings)).toBe(2);
  });
});

describe("hasChildAgentSettings", () => {
  it("enables reset for either saved roles or the parallel switch", () => {
    expect(hasChildAgentSettings({}, false)).toBe(false);
    expect(
      hasChildAgentSettings(
        {
          review: {
            enabled: false,
            modelSelection: {
              instanceId: ProviderInstanceId.make("codex"),
              model: "gpt-6.2-sol",
            },
          },
        },
        false,
      ),
    ).toBe(true);
    expect(hasChildAgentSettings({}, true)).toBe(true);
  });
});

describe("resolveChildAgentSettings", () => {
  it("uses a thread's settings even when they are empty, otherwise the environment defaults", () => {
    const environmentRoutings = {
      review: {
        enabled: true,
        modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "gpt-6.2-sol" },
      },
    };
    expect(resolveChildAgentSettings(undefined, environmentRoutings, true)).toEqual({
      agentRoleRoutings: environmentRoutings,
      parallelChildAgents: true,
    });
    expect(
      resolveChildAgentSettings(
        { agentRoleRoutings: {}, parallelChildAgents: false },
        environmentRoutings,
        true,
      ),
    ).toEqual({ agentRoleRoutings: {}, parallelChildAgents: false });
  });
});

describe("canResetChildAgentSettings", () => {
  it("enables reset for a thread override or active environment defaults", () => {
    expect(canResetChildAgentSettings(undefined, {}, false)).toBe(false);
    expect(
      canResetChildAgentSettings({ agentRoleRoutings: {}, parallelChildAgents: false }, {}, false),
    ).toBe(true);
    expect(canResetChildAgentSettings(undefined, {}, true)).toBe(true);
    expect(
      canResetChildAgentSettings(
        undefined,
        {
          review: {
            enabled: false,
            modelSelection: {
              instanceId: ProviderInstanceId.make("codex"),
              model: "gpt-6.2-sol",
            },
          },
        },
        false,
      ),
    ).toBe(true);
  });
});

describe("reasoningDescriptorForModel", () => {
  it("prefers the advertised reasoning role", () => {
    const descriptor = reasoningDescriptorForModel(
      model([
        {
          id: "agent",
          label: "Agent",
          type: "select",
          options: [{ id: "build", label: "Build" }],
          role: "mode",
        },
        {
          id: "effort",
          label: "Reasoning",
          type: "select",
          options: [{ id: "high", label: "High" }],
          role: "reasoning",
        },
      ]),
    );
    expect(descriptor?.id).toBe("effort");
  });

  it("recognizes OpenCode's variant without a role and ignores the agent mode", () => {
    const descriptor = reasoningDescriptorForModel(
      model([
        {
          id: "variant",
          label: "Reasoning",
          type: "select",
          options: [{ id: "t3:default", label: "Default" }],
        },
        {
          id: "agent",
          label: "Agent",
          type: "select",
          options: [{ id: "build", label: "Build" }],
        },
      ]),
    );
    expect(descriptor?.id).toBe("variant");
  });
});

describe("withReasoningValue", () => {
  it("replaces one option and keeps the others", () => {
    expect(
      withReasoningValue(
        {
          instanceId: ProviderInstanceId.make("codex"),
          model: "gpt-6.2-sol",
          options: [
            { id: "reasoningEffort", value: "low" },
            { id: "agent", value: "build" },
          ],
        },
        "reasoningEffort",
        "high",
      ).options,
    ).toEqual([
      { id: "reasoningEffort", value: "high" },
      { id: "agent", value: "build" },
    ]);
  });

  it("reads the saved value when the model offers the option", () => {
    const descriptor = {
      id: "thought_level",
      label: "Reasoning",
      type: "select" as const,
      options: [{ id: "xhigh", label: "Extra high" }],
    };
    expect(
      reasoningValueForSelection(descriptor, {
        instanceId: ProviderInstanceId.make("antigravity"),
        model: "gemini-4",
        options: [{ id: "thought_level", value: "xhigh" }],
      }),
    ).toBe("xhigh");
  });
});
