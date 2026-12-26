import { authorized, handle, message, website } from "./handler.ts";
import { hmacHex } from "../_shared/meta.ts";
import assert from "node:assert/strict";

Deno.test("only the exact signed body is accepted", async () => {
  const key = "k".repeat(64), raw = '{"action":"connect"}';
  const signature = await hmacHex(key, raw);
  assert(await authorized(raw, signature, key));
  assert(!await authorized(raw + " ", signature, key));
  assert(!await authorized(raw, signature, ""));
  assert(!await authorized(raw, "", key));
});
Deno.test("stale requests and unsigned callbacks are rejected before accessing data", async () => {
  const key = "k".repeat(64);
  const prev = Deno.env.get("CONVOWINS_CALL_KEY");
  Deno.env.set("CONVOWINS_CALL_KEY", key);
  try {
    const body = JSON.stringify({
      time: Date.now() - 120000,
      owner: crypto.randomUUID(),
      action: "send",
      email: "test@example.invalid",
    });
    for (const signature of ["", await hmacHex(key, body)]) {
      const response = await handle(
        new Request("https://example.invalid", {
          method: "POST",
          body,
          headers: { "x-callwins-signature": signature },
        }),
      );
      assert.equal(response.status, signature ? 403 : 401);
    }
  } finally {
    if (prev) Deno.env.set("CONVOWINS_CALL_KEY", prev);
    else Deno.env.delete("CONVOWINS_CALL_KEY");
  }
});
Deno.test("messages contain only the configured HTTPS link in the requested language", () => {
  for (
    const url of [
      "javascript:alert(1)",
      "http://example.org",
      "https://foo@bar.org",
      "https://localhost",
      "https://example.org\nhttps://example.net",
    ]
  ) assert.equal(website(url), undefined);
  const link = website("https://example.org")!;
  assert.equal(link, "https://example.org/");
  for (
    const [language, prefix] of [["Telugu", "ఇదిగోండి"], ["English", "Here"], [
      "Hindi",
      "कॉल",
    ]]
  ) {
    const text = message(language, link);
    assert(text.startsWith(prefix));
    assert.equal(text.split(link).length, 2);
    const personal = message(language, link, "Approved details");
    assert(personal.startsWith(prefix));
    assert.equal(personal.split(link).length, 2);
    assert.equal(personal.split("Approved details").length, 2);
  }
});

