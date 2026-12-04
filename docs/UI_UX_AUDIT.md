# Dukaan-Niti UI/UX & Accessibility Audit

**Date:** 2026-12-05  
**Audited Targets:** Live `http://localhost:3000` (`apps/merchant-web`), live `http://localhost:3001` (`apps/platform-admin`), and source review of `apps/merchant-mobile`.

---

## 1. Visual & Layout Defects Found in Live Browser Inspection

### A. Merchant Web (`localhost:3000`)
1. **Sidebar Overflow & Brand Clipping (`1280×800`):**
   - Stacking 11 text buttons + Shop Switcher + Language Matrix + Sign Out vertically exceeds `800px`, clipping language buttons and pushing `Sign Out` behind the Next.js DevTools overlay.
   - **Fix:** Implement a sticky, compact collapsible left navigation rail (`overflow-y-auto`) with icon + label links grouped logically (`Operations`, `Catalog & Stock`, `Growth & Reports`, `Store Settings`) + top sticky header bar for Language Switcher, Shop Switcher, Sync Status, and Account menu.
2. **No Next.js App Router Navigation:**
   - All 9 screens sit inside one giant `page.tsx` conditional branch (`section === '...'`). Refreshing drops the user back to Overview; Back/Forward buttons do not work.
   - **Fix:** Refactor into real App Router routes: `/`, `/pos`, `/inventory`, `/khata`, `/suppliers`, `/copilot`, `/reports`, `/marketing`, `/settings` with a persistent AppShell layout and working browser history!
3. **Raw Validation Errors & Enum Leakage:**
   - Failing API responses print raw Zod JSON arrays verbatim inside red boxes; dropdowns display raw keys (`grains_pulses`, `oils_ghee`, `gst_regular`, `ELECTRICITY`, `KHATA_REMINDER`); `<select>` text aligns to the top edge inside `min-h-10` boxes.
   - **Fix:** Normalize API errors into human-friendly localized messages; render human-readable localized labels in dropdowns (`Grains & Pulses`, `GST Regular`, `Electricity`); replace raw `<select>` styling with properly padded vertically centered selects & segmented controls.
4. **Card Overflow in `Expenses & Reports` (`localhost:3000`):**
   - Payment mode `<select>` overflows outside the right edge of the `Record Expense` and `Supplier Payable Settlement` cards inside the 2-column grid.
   - **Fix:** Use responsive `grid-cols-1 sm:grid-cols-[1fr_140px]` / `min-w-0` container constraints so flex children never blow out card widths.
5. **Repetitive Card Stacks vs. Scannable Workspaces:**
   - Overview renders 5 cards leaving an orphan row; zero visual charts. Inventory renders tall stacked cards without Edit/Quick-Adjust columns. POS stacks Catalog → Cart → Checkout vertically below the fold.
   - **Fix:**
     - **Overview:** 4-column top cash/sales metric strip + visual Daily Revenue vs Expenses bar/area chart + split Alerts & Recent Transactions action panel + 1-tap Quick Actions bar.
     - **POS:** Sticky 2-column Cash Register (`60%` live searchable product grid with category pills + barcode/SKU box | `40%` docked Bill Cart with `+/-` quantity steppers, itemized Subtotal/GST/Discount math, payment method pills, offline queue badge, and sticky Confirm button above the fold).
     - **Inventory:** Clean sortable/filterable Data Table (`SKU/Barcode`, `Product & Local Aliases`, `Category`, `Stock / Reorder Status Badge`, `Purchase Cost`, `Selling Price`, `Margin %`, `Quick Actions`: Edit / Adjust Stock / History) + Slide-over Edit/CSV drawer.
     - **Bill Scanner:** Real `<input type="file" accept="image/*" />` upload & image preview alongside sample paste / AI extraction + highlighted Margin Guard delta badges & side-by-side Cost vs Retail comparison table.
6. **Incomplete Marathi (`मराठी`) Localization:**
   - 3 nav labels, Marketing Studio body, and alert messages remained English in Marathi mode.
   - **Fix:** Audit `packages/localization` and ensure every screen, status pill, empty state, and confirmation label renders natively in `mr`, `hi`, `hinglish`, and `en`.

---

## 2. Platform Admin Console (`localhost:3001`)
1. **Unpolished Login & Fail-Closed Messaging:**
   - Exposes internal role enum names (`platform_owner`, `platform_admin`, `support_agent`) to unauthenticated visitors; uses placeholder-only inputs without `<label>` tags or password show/hide toggle.
   - Fail-closed card says `"Access Denied (Fail-Closed)"` without showing the signed-in email or a local Switch Account / Sign Out button inside the card.
2. **Missing SaaS Operations Tools:**
   - Needs subscription plan tiers (`Starter Kirana`, `Growth AI`, `Enterprise`), AI token & estimated cost telemetry per tenant, merchant KYC approval status (`pending | verified | suspended`), and direct deep links to Medusa Admin workflows.

---

## 3. Merchant Android App (`apps/merchant-mobile`)
1. **State & Offline Persistence:** Uses `useState` + `useEffect` ad-hoc loaders and in-memory `createMemoryStorageAdapter` (`app/pos.tsx`), losing queued offline drafts if the app restarts. Needs `@tanstack/react-query` + persistent storage + `zustand` POS cart store + `react-hook-form` + `zod` form validation.
2. **Missing Hardware Integrations:** Needs `expo-camera` (barcode scanning & bill capture), `expo-image-picker` (gallery bill upload), and `expo-notifications` (permission/token hook + foreground alerts).
3. **Shopkeeper Thumb Ergonomics:** Needs floating AI Voice Copilot button accessible across tabs, larger quick-tap quantity steppers (`48dp+`), crisp Marathi/Hindi line heights (`lineHeightMultiplier: 1.45`), and an explicit Online/Offline Sync Status pill in the header.
