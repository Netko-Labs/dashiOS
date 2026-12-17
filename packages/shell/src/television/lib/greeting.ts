/** "Good evening, Alex": by the clock, to their first name. */
export function greetingAt(hour: number, name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  const part = hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 18 ? "afternoon" : "evening";
  return first === "" ? `Good ${part}` : `Good ${part}, ${first}`;
}
