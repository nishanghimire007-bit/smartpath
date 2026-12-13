# SmartPath AI Application Audit
Source-code review and local verification | 13 December 2026

## Executive assessment
The study planner, career recommender, quiz and dashboard are suitable for further prototype development. Fix unsafe career result rendering and planner input handling before an external demonstration. Keep public chat disabled until the API boundary, deployment and data-handling controls pass verification. All findings are open as of this review.

## Scope and method
Reviewed index.html, dashboard.html, study_planner.html, career_ai.html, chat.html, server.js, chat.js, package.json and README.md, plus the linked stylesheet. Matched normal entry points to the code that handles quiz choices, marks, recommendations and chat. Compiled all five inline scripts and ran selected source code with synthetic inputs in a JavaScript sandbox. Chat checks used stubbed fetch and DOM objects. No deployed site, paid API, real student records or exploit payloads were used. Mobile layout, assistive technology, resolved dependency advisories and live deployment controls remain unverified.
High findings block the affected release. Medium findings can materially affect decisions, reliability or user access. Low findings are documentation or usability issues with limited immediate impact.

## Architecture and data flow
The landing quiz recommends a link to one of two static tools. The dashboard provides direct links and study tips. The browser runs planner import and grading logic, and it ranks careers from a six-path catalogue. The planner persists optional name fields locally. Chat keeps conversation history in memory and sends it to the same-origin POST /api/chat route. The Express entry point forwards the history to the OpenAI Responses API with a server-side key. The root-level chat.js exports a second handler. The supplied npm start script starts server.js only. The core tools make no model requests.

## High priority findings
### H1 Unsafe rendering of career form values
Evidence. career_ai.html:245–297 inserts free-form interests, subject and skills into a string passed to innerHTML. The affected DOM sink is confirmed by inspection. Reachability through other sources and real-world exploitation were outside this review.
Fix and verify. Build the results with DOM nodes and assign user values through textContent. Confirm that markup-like text displays literally and that the result structure remains intact. [OWASP DOM guidance](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html)

### H2 Paid chat is exposed without application-level usage limits
Evidence. server.js:19–57 caps overall JSON size and response output tokens. The route has no application-level access restriction, rate limit, concurrency cap or upstream timeout. Message validation accepts any string role and does not cap history length or require the latest message to be a user turn. chat.js:1–29 checks that messages is an array and forwards it. Infrastructure controls, if any, were not supplied.
Fix and verify. Restrict access for the pilot. Enforce expected roles and server-owned instructions, message and history budgets, per-client limits, concurrency and timeouts. Apply spending alerts and an enforceable budget strategy. Use a mock provider to verify invalid or over-limit requests are handled before any upstream call. [OWASP API resource consumption](https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption/)

### H3 Static file scope and upstream errors are too broad
Evidence. server.js:22–23 serves the process working directory. Running from the project directory makes ordinary files within it eligible for static serving. Actual deployed files and exposure were not assessed. server.js:60–62 and 84–86 and chat.js:31–51 return raw upstream or exception messages.
Fix and verify. Serve an explicit public asset directory and keep server code, configuration and audit artifacts outside it. Map failures to a small set of stable public error responses with redacted internal diagnostics. Verify the intended public asset inventory and error contract in staging.

### H4 Planner can silently change invalid scores or generate an invalid report
Evidence. study_planner.html:642–645 and 1026–1072 convert missing or nonnumeric marks to 0, clamp out-of-range values and accept numeric prefixes. Local checks confirmed 105 becomes 100, 65abc becomes 65 and missing CSV or JSON marks become 0. The upload-side Analyze button reads current rows without running normal form validation at lines 1130–1138. Blank scores can become NaN at lines 880–910, and the empty-subject guard cannot detect a subject already replaced by the fallback label.
Fix and verify. Use one strict validator before either analysis path. Reject malformed or out-of-range scores with row-specific feedback and preserve valid zeroes. Validate both CSV and JSON structure, document the supported CSV dialect, and bound file size and row count before building rows.

## Medium and low priority findings
### M1 Planner priorities, weak subjects and time guidance disagree
Evidence. study_planner.html:716–768 assigns 120 daily minutes below 40 but lists activities totaling 100 minutes. With at least four rows, the two lowest marks are always added to the weak list. A local check with 90, 91, 92 and 93 labeled 90 and 91 as weak. At lines 898–941 the workload grows with subject count and the grade is calculated from the overall percentage.
Fix and verify. Separate relative rankings from threshold-based weak-subject warnings, reconcile activity totals, and show the assumptions behind suggested time and aggregate grade. Cover both strong and weak profiles and a constrained daily time budget.

