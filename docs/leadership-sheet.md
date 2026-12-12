# Leadership Google Sheet

Every 2 hours the backend posts the desk's status to a Google Apps Script web app, which rewrites one sheet. Leaders read it; volunteers never type into it. Prayer requests, lounge notes and feedback are never sent.

## Set up (TWB's Google account)

1. Create a Google Sheet and open **Extensions > Apps Script**.
2. Paste the script below and save.
3. **Deploy > New deployment > Web app**: execute as yourself, access "Anyone". Copy the `https://script.google.com/...` address.
4. Store that address as the AppDeploy secret `SHEET_WEBHOOK_URL` (through AppDeploy's secret form, never in chat or code).
5. Protect the sheet (Data > Protect sheets and ranges) so only the script and admins can edit.

```js
function doPost(e) {
  const body = JSON.parse(e.postData.contents);
  const rows = body.rows || [];
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  sheet.clearContents();
  if (!rows.length) return ContentService.createTextOutput('ok');
  const head = Object.keys(rows[0]);
  sheet.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
  sheet.getRange(2, 1, rows.length, head.length).setValues(rows.map(r => head.map(h => r[h])));
  sheet.getRange(rows.length + 3, 1).setValue('Last updated ' + body.sentAt);
  return ContentService.createTextOutput('ok');
}
```

Columns: Visitor Name, Phone, Neighbourhood, Captured By, Mon-Tue Touchpoints, Sat-Sun Touchpoints, Latest Handoff Note, Current Stage, Wants Membership, First Visit.

An admin can also push it at once with `POST /api/admin/sheet-sync`.

Note: a web app open to "Anyone" accepts a post from anyone who knows its address. The address is long and unguessable and is kept as a secret, but treat it like a password; if it leaks, make a new deployment and update the secret.
