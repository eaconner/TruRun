const VERSION_HISTORY = [
  {
    version: "2026.11.00",
    changes: ["Project started as a basic, functioning prototype for creating cable and conduit schedules."],
  },
  {
    version: "2026.11.01",
    changes: ["Added the ability to duplicate conduits while retaining their details and cable assignments."],
  },
  {
    version: "2026.11.02",
    changes: ["Added system-aware light and dark themes, with a user-selectable appearance setting."],
  },
  {
    version: "2026.11.03",
    changes: ["Improved the cable-length summary to total defined lengths and warn when some cable lengths are missing."],
  },
  {
    version: "2026.11.04",
    changes: [
      "Wrapped long table headings to improve schedule and BOM readability.",
      "Split Cable Materials manufacturer and spec number into separate columns, with Spec Type first.",
    ],
  },
  {
    version: "2026.11.05",
    changes: ["Widened modal windows and prevented backdrop clicks or text selection from dismissing them."],
  },
  {
    version: "2026.11.06",
    changes: ["Updated BOM printing to respect the print dialog's orientation and removed an unwanted trailing blank page."],
  },
  {
    version: "2026.11.07",
    changes: ["Added CSV export for the Bill of Materials."],
  },
  {
    version: "2026.11.08",
    changes: ["Centered the Export menu chevron and moved BOM printing into the Export menu."],
  },
  {
    version: "2026.11.09",
    changes: ["Added a landscape Conduit Cable Schedule printout with project details and spacing between conduits."],
  },
  {
    version: "2026.11.10",
    changes: [
      "Unified report print colors, highlighted conduit rows, and added multiline CCS column headings.",
      "Kept CCS From/To values on one line, compacted other columns, and prevented conduit groups from splitting across pages.",
    ],
  },
  {
    version: "2026.11.11",
    changes: ["Added NEC conduit-fill analysis with pass/fail/needs-data status and automatic raceway area lookups for the supplied EMT, RMC, and PVC tables."],
  },
  {
    version: "2026.11.12",
    changes: [
      "Added conduit type to the Bill of Materials and CSV export, grouping conduit totals by type and size.",
      "Listed conduit size before type and sorted conduit materials by size, then type.",
      "Added project and report names to saved project files, CSV exports, and print-to-PDF titles.",
    ],
  },
  {
    version: "2026.11.13",
    changes: [
      "Added a cable specification builder for conductor/pair count, AWG/KCMIL size, ground/shield, and optional suffix; cable material is selected on the cable type.",
      "Added Cable Ampacity lookups by size, material, and rating, plus Ampacity Overhead (ampacity minus load) with combined parallel-set ampacity, red/green status indicators, and ampere units for loads.",
      "Added Power Factor and Max Voltage Drop settings to Project Information; voltage drop uses Table 9 impedance, cable length, load, phase, rating temperature, raceway, and parallel sets, with the maximum setting controlling status colors. Missing inputs show Needs data; multiconductor and pair results are labeled estimates.",
      "Grouped parallel sets in the Cable and Voltage Drop schedules with set counts and cable numbers; added editable per-set numbering (up to six), whole-set duplicate/delete, combined conduit assignments, and “Set x of y” purpose suffixes while showing shared purposes once in grouped rows.",
      "Added Actions headings to Cable and Conduit Schedules, consistent sidebar icon styling, and Voltage Drop column alignment.",
    ],
  },
  {
    version: "2026.11.14",
    changes: [
      "Enhanced UI/UX with improved responsive layout and better accessibility attributes across all pages and modals.",
      "Refactored code for improved maintainability with better function organization, reduced complexity, and consistent patterns.",
      "Improved sidebar navigation with refined styling and better visual hierarchy for active states.",
      "Optimized settings panel with cleaner form controls and improved field organization.",
      "Conducted comprehensive security audit: verified all innerHTML usage for safe internal rendering; no vulnerabilities detected.",
      "Added comprehensive code comments and documentation for major functions and utilities.",
      "Cleaned up unused styles and improved CSS organization for better maintainability.",
      "Enhanced error handling and state management consistency throughout the application.",
    ],
  },
  {
    version: "2026.11.15",
    changes: [
      "Added pagination functionality to tables with configurable rows per page (10, 25, 50, All options).",
      "Implemented sortable table headers for Cables, Conduits, and Voltage Drop sections with visual indicators.",
      "Added Master Report functionality combining all schedules and bill of materials into a single comprehensive report with print-to-PDF support.",
      "Added voltage drop statistics info line to the Voltage Drop page showing count of rows with errors, rows passing voltage drop %, and the configured voltage drop limit percentage.",
    ],
  },
  {
    version: "2026.11.16",
    changes: [
      "Added optional cable-specific ampacity overrides for voltage drop calculations and corrected nonmetallic raceway impedance handling.",
      "Refreshed the interface with Material Design icons, improved accessibility and icon tooltips, and polished dark-theme hover states.",
      "Updated the example project with cable ampacity, load, and length values to better demonstrate calculations.",
    ],
  },
  {
    version: "2026.11.17",
    changes: [
      "Added conduit tees and cable routing through connected conduit segments, including tee management and route validation.",
      "Added an on-demand Cable Schedule length check comparing assigned conduit lengths with cable length and a 10 ft termination allowance.",
      "Replaced Pake with Tauri for the desktop app, including native project file saving and external links.",
      "Improved pagination and saved page sizes, theme, and sidebar preference with each project.",
      "Refined the Add/Edit Cable and Conduit dialogs, assignment filtering, table layouts, and application icons.",
      "Updated the example projects to the current project format, including a conduit tee example.",
    ],
  },
  {
    version: "2026.11.18",
    changes: [
      "Updated desktop build workflows to verify both macOS architectures and name checksum files to match their release assets.",
      "Automatically assigned sequential tee identifiers without an extra dialog and hid the Tees section when no tees exist.",
    ],
  },
  {
    version: "2026.11.19",
    changes: [
      "Renamed Wireframe to TruRun and updated desktop app and release branding.",
      "Added read-only NEC lookup tables to Settings for ampacity, raceway areas, and voltage drop.",
    ],
  },
  {
    version: "2026.11.20",
    changes: [
      "Added direct PDF export for desktop reports while retaining browser printing.",
      "Added project-saved custom Conduit Cable Schedule CSV styles with configurable column order and headings, including cable, conduit, project, and calculated fields.",
      "Added an example CSV style and a field reference for creating custom styles.",
      "Unified report headers and improved Bill of Materials table alignment, sizing, and printed borders.",
      "Simplified cable assignment display, standardized NEEDS DATA messages, and limited the initial version history display to the latest version.",
    ],
  },
  {
    version: "2026.11.21",
    changes: [
      "Added cable length to the Voltage Drop schedule, CSV, and print reports, with a sortable table column.",
      "Corrected 1/0 AWG aluminum resistance and made 2023 NEC the default for new projects and projects without an edition selected.",
      "Added a Feature Showcase example project.",
      "Refined print/PDF report styling, including the Master Report page background and table borders.",
    ],
  },
  {
    version: "2026.11.22",
    changes: [
      "Improved Cable Schedule route details to show conduit sequences through tees and distinguish routes for parallel sets.",
      "Added CSV and print exports for the Conduit Fill Report and included it in the Master Report.",
      "Reorganized the Export menu and centered the cable length-check details.",
      "Updated the Feature Showcase example with expanded cable and conduit routing scenarios.",
    ],
  },
  {
    version: "2026.11.22.1",
    changes: [
      "Updated GitHub Actions to use Node.js 24-compatible versions.",
      "Added a release script to publish version history notes and build desktop packages.",
    ],
  },
  {
    version: "2026.11.23",
    changes: ["Reworked print and pdf report styles for consistency between web and desktop apps."],
  },
  {
    version: "2026.11.24",
    changes: [
      "Added total conduit length to the Overview page and reorganized its summary cards.",
      "Added a From / To route and voltage units to the Voltage Drop table.",
      "Added an FT suffix to cable lengths in tables, CSV exports, and print/PDF reports.",
      "Added a Settings help guide for creating and importing custom Conduit Cable Schedule CSV styles.",
      "Removed the hyphen between cable manufacturer and specification in Conduit Cable Schedule exports.",
    ],
  },
];
