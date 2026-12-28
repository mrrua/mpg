# Changelog

Versions are `MAJOR.MINOR.PATCH`. The rules are in [AGENTS.md](AGENTS.md#releases).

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
