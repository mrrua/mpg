import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const { version } = JSON.parse(fs.readFileSync("package.json", "utf8"));
const mailFile = path.join(process.env.E2E_DATA!, "mail.jsonl");
async function mailLink(to: string, subject: RegExp): Promise<string> {
  let link = "";
  await expect.poll(() => {
    const mail = (fs.existsSync(mailFile) ? fs.readFileSync(mailFile, "utf8") : "").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    return (link = mail.filter((m) => m.to === to && subject.test(m.subject)).at(-1)?.text.match(/https?:\S+/)?.[0] ?? "");
  }).not.toBe("");
  return link;
}

async function fillUp(page: Page, date: string, odometer: string, amount: string, price: string, tank?: string) {
  await page.getByRole("link", { name: "Add fill-up" }).click();
  // On a phone it's there from the start, without scrolling.
  if (page.viewportSize()!.width < 640) await expect(page.getByRole("button", { name: "Save fill-up" })).toBeInViewport({ ratio: 1 });
  await page.getByLabel("Date").fill(date);
  await page.getByLabel("Odometer").fill(odometer);
  await page.getByLabel("Amount").fill(amount);
  await page.getByLabel("Price/gal").fill(price);
  if (tank) await expect(page.getByRole("complementary")).toContainText(tank);
  await page.getByRole("button", { name: "Save fill-up" }).click();
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
  await expect(page.getByTestId("saved")).toHaveText(tank ? `Fill-up saved: ${tank} MPG` : /^Fill-up saved/);
}

