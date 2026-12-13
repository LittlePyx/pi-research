# Discovery diagnostics

The two offline profiles cover information theory and applied mathematics. Run
`npm run test:discovery` to check both a neutral source prior and the original
adversarial source scores. Each pool contains ten positives plus hard negatives.
The regression thresholds are unchanged. Require recall at K of at least 80%,
precision at ten of at least 70%, at most 5% wrong types and coverage of at
least 75% of the labeled facets. Incomplete pools fail. Only a unique, labeled
relevant article contributes to recall or facet coverage.

The worker uses discipline terms and query options from
`lib/discovery/domain-coverage.mjs`. Titles, DOIs, judgments and reasons live
in the offline fixture. Its metadata was checked against Crossref or DataCite
by DOI. The neutral replay uses equal priors, with no generated abstracts.
The stress replay deliberately ranks distractors higher at the input. Labels
are used to build that challenge and grade both results. Neither case provides
an independent estimate of field performance. These are known development
cases and the vocabulary has been refined using them.

Run `npm run test:discovery:live` for two additional source diagnostics.

- Search OpenAlex and Crossref by known title. Prefer an exact DOI. Count an
  exact normalized title or listed alias only when the provider lacks a DOI.
  A high similarity alone does not establish identity.
- Run general queries, inspect the number of returned records, domain term hits,
  possible exclusions, lexical facet coverage and provider errors. Keep the
  corresponding 80%, 70%, 5% and 75% thresholds as source smoke checks. Require
  ten returned records so a truncated list cannot inflate the rates.

These diagnostics stop before a researcher's actual evidence review. Assess
recommendation quality separately with a frozen, independently labeled pool,
the original research question and direct quotations from the relevant
publication version. Report verification failures and missing evidence. Check
whether readers can reopen the exact sources and reproduce the cited claims.
