import nodemailer from "nodemailer";
import { formatDownloadEmail, type DownloadEmailPayload } from "./download-email-template";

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

export const defaultEmailSender: EmailSender = async (payload) => {
    const message = formatDownloadEmail(payload);

    if (process.env.SMTP_HOST) {
        const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT ?? 587),
            secure: process.env.SMTP_SECURE === "true",
            auth: process.env.SMTP_USER
                ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
                : undefined,
        });

        await transporter.sendMail({
            from: process.env.EMAIL_FROM ?? "no-reply@lamewire.local",
            to: payload.to,
            subject: message.subject,
            text: message.text,
            html: message.html,
        });
        return;
    }

    // The message contains bearer download links. Keep it out of application logs.
    console.info("[email] SMTP is not configured. Download email skipped.");
};
