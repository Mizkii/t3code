import {
  AGENT_ROLES,
  AuthSettingsWriteScope,
  type AgentRole,
  type AgentRoleRouting,
  type EnvironmentId,
  type ProviderInstanceId,
  type ServerProvider,
  type ServerProviderModel,
  type ThreadChildAgentSettings,
  type ThreadId,
} from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import { RotateCcwIcon } from "lucide-react";
import { msg, T, useGT, useMessages } from "gt-react";
import { useEnvironmentSettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { useThreadShell } from "../../state/entities";
import { useEnvironmentScope } from "../../state/session";
import { threadEnvironment } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { EMPTY_SERVER_PROVIDERS, serverEnvironment } from "../../state/server";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import {
  activeChildAgentRoleCount,
  canResetChildAgentSettings,
  firstRoutableProvider,
  providerCanRunChildTask,
  reasoningDescriptorForModel,
  resolveChildAgentSettings,
  reasoningValueForSelection,
  selectionForModel,
  selectionForProvider,
  withReasoningValue,
} from "./childAgentRouting";

const ROLE_META: Record<AgentRole, { readonly description: string }> = {
  implementation: { description: msg("Code generation & edits") },
  research: { description: msg("Codebase & docs exploration") },
  review: { description: msg("PR audit & bug detection") },
  design: { description: msg("Architecture & UI specs") },
  test: { description: msg("Unit & integration suites") },
  general: { description: msg("General-purpose sub-tasks") },
};

const modelLabel = (model: ServerProviderModel): string =>
  model.name === model.slug ? model.slug : `${model.slug} (${model.name})`;

const providerLabel = (provider: ServerProvider): string => provider.instanceId;

export function ChildAgentRoutingDialog(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const gt = useGT();
  const settings = useEnvironmentSettings(props.environmentId);
  const thread = useThreadShell({
    environmentId: props.environmentId,
    threadId: props.threadId,
  });
  const setChildAgentSettings = useOrchestrationCommand(threadEnvironment.setChildAgentSettings, {
    label: "save child agent settings",
  });
  const canWrite = useEnvironmentScope(props.environmentId, AuthSettingsWriteScope);
  const providers =
    useAtomValue(serverEnvironment.providersValueAtom(props.environmentId)) ??
    EMPTY_SERVER_PROVIDERS;
  const override = thread?.childAgentSettings;
  const effective = resolveChildAgentSettings(
    override,
    settings.agentRoleRoutings,
    settings.parallelChildAgents,
  );
  const routings = effective.agentRoleRoutings;
  const parallelChildAgents = effective.parallelChildAgents;
  const activeCount = activeChildAgentRoleCount(routings);
  const routableProviders = providers.filter(providerCanRunChildTask);
  const childTasksReady = routableProviders.length > 0;
  const save = (childAgentSettings: ThreadChildAgentSettings) => {
    if (!canWrite) return;
    void setChildAgentSettings({
      environmentId: props.environmentId,
      input: { threadId: props.threadId, childAgentSettings },
    });
  };
  const saveRole = (role: AgentRole, routing: AgentRoleRouting) => {
    save({
      agentRoleRoutings: { ...routings, [role]: routing },
      parallelChildAgents,
    });
  };
  const setEnabled = (role: AgentRole, enabled: boolean) => {
    const routing = routings[role];
    if (routing !== undefined) {
      saveRole(role, { ...routing, enabled });
      return;
    }
    if (!enabled) return;
    const provider = firstRoutableProvider(providers);
    const selection = provider === undefined ? undefined : selectionForProvider(provider);
    if (selection !== undefined) saveRole(role, { enabled: true, modelSelection: selection });
  };

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogPopup className="max-w-5xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pe-10">
            <DialogTitle>
              <T>T3 Child Agent Routing</T>
            </DialogTitle>
            <code className="rounded-md border bg-muted/60 px-1.5 py-0.5 font-mono text-2xs text-muted-foreground">
              delegate_task
            </code>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-2xs font-medium",
                childTasksReady
                  ? "border-success/40 bg-success/10 text-success-foreground"
                  : "border-warning/40 bg-warning/10 text-warning-foreground",
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  childTasksReady ? "bg-success" : "bg-warning",
                )}
              />
              {childTasksReady ? <T>canRunChildTask: true</T> : <T>canRunChildTask: false</T>}
            </span>
            <span className="inline-flex items-center rounded-full border bg-muted/40 px-2 py-0.5 text-2xs font-medium text-muted-foreground">
              {gt`${{ active: activeCount }} / ${{ total: AGENT_ROLES.length }} active`}
            </span>
            <Button
              className="ms-auto"
              size="xs"
              variant="outline"
              disabled={
                !canWrite ||
                !canResetChildAgentSettings(
                  override,
                  settings.agentRoleRoutings,
                  settings.parallelChildAgents,
                )
              }
              onClick={() => save({ agentRoleRoutings: {}, parallelChildAgents: false })}
            >
              <RotateCcwIcon className="size-3" aria-hidden />
              <T>Reset Defaults</T>
            </Button>
          </div>
          <DialogDescription>
            <T>
              Choose the provider, model and reasoning each kind of delegated work uses in this
              thread. A role without a choice inherits the thread that delegates.
            </T>
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          {!canWrite ? (
            <p className="text-xs text-muted-foreground">
              <T>
                You can view these settings, but only someone who can change this environment's
                settings can edit them.
              </T>
            </p>
          ) : !childTasksReady ? (
            <p className="text-xs text-warning-foreground">
              <T>
                No available provider can run child tasks. Connect, sign in, or enable one first.
              </T>
            </p>
          ) : null}
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-border/70 bg-muted/20 p-3">
            <Checkbox
              className="mt-0.5"
              checked={parallelChildAgents}
              disabled={!canWrite}
              aria-label={gt`Parallel child agents`}
              onCheckedChange={(checked) =>
                save({ agentRoleRoutings: routings, parallelChildAgents: checked === true })
              }
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">
                <T>Parallel child agents</T>
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                <T>
                  Split large goals into independent workstreams. Each child gets its own worktree
                  and branch; dependent work waits for the branch or fix it needs.
                </T>
              </p>
            </div>
          </div>
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="w-full min-w-[42rem] table-fixed border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="text-3xs uppercase tracking-wider text-muted-foreground">
                  <th className="w-[30%] pb-2 ps-2 text-left font-medium">
                    <T>Role</T>
                  </th>
                  <th className="w-[17%] pb-2 ps-2 text-left font-medium">
                    <T>Provider</T>
                  </th>
                  <th className="w-[30%] pb-2 ps-2 text-left font-medium">
                    <T>Model</T>
                  </th>
                  <th className="w-[23%] pb-2 ps-2 text-left font-medium">
                    <T>Reasoning</T>
                  </th>
                </tr>
              </thead>
              <tbody>
                {AGENT_ROLES.map((role) => (
                  <ChildAgentRoleRow
                    key={role}
                    role={role}
                    routing={routings[role]}
                    providers={providers}
                    routableProviders={routableProviders}
                    readOnly={!canWrite}
                    onEnabledChange={(enabled) => setEnabled(role, enabled)}
                    onSave={(routing) => saveRole(role, routing)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </DialogPanel>
        <DialogFooter variant="bare">
          <p className="me-auto self-center text-xs text-muted-foreground">
            <T>Changes save automatically.</T>
          </p>
          <Button onClick={() => props.onOpenChange(false)}>
            <T>Done</T>
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

function ChildAgentRoleRow(props: {
  readonly role: AgentRole;
  readonly routing: AgentRoleRouting | undefined;
  readonly providers: ReadonlyArray<ServerProvider>;
  readonly routableProviders: ReadonlyArray<ServerProvider>;
  readonly readOnly: boolean;
  readonly onEnabledChange: (enabled: boolean) => void;
  readonly onSave: (routing: AgentRoleRouting) => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const routing = props.routing;
  const enabled = routing?.enabled === true;
  const selection = routing?.modelSelection;
  const provider = props.providers.find(
    (candidate) => candidate.instanceId === selection?.instanceId,
  );
  const providerIsRoutable =
    provider !== undefined &&
    props.routableProviders.some((candidate) => candidate.instanceId === provider.instanceId);
  const model = provider?.models.find((candidate) => candidate.slug === selection?.model);
  const reasoning = reasoningDescriptorForModel(model);
  const reasoningValue =
    reasoning === undefined ? undefined : reasoningValueForSelection(reasoning, selection);
  const canEnable = routing !== undefined || props.routableProviders.length > 0;

  return (
    <tr
      className={cn(
        "border-t border-border/70 align-top",
        enabled && "bg-primary/[0.025] dark:bg-primary/[0.06]",
      )}
    >
      <td
        className={cn(
          "border-s-2 border-transparent py-2.5 pe-2 ps-2",
          enabled && "border-primary",
        )}
      >
        <div className="flex items-start gap-2.5">
          <Checkbox
            className="mt-0.5"
            checked={enabled}
            disabled={props.readOnly || !canEnable}
            aria-label={gt`Enable the ${{ role: props.role }} role`}
            onCheckedChange={(checked) => props.onEnabledChange(checked === true)}
          />
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">{props.role}</p>
            <p className="truncate text-xs text-muted-foreground">
              {messages(ROLE_META[props.role].description)}
            </p>
          </div>
        </div>
      </td>
      <td className="py-2.5 pe-2">
        <Select
          value={selection?.instanceId ?? null}
          disabled={props.readOnly || routing === undefined}
          onValueChange={(value) => {
            const nextProvider = props.providers.find(
              (candidate) => candidate.instanceId === value,
            );
            const nextSelection =
              nextProvider === undefined ? undefined : selectionForProvider(nextProvider);
            if (nextProvider !== undefined && nextSelection !== undefined) {
              props.onSave({ enabled: enabled, modelSelection: nextSelection });
            }
          }}
        >
          <SelectTrigger size="sm" aria-label={gt`${{ role: props.role }} provider`}>
            <SelectValue>
              {(value: ProviderInstanceId | null) =>
                value === null
                  ? gt`Select a provider`
                  : (props.providers.find((candidate) => candidate.instanceId === value)
                      ?.instanceId ?? value)
              }
            </SelectValue>
          </SelectTrigger>
          <SelectPopup align="start" alignItemWithTrigger={false}>
            {props.routableProviders.map((candidate) => (
              <SelectItem key={candidate.instanceId} value={candidate.instanceId}>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-mono text-xs">{providerLabel(candidate)}</span>
                  {candidate.displayName !== null && candidate.displayName !== undefined ? (
                    <span className="truncate text-xs text-muted-foreground">
                      {candidate.displayName}
                    </span>
                  ) : null}
                </span>
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
        {selection !== undefined && !providerIsRoutable ? (
          <p className="mt-1 text-3xs text-warning-foreground">
            <T>Unavailable</T>
          </p>
        ) : null}
      </td>
      <td className="py-2.5 pe-2">
        <Select
          value={selection?.model ?? null}
          disabled={props.readOnly || !providerIsRoutable}
          onValueChange={(value) => {
            const nextModel = provider?.models.find((candidate) => candidate.slug === value);
            if (provider !== undefined && nextModel !== undefined) {
              props.onSave({
                enabled: enabled,
                modelSelection: selectionForModel(provider, nextModel),
              });
            }
          }}
        >
          <SelectTrigger size="sm" aria-label={gt`${{ role: props.role }} model`}>
            <SelectValue>
              {(value: string | null) =>
                value === null
                  ? gt`Select a model`
                  : (() => {
                      const selected = provider?.models.find(
                        (candidate) => candidate.slug === value,
                      );
                      return selected === undefined ? value : modelLabel(selected);
                    })()
              }
            </SelectValue>
          </SelectTrigger>
          <SelectPopup align="start" alignItemWithTrigger={false}>
            {provider?.models.map((candidate) => (
              <SelectItem key={candidate.slug} value={candidate.slug}>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-mono text-xs">{candidate.slug}</span>
                  {candidate.name !== candidate.slug ? (
                    <span className="truncate text-xs text-muted-foreground">{candidate.name}</span>
                  ) : null}
                </span>
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </td>
      <td className="py-2.5 pe-2">
        {reasoning === undefined || selection === undefined ? (
          <span className="flex h-8 items-center sm:h-7" aria-hidden>
            <span className="block h-px w-4 bg-border" />
          </span>
        ) : (
          <Select
            value={reasoningValue ?? null}
            disabled={props.readOnly || !providerIsRoutable}
            onValueChange={(value) => {
              if (value === null) return;
              props.onSave({
                enabled: enabled,
                modelSelection: withReasoningValue(selection, reasoning.id, value),
              });
            }}
          >
            <SelectTrigger size="sm" aria-label={gt`${{ role: props.role }} reasoning`}>
              <SelectValue>
                {(value: string | null) =>
                  value === null
                    ? gt`Default`
                    : (reasoning.options.find((option) => option.id === value)?.label ?? value)
                }
              </SelectValue>
            </SelectTrigger>
            <SelectPopup align="start" alignItemWithTrigger={false}>
              {reasoning.options.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        )}
      </td>
    </tr>
  );
}
