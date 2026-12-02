"use client";

import { useSearchParams } from "next/navigation";
import { Studio } from "@/components/studio";

export function StudioRoute() {
  const params = useSearchParams();
  const id = params.get("id");
  if (!id) {
    return (
      <div className="shell" style={{ padding: "60px 0" }}>
        <div className="empty-state">
          <h3>কোনো নথি বাছা হয়নি</h3>
          <p>স্টুডিওতে একটি PDF জমা দিন, তারপর এখানে রূপান্তর শুরু হবে।</p>
          <a className="btn btn--primary btn--small" href="./" style={{ marginTop: 16 }}>
            স্টুডিওতে যান
          </a>
        </div>
      </div>
    );
  }
  return <Studio id={id} />;
}
