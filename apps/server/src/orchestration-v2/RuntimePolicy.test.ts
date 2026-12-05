import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import {
  type ManagedPolicySummary,
  type ModelSelection,
  type OrchestrationV2AppThread,
  ProjectId,
  ProviderInstanceId,
  type RuntimeMode,
  type ServerProvider,
  ServerSettingsError,
  ThreadId,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";

import type { ProviderInstance } from "@t3tools/provider-core/server/driver";
import * as ServerSettings from "../serverSettings.ts";
import * as ProviderInstanceRegistry from "../provider/ProviderInstanceRegistry.ts";
import * as ProjectStore from "./ProjectStore.ts";
import * as RuntimePolicy from "./RuntimePolicy.ts";
import * as GitVcsDriver from "../vcs/GitVcsDriver.ts";
import * as WorkspaceFolders from "../workspace/WorkspaceFolders.ts";
import * as TaskFolderStore from "../workspace/TaskFolderStore.ts";
import * as SqlitePersistence from "../persistence/Sqlite.ts";

const projectId = ProjectId.make("project:runtime-policy");
const providerInstanceId = ProviderInstanceId.make("codex");
const modelSelection = {
  instanceId: providerInstanceId,
  model: "gpt-5.5",
} satisfies ModelSelection;

function makeThread(input: {
  readonly now: DateTime.Utc;
  readonly worktreePath: string | null;
  readonly runtimeMode?: RuntimeMode;
}): OrchestrationV2AppThread {
  const threadId = ThreadId.make("thread:runtime-policy");
  return {
    createdBy: "user",
    creationSource: "web",
    id: threadId,
    projectId,
    title: "Runtime policy",
    providerInstanceId,
    modelSelection,
    runtimeMode: input.runtimeMode ?? "full-access",
    interactionMode: "default",
    branch: null,
    worktreePath: input.worktreePath,
    activeProviderThreadId: null,
    lineage: {
      parentThreadId: null,
      relationshipToParent: null,
      rootThreadId: threadId,
    },
    forkedFrom: null,
    createdAt: input.now,
    updatedAt: input.now,
    archivedAt: null,
    settledOverride: null,
    settledAt: null,
    lastVisitedAt: null,
    deletedAt: null,
  };
}

const grokInstanceId = ProviderInstanceId.make("grok");
const antigravityInstanceId = ProviderInstanceId.make("antigravity");
const supportedRuntimeModesByInstance = new Map<ProviderInstanceId, ReadonlyArray<RuntimeMode>>([
  [grokInstanceId, ["approval-required", "auto", "full-access"]],
  [antigravityInstanceId, ["approval-required", "auto-accept-edits", "full-access"]],
]);
const providerInstanceFor = (instanceId: ProviderInstanceId) =>
  ({
    snapshot: {
      getSnapshot: Effect.succeed({
        supportedRuntimeModes: supportedRuntimeModesByInstance.get(instanceId),
      } as ServerProvider),
    },
  }) as ProviderInstance;

const noWorkspace = { folders: [], extraRoots: [] };
const trackedWorkspace = {
  folders: [
    { name: "api", path: "/project-root/api", isGitRepository: true },
    { name: "docs", path: "/elsewhere/docs", isGitRepository: false },
  ],
  extraRoots: ["/elsewhere/docs"],
};

const layerWorkspaceFoldersTest = Layer.mock(WorkspaceFolders.WorkspaceFolders)({
  forThread: (input) =>
    Effect.succeed(input.worktreePath === null ? trackedWorkspace : noWorkspace),
});

const layerWithPolicy = (
  policy?: ManagedPolicySummary,
  layerWorkspaceFolders: Layer.Layer<WorkspaceFolders.WorkspaceFolders> = layerWorkspaceFoldersTest,
  settingsOverrides: Parameters<typeof ServerSettings.layerTest>[0] = {},
  settingsLayer?: Layer.Layer<ServerSettings.ServerSettingsService>,
) =>
  RuntimePolicy.layerFromProjectStore.pipe(
    Layer.provide(settingsLayer ?? ServerSettings.layerTest(settingsOverrides, policy)),
    Layer.provide(layerWorkspaceFolders),
    Layer.provide(
      Layer.succeed(ProviderInstanceRegistry.ProviderInstanceRegistry, {
        getInstance: (instanceId) => Effect.succeed(providerInstanceFor(instanceId)),
        listInstances: Effect.succeed([]),
        listUnavailable: Effect.succeed([]),
        streamChanges: Stream.empty,
        subscribeChanges: Effect.never,
      }),
    ),
    Layer.provide(
      Layer.mock(ProjectStore.ProjectStoreV2)({
        get: () =>
          Effect.succeedSome({
            projectId,
            title: "Project",
            workspaceRoot: "/project-root",
            defaultModelSelection: null,
            defaultThreadEnvMode: null,
            hasCustomTitle: false,
            autoPull: false,
            faviconPath: null,
            projectIcon: null,
            scripts: [],
            trackedFolders: [],
            pinnedAt: null,
            archivedAt: null,
            createdAt: "2026-06-21T00:00:00.000Z",
            updatedAt: "2026-06-21T00:00:00.000Z",
            deletedAt: null,
          }),
      }),
    ),
  );

const layerTest = layerWithPolicy();

// The real folder resolution over a recorded task folder, for a project that tracks `/tracked/api`.
const layerTaskFolderStore = TaskFolderStore.layer.pipe(
  Layer.provide(SqlitePersistence.layerMemory),
  Layer.provide(NodeServices.layer),
);
const layerTaskFolderPolicy = layerWithPolicy(
  undefined,
  WorkspaceFolders.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        layerTaskFolderStore,
        Layer.mock(GitVcsDriver.GitVcsDriver)({}),
        Layer.mock(ProjectStore.ProjectStoreV2)({
          get: () =>
            Effect.succeedSome({
              projectId,
              workspaceRoot: "/project-root",
              trackedFolders: [{ name: "api", path: "/tracked/api" }],
            } as never),
        }),
      ),
    ),
    Layer.provide(NodeServices.layer),
    Layer.orDie,
  ),
).pipe(Layer.provideMerge(layerTaskFolderStore));

