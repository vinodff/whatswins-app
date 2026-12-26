import { admin, type DB } from "../_shared/meta.ts";
import {
  openConversation,
  type Outgoing,
  sendToContact,
} from "../_shared/engine.ts";

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const reply = (data: object, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error: string, status = 409) => reply({ error }, status);
type Link = {
  link_id: string;
  org_id: string;
  owner_id: string;
  account_id: string;
  website: string;
};
type Input = {
  action: string;
  owner: string;
  email: string;
  time: number;
  website?: string;
  link?: string;
  phone: string;
  call: string;
  language: string;
  consent?: boolean;
  details?: string;
};

export async function authorized(raw: string, signature: string, key: string) {
  if (!/^[a-f0-9]{64}$/.test(signature) || key.length < 32) return false;
  const encode = new TextEncoder();
  const hmac = await crypto.subtle.importKey(
    "raw",
    encode.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify(
    "HMAC",
    hmac,
    Uint8Array.from(signature.match(/../g)!, (b) => parseInt(b, 16)),
    encode.encode(raw),
  );
}

export function website(value?: string) {
  if (!value || value.length > 512 || /\s/.test(value)) return;
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" && !url.username && !url.password &&
      !url.port && /\.[a-z]{2,}$/i.test(url.hostname)
    ) return url.href;
  } catch {
    return;
  }
}

export function message(language: string, link: string, details?: string) {
  if (details) {
    if (language === "Telugu") {
      return "ఇదిగోండి, కాల్‌లో మీరు అడిగిన వివరాలు\n" + details +
        "\n\nవెబ్‌సైట్ లింక్\n" + link + "\n\nఇంకేమైనా అడగాలంటే ఇక్కడే మెసేజ్ చేయండి.";
    }
    if (language === "Hindi") {
      return "कॉल पर आपने ये जानकारी माँगी थी।\n" + details +
        "\n\nवेबसाइट का लिंक\n" + link + "\n\nकोई सवाल हो तो यहीं पूछ सकते हैं।";
    }
    return "Here are the details you asked for on our call.\n" + details +
      "\n\nWebsite link\n" + link +
      "\n\nIf you have any questions, just reply here.";
  }
  if (language === "Telugu") {
    return "ఇదిగోండి, కాల్‌లో మీరు అడిగిన వెబ్‌సైట్ లింక్ 👇\n" + link +
      "\n\nఏమైనా సందేహాలుంటే ఇక్కడే అడగండి.";
  }
  if (language === "Hindi") {
    return "कॉल पर आपने वेबसाइट का लिंक माँगा था। ये रहा 👇\n" + link +
      "\n\nकोई सवाल हो तो यहीं पूछ सकते हैं।";
  }
  return "Here’s the website you asked for on our call 👇\n" + link +
    "\n\nIf you have any questions, just reply here.";
}

async function deliver(db: DB, link: Link, input: Input) {
  const { org_id: org, account_id: account, website: url } = link;
  const details = input.details;
  if (
    input.link !== link.link_id || input.owner !== link.owner_id ||
    !uuid.test(input.call) || website(url) !== url ||
    !["Telugu", "Hindi", "English"].includes(input.language) ||
    !/^\+91\d{10}$/.test(input.phone) || input.consent !== true
  ) return reply({ status: "blocked" });
  if (input.action === "sendDetails") {
    if (
      typeof details !== "string" || !details.trim() || details.length > 800 ||
      /[\p{Cc}\p{Cs}<>{}@\u202a-\u202e\u2066-\u2069]|:\/\/|www\.|[\p{L}\p{M}\p{N}-]+\.[a-z]{2,}\b/iu
        .test(details)
    ) return reply({ status: "blocked" });
  } else if (details !== undefined) return reply({ status: "blocked" });
  const { data: person } = await db.from("contacts").select(
    "id,opted_in,opted_out_at,source",
  )
    .eq("org_id", org).eq("phone", input.phone).maybeSingle().throwOnError();
  if (
    person &&
    (person.opted_out_at || (!person.opted_in && person.source !== "CallWins"))
  ) return reply({ status: "blocked" });
  const { data: chat } = person
    ? await db.from("conversations").select("*").eq("org_id", org)
      .eq("contact_id", person.id).eq("channel", "whatsapp").eq(
        "wa_account_id",
        account,
      )
      .order("created_at", { ascending: false }).limit(1).maybeSingle()
      .throwOnError()
    : { data: null };
  let out: Outgoing;
  let templateVersion: string | undefined;
  if (chat && Date.parse(chat.window_expires_at) > Date.now() + 5000) {
    out = { kind: "text", text: message(input.language, url, details) };
  } else {
    const locale = input.language === "Telugu"
      ? "te"
      : input.language === "Hindi"
      ? "hi"
      : "en";
    const { data: t } = await db.from("templates").select(
      "id,body,updated_at,buttons,header_type,footer",
    )
      .eq("org_id", org)
      .eq("status", "approved").eq("category", "utility").eq(
        "name",
        details ? "callwins_requested_details" : "callwins_website_link",
      ).eq("language", locale).maybeSingle().throwOnError();
    // Verify static copy as well. An approved template containing its own
    // price or second link could bypass the owner's current knowledge policy.
    const expected = details
      ? message(input.language, "{{2}}", "{{1}}")
      : message(input.language, "{{1}}");
    if (
      !t || !t.updated_at || t.body !== expected || t.buttons?.length ||
      t.header_type !== "none" || t.footer ||
      message(input.language, url, details).length > 1024
    ) return reply({ status: "unavailable" });
    out = {
      kind: "template",
      templateId: t.id,
      vars: details ? { "1": details, "2": url } : { "1": url },
    };
    templateVersion = t.updated_at;
  }
  // Reserve before any external send. Never re-send on a lost HTTP response.
  const key = { owner_id: input.owner, call_id: input.call };
  const { error } = await db.from("callwins_receipts").insert({
    ...key,
    org_id: org,
    link_id: link.link_id,
  });
  if (error) {
    if (error.code !== "23505") throw error;
    const { data: prior } = await db.from("callwins_receipts").select("status")
      .match({ ...key, link_id: link.link_id }).maybeSingle();
    return reply({ status: prior?.status ?? "blocked" });
  }
  try {
    let id = person?.id;
    if (!id) {
      const { data } = await db.from("contacts").insert({
        org_id: org,
        phone: input.phone,
        name: input.phone,
        source: "CallWins",
        opted_in: false,
        opted_in_at: null,
      }).select("id").single().throwOnError();
      id = data!.id;
    }
    const convo = chat ??
      await openConversation(db, org, id, "whatsapp", account);
    if (convo.wa_account_id !== account || convo.channel !== "whatsapp") {
      throw new Error("Sender changed");
    }
    const { data: active } = await db.from("callwins_links").select("link_id")
      .eq("link_id", link.link_id).maybeSingle();
    if (!active) throw new Error("Disconnected");
    const sent = await sendToContact(db, org, id, out, {
      author: "CallWins",
      conversation: convo,
      callWinsPhone: input.phone,
      templateVersion,
    });
    if (!sent.wamid || !sent.messageId) throw new Error("Missing receipt");
    await db.from("callwins_receipts").update({
      status: "accepted",
      message_id: sent.messageId,
    }).match(key).throwOnError();
    return reply({ status: "accepted" });
  } catch {
    await db.from("callwins_receipts").update({ status: "unknown" }).match(key)
      .eq("status", "sending");
    return reply({ status: "unknown" });
  }
}

