/**
 * Returns true if a stage name represents registration/application/overall
 * hackathon bounds rather than a competitive milestone/round.
 * Centralized here so ingestion, tracking, and team services stay consistent.
 */
export function isRegistrationStageName(name: string): boolean {
  const trimmed = (name || '').trim();
  if (!trimmed) return false;
  return (
    /register|registration|apply|application|prep|regn/i.test(trimmed) ||
    /^hackathon\s*(start|starts|end|ends)(\s*\/\s*submission|\s*\(finale\))?$/i.test(trimmed)
  );
}