it.layer(layerTest)("RuntimePolicyV2", (it) => {
  it.effect("runs a mode the provider does not offer in Supervised", () =>
    Effect.gen(function* () {
      const policy = yield* RuntimePolicy.RuntimePolicyV2;
      const now = yield* DateTime.now;
      const modeFor = (instanceId: ProviderInstanceId, runtimeMode: RuntimeMode) =>
        policy
          .resolve({
            thread: makeThread({ now, worktreePath: null, runtimeMode }),
            modelSelection: { instanceId, model: "test-model" },
          })
          .pipe(Effect.map((resolved) => resolved.runtimeMode));

      assert.equal(yield* modeFor(grokInstanceId, "auto-accept-edits"), "approval-required");
      assert.equal(yield* modeFor(grokInstanceId, "auto"), "auto");
      assert.equal(yield* modeFor(grokInstanceId, "full-access"), "full-access");
      assert.equal(yield* modeFor(providerInstanceId, "auto-accept-edits"), "auto-accept-edits");
    }),
  );
});

const layerWithRouting = layerWithPolicy(undefined, layerWorkspaceFoldersTest, {
  agentRoleRoutings: {
    implementation: { enabled: true, modelSelection },
    review: { enabled: true, modelSelection },
    test: { enabled: false, modelSelection },
  },
  parallelChildAgents: true,
});

const layerWithParallelWithoutRoles = layerWithPolicy(undefined, layerWorkspaceFoldersTest, {
  parallelChildAgents: true,
});

it.layer(layerWithRouting)("RuntimePolicyV2 with child agents", (it) => {
  it.effect("marks the top-level thread as an orchestrator but not a delegated child", () =>
    Effect.gen(function* () {
      const policy = yield* RuntimePolicy.RuntimePolicyV2;
      const now = yield* DateTime.now;
      const top = yield* policy.resolve({
        thread: makeThread({ now, worktreePath: null }),
        modelSelection,
      });
      assert.deepEqual(top.delegatedRoles, ["implementation", "review"]);
      assert.isTrue(top.parallelChildAgents);

      const child = yield* policy.resolve({
        thread: {
          ...makeThread({ now, worktreePath: null }),
          lineage: {
            parentThreadId: ThreadId.make("thread:parent"),
            relationshipToParent: "subagent",
            rootThreadId: ThreadId.make("thread:parent"),
          },
        },
        modelSelection,
      });
      assert.notProperty(child, "delegatedRoles");
      assert.notProperty(child, "parallelChildAgents");

      const lineageChild = (lineage: Partial<OrchestrationV2AppThread["lineage"]>) =>
        policy.resolve({
          thread: {
            ...makeThread({ now, worktreePath: null }),
            lineage: {
              parentThreadId: ThreadId.make("thread:parent"),
              relationshipToParent: "fork",
              rootThreadId: ThreadId.make("thread:parent"),
              ...lineage,
            },
          },
          modelSelection,
        });
      for (const lineage of [{ sideChat: true }, { workflowStep: true }] as const) {
        const hidden = yield* lineageChild(lineage);
        assert.notProperty(hidden, "delegatedRoles");
        assert.notProperty(hidden, "parallelChildAgents");
      }
    }),
  );

  it.effect("uses a thread's child agent settings over the environment defaults", () =>
    Effect.gen(function* () {
      const policy = yield* RuntimePolicy.RuntimePolicyV2;
      const now = yield* DateTime.now;
      const resolve = (
        childAgentSettings: NonNullable<OrchestrationV2AppThread["childAgentSettings"]>,
      ) =>
        policy.resolve({
          thread: { ...makeThread({ now, worktreePath: null }), childAgentSettings },
          modelSelection,
        });

      const overridden = yield* resolve({
        agentRoleRoutings: { design: { enabled: true, modelSelection } },
        parallelChildAgents: true,
      });
      assert.deepEqual(overridden.delegatedRoles, ["design"]);
      assert.isTrue(overridden.parallelChildAgents);

      const empty = yield* resolve({
        agentRoleRoutings: {},
        parallelChildAgents: true,
      });
      assert.notProperty(empty, "delegatedRoles");
      assert.notProperty(empty, "parallelChildAgents");

      const child = yield* policy.resolve({
        thread: {
          ...makeThread({ now, worktreePath: null }),
          lineage: {
            parentThreadId: ThreadId.make("thread:parent"),
            relationshipToParent: "subagent",
            rootThreadId: ThreadId.make("thread:parent"),
          },
          childAgentSettings: {
            agentRoleRoutings: { design: { enabled: true, modelSelection } },
            parallelChildAgents: true,
          },
        },
        modelSelection,
      });
      assert.notProperty(child, "delegatedRoles");
      assert.notProperty(child, "parallelChildAgents");
    }),
  );
});

