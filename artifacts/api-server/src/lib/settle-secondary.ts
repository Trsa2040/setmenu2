import type { Request } from "express";

/** Run follow-up work after the main write; its failure must not fail the request. */
export async function settleSecondary(req: Request, tasks: Promise<unknown>[]): Promise<void> {
  for (const result of await Promise.allSettled(tasks)) {
    if (result.status === "rejected") req.log.warn({ err: result.reason }, "Saved; follow-up task failed");
  }
}
