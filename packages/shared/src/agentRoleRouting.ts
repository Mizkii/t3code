import type {
  AgentRole,
  AgentRoleRoutings,
  ModelSelection,
  ProviderOptionSelection,
} from "@t3tools/contracts";

/**
 * The model a role routes to unless the caller names its own provider or model.
 * A disabled role, or one with no entry, returns undefined so the caller inherits.
 */
export function resolveAgentRoleModelSelection(input: {
  readonly routings: AgentRoleRoutings;
  readonly role: AgentRole | undefined;
  readonly explicitProviderInstanceId: string | undefined;
  readonly explicitDriverKind: string | undefined;
  readonly explicitModel: string | undefined;
  readonly explicitOptions: ReadonlyArray<ProviderOptionSelection> | undefined;
}): ModelSelection | undefined {
  if (input.role === undefined) return undefined;
  if (
    input.explicitProviderInstanceId !== undefined ||
    input.explicitDriverKind !== undefined ||
    input.explicitModel !== undefined
  ) {
    return undefined;
  }
  const routing = input.routings[input.role];
  if (routing === undefined || !routing.enabled) return undefined;
  const options = mergeProviderOptionSelections(
    routing.modelSelection.options,
    input.explicitOptions,
  );
  return {
    instanceId: routing.modelSelection.instanceId,
    model: routing.modelSelection.model,
    ...(options === undefined ? {} : { options }),
  };
}

/** Per option id, `overrides` wins. Undefined on both sides means the provider's defaults. */
export function mergeProviderOptionSelections(
  base: ReadonlyArray<ProviderOptionSelection> | undefined,
  overrides: ReadonlyArray<ProviderOptionSelection> | undefined,
): ReadonlyArray<ProviderOptionSelection> | undefined {
  if (base === undefined) return overrides;
  if (overrides === undefined) return base;
  const merged = new Map(base.map((selection) => [selection.id, selection]));
  for (const selection of overrides) merged.set(selection.id, selection);
  return [...merged.values()];
}
