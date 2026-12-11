# Kimai Bigger Time Picker

A userscript that replaces Kimai's small start/end time dropdown with a large hour-by-minute grid.

- Opens at working hours (06:00–18:00 by default) and still scrolls to any time of day
- Change the range with the **From / to** selectors at the bottom of the dropdown
- Drag the bar under the times to resize the window; **Fit range** resets it
- Settings are stored in your own browser (localStorage); no data is read or sent

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) (or Violentmonkey).
2. **Chrome / Edge only:** open the Tampermonkey extension details (`chrome://extensions` → Tampermonkey → Details) and turn on **Allow User Scripts** (on older versions: enable Developer mode).
3. Open the install link and click **Install**:
   **https://raw.githubusercontent.com/awarkamp/kimai-extension/main/kimai-bigger-time-picker.user.js**
4. Reload Kimai.

Updates are installed automatically by Tampermonkey (it checks about once a day).

## Releasing an update

Edit `kimai-bigger-time-picker.user.js`, **raise `@version`** in the header (e.g. `1.2.0` → `1.2.1`) and push to `main`. Tampermonkey only updates when the version number increases.
