# Change Log

## 2026-12-28

### Features

- Export filtered transactions by default in CSV and Excel exports, with an option to export all transactions.
- Added simple arithmetic calculator support (`+`, `-`, `*`, `/`) with live preview on numeric text inputs; the evaluated value is applied on blur.
- Updated browser page titles to provide clearer tab labels and better Google Analytics tracking.
- Refactored persistence, file transport, modals, and URL routing for improved maintainability with no functional changes.

### Bug Fixes

- Fixed an issue where opening a JSON data file could fail on the first attempt before succeeding on retry.
