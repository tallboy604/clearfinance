# Change Log

## 2026-12-29

### Features

- Updated suite branding, tagline (_"Take control of your finances. Inspect the past. Plan the future. Retire early."_), Splash card copy (with a **Models included** toggle), and app switcher subtitles (_"Plan the future. Retire early."_).
- Renamed _Life Horizon Projection_ to **Future Forecast** across navigation, page headers, welcome copy, and checklist descriptions.
- Added **This year** and **Next year** sub-labels and a nearest-to-furthest color gradient to the Near Term 5-year selector.
- Added optional specific people selection for Joint accounts, with overlapping owner icons and updated owner labels and filters across Portfolio and Assets.
- Updated People cards to show income stream and portfolio asset counts (including assigned joint assets), removed the redundant sub-heading and View Portfolio button, and moved **Add Spouse** / **Add Child** actions into the page header.
- Tightened suite copy and added expandable detail toggles (**How this works** on Infrequent Expenses, **Tax estimate help** on Income Tax, and **Methodology** on Monte Carlo / Back Test).
- Added contextual in-app links across People (→ Pensions, Assets), Future Forecast (→ Income, Expenses), Income Worksheet (→ subtabs), Expense Worksheet (→ subtabs, ClearCashflow), Valuations (→ Assets), and Settings (→ ClearCashflow).
- Standardized terminology on **Back Test** / **historical backtesting** and **Infrequent Expenses** across views, modals, and checklists.

### Bug Fixes

- Updated the browser tab title for the People page from _People & Accounts_ to _People_.
- Fixed grammar and spelling in Future Forecast (_de facto_), Expense Worksheet, and Valuations copy.

## 2026-12-28

### Features

- Added custom colors per person with a solid person icon shown beside names across the app for quick identification.
- Added simple arithmetic calculator support (`+`, `-`, `*`, `/`) with live preview on numeric text inputs; the evaluated value is applied on blur.
- Ignored asset valuations outside their parent account's active date range, clearly marked them in valuation views, and added the ability to delete them.
- Updated the Portfolio Overview Asset Class Mix Over Time chart to a stacked line chart with hover values and Annual / Snapshot switching.
- Sorted closed accounts to the bottom of the Assets page and marked them clearly as closed.
- Moved the balance edit button to the right on the Valuations page and hid accounts closed on the selected snapshot date.
- Updated the Annual Expense breakdown pie chart legend to mark amortized items.
- Added a year-over-year change column to the Projected Annual Expenses by Year table.
- Updated Infrequent Expenses to default to one-time (amount and year), added an optional recurrence section (interval plus end date or number of occurrences), and displayed total lifetime cost alongside the amortized amount.
- Reduced axis label text, line thickness, and bar thickness on all FIRE bar charts to better match the rest of the app.
- Updated browser page titles to provide clearer tab labels and better Google Analytics tracking.
- Refactored storage, persistence hooks, modals, and portfolio/projection views for improved maintainability with no functional changes.

### Bug Fixes

- Fixed an issue where editing a single balance on a valuation snapshot updated all asset balances and cleared unrelated out-of-date markers.
- Fixed an issue where opening a JSON data file could fail on the first attempt before succeeding on retry.
