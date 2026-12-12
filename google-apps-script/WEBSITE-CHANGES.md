# Website code changes for the Google Sheet

All changes are in `app.js`.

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

## Edit 4 of 4: paste your Sheet's address

Put your Apps Script web app URL (it ends in `/exec`) between the quotes from Edit 1:

```js
  var SHEET_URL='https://script.google.com/macros/s/AKfy.../exec';
```
