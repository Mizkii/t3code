import type { EnvironmentId } from "@t3tools/contracts";
import { msg, useMessages } from "gt-react";
import { ChevronDownIcon, ChevronUpIcon, PlugIcon } from "lucide-react";
import { useState } from "react";

import { useEnvironmentSettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import {
  THREAD_DETAILS_PANEL_CHEVRON_CLASS,
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from "./threadDetailsPanelStyles";

/** The environment's configured MCP servers, with the ones an agent can use shown as enabled. */
export function ThreadMcpServersPanel(props: { readonly environmentId: EnvironmentId }) {
  const [expanded, setExpanded] = useState(true);
  const settings = useEnvironmentSettings(props.environmentId);
  const m = useMessages();
  const servers = Object.entries(settings.mcpServers);
  if (servers.length === 0) return null;
  const Chevron = expanded ? ChevronUpIcon : ChevronDownIcon;
  return (
    <div>
      <ThreadDetailsControl
        aria-expanded={expanded}
        onClick={() => setExpanded((current) => !current)}
        part="row"
        size="sm"
        variant="ghost"
      >
        <PlugIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
        <span
          className={cn("min-w-0 flex-1 truncate text-start", THREAD_DETAILS_PANEL_LABEL_CLASS)}
        >
          {m(msg("MCP servers"))}
        </span>
        <span className="shrink-0 text-xs font-normal tabular-nums text-muted-foreground">
          {servers.length}
        </span>
        <Chevron aria-hidden className={THREAD_DETAILS_PANEL_CHEVRON_CLASS} />
      </ThreadDetailsControl>
      {expanded ? (
        <ul className="m-0 list-none p-0">
          {servers.map(([name, config]) => {
            const enabled = config.enabled !== false;
            return (
              <li key={name} className="flex h-8 min-w-0 items-center gap-2.5 px-2.5">
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    enabled ? "bg-success" : "bg-muted-foreground/40",
                  )}
                />
                <span
                  className={cn(
                    "min-w-0 truncate text-sm",
                    enabled ? "text-foreground/80" : "text-muted-foreground",
                  )}
                >
                  {name}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
