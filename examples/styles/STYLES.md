# Conduit Cable Schedule CSV styles

A style selects and orders the columns in a Conduit Cable Schedule CSV. The
default export remains available and is not changed by importing a style.

1. Copy [client-example.json](client-example.json) and edit it as a plain-text
   JSON file.
2. In TruRun, open **Settings** and select **Import Style** under **Conduit
   Cable CSV Styles**.
3. Select the named style from the **Export** menu.
4. Save the project as a `.ccs` file to carry its styles with it. Styles are
   project-specific; import them into other projects separately, or open a
   project that already contains them. Delete a style from Settings when it is
   no longer needed.

## Format

```json
{
  "name": "Client Example",
  "columns": [
    { "field": "cable_number", "heading": "Cable ID" },
    { "field": "conduit_number", "heading": "Conduit" },
    { "field": "purpose" }
  ]
}
```

- `name` is a non-empty name shown in the Export menu. Names must be unique
  within a project, ignoring case.
- `columns` is a non-empty array. Its order determines the CSV column order;
  fields may be omitted or repeated.
- Each column requires a `field` from the table below. `heading` is optional;
  when omitted, the uppercase default heading is used. A supplied heading must
  be non-empty and is exported exactly as written.
- Field names are case-sensitive. Unknown fields and options are rejected.

## Available fields

| Field | Default heading | Contents |
| --- | --- | --- |
| `conduit_number` | CONDUIT NUMBER | Conduit number, on conduit rows |
| `conduit_size` | CONDUIT SIZE | Conduit size, on conduit rows |
| `length` | CONDUIT / CABLE LENGTH | Conduit or cable length in feet |
| `cable_number` | CABLE NUMBER | Cable number, on cable rows |
| `cable_manufacturer` | CABLE MANUFACTURER | Manufacturer and specification number, on cable rows |
| `cable_quantity` | CABLE QTY | Cable quantity, on cable rows |
| `cable_type` | CABLE TYPE | Cable specification type, on cable rows |
| `routing_from` | CONDUIT / CABLE ROUTING FROM | Starting location for the conduit or cable |
| `routing_to` | CONDUIT / CABLE ROUTING TO | Ending location for the conduit or cable |
| `purpose` | PURPOSE | `CONDUIT ROUTING` on conduit rows; cable purpose on cable rows |

### Cable fields

These values appear on cable rows only.

| Field | Default heading | Contents |
| --- | --- | --- |
| `cable_voltage` | CABLE VOLTAGE (V) | System voltage |
| `cable_load_amps` | CABLE LOAD (A) | Load in amperes |
| `cable_phase` | CABLE PHASE | Single or three phase |
| `cable_rating` | CABLE RATING (°C) | Cable temperature rating |
| `cable_parallel_sets` | PARALLEL SETS | Number of cables in the parallel set |
| `cable_parallel_set_index` | PARALLEL SET NUMBER | This cable's position in the set; 1 for a single cable |
| `cable_spec_size` | CONDUCTOR SIZE | Conductor size |
| `cable_spec_count` | CONDUCTOR / PAIR COUNT | Number of conductors or pairs in the cable specification |
| `cable_spec_construction` | CONDUCTOR / PAIR | Whether the specification count describes conductors or pairs |
| `cable_material` | CABLE MATERIAL | Conductor material |
| `cable_diameter` | CABLE DIAMETER (IN) | Cable outside diameter in inches |
| `cable_net_weight` | CABLE NET WEIGHT (LBS/1000 FT) | Cable weight per 1,000 feet |
| `cable_manufacturer_name` | CABLE MANUFACTURER NAME | Manufacturer only |
| `cable_spec_number` | CABLE SPEC NUMBER | Manufacturer's specification number only |
| `cable_ampacity` | CABLE AMPACITY (A) | Calculated or overridden ampacity in amperes |
| `cable_ampacity_overhead` | AMPACITY OVERHEAD (A) | Ampacity minus load, in amperes |
| `cable_voltage_drop_percent` | VOLTAGE DROP (%) | Calculated voltage drop percentage |
| `cable_voltage_drop_note` | VOLTAGE DROP DETAILS | Calculation status, missing inputs, or estimate note |

Ampacity, overhead, and voltage drop use the same parallel-set calculations as
the Voltage Drop report. The set's result appears on each of its cable rows.
Multiconductor and pair voltage-drop results are estimates; include
`cable_voltage_drop_note` to show that qualification and missing-input details.

### Conduit fields

These values appear on conduit rows only.

| Field | Default heading | Contents |
| --- | --- | --- |
| `conduit_raceway_type` | CONDUIT RACEWAY TYPE | Raceway type, such as EMT or RMC |
| `conduit_internal_area` | CONDUIT INTERNAL AREA (SQ IN) | Internal area in square inches |
| `conduit_fill_condition` | CONDUIT FILL CONDITION | Standard raceway or nipple |
| `conduit_nipple_length` | CONDUIT NIPPLE LENGTH (IN) | Nipple length in inches, when applicable |
| `conduit_fill_percent` | CONDUIT FILL (%) | Calculated fill percentage |
| `conduit_fill_limit_percent` | CONDUIT FILL LIMIT (%) | Allowed fill percentage |
| `conduit_fill_status` | CONDUIT FILL STATUS | Pass, fail, needs data, or no cables |
| `conduit_fill_reason` | CONDUIT FILL DETAILS | Explanation of the fill status |

### Project fields

These values appear on both conduit and cable rows.

| Field | Default heading | Contents |
| --- | --- | --- |
| `project_name` | PROJECT NAME | Project name |
| `client_name` | CLIENT NAME | Client name |
| `client_project_number` | CLIENT PROJECT # | Client project number |
| `internal_project_number` | INTERNAL PROJECT # | Internal project number |
| `project_revision` | REVISION | Revision |
| `project_designer` | DESIGNER | Designer |

Calculated percentages are numeric values rounded to four decimal places.
Unavailable inputs or calculated values are empty rather than zero; status and
detail fields can explain why a result is unavailable.

Styles change columns and headings only. The existing row structure is retained:
each conduit row is followed by its assigned cable rows, with blank rows between
conduit groups. A field that does not apply to a row is empty; selecting a
conduit field does not fill it on cable rows. As in the default export, missing
lengths appear as `TBD`, repeated cable lengths appear as `*`, and text values
are uppercase except for cable numbers. CSV escaping and spreadsheet formula
protection also apply to custom headings and values.
