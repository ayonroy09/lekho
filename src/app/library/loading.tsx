export default function Loading() {
  return (
    <div className="shell skeleton-page" aria-busy="true" aria-label="লাইব্রেরি লোড হচ্ছে">
      <div className="skeleton" style={{ height: 22, width: 140 }} />
      <div className="skeleton" style={{ height: 46, width: "min(460px, 80%)" }} />
      <div className="skeleton" style={{ height: 360, marginTop: 24 }} />
    </div>
  );
}
