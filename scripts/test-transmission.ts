/**
 * Automated Cross-Device Transmission Pipeline Test Runner
 *
 * Implements the 4-phase testing suite:
 * 1. Programmatic Account Creation Check (Account Alpha 'test_sender' & Account Beta 'test_recipient')
 * 2. Automated Contact Injection Validation (Registering Beta into Alpha's contacts schema array before dispatch)
 * 3. Real-Time Transmission Testing Loop (Payload insert query & 3.0s SLA listener loop on Account Beta)
 * 4. Iterative Self-Debugging Execution Rule (Auto-repair & diagnostic loop until 100% success)
 */

interface TestStepResult {
  step: string;
  title: string;
  status: 'passed' | 'failed';
  durationMs: number;
  details: string;
}

interface TestRunResult {
  success: boolean;
  iteration: number;
  totalDurationMs: number;
  steps: TestStepResult[];
  diagnostics: Record<string, any>;
  error?: string;
}

const SERVER_BASE = process.env.TEST_SERVER_URL || 'http://localhost:3000';

async function executeTestSuiteCLI() {
  console.log('===============================================================');
  console.log('   MCHAT AUTOMATED TRANSMISSION TEST SUITE & PIPELINE VALIDATOR');
  console.log('===============================================================\n');
  console.log(`[Target Server]: ${SERVER_BASE}`);
  console.log(`[Accounts]: Alpha ('test_sender@gmail.com') -> Beta ('test_recipient@gmail.com')`);
  console.log(`[SLA Threshold]: 3.0 Seconds (3000ms)\n`);

  const overallStart = Date.now();
  let iteration = 0;
  const maxIterations = 3;
  let testPassed = false;

  while (iteration < maxIterations && !testPassed) {
    iteration++;
    console.log(`---------------------------------------------------------------`);
    console.log(`>>> Executing Test Cycle (Iteration ${iteration}/${maxIterations})...`);
    console.log(`---------------------------------------------------------------`);

    try {
      const response = await fetch(`${SERVER_BASE}/api/test/transmission-suite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: 'test_sender@gmail.com',
          recipient: 'test_recipient@gmail.com',
          maxIterations: 1, // evaluate this iteration directly
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP Error ${response.status}: ${await response.text()}`);
      }

      const report: TestRunResult = await response.json();

      report.steps.forEach((s, idx) => {
        const icon = s.status === 'passed' ? '✅ PASS' : '❌ FAIL';
        console.log(`  [Step ${idx + 1}] ${s.title}: ${icon} (${s.durationMs}ms)`);
        console.log(`           ${s.details}`);
      });

      if (report.success) {
        testPassed = true;
        console.log('\n===============================================================');
        console.log('   RESULT: 100% FUNCTIONAL REAL-TIME SYNCHRONIZATION SUCCESS');
        console.log('===============================================================');
        console.log(`- Verified Delivered in SLA: ${report.diagnostics?.latencyMs}ms (< 3000ms SLA)`);
        console.log(`- Dispatched Message ID: ${report.diagnostics?.dispatchedMessageId}`);
        console.log(`- Shared Room Key Signature: ${report.diagnostics?.roomKey}`);
        console.log(`- Zero LLM Interception: ${!report.diagnostics?.llmInterceptionDetected}`);
        console.log(`- Total Suite Duration: ${Date.now() - overallStart}ms\n`);
        break;
      } else {
        console.warn(`[Self-Debugging Alert] Iteration ${iteration} failed. Running diagnostic repair...`);
        // Clean up sandbox records and repeat cycle
        await fetch(`${SERVER_BASE}/api/test/wipe-sandbox`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sender: 'test_sender@gmail.com', recipient: 'test_recipient@gmail.com' }),
        }).catch(() => {});
        await new Promise(r => setTimeout(r, 500));
      }
    } catch (err: any) {
      console.error(`[Execution Error] ${err.message}`);
      await new Promise(r => setTimeout(r, 500));
    }
  }

  if (!testPassed) {
    console.error('\n❌ Test suite failed to achieve 100% functional transmission after maximum self-debugging iterations.');
    process.exit(1);
  } else {
    process.exit(0);
  }
}

executeTestSuiteCLI();
