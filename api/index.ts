import type { IncomingMessage, ServerResponse } from "node:http";
import { application } from "../server/api.js";
import { database } from "../server/db.js";

// Share one pool across concurrent invocations in a warm function.
let server: Promise<ReturnType<typeof application>> | undefined;
function initialize() {
  return database()
    .then((db) => application(db))
    .catch((error) => {
      server = undefined;
      throw error;
    });
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  try {
    const app = await (server ??= initialize());
    app(req, res);
  } catch (error) {
    console.error(
      "API initialization failed",
      (error as { code?: string }).code ?? "unknown",
    );
    res.writeHead(503, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(
      JSON.stringify({
        error: "Service temporarily unavailable. Please retry.",
      }),
    );
  }
}
