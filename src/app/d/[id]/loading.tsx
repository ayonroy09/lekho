export default function Loading() {
  return (
    <div className="shell skeleton-page" aria-busy="true" aria-label="নথি লোড হচ্ছে">
      <div className="skeleton" style={{ height: 22, width: 140 }} />
      <div className="skeleton" style={{ height: 46, width: "min(520px, 80%)" }} />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 300px) minmax(0, 1fr)", gap: 40, marginTop: 22 }}>
        <div className="skeleton" style={{ height: 320 }} />
        <div className="skeleton" style={{ height: 520 }} />
      </div>
    </div>
  );
}
