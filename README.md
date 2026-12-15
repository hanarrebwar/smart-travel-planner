# Smart Travel Planning and Expense Optimization System

Final Year Project 2 (FYP2) implementation of the system designed in FYP1.

* **Front end:** HTML5, CSS3, plain JavaScript (responsive, English / Arabic / Sorani Kurdish)
* **Back end:** Node.js + Express, RESTful JSON API, MVC with DAO modules (as in the SDD package diagram)
* **Database:** MySQL 8 (6 tables from the FYP1 data dictionary)
* **Maps:** Leaflet.js + OpenStreetMap (free), detailed routes from the free OSRM service
* **Email:** Nodemailer over SMTP (test mailbox while building, Gmail App Password at the end)
* **AI:** internal rule-based engine with a starter dataset of typical travel costs in IQD (no paid or external AI service)
* **Security:** bcrypt password hashing (cost 10), JWT session in an httpOnly cookie, prepared SQL statements, HTTPS on the host

Currency: Iraqi Dinar (IQD) only.

---

## Run it on your own computer (Windows)

You only need to do steps 1 to 3 once.

1. **Install Node.js.** Download the "LTS" version from <https://nodejs.org> and install it with the default options.
2. **Install MySQL.** Download "MySQL Installer for Windows" from <https://dev.mysql.com/downloads/installer/>, choose **Server only**, and remember the root password you choose.
3. **Get the code.** On the GitHub page of this project click **Code → Download ZIP**, then unzip it (for example to `Documents\smart-travel-planner`).
4. **Create the settings file.** In the project folder, copy `.env.example` and rename the copy to `.env`. Open `.env` with Notepad and set `DB_PASSWORD=` to your MySQL root password. Save.
5. **Open a terminal in the folder.** In File Explorer open the project folder, click the address bar, type `cmd` and press Enter.
6. **Install and start:**
   ```
   npm install
   npm run db:seed
   npm start
   ```
   `db:seed` creates the tables and adds demo data. Then open <http://localhost:3000> in your browser.

To stop the website press `Ctrl + C` in the terminal. Next time you only need `npm start`.

### Accounts for testing

| Role | Email | Password |
|------|-------|----------|
| Administrator | admin@travel.local | Admin@12345 |
| Traveller | hanar@email.com | Travel@2025 |
| Traveller (Kurdish interface) | ali@email.com | Travel@2025 |

Change the admin password (`ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env`) before the site is public.

### Emails while testing

While `SMTP_USER` and `SMTP_PASS` are empty in `.env`, no real email is sent. Every email (budget alerts, trip and activity reminders, password reset) is saved in the **Admin Panel → Email log (test mailbox)** so it can be checked and shown in screenshots. To send real emails later, put a Gmail address in `SMTP_USER` and a Gmail **App Password** in `SMTP_PASS` (never your normal Gmail password).

### Automated tests

`npm test` runs automated black-box tests that follow the STD test cases (Appendix D) against a separate `smart_travel_test` database.

---

## Put it online for free (Vercel + TiDB Cloud, no bank card)

* **Database:** a free TiDB Cloud Starter cluster (MySQL-compatible). Set `DB_PORT=4000` and `DB_SSL=true`.
* **Website:** a free Vercel Hobby project imported from this GitHub repository. `vercel.json` makes Vercel serve `public/` as static pages and run the API (`api/index.js`) as one serverless function. On the first request the tables, the admin account and (with `SEED_DEMO=true`) the demo data are created automatically.
* **Environment variables in Vercel:** `NODE_ENV=production`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL`, `SEED_DEMO`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `JWT_SECRET`, `CRON_SECRET`, `APP_URL`.
* **Scheduler:** budget alerts are sent straight away when an expense is saved. Trip and activity reminders run from `/api/cron/run`: Vercel calls it once a day (free plan limit), and a free service such as cron-job.org can call `https://<your-site>/api/cron/run?key=<CRON_SECRET>` every 10 minutes.

---

## Put it online for free (Netlify + TiDB Cloud, no bank card)

