import { describe, expect, test } from "bun:test";
import { websocket } from "hono/bun";
import type { SyncMessage } from "@worship-presenter/core";
import { createApp } from "../src/app";

const waitForSocketMessage = <T extends SyncMessage["type"]>(
  ws: WebSocket,
  type: T,
  timeoutMs = 1_500
): Promise<SyncMessage<T>> => {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      ws.removeEventListener("message", onMessage);
      reject(new Error(`Timed out waiting for ${type}`));
    }, timeoutMs);

    const onMessage = (event: MessageEvent<string>) => {
      try {
        const message = JSON.parse(event.data) as SyncMessage;

        if (message.type !== type) {
          return;
        }

        clearTimeout(timeout);
        ws.removeEventListener("message", onMessage);
        resolve(message as SyncMessage<T>);
      } catch {
        // ignore malformed frames
      }
    };

    ws.addEventListener("message", onMessage);
  });
};

describe("websocket route query identity", () => {
  test("accepts query-string client identity for display clients", async () => {
    const { app } = createApp();

    const server = Bun.serve({
      port: 0,
      fetch: app.fetch,
      websocket
    });

    const client = new WebSocket(`ws://localhost:${server.port}/ws?type=display&clientId=display-query-client`);

    try {
      const connectMessage = await waitForSocketMessage(client, "display:connect");

      expect(connectMessage.payload).toMatchObject({
        connectionType: "display",
        clientId: "display-query-client",
        reconnected: false
      });
    } finally {
      client.close();
      server.stop(true);
    }
  });

  test("marks reconnect true when same query-string client reconnects", async () => {
    const { app } = createApp();

    const server = Bun.serve({
      port: 0,
      fetch: app.fetch,
      websocket
    });

    const first = new WebSocket(`ws://localhost:${server.port}/ws?type=control&clientId=control-query-client`);

    try {
      const firstConnect = await waitForSocketMessage(first, "display:connect");
      expect(firstConnect.payload).toMatchObject({
        connectionType: "control",
        clientId: "control-query-client",
        reconnected: false
      });
    } finally {
      first.close();
    }

    const second = new WebSocket(`ws://localhost:${server.port}/ws?type=control&clientId=control-query-client`);

    try {
      const secondConnect = await waitForSocketMessage(second, "display:connect");
      expect(secondConnect.payload).toMatchObject({
        connectionType: "control",
        clientId: "control-query-client",
        reconnected: true
      });
    } finally {
      second.close();
      server.stop(true);
    }
  });
});
