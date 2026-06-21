# Delete-flow regression notes (iteration 3)

Manual Playwright reproduction is documented in
`/app/test_reports/iteration_3.json`. Key technique to verify on web preview:

```js
// inject after each route mount to capture the web-only confirm
window.__cLog = [];
window.__cRet = true;            // toggle false to simulate cancel
window.confirm = (m) => { window.__cLog.push(String(m)); return window.__cRet; };
window.alert   = (m) => { /* notify() goes here */ };
```

Then `await page.click('[data-testid="delete-product-button"]', force=True)`
and assert `window.__cLog.length === 1`.

NOTE: Metro hot-bundle may serve stale chunks; run
`sudo supervisorctl restart expo` (then wait ~6 s) before re-verifying after
edits to `src/utils/dialog.ts`, `app/product/[id].tsx`, or `app/categories.tsx`.
