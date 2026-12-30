# Change Log

## 2026-12-29

### Features

- Updated suite branding, tagline (*"Take control of your finances. Inspect the past. Plan the future. Retire early."*), Splash card copy, and app switcher subtitles (*"Inspect the past."*).
- Streamlined copy across the Welcome page, Automation Rules (with a new **How rules run** toggle), and Excluded Categories.
- Added an inline **add tags** link in the Tags Cashflow empty state to jump directly to Settings › Tags.
- Standardized supported import formats across report empty states to include HomeBank (`.xhb`).

### Bug Fixes

- Fixed the spelling of the default Travel sub-category from *Accomodation* to *Accommodation*.

## 2026-12-28

### Features

- Export filtered transactions by default in CSV and Excel exports, with an option to export all transactions.
- Added simple arithmetic calculator support (`+`, `-`, `*`, `/`) with live preview on numeric text inputs; the evaluated value is applied on blur.
- Updated browser page titles to provide clearer tab labels and better Google Analytics tracking.
- Refactored persistence, file transport, modals, and URL routing for improved maintainability with no functional changes.

### Bug Fixes

- Fixed an issue where opening a JSON data file could fail on the first attempt before succeeding on retry.
