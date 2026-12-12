# Website changes for the Google Sheet

These are the changes that connect the Cartonne website's quote forms to the Google Sheet. Only **one file** changes: `app.js`. `index.html` and `styles.css` stay as they are.

The quickest way is to upload the ready-made `app.js` from the branch `claude/wonderful-dirac-xybblu`, as described in [Uploading to Hostinger](#uploading-to-hostinger). Use the edits below if you prefer to change your own copy by hand, for example because you have edited `app.js` yourself.

## What the changes do

- Both quote forms (the contact section and the "Get a quote" drawer) send each request to the Google Sheet. The visitor stays on the page and sees "Request received".
- Each request also carries ad tracking details: landing page, referrer, UTM tags, Google click IDs (`gclid`, `gbraid`, `wbraid`) and Meta click IDs (`fbclid`, `fbc`, `fbp`). The Sheet uses these to report qualified leads to Google Ads and Meta.
- If no Sheet address is set yet, the forms keep working as before and open an email draft to hello@cartonne.in.
- If sending fails (for example, the visitor is offline), the visitor is asked to call or email instead.

## Edit 1 of 4: the Sheet address and ad tracking

In `app.js`, find this line near the top:

```js
  var root=document.documentElement,body=document.body;
```

Directly **below** it, add:

```js
  /* Paste the Google Apps Script web app URL here (see google-apps-script/README.md).
     While it is empty, the forms fall back to opening an email draft. */
  var SHEET_URL='';

  /* Ad attribution for the Sheet, Meta Conversions API and Google Ads conversion import: first-touch
     landing page, referrer and UTM tags, plus the latest Google (gclid/gbraid/wbraid) and Meta (fbclid) click ids. Kept in localStorage for 90 days, as Meta's own cookie is. */
  var ATTR_KEY='cartonne_attr',attr={};
  try{attr=JSON.parse(localStorage.getItem(ATTR_KEY)||'{}')||{}}catch(e){attr={}}
  (function(){
    var q=new URLSearchParams(location.search),now=Date.now(),fresh=!attr.ts||now-attr.ts>7776e6;
    if(fresh)attr={ts:now,landing:location.href,referrer:document.referrer};
    var utm=['utm_source','utm_medium','utm_campaign','utm_content','utm_term'];
    if(utm.some(function(k){return q.get(k)}))utm.forEach(function(k){attr[k]=q.get(k)||''});
    ['gclid','gbraid','wbraid'].forEach(function(k){if(q.get(k)){attr.gclid=attr.gbraid=attr.wbraid='';attr[k]=q.get(k);attr.click_ts=now}});
    var fbclid=q.get('fbclid');
    if(fbclid&&fbclid!==attr.fbclid){attr.fbclid=fbclid;attr.fbc='fb.1.'+now+'.'+fbclid;attr.ts=now}
    try{localStorage.setItem(ATTR_KEY,JSON.stringify(attr))}catch(e){}
  })();
  function cookie(n){var m=document.cookie.match('(?:^|; )'+n+'=([^;]*)');return m?decodeURIComponent(m[1]):''}
  function uid(){return (window.crypto&&crypto.randomUUID)?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2)}
```

## Edit 2 of 4: the note under the forms

Find this line:

```js
  /* forms */
```

Directly **below** it, add:

```js
  if(SHEET_URL)$$('.lead-form .form-sub').forEach(function(p){p.textContent='We reply within 4 working hours. Your details go straight to the Cartonne team.'});
```

This replaces the note "This form prepares an email…" once the Sheet is connected, so `index.html` needs no change.

## Edit 3 of 4: sending the form

In the form's submit handler, find these lines:

```js
      btn.setAttribute('aria-busy','true');lbl.textContent='Sending';
      btn.removeAttribute('aria-busy');lbl.textContent='Get my quote';
      var lines=Array.from(data.entries()).map(function(pair){return pair[0]+': '+pair[1]});
      var mail='mailto:hello@cartonne.in?subject='+encodeURIComponent('Custom packaging quote')+'&body='+encodeURIComponent(lines.join('\n'));
      window.location.href=mail;
      $('.success-msg',card).textContent='Your email app has been opened with your details. Send the email to request a quote, or call +91 98105 12657.';
      card.classList.add('form-done');
```

**Replace** all seven lines with:

```js
      function done(title,msg){$('.success h3',card).textContent=title;$('.success-msg',card).textContent=msg;card.classList.add('form-done');}
      function viaEmail(){
        var lines=Array.from(data.entries()).map(function(pair){return pair[0]+': '+pair[1]});
        window.location.href='mailto:hello@cartonne.in?subject='+encodeURIComponent('Custom packaging quote')+'&body='+encodeURIComponent(lines.join('\n'));
        done('Request prepared','Your email app has been opened with your details. Send the email to request a quote, or call +91 98105 12657.');
      }
      if(!SHEET_URL){viaEmail();return}
      if(btn.getAttribute('aria-busy')==='true')return;
      var body=new URLSearchParams(data);
      body.append('form',form.closest('#drawer')?'Quote drawer':'Contact section');
      body.append('page',location.href);
      ['landing','referrer','utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','gbraid','wbraid','fbclid'].forEach(function(k){body.append(k,attr[k]||'')});
      body.append('fbc',cookie('_fbc')||attr.fbc||'');
      body.append('fbp',cookie('_fbp'));
      body.append('user_agent',navigator.userAgent);
      body.append('event_id',uid());
      btn.setAttribute('aria-busy','true');lbl.textContent='Sending';
      /* Apps Script answers without CORS headers, so the response is opaque: a network error is the only failure we can see. */
      fetch(SHEET_URL,{method:'POST',mode:'no-cors',body:body}).then(function(){
        done('Request received','Thanks. We have your details and reply within 4 working hours. For anything urgent, call +91 98105 12657.');
      }).catch(function(){
        done('Not sent','We could not send your details just now. Call +91 98105 12657 or email hello@cartonne.in and we will help right away.');
      }).then(function(){btn.removeAttribute('aria-busy');lbl.textContent='Get my quote';});
```

Keep the line just above (`var btn=$('.submit',form),lbl=$('.label',btn),data=new FormData(form);`) as it is.

## Edit 4 of 4: paste your Sheet's address

After you deploy the Apps Script (steps in `README.md` in this folder), copy its web app URL. It ends in `/exec`. Put it between the quotes from Edit 1:

```js
  var SHEET_URL='https://script.google.com/macros/s/AKfy.../exec';
```

## Uploading to Hostinger

1. Get the finished `app.js`: download it from https://github.com/nemo-cfc/cartonne/blob/claude/wonderful-dirac-xybblu/app.js with the download button, or use your copy with the four edits.
2. Make sure Edit 4 is done: `SHEET_URL` holds your `/exec` address.
3. In Hostinger **hPanel**, open **Websites > Manage > File Manager** and go to `public_html`.
4. Download a backup of the current `app.js` (right-click > Download), then upload the new one in its place.
5. If the site uses Hostinger's cache or CDN, clear it (**Performance > Cache Manager** or **CDN > Purge cache** in hPanel).
6. Open the site in a private window and send a test request. Within a few seconds it should appear in the Sheet, and the email should reach hello@cartonne.in.

To undo, upload the backup `app.js` again.

## Email notification for each lead

Yes. The Google Sheet script emails every new lead to **hello@cartonne.in** as soon as it arrives, so it lands in your Hostinger webmail. The website code needs no change for this: it is in the Apps Script (`Code.gs`), and it is on by default:

```js
const NOTIFY_EMAIL = 'hello@cartonne.in';
```

- **What arrives:** the subject reads "New quote request: Name (Format, Quantity)". The email lists the name, phone, email, format, quantity, source and Lead ID, with a link to the Sheet. It covers instant-form leads from Zapier or Make too.
- **Replying:** pressing Reply in webmail answers the customer directly, when they gave an email.
- **Sender:** emails come from the Google account that owns the script, with "Cartonne website" as the sender name. Apps Script cannot send through Hostinger's mail server, so the sender cannot be hello@cartonne.in itself.
- **First email:** check the Spam folder in Hostinger webmail. Mark the email as not spam, or add the Google account's address to your contacts, so later ones arrive in the inbox.
- **More people:** separate addresses with commas: `'hello@cartonne.in, sales@cartonne.in'`.
- **Daily limit:** about 100 emails a day from a free Gmail account, and 1,500 from Google Workspace. That is plenty for a quote form. If the limit is reached, leads are still saved in the Sheet; only the email is skipped.
- **Permission:** after pasting the new `Code.gs`, run `setup` once more. Google then asks for permission to send email. Then go to **Deploy > Manage deployments**, edit the deployment, and choose **New version**, so the live web app uses the new code.
