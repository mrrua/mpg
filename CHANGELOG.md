# Changelog

Versions are `MAJOR.MINOR.PATCH`. The rules are in [AGENTS.md](AGENTS.md#releases).

## 0.9.0 (2027-01-02)

- **Search:** find any entry in a car's history by what was done, the shop or your notes, or show only fill-ups, service or other costs. The matches are counted and added up
- On a phone, a car's latest entries now come near the top of its page, with the rest one tap away
- **Money back:** tick a box on a cost to log a refund, rebate or discount. It lowers what the car costs. In an import, put a minus in front
- **Reminders:** when you log service or another cost, tick which reminders it takes care of. mpg still ticks them for you when the description has the same name, and now you can change that. **Done today** starts one over without logging anything
- **Exports can be imported again:** every entry comes back whole, including visits with several lines. Importing into the same car adds nothing twice. If a file has more than one car, mpg asks which to import
- Today's date is now your own. In the evening, mpg could already count it as tomorrow. It uses the time zone your phone or computer is set to, which is saved with your account
- In Reports, a From date later than the To date is swapped for you, and dates that don't exist are ignored
- If mpg is updated while you're filling in a form, it says so and offers to reload. What you typed for an entry, reminder or vehicle is still there afterward
- Visits over plain http are sent to the secure address, and your browser remembers to go there directly

## 0.8.3 (2027-01-01)

- The installed app takes up far less space on the server, so updates are less likely to run out of room. Nothing changes in how you use it

## 0.8.2 (2027-01-01)

- Login limits are now kept for each visitor's internet address. Everyone used to share one, so someone else's attempts could briefly stop you from logging in
- To do that, each new login is saved with the address it came from. Deleting your account deletes it too

## 0.8.1 (2027-01-01)

- Groundwork for fairer login limits. mpg now notes in its log which kinds of visitor address the host passes on, but never the addresses themselves. Nothing changes in how you use it

## 0.8.0 (2027-01-01)

- **Undo:** deleted entries, imports and vehicles can be brought back for 30 days. Tap **Undo** right after deleting, or open **Recently deleted** in Settings. Only a car's owner can bring the car back
- **Suggestions:** your usual stations are one tap away on a fill-up, and shops and descriptions you've used before are offered as you type. The last price paid is shown too
- Switching to another car or type of entry keeps what you typed
- Leaving a form with something typed in it asks first, including with the back button
- mpg asks before saving a date that hasn't happened yet, fuel economy or a fuel price that looks wrong, or a big jump in the odometer. If it's right, one more tap saves it
- One wrong odometer reading no longer throws off the rest. It's left out, and the car's page shows which one to fix. If you have a reading like that, some of your numbers will change
- On a shared car, an entry shows who logged it and who changed it last
- Deleting your account still deletes everything you own at once, including what's in Recently deleted

## 0.7.2 (2027-01-01)

- Your account is better protected against someone guessing its password. After ten wrong passwords in a row, each further try has to wait, up to 15 minutes
- A phone or computer you've logged in on before is counted separately, so someone else's wrong guesses don't keep you out there

## 0.7.1 (2027-01-01)

- You stay logged in for 60 days after you last used mpg. It used to log everyone out a week after logging in, however often they used it
- If you do have to log in again, you go back to the page you were opening, such as a new fill-up
- On a phone, the save button stays in view while you add or edit an entry or a reminder. If something needs checking, the message scrolls into view
- Imported entries have to be dated between 1900 and 2100, like the ones you type. A date far in the future could make Reports very slow

## 0.7.0 (2026-12-29)

- **Forgot your password?** You can now reset it with a link sent to your email
- New accounts confirm their email before logging in. If you signed up before this, you'll get a confirmation link the next time you log in

## 0.6.0 (2026-12-29)

- **Shared cars:** invite someone to a car with a link that works once, for 7 days. Everyone on it can log and edit entries, and you can see who logged what. Only the owner can edit, archive, delete or share the car
- **Worth knowing:** the garage and each car point out what changed, such as a drop in fuel economy, a higher cost per mile than last year, a long gap in fill-ups, or your cheapest regular station
- **Keep or replace:** compare the years ahead in your car with one you're considering, filled in from your own driving
- **Sale report:** a car's service history on one page, to print or save as a PDF. Costs and the plate are left off unless you choose to show them
- Deleting your account also deletes the cars you own for anyone you share them with. Cars others share with you stay with them

## 0.5.0 (2026-12-29)

- **Reminders:** add an oil change, registration or anything else that comes round, by distance, by months or both. mpg estimates the date from how much you've been driving
- Reminders find the last time in your history, and start over when you log an entry with that name
- The garage shows what's due soon or overdue on each car. **Log it** opens an entry with the details filled in
- Add a reminder to your calendar to get an alert that morning. mpg itself doesn't send notifications
- **Trip cost:** enter a distance to see what a drive costs in each of your cars, with there and back, your own fuel price, and a split between people. Open it from the garage

## 0.4.0 (2026-12-28)

- **Breaking:** CSV files now need the headings from the example file. Matching your own columns is gone, so copy older records into the example before importing. Files exported from mpg still work
- The import page has an example file to download, with sample entries in your units. Sample entries left in the file are skipped
- Units and date order are read from the file. You're only asked about dates that could be read two ways, like 3/4/2025
- A row whose category isn't one of yours is now marked as a problem. It used to be filed under Maintenance
- Row numbers in import problems match your spreadsheet, even with blank rows

## 0.3.4 (2026-12-28)

- The import preview warns you when an odometer reading doesn't fit the others, and marks the row
- It also warns you when fill-ups look to be missing, which would make MPG too high. After importing, it links to the fill-up where you can mark the gap

## 0.3.3 (2026-12-28)

- The app icon is now yellow on near-black, so it stays readable on phones set to dark icons. If mpg is already on your home screen, remove it and add it again to get the new icon

## 0.3.2 (2026-12-27)

- Saving an entry or vehicle now says so, and a full tank's fuel economy comes with it
- Settings and the home page show which version you're using, with a link to what's new
- Large cost figures shrink to fit. On tablets they could run into the car
- The fuel economy charts no longer make tiny differences look dramatic, and chart dates no longer repeat
- The running cost chart starts at your first cost, where it used to show earlier months as 0¢
- Two full tanks on the same day are averaged in the reports chart, which used to show only the last one
- When you log on a phone, the vehicle you're logging for scrolls into view
- Adding or editing a vehicle on a phone keeps the save button in reach
- The import and service drop-downs show their full text
- Clearer screens for missing pages, errors and reports with no costs chosen

## 0.3.1 (2026-12-27)

- The bars, report filters and chart pop-ups are tinted glass, and pick up the colors behind them
- Adding or editing an entry, editing a vehicle and importing fill the screen with that vehicle's paint, so it's clear which one you're working on
- The top bar stays in view on computers, and the save button stays in reach while you log on a phone
- The glass turns solid if your device is set to reduce transparency, where the browser supports it

## 0.3.0 (2026-12-27)

- A new look for the whole app, on phones and computers, in light and dark
- Give each vehicle a shape and a paint color. It's drawn that way in your garage, on its page and while you log. Vehicles you already have start as a blue sedan until you change them under "Edit vehicle"
- Log from almost anywhere: the + button opens a fill-up for the vehicle you used last, and switching vehicles is one tap
- See a tank's fuel economy, fuel cost per mile and distance while you type, before you save
- "Where each mile goes" splits cost per mile into fuel, insurance, tires and the rest
- The garage shows spending by month and your latest entries
- Vehicle pages chart fuel economy tank by tank and group history by month, with totals
- Costs per mile under a dollar read as cents, such as 28.6¢, in US, Canadian, Australian and New Zealand dollars
- The import preview fits phones without scrolling sideways
- A new app icon. If mpg is already on your home screen, you may need to add it again to see it

## 0.2.2 (2026-12-27)

- Fixed sign-up while email isn't set up: new accounts go straight to the garage instead of waiting for a confirmation email that never comes
- The password reset page says so when resets aren't available
- Once email is set up, confirmation is required, including for accounts made before then

## 0.2.1 (2026-12-27)

- Reports ask you to choose a cost or vehicle when none is picked, instead of showing $0.000
- On phones, report filters take less room and the vehicle comparison no longer scrolls sideways
- Forms fit very narrow phones, and small links are easier to tap
- Back links inside the garage, and a clearer mark on the current tab
- Buttons and links show when they're working
- Deleting starts on "Keep it", so a stray Enter doesn't delete anything
- "Try again" on the error page loads the page again

## 0.2.0 (2026-12-27)

- A home page that shows what mpg does, with a cost per mile example you can try
- Links to mpg show a preview image when shared

## 0.1.1 (2026-12-27)

- Fixed the container build, which stopped while installing the database library

## 0.1.0 (2026-12-27)

First version.

- Accounts with email confirmation and password reset
- A garage of vehicles, with fill-ups, service visits and other costs
- Reports on cost per mile, fuel economy and spending, filtered by date, vehicle and cost category
- CSV import with column matching, a preview and undo, plus CSV export
- Miles or kilometers, US gallons, UK gallons or liters, and a choice of currency
- Can be added to a phone's home screen
