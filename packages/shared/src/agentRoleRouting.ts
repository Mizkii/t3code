import type { AgentRole, AgentRoleRoutings, ModelSelection } from "@t3tools/contracts";

/**
 * The model a role routes to. An enabled routing is authoritative even when the caller names a
 * target, so a saved configuration change applies to the next delegation from a running session.
 * A disabled role, or one with no entry, returns undefined so the caller inherits.
 */
export function resolveAgentRoleModelSelection(input: {
  readonly routings: AgentRoleRoutings;
  readonly role: AgentRole | undefined;
}): ModelSelection | undefined {
  if (input.role === undefined) return undefined;
  const routing = input.routings[input.role];
  if (routing === undefined || !routing.enabled) return undefined;
  return routing.modelSelection;
}
