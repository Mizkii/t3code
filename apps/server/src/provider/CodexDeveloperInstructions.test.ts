import * as NodeAssert from "node:assert/strict";
import { describe, it } from "vite-plus/test";

import {
  buildCodexAdditionalContext,
  CODEX_ADDITIONAL_CONTEXT_VALUE_MAX_BYTES,
} from "./CodexDeveloperInstructions.ts";

describe("buildCodexAdditionalContext", () => {
  describe.each([
    { model: "custom-model", modelName: "Custom 🦊 Model", reasoningEffort: "xhigh" },
  ])("with runtime $model", (runtime) => {
    it.each([
      { browser: true, device: true },
      {
        browser: true,
        device: true,
        delegatedRoles: ["implementation", "review"] as const,
        parallelChildAgents: true,
      },
    ])("keeps every entry within Codex's per-entry cap with tools %j", (availability) => {
      const context = buildCodexAdditionalContext(runtime, availability);

      for (const [key, entry] of Object.entries(context)) {
        // Codex counts ceil(UTF-8 bytes / 4) tokens, excluding keys and wrappers.
        const bytes = Buffer.byteLength(entry.value, "utf8");
        const limit = CODEX_ADDITIONAL_CONTEXT_VALUE_MAX_BYTES;
        NodeAssert.ok(
          bytes <= limit,
          `${key}: ${bytes} UTF-8 bytes exceeds Codex's ${limit}-byte per-entry cap by ${bytes - limit} bytes; split the instructions into separate entries to avoid silent truncation`,
        );
      }
    });
  });
});

describe("Codex orchestration context", () => {
  it("adds parallel work only when the runtime policy enables it", () => {
    const orchestration = (parallelChildAgents: boolean) =>
      Object.entries(
        buildCodexAdditionalContext(
          { model: "gpt-6.1-sol" },
          {
            browser: true,
            device: false,
            delegatedRoles: ["implementation", "review"],
            parallelChildAgents,
          },
        ),
      )
        .filter(([key]) => key.startsWith("t3_code_orchestration_"))
        .map(([, entry]) => entry.value)
        .join("\n");

    NodeAssert.ok(orchestration(true).includes("Parallel work is enabled."));
    NodeAssert.ok(!orchestration(false).includes("Parallel work is enabled."));
  });
});
