# Leads: Google Sheet, Meta Conversions API and Google Ads

Every lead lands as a row in one Google Sheet: the two quote forms on the website, and Meta instant-form leads (through Zapier or Make). Your team sets each lead's **Disposition** from a dropdown. When it is set to **Qualified**:

- **Meta leads** (instant form, or a website visit from a Meta ad) go to Meta as a `QualifiedLead` conversion straight away.
- **Google Ads leads** (the visitor arrived with a Google click ID) are added to the **Google Ads upload** tab. Google Ads imports that tab on a schedule.

Both ad platforms can then optimise for leads that turn into real business, not just form fills. See `sample-leads-sheet.xlsx` for what the Sheet looks like with data in it, and `WEBSITE-CHANGES.md` for the website code changes, uploading to Hostinger, and the email sent to hello@cartonne.in for each new lead.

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

The Meta and Google Ads parts below are independent. Set up whichever you use.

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

## Part 3: Meta instant forms into the Sheet

Instant-form leads stay inside Meta unless something copies them out. Send them to the same web app URL from Part 1, so they join the same Sheet:

1. In **Zapier** or **Make**, create a flow: trigger **Facebook Lead Ads > New lead**, for your Page and form.
2. Action: **Webhooks > POST**, to the `/exec` URL, as form data (not JSON), with these fields:

   | Field | Value from the lead |
   |---|---|
   | `name` | Full name |
   | `phone` | Phone number |
   | `email` | Email |
   | `meta_lead_id` | Lead ID (the long number, **not** the form ID) |
   | `created_time` | Created time |
   | `utm_campaign` | Campaign name (optional) |
   | `type`, `qty` | Your custom questions, if the form asks them |

3. Submit a test lead with Meta's **Lead Ads Testing Tool**. It should appear with Source "Meta instant form" and the Meta lead ID filled in.

When one of these leads is set to Qualified, the script sends it to Meta with its Meta lead ID. Meta calls this setup **Conversion leads**. In **Events Manager**, open your dataset and finish the **CRM** setup. When it asks for your lead stages, add `QualifiedLead`. Meta then optimises instant-form campaigns for that stage.

## Part 4: Google Ads conversion import

The website records the Google click ID (`gclid`) when someone arrives from a Google ad. Auto-tagging must be on in Google Ads, which it is by default.

1. In Google Ads, go to **Goals > Conversions > Summary > New conversion action > Import > CRMs, files or other data sources > Track conversions from clicks**. Name it exactly `Qualified lead`, or change `GOOGLE_CONVERSION_NAME` in `Code.gs` to match.
2. Qualify a real lead from a Google ad, so the **Google Ads upload** tab exists with at least one row.
3. In Google Ads, go to **Goals > Uploads > Schedules > +**, choose **Google Sheets** as the source, and pick this Sheet's **Google Ads upload** tab. Set it to run **daily**. Google gives you an email address to share the Sheet with: share it as **Viewer**.
4. After the first run, check **Uploads** for the result. Google matches rows by the click ID and ignores duplicates by Order ID, so the tab can keep growing.

Things to know:
- Google imports the tab at most once a day, so a qualified lead can take up to a day to reach Google Ads.
- Google only accepts conversions within 90 days of the click, so qualify leads within 90 days.
- Some iPhone clicks arrive with `gbraid` or `wbraid` instead of `gclid`. Sheet uploads cannot match these, so those rows show "Skipped". The hashed email and phone in the upload tab help Google match more leads when **Enhanced conversions for leads** is on (Goals > Settings).
- To bid on value, set `GOOGLE_CONVERSION_VALUE` in `Code.gs`, for example `'5000'`.

## Columns

