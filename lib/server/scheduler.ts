import { Cron } from "croner";
import { nextRunAfter } from "./cron";
import { loadConfig } from "./config";
import { listTasks } from "./store";
import { startTask } from "./tasks";

// The scheduler lives in the Next server process. State is kept on globalThis because
// instrumentation and route handlers can be loaded as separate module instances.
const g = globalThis as unknown as { __ocJobs?: Map<string, Cron> };
const jobs = (g.__ocJobs ??= new Map<string, Cron>());

/** Rebuilds all cron jobs from the database. Call after any change to tasks. Archived tasks get no job. */
export function syncScheduler(): number {
  for (const job of jobs.values()) job.stop();
  jobs.clear();
  for (const task of listTasks()) {
    if (task.archived) continue;
    try {
      jobs.set(
        task.id,
        new Cron(task.cron, { protect: true }, () => {
          if (!loadConfig().lowPower) startTask(task.id); // low power mode pauses scheduled runs
        })
      );
    } catch (err) {
      console.error(`[scheduler] invalid cron for task ${task.id}:`, err);
    }
  }
  return jobs.size;
}

/**
 * Catch-up at startup: a task whose schedule came due while the app was stopped runs once
 * now. However many runs were missed, there is one catch-up run per task.
 */
export function catchUp(now = Date.now()): string[] {
  const started: string[] = [];
  if (loadConfig().lowPower) return started;
  for (const task of listTasks()) {
    if (task.archived) continue;
    const since = Math.max(task.created_at, task.last_run_at ?? 0, task.resumed_at ?? 0);
    const due = nextRunAfter(task.cron, since);
    if (due !== null && due <= now && startTask(task.id)) started.push(task.id);
  }
  return started;
}
