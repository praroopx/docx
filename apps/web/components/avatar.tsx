export function Avatar({ name, color }: { name: string; color: string }) {
  return <span className="av" style={{ background: color }} aria-hidden="true">{name[0]?.toUpperCase()}</span>;
}
