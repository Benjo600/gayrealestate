# September and October 2026 blog backfill

Prepared for the December 7, 2026 branch upload. The four September and four October labels identify the missing content batches, not publication dates. The dates below are the proposed December publishing dates. If the rollout slips, correct the dates before publishing.

| Release week | Backfill batch | Planned publication | Article |
| --- | --- | --- | --- |
| 1 | September | 2026-12-08 | Buying a Connecticut Home? How to Check for a Crumbling Foundation |
| 1 | September | 2026-12-11 | How to Sell Your Connecticut House When You’ve Moved Out of State |
| 2 | September | 2026-12-15 | What $325,000 vs. $440,000 Bought in New Britain, CT |
| 2 | September | 2026-12-18 | How to Check Building Permits Before Buying in West Hartford |
| 3 | October | 2026-12-22 | Stamford Train Station Parking: Test Your NYC Commute Before You Buy |
| 3 | October | 2026-12-24 | Should You Sell Your House Before Buying the Next One in Connecticut? |
| 4 | October | 2026-12-28 | Do You Need a Sewer Scope Inspection Before Buying a Connecticut Home? |
| 4 | October | 2026-12-30 | Final Walk-Through Checklist: What If the Seller Didn’t Make the Repairs? |

The eight articles are grouped into four commits in rollout order. Cherry-pick those commits one at a time, in order, to release two posts per week. For finer control, split each pair before publishing. Merging the full branch deploys all eight together: the blog's date field does not schedule or hide a post.
