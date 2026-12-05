import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { ModelSelection } from "./modelSelection.ts";

/** The task kinds `delegate_task` accepts. The order is the order settings lists them. */
export const AGENT_ROLES = [
  "implementation",
  "research",
  "review",
  "design",
  "test",
  "general",
] as const;

export const AgentRole = Schema.Literals(AGENT_ROLES);
export type AgentRole = (typeof AGENT_ROLES)[number];

/** A role's model, with the provider options (such as reasoning effort) it runs with. */
export const AgentRoleRouting = Schema.Struct({
  enabled: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(true))),
  modelSelection: ModelSelection,
});
export type AgentRoleRouting = typeof AgentRoleRouting.Type;

const AgentRoleRoutingKeys = {
  implementation: Schema.optionalKey(AgentRoleRouting),
  research: Schema.optionalKey(AgentRoleRouting),
  review: Schema.optionalKey(AgentRoleRouting),
  design: Schema.optionalKey(AgentRoleRouting),
  test: Schema.optionalKey(AgentRoleRouting),
  general: Schema.optionalKey(AgentRoleRouting),
} as const;

/**
 * Sparse by design: a role with no entry inherits the parent thread's model.
 * Unknown keys round-trip so a newer environment's setting survives a round trip here.
 */
export const AgentRoleRoutings = Schema.StructWithRest(Schema.Struct(AgentRoleRoutingKeys), [
  Schema.Record(Schema.String, Schema.Unknown),
]);
export type AgentRoleRoutings = typeof AgentRoleRoutings.Type;

/** Per-thread child-agent choices; absent on a thread that uses the environment defaults. */
export const ThreadChildAgentSettings = Schema.Struct({
  agentRoleRoutings: AgentRoleRoutings,
  parallelChildAgents: Schema.Boolean,
});
export type ThreadChildAgentSettings = typeof ThreadChildAgentSettings.Type;