Deno.test("signed handoff sends once and respects the current number and permission", async () => {
  const key = "z".repeat(64),
    owner = crypto.randomUUID(),
    call = crypto.randomUUID(),
    link = crypto.randomUUID(),
    org_id = crypto.randomUUID(),
    account_id = crypto.randomUUID(),
    owner_user = crypto.randomUUID();
  const settings = {
    SUPABASE_URL: "https://example.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "test",
    CONVOWINS_CALL_KEY: key,
  };
  const prev = Deno.env.toObject();
  const original = globalThis.fetch;
  const phone = "+919000000000";
  let optedOut = false, count = 0, closed = false, failAfterSend = false;
  const receipts = new Map<string, string>();
  const approved = "విండోస్‌లో డౌన్‌లోడ్ చేసిన ఫైల్ ఓపెన్ చేయండి.";
  let templateBody = "";
  const send = async (consent = true, options: object = {}) => {
    const body = JSON.stringify({
      action: "send",
      owner,
      email: "test@example.invalid",
      phone,
      link,
      call,
      language: "Telugu",
      time: Date.now(),
      consent,
      ...options,
    });
    const res = await handle(
      new Request("https://example.invalid", {
        method: "POST",
        body,
        headers: { "x-callwins-signature": await hmacHex(key, body) },
      }),
    );
    return (await res.json()).status;
  };
  try {
    for (const [k, v] of Object.entries(settings)) Deno.env.set(k, v);
    globalThis.fetch = async (req, init) => {
      const url = new URL(req instanceof Request ? req.url : String(req));
      const resource = url.pathname.split("/").pop();
      const row = (value: object) =>
        Response.json(
          new Headers(init?.headers).get("Accept")?.includes("object")
            ? value
            : [value],
        );
      if (url.hostname !== "example.invalid") {
        assert.equal(resource, "messages");
        const body = JSON.parse(
          req instanceof Request
            ? await req.clone().text()
            : String(init?.body),
        );
        assert.equal(body.to, phone.slice(1));
        if (closed) {
          assert.equal(body.template.name, "callwins_requested_details");
          assert.deepEqual(body.template.components[0].parameters, [
            { type: "text", text: approved },
            { type: "text", text: "https://example.org/" },
          ]);
        } else {
          assert.equal(
            body.text.body,
            message(
              "Telugu",
              "https://example.org/",
              count ? approved : undefined,
            ),
          );
        }
        count++;
        if (failAfterSend) throw new Error("Response lost");
        return Response.json({ messages: [{ id: "wamid.example" }] });
      }
      switch (resource) {
        case "callwins_sender":
          return Response.json([{ org_id, account_id, owner_user }]);
        case "callwins_links":
          return row({
            org_id,
            owner_id: owner,
            link_id: link,
            account_id,
            owner_user,
            website: "https://example.org/",
          });
        case "org_active":
          return Response.json(true);
        case "contacts":
          return row({
            id: "contact",
            phone,
            opted_in: !optedOut,
            opted_out_at: optedOut ? "yesterday" : null,
          });
        case "conversations":
          return row({
            id: "chat",
            channel: "whatsapp",
            wa_account_id: account_id,
            window_expires_at: new Date(Date.now() + (closed ? -60000 : 60000))
              .toISOString(),
          });
        case "templates":
          if (!templateBody) return Response.json([]);
          if (url.searchParams.has("name")) {
            assert.equal(
              url.searchParams.get("name"),
              "eq.callwins_requested_details",
            );
            assert.equal(url.searchParams.get("language"), "eq.te");
            assert.equal(url.searchParams.get("category"), "eq.utility");
            assert.equal(url.searchParams.get("status"), "eq.approved");
          }
          return row({
            id: "template",
            name: "callwins_requested_details",
            language: "te",
            category: "utility",
            updated_at: "2026-01-01T00:00:00Z",
            body: templateBody,
            header_type: "none",
            buttons: [],
          });
        case "callwins_receipts": {
          const record = init?.body ? JSON.parse(String(init.body)) : {};
          const id = record.call_id ??
            url.searchParams.get("call_id")?.slice(3);
          if (init?.method === "POST") {
            if (receipts.has(id)) {
              return Response.json({ code: "23505" }, { status: 409 });
            }
            receipts.set(id, "sending");
          }
          if (init?.method === "PATCH") receipts.set(id, record.status);
          return row({ status: receipts.get(id) });
        }
        case "wa_accounts":
          return row({ id: account_id, phone_number_id: "test" });
        case "wa_token":
          return Response.json("test");
        case "messages":
          return row({ id: "example" });
        default:
          throw Error("Unexpected request " + resource);
      }
    };
    assert.equal(await send(false), "blocked");
    for (
      const options of [
        { action: "sendDetails" },
        { action: "sendDetails", details: "Visit https://wrong.example/" },
        { action: "sendDetails", details: "{{2}}" },
        { action: "sendDetails", details: "x".repeat(801) },
        { language: "French" },
        { link: crypto.randomUUID() },
      ]
    ) assert.equal(await send(true, options), "blocked");
    optedOut = true;
    assert.equal(await send(), "blocked");
    optedOut = false;
    closed = true;
    assert.equal(await send(), "unavailable");
    closed = false;
    assert.equal(count, 0);
    assert.equal(await send(), "accepted");
    assert.equal(await send(), "accepted");
    assert.equal(count, 1);
    const personal = {
      action: "sendDetails",
      call: crypto.randomUUID(),
      details: approved,
    };
    const concurrent = await Promise.all([
      send(true, personal),
      send(true, personal),
    ]);
    assert(concurrent.includes("accepted"));
    assert(
      concurrent.every((status) => ["sending", "accepted"].includes(status)),
    );
    assert.equal(count, 2);
    closed = true;
    const templated = { ...personal, call: crypto.randomUUID() };
    assert.equal(await send(true, templated), "unavailable");
    templateBody = message("Telugu", "{{2}}", "{{1}}") + " ₹199";
    assert.equal(await send(true, templated), "unavailable");
    templateBody = message("Telugu", "{{2}}", "{{1}}");
    assert.equal(await send(true, templated), "accepted");
    assert.equal(count, 3);
    failAfterSend = true;
    const uncertain = { ...personal, call: crypto.randomUUID() };
    assert.equal(await send(true, uncertain), "unknown");
    assert.equal(await send(true, uncertain), "unknown");
    assert.equal(count, 4);
  } finally {
    globalThis.fetch = original;
    for (const k of Object.keys(settings)) {
      if (prev[k] === undefined) Deno.env.delete(k);
      else Deno.env.set(k, prev[k]);
    }
  }
});
