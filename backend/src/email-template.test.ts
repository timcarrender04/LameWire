import { it } from "node:test";
import assert from "node:assert/strict";
import { formatDownloadEmail, type DownloadEmailPayload } from "./download-email-template";
import { renderBrandedEmail, type BrandedEmailInput } from "./email-template";
import { defaultEmailSender } from "./email";

const branding = {
  contactEmail: "support@lamewire.example",
  unsubscribeUrl: "https://lamewire.example/unsubscribe?token=sample&source=email",
};
const payload: DownloadEmailPayload = {
  to: "buyer@example.com",
  sessionId: "cs_test_previewOnly",
  items: [
    { id: "cube", name: 'Cube & <img src=x onerror="alert(1)">', downloadUrl: "https://api.lamewire.example/download/cs_test_previewOnly?file=cube&source=email" },
    { id: "hook", name: "Bench hook", downloadUrl: "https://api.lamewire.example/download/cs_test_hook" },
  ],
};

it("includes every purchased file and URL in HTML and plain text without injecting file names as markup", () => {
  const message = formatDownloadEmail(payload, branding);
  assert.equal(message.subject, "Your LameWire download links");
  for (const item of payload.items) {
    assert(message.text.includes(`${item.id}.stl`));
    assert(message.text.includes(item.name));
    assert(message.text.includes(item.downloadUrl));
    assert(message.html.includes(item.downloadUrl.replaceAll("&", "&amp;")));
  }
  assert.match(message.html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.doesNotMatch(message.html, /<img|<script/);
  assert.match(message.html, /mailto:support@lamewire\.example/);
  assert(message.text.includes(branding.unsubscribeUrl));
  assert.doesNotMatch(message.text, /<!doctype|<html|<table/);
});

it("rejects empty purchases and unsafe download or unsubscribe links", () => {
  assert.throws(() => formatDownloadEmail({ ...payload, items: [] }, branding), /at least one file/);
  for (const url of ["javascript:alert(1)", "data:text/html,test", "//evil.example/file", "/download/test", "http://evil.example/file", "https://user:password@example.com/file", "https://example.com/\nfile"]) {
    assert.throws(() => formatDownloadEmail({ ...payload, items: [{ ...payload.items[0], downloadUrl: url }] }, branding), /HTTPS/);
    assert.throws(() => formatDownloadEmail(payload, { ...branding, unsubscribeUrl: url }), /HTTPS/);
  }
});

it("allows local development download URLs while preserving an independent plain-text fallback", () => {
  const url = "http://localhost:3001/download/cs_test_local";
  const message = formatDownloadEmail({ ...payload, items: [{ ...payload.items[1], downloadUrl: url }] }, { contactEmail: branding.contactEmail });
  assert.equal(message.subject, "Your LameWire download link");
  assert(message.text.includes(url));
  assert(message.html.includes(`href="${url}"`));
  assert.match(message.text, /transactional message/);
  assert.match(message.text, /To manage optional email preferences, contact us/);
  assert.doesNotMatch(message.html, /href="[^"]*unsubscribe/);
});

it("shares the layout with marketing messages and requires an unsubscribe URL", () => {
  const input: BrandedEmailInput = {
    kind: "marketing", subject: "Fresh files", preheader: "New files", heading: "More to print",
    paragraphs: ["Explore the catalog."],
    links: [{ label: "New models", actionLabel: "Browse the catalog", url: "https://lamewire.example/" }],
    branding,
  };
  const message = renderBrandedEmail(input);
  assert.match(message.html, /LAME<span[^>]*>WIRE/);
  assert.match(message.html, /Browse the catalog/);
  assert.match(message.text, /subscribed to LameWire updates/);
  assert(message.text.includes(branding.unsubscribeUrl));
  const missingUnsubscribe = { ...input, branding: { contactEmail: branding.contactEmail } } as BrandedEmailInput;
  assert.throws(() => renderBrandedEmail(missingUnsubscribe), /require an unsubscribe URL/);
});

it("escapes generic message content and rejects malformed contact addresses or header injection", () => {
  const input: BrandedEmailInput = {
    kind: "transactional", subject: "Hello", heading: "<script>heading</script>",
    preheader: '<img src="x">', paragraphs: ["<strong>body</strong> & more"], branding,
  };
  const message = renderBrandedEmail(input);
  assert.doesNotMatch(message.html, /<script|<img|<strong>body/);
  assert.match(message.html, /&lt;strong&gt;body&lt;\/strong&gt; &amp; more/);
  assert.throws(() => renderBrandedEmail({ ...input, subject: "Hello\r\nBcc: other@example.com" }), /single line/);
  for (const contactEmail of ["not-an-email", "support@example.com\n", '" onclick="alert(1)@example.com']) {
    assert.throws(() => renderBrandedEmail({ ...input, branding: { contactEmail } }), /contact email/);
  }
});

const EMAIL_SETTINGS = ["DEMO_MODE", "BREVO_API_KEY", "EMAIL_FROM", "EMAIL_CONTACT_ADDRESS", "EMAIL_UNSUBSCRIBE_URL"];

async function withEmailSettings(values: Record<string, string>, run: () => Promise<void>) {
  const previous = EMAIL_SETTINGS.map((name) => [name, process.env[name]] as const);
  for (const name of EMAIL_SETTINGS) delete process.env[name];
  Object.assign(process.env, values);
  try {
    await run();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

const liveSettings = {
  DEMO_MODE: "false",
  BREVO_API_KEY: "test-key-not-real",
  EMAIL_FROM: "LameWire <receipts@lamewire.example>",
  EMAIL_CONTACT_ADDRESS: branding.contactEmail,
  EMAIL_UNSUBSCRIBE_URL: branding.unsubscribeUrl,
};

it("sends the branded HTML and text through the Brevo API", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response("{}", { status: 201 }));
  await withEmailSettings(liveSettings, () => defaultEmailSender(payload));

  assert.equal(fetchMock.mock.callCount(), 1);
  const [url, init] = fetchMock.mock.calls[0].arguments as [string, RequestInit];
  assert.equal(url, "https://api.brevo.com/v3/smtp/email");
  assert.equal((init.headers as Record<string, string>)["api-key"], "test-key-not-real");
  const sent = JSON.parse(init.body as string);
  const expected = formatDownloadEmail(payload, branding);
  assert.deepEqual(sent.sender, { name: "LameWire", email: "receipts@lamewire.example" });
  assert.deepEqual(sent.to, [{ email: payload.to }]);
  assert.equal(sent.htmlContent, expected.html);
  assert.equal(sent.textContent, expected.text);
});

it("logs instead of sending in demo mode, even with a key set", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response("{}"));
  const log = t.mock.method(console, "info", () => {});
  await withEmailSettings({ ...liveSettings, DEMO_MODE: "true" }, () => defaultEmailSender(payload));
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal(log.mock.callCount(), 1);
});

it("names the missing setting instead of sending", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response("{}"));
  for (const name of ["BREVO_API_KEY", "EMAIL_FROM"] as const) {
    await withEmailSettings({ ...liveSettings, [name]: "" }, () =>
      assert.rejects(defaultEmailSender(payload), new RegExp(`${name} is required`)),
    );
  }
  assert.equal(fetchMock.mock.callCount(), 0);
});

it("reports a Brevo rejection without exposing the key", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ message: "Key not found" }), { status: 401 }));
  await withEmailSettings(liveSettings, () =>
    assert.rejects(defaultEmailSender(payload), (error: Error) => {
      assert.match(error.message, /HTTP 401.*Key not found/);
      assert.doesNotMatch(error.message, /test-key-not-real/);
      return true;
    }),
  );
});
