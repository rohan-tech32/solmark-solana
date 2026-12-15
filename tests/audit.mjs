// Test only UI audit. Drives the production server like a user: mouse clicks
// and typed input at desktop and mobile widths, with screenshots.
// Usage: node tests/audit.mjs [baseUrl] [screenshotVersion]
import { createRequire } from "node:module";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
let chromium;
for (const candidate of ["playwright-core", join(homedir(), "workspace/makefun/node_modules/playwright-core")]) {
  try {
    chromium = require(candidate).chromium;
    break;
  } catch {}
}
if (!chromium) throw new Error("playwright-core not found");

const cacheDir = join(homedir(), ".cache/ms-playwright");
const shellDir = readdirSync(cacheDir).find((d) => d.startsWith("chromium_headless_shell"));
const executablePath = shellDir
  ? [
      join(cacheDir, shellDir, "chrome-linux/headless_shell"),
      join(cacheDir, shellDir, "chrome-headless-shell-linux64/chrome-headless-shell"),
    ].find((p) => existsSync(p))
  : undefined;

const base = process.argv[2] || "http://127.0.0.1:3220";
const version = process.argv[3] || "v1";
const checks = [];
function check(name, ok, detail = "") {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
}

const browser = await chromium.launch({ executablePath, args: ["--no-sandbox"] });

async function overflow(page) {
  // Actual user facing test: can the page itself scroll sideways?
  // Wide tables scroll inside their own container and must not move the page.
  return page.evaluate(() => {
    const y = window.scrollY;
    window.scrollTo(500, y);
    const x = window.scrollX;
    window.scrollTo(0, y);
    return x;
  });
}