* **Database:** the same free TiDB Cloud Starter cluster as above (`DB_PORT=4000`, `DB_SSL=true`). Choose the AWS N. Virginia (us-east-1) region, close to Netlify's functions.
* **Website:** a free Netlify site imported from this GitHub repository. `netlify.toml` makes Netlify serve `public/` as static pages and run the API (`netlify/functions/api.js`, Express wrapped with serverless-http) as one function. On the first request the tables, the admin account and (with `SEED_DEMO=true`) the demo data are created automatically.
* **Environment variables in Netlify:** the same list as for Vercel above.
* **Scheduler:** `netlify/functions/daily-reminders.js` is a free Netlify Scheduled Function that runs the reminders once a day. cron-job.org can still call `https://<your-site>/api/cron/run?key=<CRON_SECRET>` more often.

---

## How the main parts map to the FYP1 design

| FYP1 module / use case | Where it is |
|---|---|
| Authentication UC001, UC002 (+ Forgot password) | `server/controllers/authController.js`, `public/login.html`, `register.html`, `forgot-password.html` |
| Trip Management UC003–UC005 | `tripController.js`, `trips.html`, `trip-form.html`, `trip.html` |
| Map UC006 | `mapController.js`, `map.html` |
| Itinerary UC007–UC009 (+ move up / down) | `itineraryController.js`, `itinerary.html` |
| Expense & Budget UC010–UC012 | `expenseController.js`, `expenses.html`, `budget.html` |
| Profile UC013 | `profileController.js`, `profile.html` |
| Notifications UC014 | `notificationController.js`, `services/notificationScheduler.js`, `notifications.html` |
| AI Recommendations UC015 | `services/aiRecommendationEngine.js`, `ai.html` |
| Admin UC016 | `adminController.js`, `admin.html` |
| DAO layer | `server/dao/*.js` |
| Database | `database/schema.sql` |

### Rule-based AI engine

Rules 1–3 are exactly the rules in SRS UC015:

1. Budget used > 80% → cost-saving suggestion
2. Gap of more than 2 hours between activities on a day → scheduling suggestion
3. Remaining budget > 20% → suggest more activities (with a place from the dataset)

Added rules that use the starter cost dataset (`server/data/travel-costs.json`, generated by `server/data/build-dataset.js`):

4. Another month is at least 15% cheaper for return flights → cost-saving suggestion
5. Estimated total trip cost is above the budget → cost-saving suggestion with a cheaper estimate
6. Activities of one day can be visited in a shorter order → route-efficiency suggestion
7. More than 40% of spending is transport and the city has bus / metro → cost-saving suggestion

The **smart trip plan** gives a day-by-day schedule: outbound and return flights (prices change by month and direction), airport transfers, transport between activities (walk / bus / metro / taxi with distance, time and cost), suggested free-day attractions, meals and hotel nights, with a standard and a saver total.

The dataset covers 17 countries and 26 cities (Iraq, Turkey, UAE, Jordan, Lebanon, Egypt, Iran, Georgia, Azerbaijan, Qatar, Saudi Arabia, UK, France, Germany, Italy, Malaysia, Thailand) with departures from Erbil, Sulaymaniyah, Baghdad, Basra, Najaf and Duhok. Prices are typical estimates, not live prices.

### Additions to the FYP1 database (nothing removed or renamed from the six tables)

| Table | Added column | Why |
|---|---|---|
| users | `reset_token_hash`, `reset_token_expires` | "Forgot your password" on the login screen |
| users | `preferred_language` | Interface and emails in English, Arabic or Sorani |
| trips | `alert_threshold` | Budget alert at a percentage the traveller chooses (default 100%) |
| trips | `origin_city` | Departure city for flight cost estimates |
| trips | `budget_alert_sent`, `trip_reminder_sent` | The scheduler does not send the same email twice |
| itinerary_items | `sort_order` | Move up / move down reordering |
| itinerary_items | `latitude`, `longitude` | Map markers for the location text |
| itinerary_items | `reminder_sent` | Activity reminder sent once |
| email_log (new table) | all columns | Test mailbox for emails before real sending is set up (cloud hosts do not keep files) |

`ai_suggestions.suggestion_type` accepts the values from both Table 4.8 (`route_efficiency`) and Table C.9 (`activity`, `general`).
