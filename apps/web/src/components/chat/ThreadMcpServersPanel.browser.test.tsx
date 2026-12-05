import { EnvironmentId, type McpServers } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";

const settings = vi.hoisted(() => ({
  current: { mcpServers: {} as McpServers },
}));

vi.mock(import("../../hooks/useSettings"), async (importOriginal) => ({
  ...(await importOriginal()),
  useEnvironmentSettings: (() => settings.current) as never,
}));

import { render } from "../../../test/render";
import { ThreadMcpServersPanel } from "./ThreadMcpServersPanel";

it("lists configured MCP servers with their enabled state and collapses", async () => {
  settings.current = {
    mcpServers: {
      alpha: {
        enabled: true,
        transport: { type: "http", url: "https://alpha.example/mcp", headers: [] },
      },
      beta: {
        enabled: false,
        transport: { type: "http", url: "https://beta.example/mcp", headers: [] },
      },
    },
  };
  await using screen = await render(
    <ThreadMcpServersPanel environmentId={EnvironmentId.make("environment")} />,
  );

  await expect.element(screen.getByText("MCP servers")).toBeVisible();
  await expect.element(screen.getByText("2")).toBeVisible();
  const rows = [...screen.container.querySelectorAll("li")];
  expect(rows.map((row) => row.textContent)).toEqual(["alpha", "beta"]);
  expect(rows[0]?.querySelector("[aria-hidden]")?.className).toContain("bg-success");
  expect(rows[1]?.querySelector("[aria-hidden]")?.className).toContain("bg-muted-foreground/40");

  await screen.getByRole("button", { name: /MCP servers/ }).click();
  expect(screen.container.querySelectorAll("li")).toHaveLength(0);
});
