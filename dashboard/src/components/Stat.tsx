type Tone = "default" | "pos" | "neg" | "warn";

type Props = {
  label: string;
  value: string;
  sub?: string;
  tone?: Tone;
};

export function Stat({ label, value, sub, tone = "default" }: Props) {
  return (
    <div className="card stat">
      <span className="stat-label">{label}</span>
      <span className={`stat-value tone-${tone}`}>{value}</span>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  );
}