for (const [label, viewport] of [
  ["desktop", { width: 1440, height: 1000 }],
  ["mobile", { width: 390, height: 844 }],
]) {
  const page = await browser.newPage({ viewport });
  const consoleErrors = [];
  page.on("console", (msg) => {
    // The 400 below is the deliberate invalid address test.
    if (msg.type() === "error" && !msg.text().includes("status of 400")) consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => consoleErrors.push(String(err)));

  await page.goto(base, { waitUntil: "networkidle" });
  // Keep the sticky header from repeating inside full page screenshots.
  await page.addStyleTag({ content: "header { position: relative !important; }" });
  await page.waitForSelector("text=Your money in this wallet", { timeout: 20000 });
  check(`${label} overview loads sample wallet`, true);
  check(`${label} no horizontal overflow overview`, (await overflow(page)) <= 1);
  const bodyText = await page.textContent("body");
  check(`${label} attribution present`, bodyText.includes("Data by CoinGecko API"));
  check(`${label} liquidity warning shown`, bodyText.includes("thin pool"));
  check(`${label} solmark check table`, bodyText.includes("Physical gold (PAXG)"));
  for (const icon of ["SOL", "USDC", "BONK", "MEW", "PAXG", "BTC"]) {
    const count = await page.locator(`[data-crypto-icon="${icon}"]:visible`).count();
    check(`${label} crypto icon ${icon} visible`, count >= 1, `count ${count}`);
    const src = count ? await page.locator(`[data-crypto-icon="${icon}"]:visible`).first().getAttribute("src") : null;
    check(`${label} crypto icon ${icon} is real logo image`, !!src && src.includes("/tokens/"), `src ${src}`);
  }
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `screenshots/solmark-${version}-overview-${label}.png`, fullPage: true });

  // Chart hero: hover tooltip, range selector, legend toggle.
  await page.locator('[data-testid="line-chart"]').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const chartBox = await page.locator('[data-testid="line-chart"]').first().boundingBox();
  await page.mouse.move(chartBox.x + chartBox.width * 0.55, chartBox.y + chartBox.height * 0.45);
  await page.waitForTimeout(350);
  check(`${label} chart hover tooltip`, await page.locator('[data-testid="chart-tooltip"]').isVisible().catch(() => false));
  const legendYear = await page.textContent('[data-testid="legend-gold"]');
  await page.click('[data-testid="chart-range-1M"]');
  await page.waitForTimeout(600);
  const legendMonth = await page.textContent('[data-testid="legend-gold"]');
  const conclusionMonth = await page.textContent('[data-testid="chart-conclusion"]');
  check(`${label} chart range 1M changes percent`, legendMonth !== legendYear, `${legendYear} -> ${legendMonth}`);
  check(`${label} chart conclusion follows period`, conclusionMonth.includes("past month"), conclusionMonth);
  await page.click('[data-testid="chart-range-1Y"]');
  await page.waitForTimeout(500);
  await page.click('[data-testid="legend-gold"]');
  await page.waitForTimeout(300);
  check(`${label} legend hides line`, (await page.getAttribute('[data-testid="legend-gold"]', "aria-pressed")) === "false");
  await page.click('[data-testid="legend-gold"]');
  await page.waitForTimeout(300);
  check(`${label} legend shows line again`, (await page.getAttribute('[data-testid="legend-gold"]', "aria-pressed")) === "true");

  // Currency switch to IDR.
  await page.selectOption('[data-testid="currency-select"]', "IDR");
  await page.waitForTimeout(400);
  const idrText = await page.textContent("body");
  check(`${label} currency switch to IDR`, /Rp|IDR/.test(idrText));
  await page.selectOption('[data-testid="currency-select"]', "USD");

  // Bucket filter.
  await page.click('[data-testid="filter-longtail"]');
  await page.waitForTimeout(300);
  const filteredText = await page.textContent("body");
  check(`${label} long tail filter shows MEW`, filteredText.includes("cat in a dogs world"));
  await page.click('[data-testid="filter-all"]');

  // Sample chip click.
  await page.click('[data-testid="sample-Busy trading wallet"]');
  await page.waitForTimeout(800);
  check(`${label} sample chip loads`, (await page.textContent("body")).includes("Your money in this wallet"));

  // Typed invalid address shows honest error, then recover with sample.
  await page.fill('[data-testid="address-input"]', "not-a-real-address");
  await page.click('button:has-text("Check wallet")');
  await page.waitForSelector("text=not a valid Solana address", { timeout: 15000 });
  check(`${label} invalid address error`, true);
  await page.click('[data-testid="sample-toly.sol"]');
  await page.waitForSelector("text=Your money in this wallet", { timeout: 20000 });

  // Token card grid shows every field at both widths.
  const holdingsText = await page.textContent('[data-testid="holdings-grid"]');
  for (const field of ["Balance", "today", "Gained or lost", "Easy to sell?", "Hard to sell", "Move to Safe", "42,000,000"]) {
    check(`${label} holdings shows ${field}`, holdingsText.includes(field));
  }
  const moveVisible = await page.locator('[data-testid="move-BONK"]:visible').count();
  check(`${label} move to safe button visible once`, moveVisible === 1, `count ${moveVisible}`);

  // Move to Safe jumps to Save with source preselected.
  await page.click('[data-testid="move-BONK"]:visible');
  await page.waitForSelector("text=Save for a goal", { timeout: 10000 });
  const sourceValue = await page.inputValue('[data-testid="swap-source"]');
  check(`${label} move to safe preselects BONK`, sourceValue === "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263");
  const saveIcons = await page.locator('[data-crypto-icon]:visible').count();
  check(`${label} save crypto icons visible`, saveIcons >= 4, `count ${saveIcons}`);
  check(`${label} no horizontal overflow save`, (await overflow(page)) <= 1);

  // Goal allocation against the fixture pool.
  // Cash 2450.75 + core 3912.41 + 1125.60 = pool 7488.76.
  const poolTotal = await page.textContent('[data-testid="pool-total"]');
  const poolAllocated = await page.textContent('[data-testid="pool-allocated"]');
  const poolUnallocated = await page.textContent('[data-testid="pool-unallocated"]');
  check(`${label} pool total`, poolTotal.includes("7,488.76"), poolTotal);
  check(`${label} pool allocated`, poolAllocated.includes("6,500"), poolAllocated);
  check(`${label} pool unallocated`, poolUnallocated.includes("988.76"), poolUnallocated);
  const emergencyCaption = await page.textContent('[data-testid="goal-caption-starter-emergency"]');
  check(`${label} emergency fully allocated`, emergencyCaption.includes("Your wallet adds $5,000") && emergencyCaption.includes("100.0%"), emergencyCaption);
  const hardwareCaption = await page.textContent('[data-testid="goal-caption-starter-hardware"]');
  check(`${label} hardware fully allocated`, hardwareCaption.includes("Your wallet adds $1,500") && hardwareCaption.includes("100.0%"), hardwareCaption);

  // Editing the first target recomputes allocation live, in order.
  await page.fill('[data-testid="goal-target-starter-emergency"]', "8000");
  await page.waitForTimeout(500);
  const emergencyAfter = await page.textContent('[data-testid="goal-caption-starter-emergency"]');
  const hardwareAfter = await page.textContent('[data-testid="goal-caption-starter-hardware"]');
  const unallocatedAfter = await page.textContent('[data-testid="pool-unallocated"]');
  check(`${label} edit target reallocates pool`, emergencyAfter.includes("7,488.76") && emergencyAfter.includes("93.6%"), emergencyAfter);
  check(`${label} later goal waits for pool`, hardwareAfter.includes("Your wallet adds $0") && hardwareAfter.includes("0.0%"), hardwareAfter);
  check(`${label} pool fully used after edit`, unallocatedAfter.includes("$0"), unallocatedAfter);
  await page.fill('[data-testid="goal-target-starter-emergency"]', "5000");
  await page.waitForTimeout(400);

  // Currency switch keeps allocation math right: 7488.76 USD at 15950 IDR.
  await page.selectOption('[data-testid="currency-select"]', "IDR");
  await page.waitForTimeout(400);
  const poolIdr = await page.textContent('[data-testid="pool-total"]');
  check(`${label} pool total in IDR`, /Rp|IDR/.test(poolIdr) && poolIdr.replace(/[^0-9]/g, "").includes("119445722"), poolIdr);
  await page.selectOption('[data-testid="currency-select"]', "USD");
  await page.waitForTimeout(900);
  await page.screenshot({ path: `screenshots/solmark-${version}-save-${label}.png`, fullPage: true });

  // Add a goal.
  await page.fill('[data-testid="new-goal-name"]', "Trip to Kyoto");
  await page.fill('[data-testid="new-goal-target"]', "2500");
  await page.click('[data-testid="add-goal"]');
  await page.waitForTimeout(400);
  check(`${label} goal added`, (await page.textContent("body")).includes("Trip to Kyoto"));

  // Inline validation, then delete with undo.
  await page.click('[data-testid="add-goal"]');
  await page.waitForSelector('[data-testid="add-goal-error"]', { timeout: 5000 });
  check(`${label} add goal validation message`, true);
  await page.click('[aria-label="Delete goal Hardware Upgrade"]');
  await page.waitForSelector('[data-testid="undo-delete-goal"]', { timeout: 5000 });
  check(`${label} goal delete offers undo`, (await page.locator('input[value="Hardware Upgrade"]').count()) === 0);
  await page.click('[data-testid="undo-delete-goal"]');
  await page.waitForTimeout(400);
  check(`${label} goal delete undone`, (await page.locator('input[value="Hardware Upgrade"]').count()) === 1);

  // Live Jupiter quote, SOL into USDC.
  await page.selectOption('[data-testid="swap-source"]', "So11111111111111111111111111111111111111112");
  await page.fill('[data-testid="swap-amount"]', "0.1");
  await page.click('[data-testid="get-quote"]');
  try {
    await page.waitForSelector("text=You receive about", { timeout: 30000 });
    check(`${label} live Jupiter quote`, true);
  } catch {
    check(`${label} live Jupiter quote`, false, await page.textContent("body").then((t) => t.slice(0, 200)));
  }

  // Fund link view.
  await page.click('[data-testid="tab-fund"]');
  await page.waitForSelector('[data-testid="pay-qr"] svg', { timeout: 10000 });
  check(`${label} Solana Pay QR renders`, true);
  const blink = await page.textContent('[data-testid="blink-url"]');
  check(`${label} blink URL present`, blink.includes("/api/actions/fund?to="));
  try {
    await page.context().grantPermissions(["clipboard-write", "clipboard-read"], { origin: new URL(base).origin });
  } catch {}
  await page.click('[data-testid="copy-blink"]');
  await page.waitForTimeout(500);
  check(`${label} copy blink feedback`, (await page.textContent('[data-testid="copy-blink"]')).includes("Copied"));
  await page.click('[data-testid="test-blink"]');
  await page.waitForSelector('[data-testid="blink-payload"]', { timeout: 15000 });
  const payload = await page.textContent('[data-testid="blink-payload"]');
  check(`${label} blink payload preview`, payload.includes("Send 0.1 SOL") && payload.includes("Send custom amount"));
  check(`${label} no horizontal overflow fund`, (await overflow(page)) <= 1);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `screenshots/solmark-${version}-fund-${label}.png`, fullPage: true });

  // Refresh keeps currency choice and goals.
  await page.selectOption('[data-testid="currency-select"]', "IDR");
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("text=Your money in this wallet", { timeout: 20000 });
  const currencyAfterReload = await page.inputValue('[data-testid="currency-select"]');
  check(`${label} currency survives refresh`, currencyAfterReload === "IDR", currencyAfterReload);
  await page.click('[data-testid="tab-save"]');
  await page.waitForTimeout(600);
  check(`${label} goals survive refresh`, (await page.textContent("body")).includes("Trip to Kyoto"));
  await page.selectOption('[data-testid="currency-select"]', "USD");

  check(`${label} no console errors`, consoleErrors.length === 0, consoleErrors.join(" | ").slice(0, 300));
  await page.close();
}

await browser.close();
const passed = checks.filter((c) => c.ok).length;
console.log(`\n${passed}/${checks.length} checks passed`);
process.exit(passed === checks.length ? 0 : 1);
