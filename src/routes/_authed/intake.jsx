import { createFileRoute } from "@tanstack/react-router";
import PageHeader from "@/components/PageHeader";
import ReelForm from "@/components/reels/ReelForm";

export const Route = createFileRoute("/_authed/intake")({
  ssr: false,
  component: IntakePage,
});

function IntakePage() {
  return (
    <div className="mx-auto max-w-md">
      <PageHeader
        eyebrow="Reel intake"
        title="New reel"
        description="Write the reel number, company, size, gsm and weight when the reel reaches the store."
      />
      <div className="rounded-3xl border border-border bg-card p-5 shadow-[0_20px_45px_-40px_rgba(0,0,0,0.6)]">
        <ReelForm />
      </div>
    </div>
  );
}