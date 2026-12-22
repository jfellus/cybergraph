# Finance mailbox exercise

### 09:00

Message from `accounts-payable@vendor-invoice.example` arrived in `maria.ross@example.org`'s mailbox. Subject: "Updated banking details - invoice 8841". Sender domain was newly registered and failed DMARC alignment. `maria.ross` uses `FIN-LT-09` (`10.60.3.9`).

### 09:07

Maria clicked the link, which opened `https://invoice-review.example/8841` at `203.0.113.88`. The page requested Microsoft 365 credentials and displayed a fake MFA prompt. The exercise user entered the username only; no password or token was submitted.

### 09:11

The browser redirected to the real vendor website. `FIN-LT-09` -> `198.51.100.25` (internet mail gateway) is the observed connection. The phishing host was blocked by DNS filtering.

### 09:20

Finance manager `david.lee@example.org` received a reply from the compromised-looking thread. The message requested a wire transfer to `ACCT-TRAINING-01`. No payment was initiated. `david.lee` reported the message through the phishing button.

### 10:00

Mail rules were checked: no forwarding rule existed, no mailbox delegation was added, and no internal mail was exfiltrated. Indicators:

- `invoice-review.example`
- `203.0.113.88`
- subject contains `Updated banking details`

### 11:30

All exercise messages quarantined; users notified; test account sessions revoked.
