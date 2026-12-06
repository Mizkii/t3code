import {
  ORCHESTRATOR_MCP_INTERRUPTED_TASK_NEXT,
  type OrchestrationV2DelegatedCompletionTaskDelivery,
  type OrchestrationV2Subagent,
  type OrchestratorMcpDelegateTaskResult,
} from "@t3tools/contracts";

/** Whether task_status should offer to continue an interrupted task in its child thread. */
export function delegatedTaskContinuation(input: {
  /** The status task_status derives, which follows the child's last run when the task has no result. */
  readonly status: OrchestratorMcpDelegateTaskResult["status"];
  readonly childThreadId: string | null;
  readonly cancelledRunId: string | undefined;
  /** The stored task record's own status, which outlives the child read behind `status`. */
  readonly taskStatus: OrchestrationV2Subagent["status"];
  /**
   * The previous gate keyed on this: a parent Stop disposes delivery before its child settles, and
   * that must not hide the hint. It stays an input so reverting that gate changes this answer.
   */
  readonly completionDelivery:
    | Pick<OrchestrationV2DelegatedCompletionTaskDelivery, "state">
    | undefined;
}): string | undefined {
  if (input.status !== "interrupted" || input.childThreadId === null) return undefined;
  if (input.cancelledRunId !== undefined) return undefined;
  // Stop can mark an idle orphan cancelled while its child run still reads interrupted, and a
  // completed or failed task ended differently, so that child read is stale. A task still active
  // when its child was interrupted (a parent Stop before finalization) remains continuable.
  if (
    input.taskStatus === "cancelled" ||
    input.taskStatus === "completed" ||
    input.taskStatus === "failed"
  )
    return undefined;
  return ORCHESTRATOR_MCP_INTERRUPTED_TASK_NEXT;
}
