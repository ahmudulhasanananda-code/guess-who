import Room from "./Room";

// This route's content is driven by Socket.io after load, not by request-time
// data. Opt it out of instant-navigation validation so the dynamic [code]
// param doesn't block the static shell during prerendering.
export const instant = false;

interface PageProps {
  params: Promise<{ code: string }>;
}

export default async function RoomPage({ params }: PageProps) {
  const { code } = await params;
  return <Room initialCode={code.toUpperCase()} />;
}