const failingSettingsLayer = Layer.mock(ServerSettings.ServerSettingsService)({
  getSettings: Effect.fail(
    new ServerSettingsError({ settingsPath: "/settings.json", operation: "read-file" }),
  ),
});
const layerWithFailingSettings = layerWithPolicy(
  undefined,
  layerWorkspaceFoldersTest,
  {},
  failingSettingsLayer,
);

it.layer(layerWithFailingSettings)("RuntimePolicyV2 when settings cannot be read", (it) => {
  it.effect("leaves orchestration off instead of failing the run", () =>
    Effect.gen(function* () {
      const policy = yield* RuntimePolicy.RuntimePolicyV2;
      const resolved = yield* policy.resolve({
        thread: makeThread({ now: yield* DateTime.now, worktreePath: null }),
        modelSelection,
      });

      assert.notProperty(resolved, "delegatedRoles");
      assert.notProperty(resolved, "parallelChildAgents");

      const overridden = yield* policy.resolve({
        thread: {
          ...makeThread({ now: yield* DateTime.now, worktreePath: null }),
          childAgentSettings: {
            agentRoleRoutings: {
              review: { enabled: true, modelSelection },
            },
            parallelChildAgents: true,
          },
        },
        modelSelection,
      });
      assert.deepEqual(overridden.delegatedRoles, ["review"]);
      assert.isTrue(overridden.parallelChildAgents);
    }),
  );
});

it.layer(layerWithParallelWithoutRoles)(
  "RuntimePolicyV2 with parallel enabled but no roles",
  (it) => {
    it.effect("leaves parallel work off until a child role is enabled", () =>
      Effect.gen(function* () {
        const policy = yield* RuntimePolicy.RuntimePolicyV2;
        const resolved = yield* policy.resolve({
          thread: makeThread({ now: yield* DateTime.now, worktreePath: null }),
          modelSelection,
        });

        assert.notProperty(resolved, "delegatedRoles");
        assert.notProperty(resolved, "parallelChildAgents");
      }),
    );
  },
);

it.layer(layerTaskFolderPolicy)("RuntimePolicyV2 in a task folder", (it) => {
  it.effect("reaches the task folder's worktrees, never the checkouts they were made from", () =>
    Effect.gen(function* () {
      const policy = yield* RuntimePolicy.RuntimePolicyV2;
      const taskFolders = yield* TaskFolderStore.TaskFolderStore;
      const worktreePath = "/worktrees/task/project-root";
      yield* taskFolders.put({
        root: "/worktrees/task",
        projectId,
        projectRoot: "/project-root",
        anchor: "/",
        projectPath: worktreePath,
        projectIsWorktree: true,
        repositories: [
          {
            repositoryPath: "/tracked/api",
            worktreePath: "/worktrees/task/tracked/api",
            name: "api",
          },
        ],
      });

      const { workspace } = yield* policy.resolve({
        thread: makeThread({ now: yield* DateTime.now, worktreePath }),
        modelSelection,
      });

      assert.deepEqual(
        { folders: workspace?.folders.map((folder) => folder.path), roots: workspace?.extraRoots },
        { folders: ["/worktrees/task/tracked/api"], roots: ["/worktrees/task/tracked/api"] },
      );
    }),
  );
});

it.layer(
  layerWithPolicy({
    organization: "Example Corp",
    lockedSettings: [],
    limits: { maxRuntimeMode: "auto-accept-edits" },
  }),
)("RuntimePolicyV2 under a runtime mode ceiling", (it) => {
  it.effect("refuses to start a turn above the ceiling, such as one resumed after a restart", () =>
    Effect.gen(function* () {
      const policy = yield* RuntimePolicy.RuntimePolicyV2;
      const now = yield* DateTime.now;
      const resolve = (runtimeMode: RuntimeMode) =>
        policy.resolve({
          thread: makeThread({ now, worktreePath: "/work", runtimeMode }),
          modelSelection,
        });

      const refused = yield* resolve("full-access").pipe(Effect.flip);
      assert.equal(refused._tag, "RuntimePolicyAboveCeilingError");
      assert.equal(
        refused.message,
        "Example Corp limits threads to Auto-accept edits. Switch this thread's mode to continue.",
      );
      const allowed = yield* resolve("auto-accept-edits");
      assert.equal(allowed.runtimeMode, "auto-accept-edits");
      assert.equal(allowed.maxRuntimeMode, "auto-accept-edits");
    }),
  );
});
