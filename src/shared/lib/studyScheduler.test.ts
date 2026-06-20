import { describe, expect, test } from "vitest";
import { computeNextSchedule, defaultScheduleSeed } from "@/shared/lib/studyScheduler";

describe("studyScheduler", () => {
  test("again resets repetition and increases lapses", () => {
    const result = computeNextSchedule(
      {
        intervalDays: 5,
        easeFactor: 2.4,
        repetition: 3,
        lapses: 1,
      },
      "again",
    );

    expect(result.schedule.intervalDays).toBe(1);
    expect(result.schedule.repetition).toBe(0);
    expect(result.schedule.lapses).toBe(2);
    expect(result.nextStatus).toBe("learning");
  });

  test("good from seed creates first learning step", () => {
    const result = computeNextSchedule(defaultScheduleSeed, "good");

    expect(result.schedule.intervalDays).toBe(1);
    expect(result.schedule.repetition).toBe(1);
    expect(result.nextStatus).toBe("review");
  });

  test("easy increases ease factor and interval", () => {
    const result = computeNextSchedule(
      {
        intervalDays: 10,
        easeFactor: 2.5,
        repetition: 2,
        lapses: 0,
      },
      "easy",
    );

    expect(result.schedule.easeFactor).toBeGreaterThan(2.5);
    expect(result.schedule.intervalDays).toBeGreaterThan(10);
    expect(result.schedule.repetition).toBe(3);
  });
});
