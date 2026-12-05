# How to Use Dukaan-Niti Website

Welcome to **Dukaan-Niti Business** — a multilingual (`मराठी`, `हिन्दी`, `Hinglish`, `English`) AI-assisted retail operating system built for independent Indian kirana, general, dairy, bakery, and medical stores.

---

## Step 1: Open the Website & Sign In

1. Open **`http://localhost:3000`** in your browser to view the **Dukaan-Niti Landing Page** and interactive **How to Use** walkthrough.
2. Choose your preferred language (**मराठी**, **हिन्दी**, **Hinglish**, or **English**).
3. You have two quick ways to enter the Merchant Console:
   - **Launch Sample Pune Kirana Demo** *(Local Emulator mode)*: One click signs you in as a demo owner and seeds a realistic Pune kirana store (`Indrayani Rice`, `Fortune Sunflower Oil`, `Tata Salt`, `Amul Taaza Milk`, sample Khata balances, sales, and electricity expense).
   - **Sign In / Create Account**: Enter your email and password to create a real shop workspace, or join an existing shop using an **8-character Staff Invite Code**.

---

## Step 2: Overview Dashboard (`/`)

- **4 KPI Cards:** View Today's Sales, Payments Received (+ receivables due), Estimated Gross Profit, and Low Stock alerts.
- **7-Day Sales vs. Expenses Chart:** Visual bar chart tracking posted bills against operating expenses.
- **AI Retail Advisor:** Actionable Margin Guard, low-stock, and high-margin SKU recommendations powered by MedusaJS + Gemini.
- **Top Header Bar:** Switch active shops, switch language anytime, inspect alert bell notifications, open **How to Use** (`/guide`), or **Sign Out**.

---

## Step 3: Fast 2-Column POS Billing (`/pos`)

1. Search items by English/Marathi/Hindi alias (`तांदूळ`, `rice`, `tel`) or enter/scan a **barcode**.
2. Tap products on the left catalog pane to add them to the sticky right cart.
3. Adjust quantities using **`-` / `+`** steppers, optionally select a **Khata Customer**, choose **Cash / UPI / Card / Full Khata / Split Cash + Khata**, and apply discounts if needed.
4. Review **Subtotal, GST Tax, and Grand Total**, click **Review & Confirm Sale**, then **Post Sale**.
5. **Working Offline?** Click **Save Offline Draft** to queue bills in browser storage and click **Sync Offline Draft(s)** when back online.
6. Need to undo a wrong bill? Click **Reverse** on any recent bill and enter a reason — stock and Khata balance restore automatically via an append-only reversal.

---

## Step 4: Voice & Text AI Copilot (`/copilot`)

1. Speak (via **Voice Input** mic button) or type commands in Marathi, Hindi, Hinglish, or English — for example:
   - *"रमेश ला 2 किलो साखर उधार द्या"* (Draft Khata credit sale)
   - *"आजची विक्री किती झाली?"* / *"Today sales summary"* (Read-only live sales summary)
   - *"पाच किलो साखर स्टॉकमध्ये टाक"* (Draft stock restock)
2. Read-only questions answer immediately.
3. Any action that changes money or stock creates a **Pending Confirmation Draft** with a **SHA-256 verification badge**. You can **Edit** the quantity/amount, **Confirm**, or **Cancel** — AI never writes to your ledger without your explicit tap.

---

## Step 5: Inventory Management (`/inventory`)

- Filter products by name, alias, category, or **Low Stock only**.
- Click **+ Add Product** or **Edit** to manage purchase cost, selling price, unit (`kg`, `g`, `l`, `ml`, `pcs`, `pack`, `box`, `dozen`), and reorder alert thresholds.
- Click **Adjust** for wastage, audit differences, or restocks (requires a minimum 3-character audit reason), or **History** to inspect every stock movement.
- Use **CSV Import** to preview, validate, and batch-import up to 200 products at once.

---

## Step 6: Suppliers, Bill Scanner & Margin Guard (`/suppliers`)

1. Add suppliers to your directory.
2. Attach a wholesale **supplier bill photo** (`JPG`/`PNG`/`WebP`) or paste extracted bill text and click **Extract & Run Margin Guard**.
3. Review line items, match products, and inspect **Margin Guard** cost-hike badges (`+6.1%`, previous vs. new cost, gross margin %).
4. Click **Draft Rate Negotiation** to prepare a polite message for the supplier, or **Confirm & Update Stock** to update inventory and weighted-average purchase costs.

---

## Step 7: Customer Khata (`/khata`), Reports (`/reports`), Marketing (`/marketing`) & Settings (`/settings`)

- **Khata (`/khata`):** Track customer dues, record Cash/UPI/Card payments, click **Verify Ledger** to reconcile against immutable ledger events, and generate **Preview-Only Reminder Drafts** (never auto-sent).
- **Expenses & Reports (`/reports`):** Record operating expenses (electricity, rent, transport), settle supplier payables, create/receive Purchase Orders, and export P&L / Cash Flow CSV reports.
- **Marketing Studio (`/marketing`):** Build consent-filtered, cooldown-protected WhatsApp offer drafts for manual sharing.
- **Settings & Staff (`/settings`):** Update shop profile/GST mode and generate 8-character invite codes for Managers, Cashiers, or Inventory Staff.

---

## Platform Admin Console (`http://localhost:3001`)

For platform operators (`platform_owner`, `platform_admin`, `support_agent`):
- In local Firebase Emulator mode, click **Local Emulator Operator Sign-In (Demo)** to view metadata-only tenant directories, adjust daily AI quotas, switch subscription plans, suspend/resume tenants, and audit platform operator actions.

## 5. Zero-Login Judge Sandbox & Cloud Run Deployment

- On the public Landing Page (`/`) or `/guide`, click **Try Live Demo (No Login Required)** (or open `/?demo=1`) to launch the full merchant workspace immediately without signing in.
- Server-side Next.js API routes (`/api/health`, `/api/copilot`, `/api/bill-scan`) power Gemini AI (`@google/genai` when `GEMINI_API_KEY` is configured) with deterministic fallbacks.
- Deploy to Google Cloud Run using the root `Dockerfile` (`output: 'standalone'`, port `8080`).
