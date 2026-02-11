# Verified Data Dictionary

## Scope
This dataset contains only corrected/retained claims from the audit pass. Claims with unresolved conflicts are excluded or flagged in `excluded_claims.csv`.

## Files
- `claim_register.csv`: normalized claim-level facts used in the narrative.
- `budget_spending.csv`: DAFW BE vs actual trend used for utilization chart.
- `safety_net.csv`: MGNREGA to VB-G RAM G transition trend.
- `credit_output.csv`: institutional credit vs foodgrain production overlay.
- `production_mix.csv`: foodgrain vs horticulture with agri GVA snapshots.
- `excluded_claims.csv`: removed or corrected claims from audit.
- `sources.csv`: citation registry and URL health status.

## Confidence Scale
- `high`: claim aligns with primary citation and no internal conflicts detected.
- `medium`: claim is plausible and cited, but is provisional, composite, or from mixed-source synthesis.

## Conventions
- Currency units are explicit (`crore`, `lakh crore`, `lakh rupees`).
- Year labels use fiscal-year strings where relevant.
- Provisional values are marked in `notes`.
