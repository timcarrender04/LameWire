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

  const brevoApiKey = process.env.BREVO_API_KEY?.trim();
  if (brevoApiKey) {
    const senderEmail =
      process.env.BREVO_SENDER_EMAIL?.trim() ||
      process.env.EMAIL_FROM?.trim() ||
      "no-reply@lamewire.store";
    const senderName = process.env.BREVO_SENDER_NAME?.trim() || "LameWire";

    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": brevoApiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: payload.to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
      }),
    });

    if (!response.ok) {
      throw new Error(`Brevo email API failed with status ${response.status}`);
    }
    return;
  }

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

  console.info(
    `[email] To: ${payload.to} | Subject: ${message.subject}\n${message.text}`,
  );
};