### M2 Career rankings imply support where no match was found
Evidence. career_ai.html:80–243 uses base scores, substring rules and a top-three cutoff. An unrelated profile returned Software Developer, Data Analyst and Business Analyst at 40, 35 and 35 with no matched reasons. Only software, data and AI have explicit skill-gap rules. Lines 259–266 present a generic fit explanation when no rule matched.
Fix and verify. Show weak or incomplete matches explicitly. Define matching and tie behavior, distinguish preset scores from supporting evidence and review catalogue coverage with the intended audience. Verify expected top results and reasons with agreed student profiles.

### M3 Chat replies can arrive out of order or reappear after clearing
Evidence. chat.html:208–261 disables the Send button while waiting, but pressing Enter calls send directly without an in-flight guard. Clear resets local state without cancelling or invalidating the pending request. Local stubs confirmed two simultaneous sends and a late reply appearing after Clear.
Fix and verify. Allow one active send, define cancellation or stale-response handling on Clear, and keep UI, conversation history and pending state synchronized. Check Enter and click, clear during a request, network failure and a successful retry.

### M4 Student data handling needs clearer controls
Evidence. study_planner.html:648–696 keeps first, middle and last names in localStorage. The planner reset at lines 860–871 does not clear those names. chat.html:194–235 resends conversation history and server.js:47–57 forwards it. The forwarding code does not set explicit provider storage behavior.
Fix and verify. Make name persistence opt-in or remove it, and provide a clear profile action if retained. Explain third-party chat processing before use. Verify the deployed provider settings and disclose what Clear does in the browser. Check with synthetic records. [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data)

### M5 Form names and dynamic status need accessibility verification
Evidence. index.html:369–385 and career_ai.html:31–45 display labels without a for association or nesting the controls. Planner row controls rely on placeholders at study_planner.html:839–845. Chat updates status and messages in chat.html:198–206 without a live announcement mechanism in that path.
Fix and verify. Associate labels programmatically, add appropriate live status announcements and verify focus on errors and results. Test by keyboard and screen reader, including file selection and chart access through the existing results table. [W3C form labeling guidance](https://www.w3.org/WAI/tutorials/forms/labels/)

### M6 Deployment and dependency state are not reproducible
Evidence. package.json defines npm start and an Express version range. The supplied directory has no lockfile, runtime version policy, application tests or deployment configuration. README.md provides a title only. chat.html:220 depends on a same-origin route, and server.js and chat.js have different validation and model configuration.
Fix and verify. Document one supported chat deployment, static-only operation, runtime version and configuration names. Commit a lockfile with the application, use reproducible installs and review resolved advisories. Verify setup from a clean copy and check route behavior with chat enabled and disabled.

### L1 Chat has no discovery path from the main screens
Evidence. index.html and dashboard.html link to the dashboard, planner and career tool. Chat links back to the dashboard and home in chat.html:154–155, but the supplied main screens provide no link into chat.
Fix and verify. If chat passes its release checks, expose a clear opt-in entry point and test navigation. For a core-only release, document that chat is disabled.

## Verification record
PASS | Compiled inline JavaScript for all five HTML pages. This verifies syntax only.
PASS | Exercised 16 goal and confidence combinations with stubbed DOM controls. Recommendations and incomplete-state links matched the implemented routing rules.
PASS | Study planner time thresholds returned 120, 60, 60 and 30 minutes for scores 39, 40, 60 and 61.
FAIL | Planner import accepted missing, out-of-range and malformed scores. Four strong scores produced two weak-subject labels.
FAIL | An unrelated career profile showed three baseline-only recommendations.
FAIL | Stubbed chat allowed overlapping sends and repopulated the transcript after Clear.
PENDING | Full browser workflows, assistive technology, clean install, dependency review, Express integration, upstream response handling and production configuration.

## Release checks
1. Core demonstration. Close H1 and H4. Verify manual entry, CSV and JSON import, chart and table agreement, career output and all quiz routes in a browser.
2. Student pilot. Resolve M1 through M5 as applicable to enabled features. Review the catalogue with pilot users and complete keyboard and screen-reader checks. Use synthetic data until privacy controls are verified.
3. Chat deployment. Close H2 and H3 and verify M3, M4 and M6 on the supported deployment. Confirm usage limits, timeout handling, safe errors and opt-in access before making chat publicly reachable.
