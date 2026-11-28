# <img src="icons/favicon-32.png" alt="TruRun Icon" /> TruRun — Conduit & Cable Schedules

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Deploy to GitHub Pages](https://github.com/eaconner/ConduitCableSchedule/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/eaconner/ConduitCableSchedule/actions/workflows/deploy-pages.yml)
[![Build macOS Desktop App](https://github.com/eaconner/ConduitCableSchedule/actions/workflows/build-desktop-macos.yml/badge.svg)](https://github.com/eaconner/ConduitCableSchedule/actions/workflows/build-desktop-macos.yml)
[![Build Windows Desktop App](https://github.com/eaconner/ConduitCableSchedule/actions/workflows/build-desktop-windows.yml/badge.svg)](https://github.com/eaconner/ConduitCableSchedule/actions/workflows/build-desktop-windows.yml)

TruRun is a lightweight app for managing electrical cable and conduit schedules, calculating voltage drop and conduit fill, reviewing material totals, and printing or exporting project reports.

## Features

- Track project details, cable and conduit counts, and scheduled cable lengths on the overview dashboard.
- Create, search, sort, and duplicate cable and conduit entries; group parallel cable sets and assign cables to conduit routes, including tees.
- Define reusable cable types and conductor/pair specifications, and manage equipment used as route endpoints.
- Check cable lengths against assigned conduit routes and review routing warnings.
- Analyze conduit fill using the selected NEC edition, review cable ampacity and voltage drop, and view the app's reference data.
- Review a bill of materials summarizing cable and conduit lengths by specification.
- Export cable, conduit, and conduit cable schedules, voltage-drop reports, and the bill of materials as CSV.
- Print conduit cable, voltage-drop, bill of materials, and combined Master Reports in the browser, or export them directly to PDF in the desktop app.
- Save and restore projects using `.ccs` backups or import compatible `.json` files.
- Choose a light, dark, or system-matched theme and keep the sidebar minimized.

## Demo

Try the web app: [https://TruRun.app/](https://TruRun.app/)

## Getting Started

1. Download or clone this repository and open `index.html` in a modern browser. No build or installation is required.
2. In **Settings**, enter project details, cable types, and equipment locations.
3. Create cable and conduit entries, assign cables to conduits, and enter the details needed for your analyses.
4. Use **Save** to download a `.ccs` backup and **Open** to restore a `.ccs` or `.json` file. Use **New** to start a blank project.
5. Use **Export** to create CSV files or print project reports.

Project data is stored in the browser. Save a backup to move it to another browser or device.

## License

This project is available under the [MIT License](LICENSE). You may use, modify, distribute, and include it in commercial products, provided the copyright and license notice is retained. See [LICENSE](LICENSE) for the full terms.
