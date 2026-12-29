import { defaultEmailSender } from "../src/email";
import { isDemoMode } from "../src/env";

const to = process.argv[2];
if (!to) {
  console.error("Usage: npm run email:test --prefix backend -- you@example.com");
  process.exit(1);
}

try {
  // Sample links only: this message does not grant access to any file.
  await defaultEmailSender({
    to,
    sessionId: "cs_test_sampleEmail",
    items: [
      {
        id: "sample",
        name: "Sample file (test email)",
        downloadUrl: "https://example.com/sample.stl",
      },
    ],
  });
  if (!isDemoMode()) {
    console.log(`Brevo accepted the test email for ${to}. Check the inbox and spam folder.`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Test email failed");
  process.exitCode = 1;
}
