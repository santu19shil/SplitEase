# SplitEase — Simple Group Expense & Trip Settler

SplitEase is a responsive, single-page web app for splitting group trip or event expenses and calculating who owes whom. It uses semantic HTML5, modern CSS3, and vanilla ES6+ JavaScript. There are no frameworks, build steps, external libraries, or backend requirements.

## Run locally

From the `splitease` folder, start any static server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

You can also open `index.html` directly in a modern browser. The app uses `localStorage` and the Clipboard API; some browsers may restrict clipboard access from `file://`, in which case the app falls back to a temporary-textarea copy method.

## Features

- Optional trip/event title.
- Add group members with an input and **Add Person** button; pressing Enter also adds a member.
- Removable member tags with duplicate and empty-name protection.
- **Load Demo Data** for realistic sample members and expenses.
- **Reset All** with a confirmation prompt.
- Expense logging with description, positive amount in INR, payer selection, and equal-share participation checkboxes.
- Itemized expense history showing payer, amount, description, included participants, and a delete action for each entry.
- Automatic recalculation of individual net balances after every member or expense change.
- Color-coded balances: emerald green for positive balances, rose for debts, and slate for zero.
- Greedy debt-simplification settlement plan.
- Summary bar with total group spend, expense count, and member count.
- Automatic saving of trip title, members, and expenses to `localStorage`.
- **Copy WhatsApp Summary** using `navigator.clipboard.writeText()` with a temporary-textarea fallback, plus a temporary “Copied!” toast.

## Settlement logic

Each expense is divided equally among its selected participants. The amount is stored in integer cents so rounding stays consistent; any leftover cent is assigned to the first participants in deterministic order. Each member’s balance is:

`total paid − total share of expenses they participated in`

Positive balances mean the member is owed money. Negative balances mean the member owes money. A greedy algorithm repeatedly matches the largest debtor with the largest creditor until every balance is zero.

## Data and privacy

All data is stored locally in your browser under the `splitease:v1` localStorage key. No data is sent to a server. Clearing browser data or using **Reset All** removes it. Use a static server or browser environment that supports local storage and clipboard access for the best experience.

## Browser support

Use a modern browser with ES6+, `localStorage`, and optional Clipboard API support. The app includes a fallback for copying when the Clipboard API is unavailable.

## Project structure

```text
splitease/
├── index.html
├── style.css
├── script.js
└── README.md
```

## Notes

- Amounts are entered as positive decimal numbers and displayed with two decimal places using Indian number formatting.
- The UI intentionally avoids blue and uses the requested emerald and rose accents.
- Member deletion removes that member from expenses, reassigns their payments to another member when possible, and removes expenses with no remaining participants. If the last member is removed, all expenses are cleared because a valid expense requires at least one participant and payer.
- The demo data replaces any current data when clicked.