test("account, garage, entries, reports, import and undo", async ({ page, browser }, info) => {
  const email = `${info.project.name}@example.com`;
  const first = "first-test-password";
  const second = "second-test-password";

  await test.step("sign up needs a confirmed email", async () => {
    await page.goto("/garage");
    await expect(page).toHaveURL(/login/);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Know what each mile costs");
    await expect(page.getByRole("status")).toHaveText("28.6¢");
    await page.getByLabel("Insurance").uncheck();
    await expect(page.getByRole("status")).toHaveText("17.1¢");
    await page.getByRole("link", { name: "Create an account" }).first().click();
    await page.getByLabel("Name").fill("Test Driver");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(first);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await page.goto("/garage");
    await expect(page).toHaveURL(/login/);
    await page.goto(await mailLink(email, /Confirm/));
    await expect(page.getByRole("heading", { name: "Your garage is empty" })).toBeVisible();
  });

  await test.step("add a vehicle", async () => {
    await page.getByRole("link", { name: "Add a vehicle" }).click();
    await expect(page.getByLabel("On this date")).not.toHaveValue("");
    await page.getByLabel("Name").fill("Wagon");
    await page.getByRole("radio", { name: "Station wagon" }).check();
    await page.getByRole("radio", { name: "Green" }).check();
    await page.getByLabel("Year").fill("2019");
    await page.getByLabel("Make").fill("Subaru");
    await page.getByLabel("Model").fill("Outback");
    await page.getByLabel("Starting odometer").fill("50,000");
    await page.getByLabel("On this date").fill("2026-01-01");
    await page.getByRole("button", { name: "Add vehicle" }).click();
    await expect(page.getByRole("heading", { name: "Wagon" })).toBeVisible();
  });

  await test.step("log three fill-ups and a service", async () => {
    await fillUp(page, "2026-01-10", "50,300", "10", "3.00");
    await fillUp(page, "2026-02-10", "50,600", "10", "3.20");
    await fillUp(page, "2026-03-10", "51,000", "12.5", "3.04", "32.0");
    await page.getByRole("link", { name: "Add service" }).click();
    await page.getByLabel("Date").fill("2026-02-20");
    await page.getByLabel("Description").fill("Oil change");
    await page.getByLabel("Cost").fill("60");
    await page.getByRole("button", { name: "Add another line" }).click();
    await page.getByLabel("Description").nth(1).fill("Two tires");
    await page.getByLabel("Category").nth(1).selectOption("Tires");
    await page.getByLabel("Cost").nth(1).fill("240");
    await page.getByRole("button", { name: "Save service" }).click();
    // 30 + 32 + 38 fuel, 300 service: $400 over 1,000 miles. Last tank 400 mi on 12.5 gal.
    await expect(page.getByTestId("cost-per")).toHaveText("40.0¢");
    await expect(page.getByText("32.0 MPG", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("31.1 MPG")).toBeVisible();
  });

  await test.step("a reading that doesn't fit asks first", async () => {
    await page.getByRole("link", { name: "Add fill-up" }).click();
    await page.getByLabel("Date").fill("2026-03-20");
    await page.getByLabel("Odometer").fill("5110");
    await page.getByLabel("Amount").fill("10");
    await page.getByLabel("Total").fill("30");
    await expect(page.getByLabel("Price/gal")).toHaveValue("3.000");
    await page.getByRole("button", { name: "Save fill-up" }).click();
    await expect(page.getByText(/doesn’t fit with 51,000 mi/)).toBeVisible();
    await expect(page.getByRole("button", { name: "It’s right, save it" })).toBeInViewport({ ratio: 1 });
    page.once("dialog", (d) => d.accept());
    await page.getByRole("link", { name: "Cancel" }).click();
    await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
  });

  await test.step("slips are questioned, typing is kept, and leaving asks first", async () => {
    const car = page.url();
    await page.getByRole("link", { name: "Add fill-up" }).click();
    await expect(page.getByText("Last time it was $3.04/gal.")).toBeVisible();
    await page.getByLabel("Date").fill("2062-03-20");
    await page.getByLabel("Odometer").fill("52,900");
    await page.getByLabel("Amount").fill("10");
    await page.getByLabel("Total").fill("30");
    await page.getByLabel("Station").fill("Costco");
    await page.getByLabel("Notes").fill("Windy");
    await page.getByRole("button", { name: "Save fill-up" }).click();
    await expect(page.getByText("Mar 20, 2062 hasn’t happened yet.")).toBeVisible();
    await expect(page.getByText(/1,900 mi on 10 gal is 190\.0 MPG/)).toBeVisible();

    const types = page.getByRole("navigation", { name: "Entry type" });
    await types.getByRole("link", { name: "Service" }).click();
    await expect(page.getByLabel("Shop")).toHaveValue("Costco");
    await expect(page.getByLabel("Odometer")).toHaveValue("52,900");
    await page.getByLabel("Description").fill("Wipers");
    await types.getByRole("link", { name: "Fill-up" }).click();
    await expect(page.getByLabel("Amount")).toHaveValue("10");
    await expect(page.getByLabel("Price/gal")).toHaveValue("3.000");
    await expect(page.getByLabel("Notes")).toHaveValue("Windy");

    // The back button asks. Staying keeps everything; leaving goes back past the form once.
    let asked = 0;
    page.once("dialog", (d) => { asked++; return d.dismiss(); });
    await page.evaluate(() => window.history.back());
    await expect.poll(() => asked).toBe(1);
    await expect(page.getByLabel("Station")).toHaveValue("Costco");
    await expect(page.getByLabel("Odometer")).toHaveValue("52,900");
    page.once("dialog", (d) => { asked++; return d.accept(); });
    await page.evaluate(() => window.history.back());
    await expect(page).toHaveURL(car);
    expect(asked).toBe(2);

    // Untouched, it doesn't ask, and nothing from before is left in it.
    await page.getByRole("link", { name: "Add fill-up" }).click();
    await expect(page.getByLabel("Station")).toHaveValue("");
    await page.getByRole("link", { name: "Cancel" }).click();
    await expect(page).toHaveURL(car);
  });

  await test.step("filters change the cost per mile", async () => {
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Reports" }).click();
    await expect(page.getByTestId("report-cost")).toHaveText("40.0¢");
    await page.getByText(/^Costs:/).click();
    await page.getByLabel("Tires").uncheck();
    await expect(page.getByTestId("report-cost")).toHaveText("16.0¢");
    await page.getByLabel("Maintenance").uncheck();
    await expect(page.getByTestId("report-cost")).toHaveText("10.0¢");
    await page.reload();
    await expect(page.getByTestId("report-cost")).toHaveText("10.0¢");
    const csv = await page.request.get("/api/export" + new URL(page.url()).search);
    expect((await csv.text()).trim().split("\n")).toHaveLength(4);
  });

  await test.step("a reminder counts from the history, shows in the garage, and starts an entry", async () => {
    await page.goto("/garage");
    await page.getByRole("link", { name: "Wagon", exact: true }).click();
    await page.getByRole("link", { name: "Add a reminder" }).click();
    await page.getByRole("button", { name: "Oil change" }).click();
    await expect(page.getByText("Feb 20, 2026, from your history.")).toBeVisible();
    await page.getByRole("button", { name: "Add reminder" }).click();
    await expect(page.getByText("Enter a distance, a number of months, or both.")).toBeVisible();
    await page.getByLabel("Every (mi)").fill("5,000");
    await page.getByRole("button", { name: "Add reminder" }).click();
    // Between 50,600 on Feb 10 and 51,000 on Mar 10. The last reading is too old to guess a date from.
    await expect(page.getByText("Due at 55,743 mi")).toBeVisible();
    await page.getByRole("link", { name: "Edit Oil change" }).click();
    await page.getByLabel("Every (months)").fill("1");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Was due Mar 20, 2026")).toBeVisible();
    await page.goto("/garage");
    await expect(page.getByText("Oil change. Was due Mar 20, 2026")).toBeVisible();
    await page.getByRole("link", { name: "Wagon", exact: true }).click();
    await page.getByRole("link", { name: "Log Oil change" }).click();
    await expect(page.getByLabel("Description")).toHaveValue("Oil change");
    await page.getByLabel("Cost").fill("0");
    await page.getByRole("button", { name: "Save service" }).click();
    await expect(page.getByRole("link", { name: "Add Oil change to calendar" })).toBeVisible();
    const ics = await page.request.get((await page.getByRole("link", { name: "Add Oil change to calendar" }).getAttribute("href"))!);
    expect(await ics.text()).toContain("SUMMARY:Oil change: Wagon");
    // Deleting that entry puts the reminder back where it was, and undoing that restarts it.
    await page.getByRole("link", { name: /^Oil change.*\$0\.00/ }).click();
    await page.getByRole("button", { name: "Delete entry" }).click();
    await page.getByRole("button", { name: "Delete it" }).click();
    await expect(page.getByText("Was due Mar 20, 2026")).toBeVisible();
    await page.getByTestId("saved").getByRole("button", { name: "Undo" }).click();
    await expect(page.getByTestId("saved")).toHaveText("Brought back");
    await expect(page.getByText("Was due Mar 20, 2026")).toBeHidden();
    await page.getByRole("link", { name: /^Oil change.*\$0\.00/ }).click();
    await page.getByRole("button", { name: "Delete entry" }).click();
    await page.getByRole("button", { name: "Delete it" }).click();
    await expect(page.getByText("Was due Mar 20, 2026")).toBeVisible();
    await page.getByRole("link", { name: "Edit Oil change" }).click();
    await page.getByRole("button", { name: "Delete reminder" }).click();
    await page.getByRole("button", { name: "Delete it" }).click();
    await expect(page.getByRole("heading", { name: "Reminders" })).toBeVisible();
    await expect(page.getByText("Was due Mar 20, 2026")).toBeHidden();
  });

  await test.step("trip cost", async () => {
    await page.goto("/garage");
    await page.getByRole("link", { name: "Trip cost" }).click();
    // 700 miles on 22.5 gallons, at the last $3.04.
    await expect(page.getByTestId("trip")).toContainText("$9.77");
    await page.getByLabel("There and back").check();
    await page.getByLabel("People sharing").fill("2");
    await page.getByLabel("Price/gal").fill("3.50");
    await expect(page.getByTestId("trip")).toContainText("$22.50in fuel, $11.25 each");
  });

  await test.step("notes, keep or replace, and the sale report", async () => {
    await page.goto("/garage");
    await page.getByRole("link", { name: "Wagon", exact: true }).click();
    await page.getByRole("link", { name: /^Keep or replace/ }).click();
    for (const [i, now, later, mpg] of [[0, "10000", "5000", "31.1"], [1, "30,000", "15000", "50"]] as const) {
      await page.getByLabel(i ? "Price (USD)" : "Worth today").fill(now);
      await page.getByLabel("Worth after").nth(i).fill(later);
      await page.getByLabel("MPG").nth(i).fill(mpg);
      await page.getByLabel("Other costs a year").nth(i).fill("1000");
    }
    await page.getByLabel("Driven a year").fill("12,000");
    await page.getByLabel(/^Fuel price/).fill("3.11");
    // Keep: 5,000 lost + 6,000 fuel + 5,000 other. New: 15,000 + 3,732 + 5,000.
    await expect(page.getByRole("status").filter({ hasText: "Keeping Wagon" })).toHaveText("Keeping Wagon costs $7,732 less over 5 years.");
    await expect(page.getByTestId("keep")).toContainText("26.7¢");
    await page.getByRole("link", { name: "Wagon" }).click();
    await page.getByRole("link", { name: /^Sale report/ }).click();
    const report = page.getByRole("article", { name: "Report" });
    await expect(report.getByText(/Two tires/).filter({ visible: true }).first()).toBeVisible();
    await expect(report).not.toContainText("$");
    await page.getByLabel("Show what the work cost").check();
    await expect(report).toContainText("$300.00");
    await page.getByLabel("About the car").fill("One owner");
    await page.emulateMedia({ media: "print" });
    await expect(report).toContainText("One owner");
    await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
    await expect(report.getByRole("table")).toBeVisible();
    await page.emulateMedia({ media: null });
  });

  await test.step("share the car with someone who has no account yet", async () => {
    await page.getByRole("link", { name: "Wagon" }).click();
    await page.getByRole("link", { name: /^Share it/ }).click();
    await page.getByRole("button", { name: "Make an invite link" }).click();
    const link = await page.getByLabel("Invite link").inputValue();
    const guest = await browser.newContext({ baseURL: new URL(link).origin });
    const other = await guest.newPage();
    const theirs = `guest-${info.project.name}@example.com`;
    await other.goto(link);
    await expect(other.getByRole("heading", { name: "Test Driver wants to share a car with you" })).toBeVisible();
    await other.getByRole("link", { name: "Create an account to join" }).click();
    await other.getByLabel("Name").fill("Sam Guest");
    await other.getByLabel("Email").fill(theirs);
    await other.getByLabel("Password").fill(first);
    await other.getByRole("button", { name: "Create account" }).click();
    await expect(other.getByText("open the invite")).toBeVisible();
    await other.goto(await mailLink(theirs, /Confirm/));
    await other.getByRole("button", { name: "Add Wagon to my garage" }).click();
    await expect(other.getByText("Shared with Test Driver")).toBeVisible();
    await expect(other.getByRole("link", { name: "Edit vehicle" })).toBeHidden();
    await other.goto(`${other.url()}/edit`);
    await expect(other.getByRole("heading", { name: "That page isn’t here" })).toBeVisible();
    await other.goto("/garage");
    await other.getByRole("link", { name: "Wagon", exact: true }).click();
    await other.getByRole("link", { name: "Add other cost" }).click();
    await other.getByLabel("Description").fill("Car wash");
    await other.getByLabel("Cost").fill("0");
    await other.getByRole("button", { name: "Save cost" }).click();
    await expect(other.getByRole("link", { name: /Car wash/ })).toBeVisible();
    await other.goto(link);
    await expect(other.getByRole("heading", { name: "This link doesn’t work any more" })).toBeVisible();

    // The owner sees who logged it, then takes them off the car.
    await page.goto("/garage");
    await page.getByRole("link", { name: "Wagon", exact: true }).click();
    await expect(page.getByRole("link", { name: /Car wash.*by Sam Guest/ })).toBeVisible();
    await page.getByRole("link", { name: /Car wash/ }).click();
    await page.getByRole("button", { name: "Delete entry" }).click();
    await page.getByRole("button", { name: "Delete it" }).click();
    await page.getByRole("link", { name: /^Share it/ }).click();
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await page.getByRole("button", { name: "Remove Sam Guest" }).click();
    await expect(page.getByText("Sam Guest", { exact: true })).toBeHidden();
    await other.goto("/garage");
    await expect(other.getByRole("heading", { name: "Your garage is empty" })).toBeVisible();
    await guest.close();
  });

  await test.step("import a CSV, then undo it", async () => {
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Garage" }).click();
    await page.getByRole("link", { name: "Wagon", exact: true }).click();
    await page.getByRole("link", { name: "Import a CSV" }).click();
    const example = await page.request.get((await page.getByRole("link", { name: "Download example file" }).getAttribute("href"))!);
    expect(example.headers()["content-disposition"]).toContain("mpg-example.csv");
    const sample = await example.text();
    const choose = (name: string, text: string) => page.getByLabel("CSV file").setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
    await choose("mpg-example.csv", sample);
    await expect(page.getByText("This file only has the example entries.")).toBeVisible();
    await choose("other.csv", "When,Miles\n2020-01-01,5\n");
    await expect(page.getByText(/This file has no “Date”/)).toBeVisible();
    // Example rows left above a real one, with dates that could be read either way.
    await choose("mine.csv", `${sample.trim()}\n3/4/2025,49000,Fuel,,10,30,yes\n`);
    await expect(page.getByText("5 example entries were left out.")).toBeVisible();
    await expect(page.getByText("1 ready")).toBeVisible();
    await expect(page.getByText(/Mar 4, 2025/).filter({ visible: true }).first()).toBeVisible();
    await page.getByLabel("Dates in this file are").selectOption("Day/month/year");
    await expect(page.getByText(/Apr 3, 2025/).filter({ visible: true }).first()).toBeVisible();
    // Problems are numbered as they are in the spreadsheet, counting blank rows and example rows.
    await choose("gap.csv", `${sample.trim()}\n\n3/14/2025,49000,Wax,,,30,\n`);
    const problem = page.getByText("“Wax” isn’t one of your categories").filter({ visible: true });
    await expect(problem.locator("xpath=ancestor-or-self::*[self::tr or self::li]")).toContainText("8");
    // A reading with an extra digit, then years with nothing logged.
    const old = "Date,Odometer,Category,Fuel amount,Total cost\n2020-01-01,10000,Fuel,10,30\n2020-01-05,101500,Fuel,5,15\n2020-01-10,10300,Fuel,10,30\n";
    await choose("old.csv", old);
    await expect(page.getByText("An odometer reading doesn’t fit the others.")).toBeVisible();
    await expect(page.getByText("Doesn’t fit 10,300 mi on Jan 10, 2020").filter({ visible: true })).toHaveCount(1);
    await expect(page.getByText("A fill-up looks to be missing.")).toBeVisible();
    await page.getByLabel("CSV file").setInputFiles("tests/fixtures/history.csv");
    await expect(page.getByText("3 ready")).toBeVisible();
    await expect(page.getByText("Columns mpg doesn’t use: Driver.")).toBeVisible();
    // The file stops 1,000 miles before the first fill-up logged above.
    await expect(page.getByText("doesn’t fit the others.")).toBeHidden();
    await expect(page.getByText("1,000 mi on 10 gal, filled Jan 10, 2026")).toBeVisible();
    const go = page.getByRole("button", { name: "Import 3 entries" });
    await expect(go).toBeDisabled();
    await page.getByLabel(/Leave out the 1/).check();
    await go.click();
    await expect(page.getByRole("heading", { name: "Imported 3 entries" })).toBeVisible();
    await expect(page.getByRole("link", { name: "1,000 mi on 10 gal" })).toHaveAttribute("href", /\/events\//);
    await page.getByRole("button", { name: "Import another file" }).click();
    await page.getByLabel("CSV file").setInputFiles("tests/fixtures/history.csv");
    await expect(page.getByText("3 already logged.")).toBeVisible();
    await page.getByRole("button", { name: "Undo import" }).click();
    await page.getByRole("button", { name: "Remove them" }).click();
    await expect(page.getByText("0 already logged.")).toBeVisible();
  });

  await test.step("an export comes back in whole, and adds nothing where it came from", async () => {
    const choose = (name: string, text: string) => page.getByLabel("CSV file").setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
    const csv = await (await page.request.get("/api/export")).text();
    expect(csv.trim().split("\n")).toHaveLength(6);
    await choose("all.csv", csv);
    await expect(page.getByText("5 rows, 4 entries: 0 ready, 0 with problems, 4 already logged.")).toBeVisible();

    await page.goto("/vehicles/new");
    await page.getByLabel("Name").fill("Copy");
    await page.getByLabel("Starting odometer").fill("50,000");
    await page.getByLabel("On this date").fill("2026-01-01");
    await page.getByRole("button", { name: "Add vehicle" }).click();
    await page.getByRole("link", { name: "Import a CSV" }).click();
    // Two cars in one file: it asks which one.
    await choose("two.csv", `${csv.trim()}\n2026-03-01,Van,9,Other cost,,Insurance,,,,90,,,,\n`);
    await expect(page.getByRole("button", { name: "Import 0 entries" })).toBeDisabled();
    await page.getByLabel("This file has 2 vehicles. Import").selectOption("Wagon");
    await page.getByRole("button", { name: "Import 4 entries" }).click();
    await page.getByRole("link", { name: "See the history" }).click();
    await expect(page.getByTestId("cost-per")).toHaveText("40.0¢");
    await expect(page.getByRole("link", { name: /Oil change, Two tires.*\$300\.00/ })).toBeVisible();
    const both = (await (await page.request.get("/api/export")).text()).trim().split("\n").slice(1).map((l) => l.trim().split(","));
    const of = (car: string) => both.filter((r) => r[1] === car).map((r) => [r[0], ...r.slice(3)].join());
    expect(of("Copy").sort()).toEqual(of("Wagon").sort());
  });

  await test.step("money back, ticked reminders and searching the history", async () => {
    await page.getByRole("link", { name: "Add a reminder" }).click();
    await page.getByLabel("What’s it for?").fill("Brake check");
    await page.getByLabel("Every (months)").fill("1");
    await page.getByLabel("Date").fill("2026-01-01");
    await page.getByRole("button", { name: "Add reminder" }).click();
    await expect(page.getByText("Was due Feb 1, 2026")).toBeVisible();
    await page.getByRole("button", { name: "Mark Brake check as done today" }).click();
    await expect(page.getByText("Was due Feb 1, 2026")).toBeHidden();
    await page.getByTestId("saved").getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("Was due Feb 1, 2026")).toBeVisible();

    await page.getByRole("link", { name: "Add service" }).click();
    await page.getByLabel("Date").fill("2026-03-05");
    await page.getByLabel("Shop").fill("Joe’s Garage");
    await page.getByLabel("Description").fill("Rebate on the tires");
    await page.getByLabel("Cost").fill("20");
    await page.getByLabel(/^This is money back/).check();
    await expect(page.getByLabel("Brake check")).not.toBeChecked();
    await page.getByLabel("Brake check").check();
    await page.getByRole("button", { name: "Save service" }).click();
    await expect(page.getByTestId("cost-per")).toHaveText("38.0¢");
    await expect(page.getByText("Was due Apr 5, 2026")).toBeVisible();
    await page.getByRole("link", { name: /^Rebate on the tires.*money back.*-\$20\.00/ }).click();
    await expect(page.getByLabel("Cost")).toHaveValue("20.00");
    await expect(page.getByLabel(/^This is money back/)).toBeChecked();
    await expect(page.getByLabel("Brake check")).toBeChecked();
    // Adding one more makes the list long enough to search.
    await page.getByRole("link", { name: "Cancel" }).click();
    await page.getByRole("link", { name: "Add other cost" }).click();
    await page.getByLabel("Date").fill("2026-03-06");
    await page.getByLabel("Description").fill("Parking");
    await page.getByLabel("Cost").fill("0");
    await page.getByRole("button", { name: "Save cost" }).click();
    await page.getByLabel("Search the history").fill("joe's");
    await expect(page.getByText("1 entry, -$20.00")).toBeVisible();
    await page.getByRole("link", { name: /^Rebate on the tires/ }).click();
    await page.getByRole("link", { name: "Cancel" }).click();
    await page.getByLabel("Show", { exact: true }).selectOption("Fill-ups");
    await expect(page.getByText("3 entries, $100.00")).toBeVisible();
    await page.getByLabel("Search the history").fill("zebra");
    await expect(page.getByText("Nothing in this car’s history matches.")).toBeVisible();

    await page.goto("/reports?range=custom&from=2026-03-31&to=2026-02-31");
    await expect(page.getByLabel("To", { exact: true })).toHaveValue("");
    await page.getByLabel("To", { exact: true }).fill("2026-02-15");
    await expect(page.getByText("From is later than To")).toBeVisible();
    await page.goto("/garage");
    await page.getByRole("link", { name: "Copy", exact: true }).click();
    await page.getByRole("link", { name: "Edit vehicle" }).click();
    await page.getByRole("button", { name: "Delete vehicle" }).click();
    await page.getByRole("button", { name: "Delete it all" }).click();
    await expect(page.getByRole("link", { name: "Wagon", exact: true })).toBeVisible();
  });

  await test.step("edit and delete an entry", async () => {
    await page.goto("/garage");
    await page.getByRole("link", { name: "Wagon", exact: true }).click();
    await page.getByRole("link", { name: /Oil change, Two tires/ }).click();
    await expect(page.getByLabel("Cost").nth(1)).toHaveValue("240.00");
    await page.getByRole("button", { name: "Delete entry" }).click();
    await page.getByRole("button", { name: "Delete it" }).click();
    await expect(page.getByTestId("cost-per")).toHaveText("10.0¢");
    await page.getByRole("link", { name: "Recently deleted" }).click();
    await page.getByRole("button", { name: "Bring back Oil change, Two tires" }).click();
    await expect(page.getByRole("button", { name: "Bring back Oil change, Two tires" })).toBeHidden();
    await page.goto("/garage");
    await page.getByRole("link", { name: "Wagon", exact: true }).click();
    await expect(page.getByTestId("cost-per")).toHaveText("40.0¢");
    await page.getByRole("link", { name: /Oil change, Two tires/ }).click();
    await page.getByRole("button", { name: "Delete entry" }).click();
    await page.getByRole("button", { name: "Delete it" }).click();
    await expect(page.getByTestId("cost-per")).toHaveText("10.0¢");
  });

  await test.step("delete the car and bring it back", async () => {
    await page.getByRole("link", { name: "Edit vehicle" }).click();
    await page.getByRole("button", { name: "Delete vehicle" }).click();
    await page.getByRole("button", { name: "Delete it all" }).click();
    await expect(page.getByRole("heading", { name: "Your garage is empty" })).toBeVisible();
    await page.getByRole("link", { name: "Bring back something you deleted" }).click();
    await page.getByRole("button", { name: "Bring back Wagon" }).click();
    await expect(page.getByRole("button", { name: "Bring back Wagon" })).toBeHidden();
    await page.goto("/garage");
    await expect(page.getByRole("link", { name: "Wagon", exact: true })).toBeVisible();
  });

  await test.step("units convert", async () => {
    await page.goto("/settings");
    await page.getByLabel("Distance").selectOption("Kilometers");
    await page.getByLabel("Fuel").selectOption("Liters");
    await page.getByRole("button", { name: "Save units" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();
    await expect(page.getByText(`mpg ${version}`)).toBeVisible();
    await page.goto("/garage");
    await expect(page.getByText("7.4 L/100 km")).toBeVisible();
    await expect(page.getByText("6.2¢")).toBeVisible();
  });

  await test.step("reset the password", async () => {
    await page.goto("/settings");
    await page.getByRole("button", { name: "Log out" }).click();
    await page.getByRole("link", { name: "Forgot your password?" }).click();
    await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible(); // Both pages have an email box.
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await page.goto(await mailLink(email, /Reset/));
    await page.getByLabel("New password").fill(second);
    await page.getByRole("button", { name: "Change password" }).click();
    await page.getByRole("link", { name: "Log in" }).click();
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(first);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText(/don’t match/)).toBeVisible();
    await page.getByLabel("Password").fill(second);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByRole("heading", { name: "Garage" })).toBeVisible();
  });

  await test.step("logging in again leads back to the page that was asked for", async () => {
    await page.context().clearCookies();
    await page.goto("/reports?range=12m");
    await expect(page).toHaveURL(/login\?next=/);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(second);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/reports\?range=12m$/);
  });

  await test.step("no sideways scrolling", async () => {
    await page.goto("/");
    await expect(page).toHaveURL(/garage/);
    for (const url of ["/garage", "/reports", "/settings", "/deleted", "/vehicles/new", "/trip"]) {
      await page.goto(url);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), url).toBeLessThanOrEqual(0);
    }
  });

  await test.step("delete the account", async () => {
    await page.goto("/settings");
    await page.getByText("Delete account").click();
    await page.getByLabel("Password", { exact: true }).fill(second);
    await page.getByRole("button", { name: "Delete everything" }).click();
    await expect(page).toHaveURL(/login/);
  });
});
