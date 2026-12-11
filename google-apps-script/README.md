# Send quote requests to a Google Sheet

Both quote forms on the site (the contact section and the "Get a quote" drawer) post to a small Google Apps Script. The script adds each request as a new row in a Google Sheet. Until it is set up, the forms open an email draft instead.

## Set it up (about 5 minutes)

1. Create a new Google Sheet in the Google account that should own the leads, for example "Cartonne quote requests".
2. In the Sheet, open **Extensions > Apps Script**.
3. Delete the starter code, paste in everything from `Code.gs` in this folder, and save.
4. Optional: put an address in `NOTIFY_EMAIL` to get an email for every new request.
5. Click **Deploy > New deployment**. Choose the type **Web app**, then set:
   - **Execute as:** Me
   - **Who has access:** Anyone
6. Click **Deploy**, approve the permissions Google asks for, and copy the **Web app URL**. It ends in `/exec`.
7. Open that URL in a browser. You should see `Cartonne quote endpoint is running.`
8. In `app.js`, paste the URL between the quotes on this line, then publish the site:

   ```js
   var SHEET_URL='https://script.google.com/macros/s/.../exec';
   ```

9. Submit a test request on the live site. A tab named **Quote requests** appears in the Sheet, with a header row and your entry.

## Columns

Received, Name, Phone, Email, Format, Quantity, Form (which form was used), Page (the page address).

## Changing the script later

After editing `Code.gs` in Apps Script, use **Deploy > Manage deployments**, edit the existing deployment and pick **New version**. This keeps the same URL. **New deployment** creates a new URL, which you would then have to paste into `app.js` again.

## Good to know

- "Anyone" access means anyone who finds the URL can add rows. The script only accepts a name plus a phone or email, caps each value at 500 characters, and stops values from running as formulas. If spam shows up, ask for a hidden "honeypot" field or a captcha to be added.
- Google cannot report back whether the row was saved, because of browser security rules. The site therefore shows "Request received" whenever the request leaves the browser. Check the Sheet after your test submission.
- Google limits free accounts to about 20,000 script runs a day, far more than a quote form needs.
