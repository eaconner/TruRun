const VERSION_HISTORY = [
  {
    version: "26.11 (through Nov 2026)",
    changes: [
      "Project launch as a basic cable and conduit schedule tool.",
      "Added conduit duplication with cable assignments preservation.",
      "Implemented system-aware light/dark theme with user settings.",
      "Enhanced cable-length summary with totals and missing length warnings.",
      "Added table wrapping for improved schedule and BOM readability.",
      "Separated Cable Materials into manufacturer and spec columns.",
      "Added CSV export for Bill of Materials.",
      "Introduced landscape Conduit Cable Schedule print layout.",
      "Unified report print colors with highlighted conduit rows.",
      "Implemented NEC conduit-fill analysis with pass/fail/needs-data status.",
      "Added conduit type and project details to BOM, CSV exports, and PDF titles.",
      "Launched cable specification builder with ampacity lookups and voltage drop calculations.",
      "Added custom CSV styles with configurable columns and headings.",
      "Implemented pagination and sortable tables with Master Report functionality.",
      "Added direct PDF export for desktop reports.",
      "Added conduit tees and cable routing through connected segments.",
      "Replaced Pake with Tauri for native desktop app with file saving.",
      "Renamed Wireframe to TruRun with updated branding.",
      "Added read-only NEC lookup tables for ampacity, raceway areas, and voltage drop.",
      "Updated version history display to show only the latest version initially.",
      "Reorganized Export menu and added Conduit Fill Report CSV export.",
      "Implemented GitHub Actions with Node.js 24-compatible versions for releases.",
    ],
  },
  {
    version: "26.12.1",
    changes: [
      "Implemented voltage parsing and formatting functions for flexible user input.",
      "Updated all cable length displays to use consistent 'FT' (feet) formatting instead of lowercase 'ft'.",
      "Changed voltage fields to use numeric values instead of string inputs for improved validation and user experience.",
      "Enhanced voltage drop calculations with better error handling and numeric precision.",
    ],
  },
  {
    version: "26.12.2",
    changes: [
      ""
    ],
  },
];
