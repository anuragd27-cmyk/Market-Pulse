# India Market Pulse

A free, public website that explains the Indian stock market every weekday: which Nifty 500 stocks were under the most buying and selling pressure, and **why**, along with index moves, FII/DII flows, F&O positioning and global cues.

Live site: https://anuragd27-cmyk.github.io/Market-Pulse/

## How it works
- `index.html`, `style.css`, `shim.js`, `app.js` – the page (static, no build step). Charts use d3 from cdnjs.
- `data.json` – the day's data. A Claude scheduled task researches the close every weekday at 7 PM IST (NSE bhavcopy plus linked news sources) and commits a new `data.json`. GitHub Pages republishes the site automatically.

## data.json
One object with these keys, each an array of rows: `summary`, `indices`, `sectors`, `drivers`, `buying`, `selling`, `flows`, `fno`, `participants`, `buildup`, `global_cues`.

Educational analysis only. Not investment advice.
