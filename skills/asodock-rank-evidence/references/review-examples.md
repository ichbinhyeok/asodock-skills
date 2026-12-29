# Verify a rank-evidence report

These are task examples for testing a report template. They are independent of any tool or catalog listing.

| Input | Expected output |
| --- | --- |
| A rival description contains “sleep timer” and there is no search snapshot. | Record an inferred keyword target. Both the ranking and traffic are unverified. |
| A dated US iOS observation finds a comparable rival at #6 and your app outside the 20 observed results. | Record #6 for the rival, your app outside the observed 20, the source and the date. |
| An upstream lookup fails or returns a retry hint. | Record lookup unavailable and retain the retry hint if supplied. |
| The user asks only for a wording edit and provides enough copy to do it. | Edit the copy without adding a rank lookup. |
| A report already contains a verified result matching app, query, source and market. | Reuse the scoped evidence with its observation time. |
