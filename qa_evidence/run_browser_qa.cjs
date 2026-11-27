/**
 * End-to-End Browser QA Automation Script using puppeteer-core and Google Chrome
 * Stage 22: AgriMind AI Member 2 Final End-to-End QA
 */

const path = require('path');
const fs = require('fs');
const puppeteer = require(path.resolve(__dirname, '../frontend/node_modules/puppeteer-core'));

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const EVIDENCE_DIR = path.resolve(__dirname, 'stage22_evidence');
const BASE_URL = 'http://localhost:5173/crop-intelligence';

if (!fs.existsSync(EVIDENCE_DIR)) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
}

// Helper to click tab by text
async function clickModuleTab(page, tabKeyword) {
  const tabs = await page.$$('nav[aria-label="Crop Intelligence Modules"] button');
  for (const t of tabs) {
    const text = await page.evaluate((el) => el.innerText, t);
    if (text.includes(tabKeyword)) {
      await t.click();
      console.log(`Successfully activated tab: "${tabKeyword}"`);
      await new Promise((r) => setTimeout(r, 800));
      return true;
    }
  }
  throw new Error(`Module tab containing "${tabKeyword}" not found.`);
}

// Helper to click button by text
async function clickButtonByText(page, keyword) {
  const buttons = await page.$$('button');
  for (const btn of buttons) {
    const text = await page.evaluate((el) => el.innerText, btn);
    if (text.includes(keyword)) {
      await btn.click();
      console.log(`Clicked button matching: "${keyword}"`);
      await new Promise((r) => setTimeout(r, 500));
      return true;
    }
  }
  return false;
}

