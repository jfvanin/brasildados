# BrasilDados

**BrasilDados** is an interactive dashboard presenting key information and indicators about Brazil, bringing together socioeconomic, environmental, and political data from official and international sources.

## Project Structure

- The main web application code is in the `web` folder.
- The dashboard loads its data from `src/dados_brasil.json`.
- The frontend is built with **NextJS** with **ReactJS**, **TypeScript**, and **Tailwind CSS** for styling.

## Data Generation & Scripts

- The folder `scripts-to-fill-data` contains scripts used to generate and update the data for the dashboard.
- The script `generate-series.ts` is responsible for generating the main `dados_brasil.json` file.
- Other scripts in this folder either attach additional information to the JSON or generate intermediate data files.
- **Note:** The data processing workflow is not fully organized or automated yet:
  - Not all scripts attach data directly to the final JSON; some just generate data that is later added manually.
  - Some data in `dados_brasil.json` has been added or edited by hand.
  - There are still some TODOs to make the process fully shareable and reproducible.
  - For now, the current setup works for the dashboard's needs, but improvements are planned.

## Data Sources & Automatic Updates

- Every indicator is mapped to the **exact official series** it comes from in `web/src/data/indicatorSources.json`
  (publisher, series code and a verification link). The site shows this link next to each chart, in the data
  tables and on the indicator pages, so anyone can check the number at the source.
- `scripts-to-fill-data/update_data.mjs` refreshes `dados_brasil.json` straight from the official APIs:
  World Bank, IBGE (SIDRA), Banco Central (SGS), UNDP (HDR) and Our World in Data / Global Carbon Project.
  It never deletes values, only touches years already present in the JSON, and prints a Markdown report
  of new values, revisions (flagging changes above 5%) and failures.
  ```bash
  node scripts-to-fill-data/update_data.mjs --dry-run   # preview only
  node scripts-to-fill-data/update_data.mjs             # apply
  ```
- The GitHub Action `.github/workflows/update-data.yml` runs it every Monday (or manually) and opens a PR with
  the report for human review. Requires *Settings → Actions → General → Allow GitHub Actions to create and approve pull requests*.
- Still manual (no stable API): Amazon deforestation (INPE PRODES), wildfires (INPE Queimadas) and homeless
  population (CadÚnico/VIS Data). New years (which need government info) are also added manually.
- Institutional milestones shown on the charts live in `web/src/data/milestones.ts`; each one must link to the
  official legal text.

## How to Run the Project

1. Install dependencies:
   ```bash
   cd web
   npm install
   ```
2. Start the development server:

   ```bash
   npm run dev
   ```

   The app will be available at [http://localhost:3000](http://localhost:3000) (or your configured port).

3. To build for production:
   ```bash
   npm run build
   ```
   The final build will be in `web/.next`.

## About the Data

- The file `src/dados_brasil.json` aggregates indicators from several sources, such as:
  - Human Development Report (UN)
  - World Bank
  - INPE (wildfire data)
  - Other public datasets
- Data is processed and updated by auxiliary scripts (see above).

## Technologies Used

- NextJS
- ReactJS
- TypeScript
- Tailwind CSS

## Notes

- This project is open source and can be adapted for other public data contexts.
- Suggestions and contributions are welcome!

---

**Author:** José
