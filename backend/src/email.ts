import { formatDownloadEmail, type DownloadEmailPayload } from "./download-email-template";
import { isDemoMode } from "./env";

// Preserve the delivery module's existing public interface for fulfillment.
export { formatDownloadEmail, type DownloadEmailPayload } from "./download-email-template";

export type EmailSender = (payload: DownloadEmailPayload) => Promise<void>;

export function buildDownloadUrl(
    sessionId: string,
    apiUrl = process.env.API_URL ?? "http://localhost:3001",
): string {
    const base = apiUrl.replace(/\/+$/, "");
    return `${base}/download/${encodeURIComponent(sessionId)}`;
}

const BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email";

// Accepts `address@example.com` or `Name <address@example.com>`.
function parseSender(value: string): { email: string; name: string } {
    const match = value.trim().match(/^(.*?)\s*<([^<>]+)>$/);
    const name = match?.[1]?.replace(/^"|"$/g, "") || "LameWire";
    return { name, email: (match?.[2] ?? value).trim() };
}

function requireSetting(name: "BREVO_API_KEY" | "EMAIL_FROM"): string {
    const value = process.env[name]?.trim();
    if (!value) {
        throw new Error(
            `${name} is required to send email. Set it in the repo-root .env.local or host environment, or set DEMO_MODE=true to log instead.`,
        );
    }
    return value;
}

export const defaultEmailSender: EmailSender = async (payload) => {
    const message = formatDownloadEmail(payload);

    if (isDemoMode()) {
        console.info(
            `[email] DEMO_MODE, not sent. To: ${payload.to} | Subject: ${message.subject}\n${message.text}`,
        );
        return;
    }

    const apiKey = requireSetting("BREVO_API_KEY");
    const sender = parseSender(requireSetting("EMAIL_FROM"));

    const response = await fetch(BREVO_SEND_URL, {
        method: "POST",
        headers: {
            "api-key": apiKey,
            "content-type": "application/json",
            accept: "application/json",
        },
        body: JSON.stringify({
            sender,
            to: [{ email: payload.to }],
            subject: message.subject,
            htmlContent: message.html,
            textContent: message.text,
        }),
        signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
        // Brevo errors are JSON with `code` and `message`. The key is never echoed here.
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(
            `Brevo rejected the email (HTTP ${response.status}): ${body?.message ?? "no details"}`,
        );
    }
};
