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

## Payment when ordering, confirmation and missing items
Customers see their bill when they order and choose **Pay at the counter** or **Pay now** (Easypaisa, JazzCash or bank transfer with the transaction ID).
Staff check pay-now orders in their account and press **Payment received** on the ticket. After ordering, customers see **Order confirmed**.
If you do not have an item, press **Not available** next to it on the ticket. The item is removed, marked sold out on the menu, and the customer sees
"Sorry, we don't have ... right now". If all items are removed the order is cancelled. Refund any online payment yourself.

## Speciality coffee banner
The dark banner on the home page is built from the menu group named exactly **Speciality Coffees**. Change prices or mark items sold out with **Edit menu** and the banner updates.

## Dine in and take away
Every order is marked **Dine in** or **Take away** with the time it was ordered. Customers choose when they order. Staff can add
a take-away order without a table from **Add order**.

## Bills and payment
On the front desk press **Bill and payment** on a served order. The bill lists the items, the order time, dine in or take away,
the table, and any table deposit already paid. Choose how the customer paid (cash, card, Easypaisa, JazzCash or bank transfer),
press **Confirm payment**, and **Print bill**. Paid bills stay under **Finished orders** for 24 hours.
Set `serviceChargePercent` and `taxPercent` in `lib/core.js` under `bill` (both start at 0).

## Cake advance
Cake requests ask for an advance (`cakeAdvance` in `lib/core.js`, Rs 2,000 to start). Staff check the payment and press **Payment received**.

## Table deposits
Reservations ask for a deposit (50% of the booking amount). The booking amount is the pre-ordered food, or the
minimum spend per guest (`minSpendPerGuest`), whichever is higher. The customer sends the deposit to one of your
accounts and enters the transaction ID. **Staff must check the payment in the Easypaisa, JazzCash or bank app**
and press **Payment received** on the desk, which confirms the booking. Press **Not found** if it did not arrive.
When guests arrive and you press **Guests arrived**, their pre-ordered food is sent to the kitchen as an order.
Put your real account details in `payment` in `lib/core.js`. This is not automatic card payment.

## Change your details
**Menu and prices:** press **Edit menu** on the front desk. You can change a name or price, add or delete items,
and untick **On sale** to mark an item sold out. Changes appear on the website and the table QR menu at once.
(`lib/core.js` only holds the starting menu, used the first time the server starts.)

**Countdown:** every order shows when it is due on the front desk. Website pickup orders use the time the customer chose.
Table orders use `prepMinutes` in `lib/core.js` (10 minutes to start).

**Address, phone, opening hours and table seats:** edit `lib/core.js` and restart the server. The values supplied are examples.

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
