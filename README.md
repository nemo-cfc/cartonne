# Cartonne website

Static website based on the supplied Cartonne HTML design. Serve this repository with any static HTTP server; no build step or API key is required. Relative asset paths support both root domains and GitHub Pages project paths.

- `index.html`: page content and metadata.
- `styles.css`: supplied design and final responsive overrides.
- `app.js`: mobile navigation, quote drawer, forms, carousel, gallery filters, swipe indicators and animations.
- `assets/`: local imagery and brand files.

## Quote requests

Both forms validate required details. When `SHEET_URL` near the top of `app.js` holds a Google Apps Script web app URL, each request is saved as a row in a Google Sheet. The request includes UTM tags and Google and Meta click IDs, so that qualified leads can be reported back to Google Ads and Meta. While `SHEET_URL` is empty, the forms open an email draft addressed to hello@cartonne.in instead. Setup steps, the script and a sample sheet are in `google-apps-script/`.

## Validation

Six DOM interaction checks passed: link/image resolution, mobile menu and Escape handling, product quote prefill/dismissal, gallery filtering, form/phone validation, carousel/spec synchronization. JavaScript syntax and local asset/anchor checks passed. The equivalent React/Vite delivery also passed its production build and TypeScript checks.

Phone/tablet/desktop CSS includes touch controls, wrapping, safe-area spacing, keyboard focus handling and reduced-motion support. Visual device checks remain outstanding because the preview browser could not connect to the local server.

Fonts and icon fonts load from Google Fonts and jsDelivr. Page images are local. Existing legal copy remains a placeholder and should be reviewed before launch. Existing stock imagery, testimonials and business claims are retained from the supplied content.
