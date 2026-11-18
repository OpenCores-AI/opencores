export async function register() {
  // The scheduler needs Node APIs (SQLite, child processes); skip other runtimes.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { syncScheduler, catchUp } = await import("./lib/server/scheduler");
    const count = syncScheduler();
    const missed = catchUp();
    (await import("./lib/server/maps")).recoverMapJobs();
    (await import("./lib/server/local-info")).scheduleLocalLookup();
    (await import("./lib/server/learn")).scheduleLearning();
    // Knowledge packs chosen at install time are imported on the first start after it.
    const { loadConfig, updateConfig } = await import("./lib/server/config");
    const pending = loadConfig().pendingPacks;
    if (pending.length) {
      const done = (await import("./lib/server/library")).installPendingPacks(pending);
      updateConfig((c) => {
        c.pendingPacks = [];
      });
      console.log(`[opencores] installed knowledge packs: ${done.join(", ") || "none"}`);
    }
    console.log(`[opencores] scheduler started with ${count} task(s), ${missed.length} catch-up run(s)`);
  }
}
