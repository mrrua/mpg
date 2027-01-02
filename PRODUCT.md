# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Everyday car owners with one to a few cars who want to know what those cars cost. They mostly log on a phone at the pump, and look at history and reports later, on a phone or a computer.

## Product Purpose

People log fill-ups, service and other car costs. mpg turns them into fuel economy and cost per mile for each car over time. It succeeds when logging is quick enough to keep up, so the numbers can be trusted.

## Positioning

Known for fast, simple logging: few fields and a quick entry at the pump. On a fill-up, any two of amount, price and total give the third. People also choose which costs count toward cost per mile.

## Operating Context

- Fill-ups are logged at the pump, often one-handed.
- Service and other costs are often logged later, from a receipt.
- Some people arrive with a spreadsheet of older records and import it as CSV.

## Capabilities and Constraints

- Accounts with email confirmation and password reset. Sign-up is open.
- A garage of vehicles. Each has fill-ups, service visits with several lines, and other costs.
- Reports on cost per mile, fuel economy and spending, filtered by date, vehicle and cost category. Filters live in the URL.
- Reminders by distance, months or both. The due date is estimated from recent driving, and an entry restarts the ones ticked on it, suggested by name. They can also be marked done without an entry. They show in the app and can be added to a calendar; mpg sends no messages.
- Trip cost for each car, from its average fuel economy, the last fuel price paid and its other costs per mile.
- CSV import in one set layout, given as an example file, with a preview and undo. CSV export, which imports again without losing or repeating entries.
- Each car's history can be searched and narrowed to one type of entry.
- Refunds and discounts are lines marked as money back, and lower the car's costs.
- Miles or kilometers, US gallons, UK gallons or liters, and a choice of currency without conversion.
- An installable web app that needs a connection to save. A failed save keeps what was typed.
- Purchase and sale are left out of cost per mile until turned on.
- Fuel economy needs two full tanks. Too little data is stated as such, never shown as zero.
- A car has one owner and can be shared by a one-time link that lasts 7 days. Everyone on it can work with entries and reminders; only the owner can edit, archive, delete or share the car.
- Deleted entries, imports and cars can be brought back for 30 days. Anyone on a car can bring back its entries; only the owner can bring back the car.
- Entries that look like a slip are questioned once, then saved if the person says they're right. An odometer reading that contradicts the others is left out of the numbers and pointed out.
- Notes on what changed: fuel economy, cost per mile against the year before, a long gap in fill-ups, the cheapest regular station. Nothing is said without enough history.
- Keep or replace compares this car with another over the years ahead. Resale values are always typed in, never guessed.
- A sale report prints a car's service history. Costs and plate are left off unless chosen; notes, fill-ups and other bills never appear.
- Gas and diesel only.
- Planned for later: reminder emails, electric charging, offline entry, receipt photos.
- Next.js, Tailwind and SQLite, in one container on Caravela.

## Brand Commitments

- The name is **mpg**, in lowercase.
- Wording is plain and short: everyday language, no marketing talk.
- Each vehicle's paint color and shape are its identity: they fill its card, page header and logging screen, and set its chart color where one is free. Everything around them stays neutral. Bars, menus and forms are tinted glass, like iOS: forms sit over a page filled with the paint. Records and charts stay on solid panels so they read easily. Lettering is Archivo, wide and heavy for the numbers that matter.

## Evidence on Hand

- The running app: https://mpg.usecaravela.app
- The figures on the home page are made up and labelled as examples.
- There are no testimonials, user counts, press or pricing. Don't invent any.

## Product Principles

1. Logging a fill-up comes first. Anything that slows it down needs a strong reason.
2. Ask for little, and work out the rest.
3. Never show a number the data can't support.
4. The person decides what counts as a cost.
5. Records are easy to bring in, correct and take out.
