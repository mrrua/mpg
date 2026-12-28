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
  await page.getByLabel("Date").fill(date);
  await page.getByLabel("Odometer").fill(odometer);
  await page.getByLabel("Amount").fill(amount);
  await page.getByLabel("Price/gal").fill(price);
  if (tank) await expect(page.getByRole("complementary")).toContainText(tank);
  await page.getByRole("button", { name: "Save fill-up" }).click();
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
  await expect(page.getByTestId("saved")).toHaveText(tank ? `Fill-up saved: ${tank} MPG` : /^Fill-up saved/);
}

test("account, garage, entries, reports, import and undo", async ({ page }, info) => {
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
    await page.getByRole("link", { name: "Cancel" }).click();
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

  await test.step("import a CSV, then undo it", async () => {
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Garage" }).click();
    await page.getByRole("link", { name: "Wagon", exact: true }).click();
    await page.getByRole("link", { name: "Import a CSV" }).click();
    // A reading with an extra digit, then years with nothing logged.
    const old = "Date,Odometer,Gallons,Total\n2020-01-01,10000,10,30\n2020-01-05,101500,5,15\n2020-01-10,10300,10,30\n";
    await page.getByLabel("CSV file").setInputFiles({ name: "old.csv", mimeType: "text/csv", buffer: Buffer.from(old) });
    await expect(page.getByText("An odometer reading doesn’t fit the others.")).toBeVisible();
    await expect(page.getByText("Doesn’t fit 10,300 mi on Jan 10, 2020").filter({ visible: true })).toHaveCount(1);
    await expect(page.getByText("A fill-up looks to be missing.")).toBeVisible();
    await page.getByLabel("CSV file").setInputFiles("tests/fixtures/history.csv");
    await expect(page.getByText("3 ready")).toBeVisible();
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

  await test.step("edit and delete an entry", async () => {
    await page.goto("/garage");
    await page.getByRole("link", { name: "Wagon", exact: true }).click();
    await page.getByRole("link", { name: /Oil change, Two tires/ }).click();
    await expect(page.getByLabel("Cost").nth(1)).toHaveValue("240.00");
    await page.getByRole("button", { name: "Delete entry" }).click();
    await page.getByRole("button", { name: "Delete it" }).click();
    await expect(page.getByTestId("cost-per")).toHaveText("10.0¢");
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

  await test.step("no sideways scrolling", async () => {
    await page.goto("/");
    await expect(page).toHaveURL(/garage/);
    for (const url of ["/garage", "/reports", "/settings", "/vehicles/new"]) {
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
