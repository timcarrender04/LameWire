# Branded emails — issue #19

`backend/src/email-template.ts` renders the shared grape-and-lemon header,
content and footer as a complete HTML document and an independent plain-text
message. It uses inline styles, fluid presentation tables, system fonts and
literal colors matching `globals.css`; email clients do not reliably support
the app's CSS variables. The layout needs no remote images, fonts or scripts.

`backend/src/download-email-template.ts` formats purchase emails with the same
payload used by the existing sender. `backend/src/email.ts` imports and
re-exports that formatter, and still passes both `html` and `text` to Nodemailer.
The webhook's delivery, retry and deduplication logic is owned by #17.

## Branch dependency

This branch is based on `feat/download-links-email`, where #17's sender exists.
Its draft PR targets that branch so reviewers see only the #19 template changes.
Neither the sender branch nor this template branch has been merged into `main`.
After #17 lands, reconcile/retarget the template PR before merging it to `main`.

## Configuration

The API on the dependency branch reads the root `.env`. Use these settings there
(or host environment variables). The `.env.local` work in #9 remains separate.

| Variable | Meaning |
| --- | --- |
| `EMAIL_CONTACT_ADDRESS` | Footer support address. Defaults to the reserved sample `support@lamewire.example`; replace it before real delivery. |
| `EMAIL_UNSUBSCRIBE_URL` | Optional working preferences URL in transactional footers. Blank omits the link and provides contact instructions. |

The generic renderer requires `kind: "transactional"` or `kind: "marketing"`.
Marketing messages must supply an unsubscribe URL through `branding`; the
caller must provide a working, recipient-specific URL. This template does not
create an unsubscribe endpoint. Transactional messages explain their purpose
and do not claim a marketing subscription was created.

Every dynamic string is escaped before HTML insertion. Links must use HTTPS;
HTTP is accepted only for localhost development. Credentials, control
characters and other URL schemes are rejected. Download links still point at
the existing paid-only endpoint; the template grants no download access itself.

## Preview without sending email

```bash
npm run preview:email --prefix backend
npm run test:email --prefix backend
```

Open `backend/.email-preview/download.html` or `newsletter.html` in a browser.
The matching `.txt` files contain the plain-text alternatives, and `.eml` files
contain locally generated multipart messages. An optional output directory can
be passed after `--`. Generated previews are ignored by Git.

All preview contacts and URLs are reserved examples. The preview command uses
Nodemailer's stream transport: it writes files and makes no SMTP delivery.

## Local validation

- All 18 tests passed: the sender dependency's 12 payment/email regression
  tests plus six new template and multipart-message tests.
- Backend TypeScript checking passed. The template tests run without a database;
  the full regression suite used a dedicated `lamewire_email_test` database.
- Chromium checks passed for purchase, newsletter and long-filename/URL previews
  at 320px, 375px and 960px. No horizontal overflow, browser errors or external
  asset requests occurred. Contact/unsubscribe links and keyboard link focus
  were present.
- The mobile purchase screenshot was visually reviewed. Both MIME alternatives
  were verified through the real sender with a local stream transport.

To run all tests against the dedicated local test database after applying the
dependency's schema, run from `backend/`:

```bash
DATABASE_URL=postgresql://lamewire:lamewire@localhost:5433/lamewire_email_test node --import tsx --test src/*.test.ts
```

## Inbox verification still required

Browser previews do not prove Gmail/Outlook compatibility. Before marking #19
Done, configure a real sender and support address and send the purchase email
to authorized Gmail and Outlook web test inboxes. Compare header/body/footer,
long filenames, download links, mobile width and the plain-text alternative.
For optional newsletters, also verify the recipient's unsubscribe route works.

The class-wide `docs/qa-checklist.md` is absent from this base. Teammate review
and Gmail/Outlook web verification remain pending; do not mark those checks as
passed based on local browser previews.
