import {
  AGENT_ROLES,
  type AgentRoleRoutings,
  type ModelSelection,
  type ProviderOptionSelection,
  type SelectProviderOptionDescriptor,
  type ServerProvider,
  type ServerProviderModel,
  type ThreadChildAgentSettings,
  isProviderAvailable,
} from "@t3tools/contracts";

export function activeChildAgentRoleCount(routings: AgentRoleRoutings): number {
  return AGENT_ROLES.reduce((count, role) => count + (routings[role]?.enabled ? 1 : 0), 0);
}

/** Reset clears the role map and the parallel switch together. */
export function hasChildAgentSettings(
  routings: AgentRoleRoutings,
  parallelChildAgents: boolean,
): boolean {
  return Object.keys(routings).length > 0 || parallelChildAgents;
}

/** A thread's own choices win even when they are empty; otherwise the environment defaults apply. */
export function resolveChildAgentSettings(
  override: ThreadChildAgentSettings | undefined,
  environmentRoutings: AgentRoleRoutings,
  environmentParallelChildAgents: boolean,
): ThreadChildAgentSettings {
  return (
    override ?? {
      agentRoleRoutings: environmentRoutings,
      parallelChildAgents: environmentParallelChildAgents,
    }
  );
}

/** Reset clears a thread override, or the environment defaults when the thread has none. */
export function canResetChildAgentSettings(
  override: ThreadChildAgentSettings | undefined,
  environmentRoutings: AgentRoleRoutings,
  environmentParallelChildAgents: boolean,
): boolean {
  return (
    override !== undefined ||
    hasChildAgentSettings(environmentRoutings, environmentParallelChildAgents)
  );
}

export function providerCanRunChildTask(provider: ServerProvider): boolean {
  return (
    provider.enabled &&
    provider.status !== "disabled" &&
    provider.status !== "error" &&
    provider.auth.status !== "unauthenticated" &&
    isProviderAvailable(provider) &&
    provider.models.length > 0
  );
}

/**
 * Providers name their reasoning control differently (`reasoningEffort`, `thought_level`,
 * `variant`). Prefer the advertised role, then the familiar ids.
 */
export function reasoningDescriptorForModel(
  model: ServerProviderModel | undefined,
): SelectProviderOptionDescriptor | undefined {
  const selectable = (model?.capabilities?.optionDescriptors ?? []).filter(
    (descriptor): descriptor is SelectProviderOptionDescriptor => descriptor.type === "select",
  );
  return (
    selectable.find((descriptor) => descriptor.role === "reasoning") ??
    selectable.find(
      (descriptor) =>
        descriptor.role !== "mode" && /reason|variant|effort|thought/i.test(descriptor.id),
    )
  );
}

function defaultReasoningValue(
  descriptor: SelectProviderOptionDescriptor | undefined,
): string | undefined {
  return (
    descriptor?.currentValue ??
    descriptor?.options.find((option) => option.isDefault)?.id ??
    descriptor?.options[0]?.id
  );
}

export function reasoningValueForSelection(
  descriptor: SelectProviderOptionDescriptor,
  selection: ModelSelection | undefined,
): string | undefined {
  const selected = selection?.options?.find((option) => option.id === descriptor.id)?.value;
  return typeof selected === "string" ? selected : defaultReasoningValue(descriptor);
}

/** Replaces this control's choice, leaving other provider options alone. */
export function withReasoningValue(
  selection: ModelSelection,
  descriptorId: string,
  value: string,
): ModelSelection {
  const options: Array<ProviderOptionSelection> = [...(selection.options ?? [])];
  const index = options.findIndex((option) => option.id === descriptorId);
  if (index === -1) options.push({ id: descriptorId, value });
  else options[index] = { id: descriptorId, value };
  return { ...selection, options };
}

/** The first usable provider, for turning a role on before it has a saved choice. */
export function firstRoutableProvider(
  providers: ReadonlyArray<ServerProvider>,
): ServerProvider | undefined {
  return providers.find(providerCanRunChildTask);
}

export function selectionForModel(
  provider: ServerProvider,
  model: ServerProviderModel,
): ModelSelection {
  const descriptor = reasoningDescriptorForModel(model);
  const value = defaultReasoningValue(descriptor);
  return {
    instanceId: provider.instanceId,
    model: model.slug,
    ...(descriptor === undefined || value === undefined
      ? {}
      : { options: [{ id: descriptor.id, value }] }),
  };
}

export function selectionForProvider(provider: ServerProvider): ModelSelection | undefined {
  const model = provider.models[0];
  return model === undefined ? undefined : selectionForModel(provider, model);
}
