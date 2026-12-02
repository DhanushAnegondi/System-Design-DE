// TX-1: the one data label on the site, for rows that are not from a run. Plain text, not a pill (SI-1).
export const SIMULATED = "simulated";

export const Simulated = () => (
  <p data-simulated="" className="text-center font-mono text-mono-sm text-muted-foreground">
    {SIMULATED}
  </p>
);
