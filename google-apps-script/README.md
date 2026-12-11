# Quote requests: Google Sheet and Meta Conversions API

Both quote forms on the site (the contact section and the "Get a quote" drawer) post to a Google Apps Script. Each request becomes a row in a Google Sheet. Your team sets each lead's **Disposition** from a dropdown. When it is set to **Qualified**, the lead goes to Meta as a `QualifiedLead` conversion, so Meta can optimise ads for leads that turn into real business.

Until the Sheet is set up, the forms open an email draft instead.

## Part 1: The Sheet (about 5 minutes)

1. Create a new Google Sheet in the Google account that should own the leads.
2. In the Sheet, open **Extensions > Apps Script**. Delete the starter code, paste in everything from `Code.gs`, and save.
3. In the function menu at the top of the editor, pick **setup** and click **Run**. Approve the permissions Google asks for. This creates the **Quote requests** tab with its columns, the Disposition dropdown and colours, and the watcher that sends qualified leads to Meta.
4. Click **Deploy > New deployment**, choose the type **Web app**, and set:
   - **Execute as:** Me
   - **Who has access:** Anyone
5. Click **Deploy** and copy the **Web app URL**, which ends in `/exec`. Open it in a browser: you should see `Cartonne quote endpoint is running.`
6. In `app.js`, paste the URL between the quotes on this line, then publish the site:

   ```js
   var SHEET_URL='https://script.google.com/macros/s/.../exec';
   ```

7. Reload the Sheet. A **Cartonne** menu appears next to Help.

## Part 2: Meta Conversions API (when you are ready)

1. In **Meta Events Manager**, pick your dataset (pixel). Copy its **Dataset ID** (also called the Pixel ID).
2. In the same dataset, open **Settings > Conversions API > Generate access token** and copy the token.
3. In Apps Script, open **Project Settings** (the gear icon) **> Script properties** and add:

   | Property | Value |
   |---|---|
   | `META_PIXEL_ID` | The dataset ID |
   | `META_ACCESS_TOKEN` | The access token |
   | `META_TEST_EVENT_CODE` | Optional, for testing: the code from **Events Manager > Test events** |

4. Test it: with `META_TEST_EVENT_CODE` set, set a test row's Disposition to **Qualified**. The event shows up under **Test events**, and the row's **Meta status** reads `Sent (test)`.
5. Delete `META_TEST_EVENT_CODE` to go live.

The token stays in Script properties, never in the Sheet or the website, so people who can view the Sheet cannot see it.

## Columns

| Column | Filled by | What it holds |
|---|---|---|
| Received | Script | When the request arrived |
| Lead ID | Script | A unique ID, such as `CT-261211-143005-K7Q` |
| Name, Phone, Email, Format, Quantity | Website | What the visitor entered |
| **Disposition** | **Your team** | New, Contacted, Qualified, Not qualified, Quoted, Won, Lost, Spam. New leads start as New. |
| Notes | Your team | Free text |
| Qualified at | Script | When the lead was first set to Qualified |
| Meta status | Script | `Sent`, or the reason it was not sent |
| Meta sent at | Script | When Meta accepted the event |
| Form, Page | Website | Which form was used, on which page |
| Landing page, Referrer | Website | Where the visitor first arrived on the site, and from where |
| UTM source, medium, campaign, content, term | Website | Ad tags from the visitor's first ad click |
| fbclid, fbc, fbp | Website | Meta's click and browser IDs. Meta uses these to match the lead to the ad they clicked. |
| User agent | Website | The visitor's browser. Meta needs this for website events. |
| Event ID | Website | A unique ID per submission, used by Meta to drop duplicates |

`setup` hides the columns from Landing page onwards to keep the Sheet tidy. To see them, click the arrows above the column letters.

## How sending to Meta works

- Changing a Disposition to **Qualified** sends that row straight away. Pasting Qualified into several rows sends each of them.
- A row is never sent twice. Changing it away from Qualified and back does nothing once Meta status says `Sent`.
- If a send fails (for example, before the token was added), the reason is written in **Meta status**. Fix the cause, then use **Cartonne > Send qualified leads to Meta now** to resend every qualified row that has not gone through.
- What Meta receives: email, phone (with 91 in front), first and last name, country (India) and the Lead ID, all SHA-256 hashed as Meta requires. It also receives the fbc and fbp IDs, the browser, the page address, and the lead's format, quantity, UTM source and campaign. Meta never receives raw contact details.
- In Ads Manager, create a custom conversion on the `QualifiedLead` event, or pick it as the optimisation event. To use a different name, change `META_EVENT_NAME` at the top of `Code.gs`.

## Things to know

- **Meta Pixel:** the site does not have the Meta Pixel. Without it, the `fbp` column stays empty and Meta matches leads using `fbc` from ad clicks, plus the hashed email and phone. That works, but adding the Pixel later improves matching. The website already sends the Pixel's `fbp` and `fbc` cookies whenever they exist.
- **Privacy policy:** sending hashed contact details to Meta should be mentioned in the privacy policy (`legal.html`). Check the wording with whoever owns legal.
- **Script edits:** after changing `Code.gs`, use **Deploy > Manage deployments**, edit the existing deployment, and pick **New version**. This keeps the same URL. **New deployment** creates a new URL, which you would then have to paste into `app.js` again. Changes to the dropdown, the Meta settings or columns take effect without redeploying, because the Sheet runs that code directly.
- **API version:** Meta retires API versions after about two years. If Meta status starts showing a version error, update `META_API_VERSION` at the top of `Code.gs`.
- **Spam:** "Anyone" access means anyone who finds the URL can add rows. The script only accepts a name plus a phone or email, caps each value at 1,000 characters, and stops values from running as formulas.
- **Delivery confirmation:** browsers do not let the site see whether Google saved the row, so the site shows "Request received" once the request leaves the browser. Check the Sheet after your first test.
