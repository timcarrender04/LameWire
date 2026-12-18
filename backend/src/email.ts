import nodemailer from "nodemailer";

export type DownloadEmailPayload = {
    to: string;
    sessionId: string;
    items: Array<{
        id: string;
        name: string;
        downloadUrl: string;
    }>;
};

export type EmailSender = (payload: DownloadEmailPayload) => Promise<void>;

export function buildDownloadUrl(
    sessionId: string,
    apiUrl = process.env.API_URL ?? "http://localhost:3001",
): string {
    const base = apiUrl.replace(/\/+$/, "");
    return `${base}/download/${encodeURIComponent(sessionId)}`;
}

export function formatDownloadEmail(payload: DownloadEmailPayload): {
    subject: string;
    text: string;
    html: string;
} {
    const lines = payload.items.map(
        (item) => `- ${item.name} (${item.id}.stl): ${item.downloadUrl}`,
    );
    const htmlItems = payload.items
        .map(
            (item) =>
                `<li><strong>${item.name}</strong> (${item.id}.stl): <a href="${item.downloadUrl}">Download STL</a></li>`,
        )
        .join("");

    return {
        subject: `Your Lamewire Download Link${payload.items.length > 1 ? "s" : ""}`,
        text: [
            "Thank you for your purchase! You can download your 3D model file(s) anytime using the link(s) below:",
            "",
            ...lines,
        ].join("\n"),
        html: `<p>Thank you for your purchase! You can download your 3D model file(s) anytime using the link(s) below:</p><ul>${htmlItems}</ul>`,
    };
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

    console.info(
        `[email] To: ${payload.to} | Subject: ${message.subject}\n${message.text}`,
    );
};