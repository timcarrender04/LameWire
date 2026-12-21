export type EmailMessage = { subject: string; html: string; text: string };
export type EmailLink = { label: string; actionLabel: string; url: string };
export type EmailBranding = { contactEmail: string; unsubscribeUrl?: string };

type EmailContent = {
  subject: string;
  preheader: string;
  heading: string;
  paragraphs: readonly string[];
  links?: readonly EmailLink[];
  branding: EmailBranding;
};

export type BrandedEmailInput = EmailContent & (
  | { kind: "transactional" }
  | { kind: "marketing"; branding: EmailBranding & { unsubscribeUrl: string } }
);

// Match globals.css. Email clients need literal inline colors, not CSS variables.
const colors = {
  background: "#f7f0ff", // grape-50
  foreground: "#0b0610", // grape-950
  header: "#3a1d5c", // grape-700
  footer: "#eadcff", // grape-100
  lemon: "#f2c14e", // lemon-300
};
const font = "Arial, Helvetica, sans-serif";

function escapeHtml(value: string): string {
  const entities: Record<string, string> = {
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function validateEmailUrl(value: string): string {
  if (/[\s\u0000-\u001f\u007f]/.test(value)) {
    throw new Error("Email links must be absolute HTTPS URLs (HTTP is allowed only on localhost)");
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Email links must be absolute HTTPS URLs (HTTP is allowed only on localhost)");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.username || url.password || (url.protocol !== "https:" && !(url.protocol === "http:" && local))) {
    throw new Error("Email links must be absolute HTTPS URLs (HTTP is allowed only on localhost)");
  }
  return url.href;
}

export function renderBrandedEmail(input: BrandedEmailInput): EmailMessage {
  if (!input.subject.trim() || /[\r\n]/.test(input.subject)) {
    throw new Error("Email subject must be a nonempty single line");
  }
  const { contactEmail } = input.branding;
  if (/[\s\u0000-\u001f\u007f]/.test(contactEmail) || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$/.test(contactEmail)) {
    throw new Error("A valid contact email address is required");
  }
  if (input.kind === "marketing" && !input.branding.unsubscribeUrl) {
    throw new Error("Marketing emails require an unsubscribe URL");
  }
  const unsubscribeUrl = input.branding.unsubscribeUrl
    ? validateEmailUrl(input.branding.unsubscribeUrl)
    : undefined;
  const links = (input.links ?? []).map((link) => ({ ...link, url: validateEmailUrl(link.url) }));
  const reason = input.kind === "transactional"
    ? "This is a transactional message. It does not sign you up for marketing emails."
    : "You are receiving this because you subscribed to LameWire updates.";
  const preferences = unsubscribeUrl
    ? `Unsubscribe from optional updates: ${unsubscribeUrl}`
    : "To manage optional email preferences, contact us at the address above.";
  const paragraphs = input.paragraphs.map((paragraph) =>
    `<p style="margin:0 0 16px;font:16px/1.6 ${font};">${escapeHtml(paragraph)}</p>`,
  ).join("\n");
  const actions = links.map((link) => `
    <tr><td style="padding:0 0 24px;overflow-wrap:anywhere;word-break:break-word;">
      <p style="margin:0 0 10px;font:bold 16px/1.5 ${font};">${escapeHtml(link.label)}</p>
      <a href="${escapeHtml(link.url)}" style="display:inline-block;max-width:100%;box-sizing:border-box;background-color:${colors.lemon};border:2px solid ${colors.foreground};border-radius:4px;color:${colors.foreground};font:bold 16px/1.4 ${font};padding:12px 16px;text-decoration:underline;overflow-wrap:anywhere;">${escapeHtml(link.actionLabel)}</a>
      <p style="margin:10px 0 0;font:13px/1.5 ${font};word-break:break-all;">Or copy this link:<br><a href="${escapeHtml(link.url)}" style="color:${colors.header};text-decoration:underline;word-break:break-all;">${escapeHtml(link.url)}</a></p>
    </td></tr>`).join("\n");
  const htmlPreferences = unsubscribeUrl
    ? `<a href="${escapeHtml(unsubscribeUrl)}" style="color:${colors.header};text-decoration:underline;">Unsubscribe from optional updates</a>`
    : escapeHtml(preferences);

  return {
    subject: input.subject,
    text: [
      "LameWire", "STL files. Small prices. Big ideas.", "", input.heading, "",
      ...input.paragraphs.flatMap((paragraph) => [paragraph, ""]),
      ...links.flatMap((link) => [link.label, `${link.actionLabel}: ${link.url}`, ""]),
      "---", `Contact: ${contactEmail}`, reason, preferences,
    ].join("\n"),
    html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(input.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:${colors.background};color:${colors.foreground};-webkit-text-size-adjust:100%;">
  <div aria-hidden="true" style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeHtml(input.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${colors.background}" style="width:100%;background-color:${colors.background};">
    <tr><td align="center" style="padding:24px 12px;">
      <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;table-layout:fixed;border-collapse:collapse;">
        <tr><td bgcolor="${colors.header}" style="background-color:${colors.header};padding:24px;color:${colors.background};font-family:${font};">
          <p style="margin:0;font:bold 28px/1.2 ${font};letter-spacing:2px;">LAME<span style="color:${colors.lemon};">WIRE</span></p>
          <p style="margin:8px 0 0;font:14px/1.5 ${font};">STL files. Small prices. Big ideas.</p>
        </td></tr>
        <tr><td bgcolor="${colors.background}" style="background-color:${colors.background};padding:24px;overflow-wrap:anywhere;word-break:break-word;">
          <h1 style="margin:0 0 20px;color:${colors.foreground};font:bold 26px/1.3 ${font};">${escapeHtml(input.heading)}</h1>
          ${paragraphs}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;">${actions}</table>
        </td></tr>
        <tr><td bgcolor="${colors.footer}" style="background-color:${colors.footer};padding:24px;color:${colors.foreground};font:14px/1.6 ${font};overflow-wrap:anywhere;word-break:break-word;">
          <p style="margin:0 0 12px;">Need a hand? <a href="mailto:${escapeHtml(contactEmail)}" style="color:${colors.header};text-decoration:underline;">Contact ${escapeHtml(contactEmail)}</a></p>
          <p style="margin:0 0 12px;">${escapeHtml(reason)}</p>
          <p style="margin:0;">${htmlPreferences}</p>
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>`,
  };
}
