import { AGENT_ROLES, type EnvironmentId, type ThreadId } from "@t3tools/contracts";
import { T } from "gt-react";
import { WorkflowIcon } from "lucide-react";
import { useState } from "react";

import { useEnvironmentSettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { useThreadShell } from "../../state/entities";
import { ChildAgentRoutingDialog } from "../settings/ChildAgentRoutingDialog";
import {
  activeChildAgentRoleCount,
  resolveChildAgentSettings,
} from "../settings/childAgentRouting";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import {
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from "./threadDetailsPanelStyles";

/** The thread details row that opens role-by-role child model routing. */
export function ChildAgentRoutingControl(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
}) {
  const [open, setOpen] = useState(false);
  const settings = useEnvironmentSettings(props.environmentId);
  const thread = useThreadShell({
    environmentId: props.environmentId,
    threadId: props.threadId,
  });
  const effective = resolveChildAgentSettings(
    thread?.childAgentSettings,
    settings.agentRoleRoutings,
    settings.parallelChildAgents,
  );
  const active = activeChildAgentRoleCount(effective.agentRoleRoutings);
  return (
    <>
      <ThreadDetailsControl
        size="sm"
        variant="ghost"
        part="row"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <WorkflowIcon className={THREAD_DETAILS_PANEL_ICON_CLASS} aria-hidden />
        <span
          className={cn("min-w-0 flex-1 truncate text-start", THREAD_DETAILS_PANEL_LABEL_CLASS)}
        >
          <T>Configure child agents</T>
        </span>
        <span
          className={cn(
            "inline-flex h-5 min-w-9 shrink-0 items-center justify-center gap-1 rounded-full border px-1.5 text-3xs font-medium tabular-nums",
            active === 0
              ? "border-border text-muted-foreground"
              : "border-success/40 bg-success/10 text-success-foreground",
          )}
        >
          <span
            className={cn(
              "size-1 rounded-full",
              active === 0 ? "bg-muted-foreground/40" : "bg-success",
            )}
          />
          {active}/{AGENT_ROLES.length}
        </span>
      </ThreadDetailsControl>
      <ChildAgentRoutingDialog
        environmentId={props.environmentId}
        threadId={props.threadId}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}