export async function handle(req: Request) {
  if (req.method !== "POST") return fail("POST required", 405);
  const raw = await req.text();
  if (
    raw.length > 4096 ||
    !await authorized(
      raw,
      req.headers.get("x-callwins-signature") ?? "",
      Deno.env.get("CONVOWINS_CALL_KEY") ?? "",
    )
  ) return fail("Unauthorized", 401);
  const input: Input = JSON.parse(raw);
  if (
    !Number.isSafeInteger(input.time) ||
    Math.abs(Date.now() - input.time) > 45000 || !uuid.test(input.owner) ||
    !input.email
  ) return fail("Expired or invalid request", 403);
  const db = admin();
  const { data: current } = await db.from("callwins_links").select("*").eq(
    "owner_id",
    input.owner,
  ).maybeSingle().throwOnError();
  if (input.action === "disconnect") {
    if (current && input.link === current.link_id) {
      await db.from("callwins_links").delete().eq("link_id", current.link_id)
        .throwOnError();
    } else if (current) {
      return fail("Refresh the connection before disconnecting.");
    }
    return reply({ connected: false });
  }
  const { data: owners } = await db.rpc("callwins_sender", {
    verified_email: input.email,
  }).throwOnError();
  const sender = owners?.length === 1 && owners[0];
  if (
    !sender ||
    (current &&
      (current.org_id !== sender.org_id ||
        current.owner_user !== sender.owner_user ||
        current.account_id !== sender.account_id))
  ) {
    return reply({
      connected: false,
      link: current?.link_id,
      issue:
        "Use the same verified owner email in both apps and one active WhatsApp sender in ConvoWins.",
    });
  }
  let link = current;
  if (!link && input.action === "connect") {
    const url = website(sender.website ?? input.website);
    if (!url) return fail("Enter a public https website for this connection.");
    const { data } = await db.from("callwins_links").insert({
      owner_id: input.owner,
      org_id: sender.org_id,
      account_id: sender.account_id,
      owner_user: sender.owner_user,
      website: url,
    }).select("*").single().throwOnError();
    link = data;
  }
  if (!link) {
    return reply({
      connected: false,
      website: sender.website,
      sender: sender.sender,
    });
  }
  if (input.action === "send" || input.action === "sendDetails") {
    return deliver(db, link, input);
  }
  if (!["status", "connect"].includes(input.action)) {
    return fail("Unknown action", 400);
  }
  const { data: latest } = await db.from("callwins_receipts").select(
    "status,consent_at,messages(status,created_at,wa_delivered_at,wa_read_at,body)",
  )
    .eq("link_id", link.link_id).order("consent_at", { ascending: false })
    .limit(1).maybeSingle().throwOnError();
  return reply({
    connected: true,
    link: link.link_id,
    website: link.website,
    sender: sender.sender,
    latest,
  });
}
