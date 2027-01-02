# mpg

Track fill-ups, service and other car costs, and see what each mile costs. Works in any browser and can be added to a phone's home screen.

- **Garage:** as many vehicles as you like, each with its own history
- **Entries:** fill-ups, service visits with several lines, and other costs such as insurance
- **Reminders:** service and bills that come round by distance, by months or both, with the due date estimated from recent driving
- **Trip cost:** what a drive costs in each car, from its own fuel economy and the last price paid
- **Shared cars:** invite people with a one-time link; everyone can log, only the owner can change the car
- **Worth knowing:** points out fuel economy, costs and habits that changed, once there's enough history to tell
- **Keep or replace:** the years ahead with this car against one you're considering
- **Sale report:** a car's service history on one page, to print or save as a PDF
- **Reports:** cost per mile, fuel economy and spending, filtered by date, vehicle and cost category
- **Recently deleted:** entries, imports and vehicles can be brought back for 30 days
- **CSV:** import in the layout of a downloadable example file, with a preview and undo; export whatever the filters show, in the layout the import reads
- **Units:** miles or kilometers, US gallons, UK gallons or liters, and a choice of currency

## Run it locally

Needs Node 22 or later.

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no mail server set, confirmation and reset links print in the terminal. Data goes in `data/mpg.db`.

## Tests

```bash
npm test             # calculations, CSV reading and access rules
npm run test:e2e     # the whole app in Chrome, at desktop and phone sizes
npm run typecheck
```

## Deploy on Caravela

1. Create an app from this repository. The `Dockerfile` is used as is.
2. Under **Env**, set the values below.
3. Under **Settings → Advanced**, check the port is `3000` and set the page Caravela checks to `/api/health`.
4. Deploy. The database is created and updated on each start.

| Variable | Value |
|---|---|
| `BETTER_AUTH_SECRET` | A long random value: `openssl rand -base64 32`. Changing it logs everyone out. |
| `BETTER_AUTH_URL` | The app's full address, such as `https://mpg.example.com`, with no trailing slash |
| `BREVO_API_KEY` | A Brevo API key for sending email. An SMTP key won’t work here. |
| `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` | The sender. The address, or its domain, has to be verified in Brevo. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Another mail server, instead of Brevo. Port 465 uses TLS from the start; others upgrade to it. |
| `TRUSTED_PROXIES` | Not needed on Caravela. For other hosts, see `.env.example`. |

Login limits are kept for each visitor's address, which is saved with each login. On Caravela, mpg gets the address from Cloudflare by itself. If the log says it `could not determine a client IP`, visitors are sharing one limit and can hold each other up. Wrong passwords are also counted for each account, whatever address they come from.

Until email is set up, new accounts skip email confirmation and forgotten passwords can’t be reset. Once it is, confirmation is required, including for accounts made before then, so do it before inviting people. The log says at each start whether Brevo accepted the key.

Everything is in `/app/data`, which Caravela keeps across deploys and includes in its nightly backups. Recent changes can sit in `mpg.db-wal` for a while, so `mpg.db` copied by itself from a running app may miss them.

### Backups

The app writes complete copies to `/app/data/backups` while it runs:

- `daily-….db`, once a day, for the last 7 days
- `before-….db`, just before an update changes the tables. The last 3, for up to 30 days

They're on the same server, so keep a copy somewhere else too. They hold everyone's data, including accounts deleted since.

To go back to one: stop the app, delete `mpg.db`, `mpg.db-wal` and `mpg.db-shm` from `/app/data`, copy the backup there as `mpg.db`, and start the app. To go back to an earlier version of the app as well, use the `before-` copy made when you updated from it.

## How the numbers work

- **Cost per mile** is the chosen costs in a date range divided by the distance driven in it. Readings at the edges of the range are estimated between the nearest entries. Purchase and sale are off until you turn them on in Reports.
- **Fuel economy** runs from one full tank to the next. Partial fills count toward the next full one. Marking a missed fill-up skips that stretch.
- Distances are stored in metres, fuel in millilitres and money in thousandths, so switching units never loses anything.

## Where things are

| Path | What |
|---|---|
| `src/lib/metrics.ts` | Every calculation |
| `src/lib/access.ts` | Who can see which vehicle. Sharing would be added here |
| `src/lib/store.ts`, `src/lib/actions.ts` | Reading and changing data |
| `src/lib/csv.ts` | Reading spreadsheet rows |
| `src/lib/entry-check.ts` | What's questioned before an entry is saved |
| `scripts/backup.mjs` | Daily copies, and removing what was deleted over 30 days ago |
| `src/db/schema.ts` | Tables. After a change, run `npm run db:generate` |
