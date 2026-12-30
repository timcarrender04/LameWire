import { it } from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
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

it("passes branded HTML and plain text through the existing sender as a multipart email without network delivery", async (t) => {
  const previous = {
    SMTP_HOST: process.env.SMTP_HOST,
    EMAIL_FROM: process.env.EMAIL_FROM,
    EMAIL_CONTACT_ADDRESS: process.env.EMAIL_CONTACT_ADDRESS,
    EMAIL_UNSUBSCRIBE_URL: process.env.EMAIL_UNSUBSCRIBE_URL,
  };
  const transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
  const originalSend = transport.sendMail.bind(transport);
  let mime = "";
  t.mock.method(transport, "sendMail", async (message) => {
    const expected = formatDownloadEmail(payload, branding);
    assert.equal(message.to, payload.to);
    assert.equal(message.html, expected.html);
    assert.equal(message.text, expected.text);
    const result = await originalSend(message);
    mime = result.message.toString();
    return result;
  });
  t.mock.method(nodemailer, "createTransport", () => transport);
  try {
    process.env.SMTP_HOST = "mailpit.example";
    process.env.EMAIL_FROM = "LameWire <receipts@lamewire.example>";
    process.env.EMAIL_CONTACT_ADDRESS = branding.contactEmail;
    process.env.EMAIL_UNSUBSCRIBE_URL = branding.unsubscribeUrl;
    await defaultEmailSender(payload);
    assert.match(mime, /Content-Type: multipart\/alternative/);
    assert.match(mime, /Content-Type: text\/plain; charset=utf-8/);
    assert.match(mime, /Content-Type: text\/html; charset=utf-8/);
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

it("keeps recipient and download details out of logs without SMTP", async (t) => {
  const previous = process.env.SMTP_HOST;
  const log = t.mock.method(console, "info", () => {});
  try {
    delete process.env.SMTP_HOST;
    await defaultEmailSender(payload);
    assert.equal(log.mock.callCount(), 1);
    const output = log.mock.calls[0].arguments.join(" ");
    assert.ok(!output.includes(payload.to));
    assert.doesNotMatch(output, /cs_test_|https?:\/\//);
  } finally {
    if (previous !== undefined) process.env.SMTP_HOST = previous;
  }
});