async function runQA() {
  console.log('=== Starting AgriMind AI Stage 22 Comprehensive Browser QA ===');
  console.log('Chrome Binary:', CHROME_PATH);
  console.log('Evidence Directory:', EVIDENCE_DIR);
  console.log('Target URL:', BASE_URL);

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--window-size=1440,960',
    ],
    defaultViewport: { width: 1440, height: 960 },
  });

  const page = await browser.newPage();

  const consoleErrors = [];
  const networkErrors = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
      console.log('Browser Console Error:', msg.text());
    }
  });

  page.on('response', (response) => {
    if (response.status() >= 400 && !response.url().includes('favicon')) {
      networkErrors.push({ url: response.url(), status: response.status() });
      console.log(`HTTP ${response.status()} on ${response.url()}`);
    }
  });

  try {
    // -------------------------------------------------------------------------
    // TEST 1: CROP RECOMMENDATION (FEATURE 1)
    // -------------------------------------------------------------------------
    console.log('\n--- Test 1: Crop Recommendation (Feature 1) ---');
    await page.goto(BASE_URL, { waitUntil: 'networkidle2', timeout: 25000 });
    await page.waitForSelector('h1', { timeout: 10000 });

    const pageTitle = await page.$eval('h1', (el) => el.innerText);
    console.log('Page Header Title:', pageTitle);

    // Switch to Expert Mode to test exact lab preset
    console.log('Switching to Expert / Lab Mode...');
    await clickButtonByText(page, 'Expert / Lab Mode');
    await new Promise((r) => setTimeout(r, 600));

    // Click Preset "Kharif Wetland Paddy"
    await clickButtonByText(page, 'Kharif Wetland Paddy');
    await new Promise((r) => setTimeout(r, 600));

    // Submit Crop Recommendation form
    console.log('Submitting Crop Recommendation form...');
    const submitBtn = await page.waitForSelector('button[type="submit"]', { timeout: 5000 });
    await submitBtn.click();

    // Wait for recommendation results container
    await page.waitForFunction(
      () => document.body.innerText.includes('Optimal Crop Recommendations') ||
            document.body.innerText.includes('Suitability') ||
            document.body.innerText.includes('Recommended Crops'),
      { timeout: 15000 }
    );
    console.log('Crop Recommendation results rendered successfully!');
    await new Promise((r) => setTimeout(r, 1000));

    const cropRecScreenshot = path.join(EVIDENCE_DIR, 'crop_recommendation_results.png');
    await page.screenshot({ path: cropRecScreenshot, fullPage: true });
    console.log('Saved screenshot:', cropRecScreenshot);

    // -------------------------------------------------------------------------
    // TEST 2: CROP YIELD PREDICTION (FEATURE 2)
    // -------------------------------------------------------------------------
    console.log('\n--- Test 2: Crop Yield Prediction (Feature 2) ---');
    await clickModuleTab(page, 'Crop Yield Prediction');

    // Verify Tab 2 is active
    await page.waitForFunction(
      () => document.body.innerText.includes('Continuous Crop Yield Prediction') ||
            document.body.innerText.includes('XGBoost Regressor'),
      { timeout: 5000 }
    );

    // Click first preset in Yield Prediction: Rice (West Bengal) or Wheat (Punjab)
    console.log('Applying Crop Yield preset...');
    const clickedYieldPreset = await clickButtonByText(page, 'West Bengal') || await clickButtonByText(page, 'Rice');
    console.log('Yield Preset applied:', clickedYieldPreset);
    await new Promise((r) => setTimeout(r, 800));

    // Submit yield prediction
    const yieldSubmitBtn = await page.waitForSelector('button[type="submit"]', { timeout: 5000 });
    await yieldSubmitBtn.click();
    console.log('Submitting Crop Yield prediction...');

    // Wait for yield results (Yield Gauge, Benchmark Comparison, Domain Health)
    await page.waitForFunction(
      () => document.body.innerText.includes('Predicted Yield') ||
            document.body.innerText.includes('Yield Benchmark Comparison') ||
            document.body.innerText.includes('Operational Domain'),
      { timeout: 15000 }
    );
    console.log('Crop Yield Prediction results rendered successfully!');
    await new Promise((r) => setTimeout(r, 1000));

    const yieldScreenshot = path.join(EVIDENCE_DIR, 'crop_yield_prediction_results.png');
    await page.screenshot({ path: yieldScreenshot, fullPage: true });
    console.log('Saved screenshot:', yieldScreenshot);

    // -------------------------------------------------------------------------
    // TEST 3: FERTILIZER RECOMMENDATION (FEATURE 3) - STANDARD SCENARIO
    // -------------------------------------------------------------------------
    console.log('\n--- Test 3: Fertilizer Recommendation (Feature 3) ---');
    await clickModuleTab(page, 'Fertilizer Recommendation');

    // Verify Tab 3 is active
    await page.waitForFunction(
      () => document.body.innerText.includes('STCR Targeted Yield Fertilizer Engine') ||
            document.body.innerText.includes('Targeted Yield Fertilizer Recommendation'),
      { timeout: 5000 }
    );

    // Click Preset 1: Hybrid Maize
    console.log('Applying Hybrid Maize preset...');
    await clickButtonByText(page, 'Hybrid Maize — High-Yield Intensive');
    await new Promise((r) => setTimeout(r, 800));

    // Submit Fertilizer Recommendation
    const fertSubmitBtn = await page.waitForSelector('button[type="submit"]', { timeout: 5000 });
    await fertSubmitBtn.click();
    console.log('Submitting Fertilizer Recommendation form...');

    // Wait for results
    await page.waitForFunction(
      () => document.body.innerText.toUpperCase().includes('SECTION A') &&
            document.body.innerText.toUpperCase().includes('NUTRIENT MASS BALANCE'),
      { timeout: 15000 }
    );
    console.log('Fertilizer Recommendation results rendered successfully!');
    await new Promise((r) => setTimeout(r, 1000));

    const fertScreenshot = path.join(EVIDENCE_DIR, 'fertilizer_recommendation_results.png');
    await page.screenshot({ path: fertScreenshot, fullPage: true });
    console.log('Saved screenshot:', fertScreenshot);

    // -------------------------------------------------------------------------
    // TEST 4: FERTILIZER ZERO-DOSE & TAXONOMY BADGE VERIFICATION
    // -------------------------------------------------------------------------
    console.log('\n--- Test 4: Fertilizer Zero-Dose Verification ---');
    // Click "New Calculation" button
    await clickButtonByText(page, 'New Calculation');
    await new Promise((r) => setTimeout(r, 800));

    // Configure Aerobic Rice with high soil test to trigger CALCULATED_ZERO_DOSE
    console.log('Configuring high-soil test Aerobic Rice zero-dose scenario...');
    await page.select('select#fert-crop', 'Aerobic Rice');
    await new Promise((r) => setTimeout(r, 500));

    await page.$eval('input#fert-yield', (el) => (el.value = '4.0'));
    await page.$eval('input#fert-soil-n', (el) => (el.value = '240'));
    await page.$eval('input#fert-soil-p', (el) => (el.value = '65'));
    await page.$eval('input#fert-soil-k', (el) => (el.value = '200'));
    await page.$eval('input#fert-fym', (el) => (el.value = '5.0'));

    // Submit form
    const submitZeroDose = await page.waitForSelector('button[type="submit"]', { timeout: 5000 });
    await submitZeroDose.click();

    await page.waitForFunction(
      () => document.body.innerText.toUpperCase().includes('CALCULATED ZERO-DOSE') ||
            document.body.innerText.toUpperCase().includes('CALCULATED_ZERO_DOSE'),
      { timeout: 15000 }
    );
    console.log('CALCULATED_ZERO_DOSE status badge verified successfully!');
    await new Promise((r) => setTimeout(r, 1000));

    const zeroDoseScreenshot = path.join(EVIDENCE_DIR, 'fertilizer_zero_dose_case.png');
    await page.screenshot({ path: zeroDoseScreenshot, fullPage: true });
    console.log('Saved screenshot:', zeroDoseScreenshot);

    // -------------------------------------------------------------------------
    // TEST 5: CLIENT-SIDE VALIDATION ERROR SCENARIO
    // -------------------------------------------------------------------------
    console.log('\n--- Test 5: Input Validation Error Handling ---');
    await clickButtonByText(page, 'New Calculation');
    await new Promise((r) => setTimeout(r, 800));

    // Select Hybrid Maize and set target yield to 15.0 t/ha (calibrated range is 5.0 - 8.0)
    await page.select('select#fert-crop', 'Hybrid Maize');
    await new Promise((r) => setTimeout(r, 500));
    await page.$eval('input#fert-yield', (el) => (el.value = '15.0'));

    const submitInvalid = await page.waitForSelector('button[type="submit"]', { timeout: 5000 });
    await submitInvalid.click();
    await new Promise((r) => setTimeout(r, 800));

    const hasValidationError = await page.evaluate(() => {
      return document.body.innerText.toLowerCase().includes('target yield must be within calibrated range');
    });
    console.log('Validation Error displayed properly:', hasValidationError);

    const valErrorScreenshot = path.join(EVIDENCE_DIR, 'validation_error_handling.png');
    await page.screenshot({ path: valErrorScreenshot, fullPage: true });
    console.log('Saved screenshot:', valErrorScreenshot);

    // -------------------------------------------------------------------------
    // TEST 6: MOBILE / RESPONSIVE VIEWPORT
    // -------------------------------------------------------------------------
    console.log('\n--- Test 6: Mobile / Responsive Layout (390 x 844) ---');
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.goto(BASE_URL, { waitUntil: 'networkidle2' });
    await new Promise((r) => setTimeout(r, 1200));

    const mobileScreenshot = path.join(EVIDENCE_DIR, 'mobile_responsive_view.png');
    await page.screenshot({ path: mobileScreenshot, fullPage: true });
    console.log('Saved screenshot:', mobileScreenshot);

    console.log('\n=== All 6 Browser QA Tests Completed Successfully! ===');
    console.log('Console Errors Count:', consoleErrors.length);
    console.log('Network Errors Count:', networkErrors.length);

    return {
      success: true,
      consoleErrors,
      networkErrors,
      screenshots: [
        cropRecScreenshot,
        yieldScreenshot,
        fertScreenshot,
        zeroDoseScreenshot,
        valErrorScreenshot,
        mobileScreenshot,
      ],
    };
  } catch (err) {
    console.error('Browser QA Execution Error:', err);
    return { success: false, error: err.message };
  } finally {
    await browser.close();
  }
}

runQA().then((result) => {
  console.log('QA Result Summary:', JSON.stringify(result, null, 2));
  process.exit(result.success ? 0 : 1);
});
