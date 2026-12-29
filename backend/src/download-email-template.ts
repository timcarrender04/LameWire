import { renderBrandedEmail, type EmailBranding, type EmailMessage } from "./email-template";

export type DownloadEmailPayload = {
  to: string;
  sessionId: string;
  items: Array<{ id: string; name: string; downloadUrl: string }>;
};

export function formatDownloadEmail(
  payload: DownloadEmailPayload,
  branding: EmailBranding = {
    contactEmail:
      process.env.EMAIL_CONTACT_ADDRESS ??
      process.env.CONTACT_RECIPIENT_EMAIL ??
      "support@lamewire.example",
    unsubscribeUrl: process.env.EMAIL_UNSUBSCRIBE_URL || undefined,
  },
): EmailMessage {
  if (payload.items.length === 0) {
    throw new Error("A download email requires at least one file");
  }
  return renderBrandedEmail({
    kind: "transactional",
    subject: `Your LameWire download link${payload.items.length > 1 ? "s" : ""}`,
    preheader: "Your STL files are ready. Keep these download links for later.",
    heading: "Your files are ready.",
    paragraphs: [
      "Thanks for your purchase! Your STL downloads are below.",
      "Keep this email so you can find your download links again later.",
    ],
    links: payload.items.map((item) => ({
      label: `${item.name} (${item.id}.stl)`,
      actionLabel: `Download ${item.name}`,
      url: item.downloadUrl,
    })),
    branding,
  });
}
