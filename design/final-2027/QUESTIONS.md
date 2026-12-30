# Questions collected during the build

The build run adds one numbered entry per open question here (question · what was chosen · where in the code). Bogdan answers them after the run.

1. **Which branch should `design-2027-final` start from?** · Chosen: `redesign-2027` (288064d), not `main`. It already holds the
   rebuilt screens and routes from the earlier 2027 round (Kart, Uteblitt, Tilbud/Avtale flows, Meldinger …) and the fixes merged
   since. The unfinished WIP branches from that round (Fellesskap 2, Tillit, Innstillinger, Ungdom) were **not** merged; this run
   rebuilds those screens from the final design instead. · Where: git history.
2. **Website items (change log §6 and the round-14 store-button row) belong to the separate `minnaboweb` repo.** · Chosen: not built
   in this run (the prompt covers this app only); they stay ☐ with a note. · Where: DESIGN_CHANGES_LOG.md §6.
3. **Disk space.** The run needed room for several copies of the app: the npm download cache (10.6 GB, re-downloadable) was cleared,
   and helper copies use hard-linked node_modules (no extra disk). Nothing else outside the repo was touched. · Where: none (machine).
