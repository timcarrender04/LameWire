import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import nodemailer from "nodemailer";
import { formatDownloadEmail } from "../src/download-email-template";
import { renderBrandedEmail } from "../src/email-template";

const output = resolve(process.argv[2] ?? ".email-preview");
const branding = {
  contactEmail: "support@lamewire.example",
  unsubscribeUrl: "https://lamewire.example/unsubscribe?token=sample-only",
};
const message = formatDownloadEmail({
  to: "buyer@example.com",
  sessionId: "cs_test_previewOnly",
  items: [
    { id: "calibration-cube", name: "Calibration cube", downloadUrl: "https://api.lamewire.example/download/cs_test_previewOnly" },
    { id: "desk-organizer", name: "Desk organizer & cable guide", downloadUrl: "https://api.lamewire.example/download/cs_test_anotherPreview" },
  ],
}, branding);
const newsletter = renderBrandedEmail({
  kind: "marketing",
  subject: "Fresh files on LameWire",
  preheader: "A sample newsletter using the same branded layout.",
  heading: "Something new to print.",
  paragraphs: ["This sample shows how optional updates can share the same LameWire header, body and footer."],
  links: [{ label: "Explore the latest STL files.", actionLabel: "Browse the catalog", url: "https://lamewire.example/" }],
  branding,
});
await mkdir(output, { recursive: true });
const transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
for (const [name, content] of [["download", message], ["newsletter", newsletter]] as const) {
  await writeFile(resolve(output, `${name}.html`), content.html);
  await writeFile(resolve(output, `${name}.txt`), content.text);
  const mime = await transport.sendMail({
    from: "LameWire <receipts@lamewire.example>",
    to: "buyer@example.com",
    ...content,
  });
  await writeFile(resolve(output, `${name}.eml`), mime.message);
}
console.log(`Sample emails written to ${output}. No email was sent; all addresses and links are reserved examples.`);
