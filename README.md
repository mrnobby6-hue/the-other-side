# The Other Side: Coffee Vibe Bakery & Breakfast

Website, QR table ordering for 10 tables, online reservations and a front-desk screen.

## Run it
1. Install Node.js 18 or newer from nodejs.org.
2. Unzip this folder, open a terminal inside it and run:  `node server.js`
3. The window shows the web addresses and your 6-digit **staff PIN**.

| Screen | Address |
|---|---|
| Website and reservations | http://localhost:3000 |
| Front desk (new orders) | http://localhost:3000/#desk |
| Table QR cards (print) | http://localhost:3000/#qr |

Orders sent from a table are marked **Online (QR)**. For a customer who orders by voice, press
**Add order** on the desk screen.

On the desk screen, click **Turn on sound** to hear new orders.

Cake requests from the website appear on the front desk under **Cake requests**.

## Change your details
Edit `lib/core.js`: menu, prices, address, phone, opening hours and table seats.
The menu, prices and seat counts supplied are examples. Restart the server after editing.

## Going live
* **Café Wi-Fi only (testing):** open the QR page and print. Phones must be on the same Wi-Fi.
  Give the computer a fixed local IP, or the printed codes stop working when it changes.
  Allow Node through the computer's firewall if phones cannot connect.
* **On the internet (needed for online reservations):** put this folder on a host that runs
  Node.js with permanent disk storage, add your domain with HTTPS, and set:
  - `PUBLIC_URL=https://yourdomain.com` (used inside the QR codes)
  - `DESK_PIN=` your own long PIN
  - `TRUST_PROXY=1` if the host sits behind a proxy

Print the QR cards only after the address is final.

## Your data
Orders and bookings are in `data/db.json`. `data/secret.json` holds the PIN and the key
behind the QR codes. Back up both. Deleting `secret.json` makes printed QR codes invalid.

## Not included
Online payment, SMS or email confirmations (the desk phones the guest), and printer output.
Anyone who photographs a table's QR code could order for that table, so staff should
check an unexpected order before preparing it.
