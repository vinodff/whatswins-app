import { handle } from "./handler.ts";
Deno.serve((req) =>
  handle(req).catch(() =>
    Response.json({
      error: "Could not verify the connection. Refresh and try again.",
    }, { status: 503 })
  )
);
