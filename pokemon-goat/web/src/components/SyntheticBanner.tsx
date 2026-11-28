interface Props {
  show: boolean;
}

export function SyntheticBanner({ show }: Props) {
  if (!show) return null;
  return (
    <div
      role="alert"
      aria-live="assertive"
      style={{
        background: "#b91c1c",
        color: "#fff",
        padding: "0.5rem 1rem",
        textAlign: "center",
        fontWeight: 700,
        letterSpacing: "0.05em",
      }}
    >
      SYNTHETIC DATA — these are not real tournament results
    </div>
  );
}