| Column | Filled by | What it holds |
|---|---|---|
| Received | Script | When the request arrived |
| Lead ID | Script | A unique ID, such as `CT-261211-143005-K7Q` |
| Source | Script | Google Ads, Meta instant form, Meta ads (website) or Website |
| Name, Phone, Email, Format, Quantity | Website | What the visitor entered |
| **Disposition** | **Your team** | New, Contacted, Qualified, Not qualified, Quoted, Won, Lost, Spam. New leads start as New. |
| Notes | Your team | Free text |
| Qualified at | Script | When the lead was first set to Qualified |
| Meta status | Script | `Sent`, or the reason it was not sent |
| Meta sent at | Script | When Meta accepted the event |
| Google Ads status | Script | `Queued` for the Google Ads import, or why it was skipped |
| Form, Page | Website | Which form was used, on which page |
| Landing page, Referrer | Website | Where the visitor first arrived on the site, and from where |
| UTM source, medium, campaign, content, term | Website | Ad tags from the visitor's first ad click |
| gclid, gbraid, wbraid | Website | Google's click IDs. gclid is what the Google Ads import matches on. |
| fbclid, fbc, fbp | Website | Meta's click and browser IDs. Meta uses these to match the lead to the ad they clicked. |
| Meta lead ID | Zapier/Make | The instant-form lead's ID, which Meta matches on |
| User agent | Website | The visitor's browser. Meta needs this for website events. |
| Event ID | Website | A unique ID per submission, used by Meta to drop duplicates |

`setup` hides the columns from Landing page onwards to keep the Sheet tidy. To see them, click the arrows above the column letters.

## How sending works

- Changing a Disposition to **Qualified** handles that row straight away. Pasting Qualified into several rows handles each of them.
- Only Meta leads go to Meta: those with a Meta lead ID, a Meta click ID or a Facebook or Instagram UTM source. Only rows with a gclid go to the Google Ads tab. Everything else is marked `Skipped` with the reason.
- A row is never sent twice. Moving it on to Quoted or Won, or back and forth, does nothing once its status says `Sent`, `Queued` or `Skipped`.
- If a Meta send fails (for example, before the token was added), the reason is written in **Meta status**. Fix the cause, then use **Cartonne > Send qualified leads to Meta and Google Ads now** to retry.
- For instant-form leads, Meta receives the Meta lead ID plus the hashed contact details, sent as a CRM event.
- For website leads, Meta receives: email, phone (with 91 in front), first and last name, country (India) and the Lead ID, all SHA-256 hashed as Meta requires. It also receives the fbc and fbp IDs, the browser, the page address, and the lead's format, quantity, UTM source and campaign. Meta never receives raw contact details.
- In Ads Manager, create a custom conversion on the `QualifiedLead` event, or pick it as the optimisation event. To use a different name, change `META_EVENT_NAME` at the top of `Code.gs`.

## Things to know

- **Meta Pixel:** the site does not have the Meta Pixel. Without it, the `fbp` column stays empty and Meta matches leads using `fbc` from ad clicks, plus the hashed email and phone. That works, but adding the Pixel later improves matching. The website already sends the Pixel's `fbp` and `fbc` cookies whenever they exist.
- **Privacy policy:** sending hashed contact details to Meta should be mentioned in the privacy policy (`legal.html`). Check the wording with whoever owns legal.
- **Script edits:** after changing `Code.gs`, use **Deploy > Manage deployments**, edit the existing deployment, and pick **New version**. This keeps the same URL. **New deployment** creates a new URL, which you would then have to paste into `app.js` again. Changes to the dropdown, the Meta settings or columns take effect without redeploying, because the Sheet runs that code directly.
- **API version:** Meta retires API versions after about two years. If Meta status starts showing a version error, update `META_API_VERSION` at the top of `Code.gs`.
- **Spam:** "Anyone" access means anyone who finds the URL can add rows. The script only accepts a name plus a phone or email, caps each value at 1,000 characters, and stops values from running as formulas.
- **Delivery confirmation:** browsers do not let the site see whether Google saved the row, so the site shows "Request received" once the request leaves the browser. Check the Sheet after your first test.
