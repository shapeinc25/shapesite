# Shape Mania website

Production runs on Vercel at https://shapemania.vickand.com. The page markup, styles and interactions are based on the provided Shape Mania landing and site package.

Use Node.js 24 and run `npm ci`, then `npm run build` to create `dist/`. The builder renders English, Ukrainian and Russian landing, FAQ, support and account deletion pages. Privacy and terms use the same three languages. Change legal/*.txt and the dates in legal.mjs together. Run node --test and npm run build, then node export-legal.mjs /path/to/Assets/Resources/ShapeV21 to refresh the offline Unity copies. Each nonempty line is a paragraph, # is a title, ## is a heading and [label](alias) refers to a link listed in legal.mjs. Vercel serves the static output and the `/api/requests` handler.

Set the project’s server-only `RESEND_API_KEY` to a sending key for the verified `vickand.com` domain. Support and unverified deletion requests go to `support@vickand.com`, with the visitor's address as Reply-To. A successful response means the mail provider accepted the request. The visitor can also contact this mailbox directly.

## Handling account deletion requests

A game handoff is a short-lived signed proof in the URL fragment. After explicit DELETE confirmation the API uses Firebase directly. A successful response includes the original cancellation deadline. This path needs no email. The guest can cancel in the game's Account screen from the same session. Never send proofs to support or write them to logs.

For requests without a game handoff:

1. Review the request in the support mailbox. Confirm control of the account with the minimum evidence necessary. A player tag, a reply address or a platform name alone is not proof. For a linked account, use the linked provider or another verified account signal. If the person no longer has the game, work with them on a safe verification method. Never ask for passwords, sign-in codes or full receipts that contain financial details.
2. Before removing Unity Authentication, locate the exact player ID in the correct Unity environment. Remove associated Cloud Save data, including public/private items and avatar files, leaderboard entries, and any player data held by friends, economy and multiplayer services. Check related duel and invite records and remove or de-identify the association where appropriate. Unity Authentication deletion alone does not erase the other services.
3. Check Firebase's campaign wallet and related reward, invite and transaction records for that player, using the owner identifier employed by the project. Erase or de-identify personal data except the minimum fields with a documented legal, accounting, dispute or anti-fraud basis and retention period. Apply the relevant provider privacy tools and revoke Sign in with Apple authorization when applicable. Delete the Unity Authentication account after related records have been handled.
4. Inform the requester when the work is done and explain any retained categories. Store subscriptions must be canceled in the original app store. Keep only the necessary record of how the request was handled.

The public form files the request for verified handling. It does not execute a deletion against Unity or Firebase based on unverified data.
